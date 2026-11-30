import type { ClienteNuvem, IdSlotNuvem, SaveNuvem } from './tipos';

/**
 * Fase 4C: os saves de quem tem conta (o `SyncedSaveStore` do pedido).
 *
 * - Grava primeiro numa cópia local, separada por conta (`fdg.save.<user>.<slot>`), e depois envia para a
 *   nuvem. Sem internet, nada se perde: o slot fica pendente numa fila guardada no localStorage.
 * - Manual: envia na hora. Automático: no máximo um envio a cada 30 s, mas na hora quando muda o ato ou a
 *   parte; no pagehide e ao esconder a aba, envia o que estiver pendente.
 * - Nunca dois envios ao mesmo tempo para o mesmo slot.
 * - Ao entrar (e ao abrir o jogo já conectado), compara slot a slot com a nuvem. A "base" é o `salvoEm`
 *   da última vez em que os dois lados estavam iguais: só há conflito quando os DOIS mudaram desde ela
 *   (ou quando não há base e os dois têm saves diferentes, como na primeira vez num aparelho).
 * - O save que perde um conflito fica 7 dias em backup (`fdg.save.backup.<user>.<slot>`), com "Desfazer".
 *
 * Sem dependências do navegador nem do resto do jogo (tudo entra por `DepsSincronia`): os testes de
 * unidade usam um armazenamento e uma nuvem falsos, e um relógio controlado.
 */

const SLOTS: readonly IdSlotNuvem[] = ['auto', 'manual1', 'manual2'];
export const INTERVALO_AUTO_MS = 30_000;
export const BACKUP_MS = 7 * 24 * 60 * 60 * 1000;

export interface Armazenamento {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
  /** Todas as chaves (para apagar a cópia local de uma conta). */
  chaves(): string[];
}

export interface DepsSincronia {
  uid: string;
  nuvem: Pick<ClienteNuvem, 'listarSaves' | 'gravarSave' | 'apagarSave'>;
  arm: Armazenamento;
  agora: () => number;
  temporizador: { definir(fn: () => void, ms: number): unknown; limpar(h: unknown): void };
}

/** O mínimo do registro de save que a sincronia precisa ler. */
interface RegistroMinimo { meta: { salvoEm: string; ato?: unknown; parte?: unknown } }

export type EstadoSlotNuvem = 'sincronizado' | 'enviando' | 'pendente';
type Operacao = 'enviar' | 'apagar';

export interface Conflito {
  slot: IdSlotNuvem;
  /** JSON do registro local e o da nuvem. */
  local: string;
  nuvem: string;
  /** Qual é o mais recente (pelo salvoEm). */
  maisRecente: 'aparelho' | 'nuvem';
}

export interface ResultadoReconciliar {
  baixados: IdSlotNuvem[];
  enviados: IdSlotNuvem[];
  /** Conflitos que o jogador precisa escolher (manuais, ou o automático junto com um manual). */
  conflitos: Conflito[];
  /** O automático em conflito sozinho, resolvido pelo mais recente. */
  autoResolvido: 'aparelho' | 'nuvem' | null;
}

export interface Backup {
  slot: IdSlotNuvem;
  registro: string;
  guardadoEm: number;
  /** De onde veio o save que perdeu. */
  origem: 'aparelho' | 'nuvem';
}

const ehSemConexao = (e: unknown) => typeof e === 'object' && e !== null && (e as { tipo?: string }).tipo === 'sem-conexao';

function salvoEmDe(json: string | null): string | null {
  if (!json) return null;
  try {
    const r = JSON.parse(json) as RegistroMinimo;
    return typeof r?.meta?.salvoEm === 'string' ? r.meta.salvoEm : null;
  } catch {
    return null;
  }
}

function marcoDe(json: string | null): string {
  try {
    const m = (JSON.parse(json ?? 'null') as RegistroMinimo | null)?.meta;
    return m ? `${String(m.ato ?? '')}|${String(m.parte ?? '')}` : '';
  } catch {
    return '';
  }
}

const tempo = (iso: string | null) => (iso ? Date.parse(iso) || 0 : 0);

export class SincroniaSaves {
  readonly uid: string;
  private d: DepsSincronia;
  private enviando = new Set<IdSlotNuvem>();
  /** Envio em andamento por slot (para não haver dois ao mesmo tempo). */
  private emCurso = new Map<IdSlotNuvem, Promise<void>>();
  private timerAuto: unknown = null;
  private ultimoEnvioAuto = -Infinity;
  private ultimoMarcoAuto: string | null = null;
  private ouvintes = new Set<() => void>();
  semConexao = false;

  constructor(d: DepsSincronia) {
    this.d = d;
    this.uid = d.uid;
  }

  /* ------------------------------ chaves ------------------------------ */

  chaveSlot(slot: IdSlotNuvem): string { return `fdg.save.${this.uid}.${slot}`; }
  private chaveBase() { return `fdg.nuvem.base.${this.uid}`; }
  private chavePendentes() { return `fdg.nuvem.pendentes.${this.uid}`; }
  private chaveSincronizado() { return `fdg.nuvem.sincronizadoEm.${this.uid}`; }
  chaveBackup(slot: IdSlotNuvem): string { return `fdg.save.backup.${this.uid}.${slot}`; }

  private lerJson<T>(k: string, padrao: T): T {
    try {
      const v = this.d.arm.getItem(k);
      return v === null ? padrao : (JSON.parse(v) as T);
    } catch {
      return padrao;
    }
  }
  private gravarJson(k: string, v: unknown) {
    try { this.d.arm.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ }
  }

  private base(): Partial<Record<IdSlotNuvem, string | null>> { return this.lerJson(this.chaveBase(), {}); }
  private definirBase(slot: IdSlotNuvem, salvoEm: string | null) {
    const b = this.base();
    b[slot] = salvoEm;
    this.gravarJson(this.chaveBase(), b);
  }
  pendentes(): Partial<Record<IdSlotNuvem, Operacao>> { return this.lerJson(this.chavePendentes(), {}); }
  private marcarPendente(slot: IdSlotNuvem, op: Operacao | null) {
    const p = this.pendentes();
    if (op) p[slot] = op; else delete p[slot];
    this.gravarJson(this.chavePendentes(), p);
  }

  /* ------------------------------ eventos ------------------------------ */

  aoMudar(fn: () => void): () => void {
    this.ouvintes.add(fn);
    return () => this.ouvintes.delete(fn);
  }
  private avisar() { for (const fn of this.ouvintes) { try { fn(); } catch { /* ouvinte com erro */ } } }

  /* ------------------------------ o SaveStore ------------------------------ */

  ler(slot: IdSlotNuvem): string | null {
    try { return this.d.arm.getItem(this.chaveSlot(slot)); } catch { return null; }
  }

  /** Grava a cópia local e agenda o envio. Devolve false se o navegador não deixou gravar. */
  gravar(slot: IdSlotNuvem, json: string): boolean {
    try {
      this.d.arm.setItem(this.chaveSlot(slot), json);
      if (this.d.arm.getItem(this.chaveSlot(slot)) !== json) return false;
    } catch {
      return false;
    }
    this.marcarPendente(slot, 'enviar');
    this.avisar();
    if (slot !== 'auto') void this.enviar(slot);
    else this.agendarAuto(json);
    return true;
  }

  apagar(slot: IdSlotNuvem): void {
    try { this.d.arm.removeItem(this.chaveSlot(slot)); } catch { /* sem armazenamento */ }
    this.marcarPendente(slot, 'apagar');
    this.avisar();
    void this.enviar(slot);
  }

  /** Automático: na hora quando muda o ato ou a parte; senão, no máximo um envio a cada 30 s. */
  private agendarAuto(json: string) {
    const marco = marcoDe(json);
    const mudouParte = this.ultimoMarcoAuto !== null && marco !== this.ultimoMarcoAuto;
    this.ultimoMarcoAuto = marco;
    const espera = this.ultimoEnvioAuto + INTERVALO_AUTO_MS - this.d.agora();
    if (mudouParte || espera <= 0) {
      this.limparTimerAuto();
      void this.enviar('auto');
      return;
    }
    if (this.timerAuto !== null) return;
    this.timerAuto = this.d.temporizador.definir(() => {
      this.timerAuto = null;
      void this.enviar('auto');
    }, espera);
  }
  private limparTimerAuto() {
    if (this.timerAuto !== null) this.d.temporizador.limpar(this.timerAuto);
    this.timerAuto = null;
  }

  /* ------------------------------ envio ------------------------------ */

  estadoSlot(slot: IdSlotNuvem): EstadoSlotNuvem {
    if (this.enviando.has(slot)) return 'enviando';
    return this.pendentes()[slot] ? 'pendente' : 'sincronizado';
  }

  sincronizadoEm(): number | null { return this.lerJson<number | null>(this.chaveSincronizado(), null); }
  temPendentes(): boolean { return Object.keys(this.pendentes()).length > 0; }
  estaEnviando(): boolean { return this.enviando.size > 0; }

  /** Envia o slot (ou o apaga na nuvem). Se já houver um envio dele em curso, espera e envia de novo. */
  enviar(slot: IdSlotNuvem, urgente = false): Promise<void> {
    const anterior = this.emCurso.get(slot);
    const p = (anterior ?? Promise.resolve()).then(() => this.enviarAgora(slot, urgente));
    const vigiado = p.finally(() => { if (this.emCurso.get(slot) === vigiado) this.emCurso.delete(slot); });
    this.emCurso.set(slot, vigiado);
    return vigiado;
  }

  private async enviarAgora(slot: IdSlotNuvem, urgente: boolean): Promise<void> {
    const op = this.pendentes()[slot];
    if (!op) return;
    const json = this.ler(slot);
    this.enviando.add(slot);
    this.avisar();
    try {
      if (op === 'apagar' || json === null) {
        await this.d.nuvem.apagarSave(slot);
        this.definirBase(slot, null);
      } else {
        const registro = JSON.parse(json) as RegistroMinimo;
        await this.d.nuvem.gravarSave({ slot, salvoEm: registro.meta.salvoEm, meta: registro.meta as unknown as Record<string, unknown>, data: registro }, urgente);
        this.definirBase(slot, registro.meta.salvoEm);
        if (slot === 'auto') this.ultimoEnvioAuto = this.d.agora();
      }
      // Só tira da fila se nada mudou enquanto enviava.
      if (this.ler(slot) === json) this.marcarPendente(slot, null);
      this.semConexao = false;
      this.gravarJson(this.chaveSincronizado(), this.d.agora());
    } catch (e) {
      if (ehSemConexao(e)) this.semConexao = true;
    } finally {
      this.enviando.delete(slot);
      this.avisar();
    }
  }

  /** Reenvia a fila (ao voltar online, ao abrir o jogo e a cada 60 s). */
  async enviarPendentes(urgente = false): Promise<void> {
    if (urgente) this.limparTimerAuto();
    await Promise.all((Object.keys(this.pendentes()) as IdSlotNuvem[]).map((s) => this.enviar(s, urgente)));
  }

  /* ------------------------------ reconciliar (6.3) ------------------------------ */

  private porSlot(lista: SaveNuvem[]): Partial<Record<IdSlotNuvem, string>> {
    const r: Partial<Record<IdSlotNuvem, string>> = {};
    for (const s of lista) r[s.slot] = typeof s.data === 'string' ? s.data : JSON.stringify(s.data);
    return r;
  }

  private baixar(slot: IdSlotNuvem, json: string) {
    try { this.d.arm.setItem(this.chaveSlot(slot), json); } catch { /* sem armazenamento */ }
    this.definirBase(slot, salvoEmDe(json));
    this.marcarPendente(slot, null);
  }

  /** Compara slot a slot a cópia local com a nuvem e resolve o que dá para resolver sozinho. */
  async reconciliar(): Promise<ResultadoReconciliar> {
    const nuvem = this.porSlot(await this.d.nuvem.listarSaves());
    const base = this.base();
    const pend = this.pendentes();
    const r: ResultadoReconciliar = { baixados: [], enviados: [], conflitos: [], autoResolvido: null };
    for (const slot of SLOTS) {
      const local = this.ler(slot), remoto = nuvem[slot] ?? null;
      const sl = salvoEmDe(local), sn = salvoEmDe(remoto);
      const temBase = Object.prototype.hasOwnProperty.call(base, slot);
      const b = base[slot] ?? null;
      if (sl === sn) {
        if (sl !== null) this.definirBase(slot, sl);
        if (pend[slot] === 'enviar' || (pend[slot] === 'apagar' && local === null)) this.marcarPendente(slot, null);
        continue;
      }
      const localMudou = !temBase || sl !== b || !!pend[slot];
      const nuvemMudou = !temBase || sn !== b;
      if (local === null && remoto !== null && (!temBase || !pend[slot])) { this.baixar(slot, remoto); r.baixados.push(slot); continue; }
      if (remoto === null && local !== null && (!temBase || !nuvemMudou || b === null)) { this.marcarPendente(slot, 'enviar'); r.enviados.push(slot); continue; }
      if (localMudou && !nuvemMudou) { this.marcarPendente(slot, local === null ? 'apagar' : 'enviar'); r.enviados.push(slot); continue; }
      if (nuvemMudou && !localMudou) {
        if (remoto === null) { try { this.d.arm.removeItem(this.chaveSlot(slot)); } catch { /* */ } this.definirBase(slot, null); this.marcarPendente(slot, null); }
        else this.baixar(slot, remoto);
        r.baixados.push(slot);
        continue;
      }
      // Os dois mudaram: conflito (um lado vazio conta como o mais antigo).
      if (local === null || remoto === null) {
        if (local === null) { this.baixar(slot, remoto!); r.baixados.push(slot); } else { this.marcarPendente(slot, 'enviar'); r.enviados.push(slot); }
        continue;
      }
      r.conflitos.push({ slot, local, nuvem: remoto, maisRecente: tempo(sl) >= tempo(sn) ? 'aparelho' : 'nuvem' });
    }
    // O automático em conflito sozinho se resolve pelo mais recente (com um aviso).
    if (r.conflitos.length === 1 && r.conflitos[0].slot === 'auto') {
      const c = r.conflitos.pop()!;
      this.resolver(c, c.maisRecente);
      r.autoResolvido = c.maisRecente;
    }
    this.avisar();
    await this.enviarPendentes();
    if (r.baixados.length || r.enviados.length) this.gravarJson(this.chaveSincronizado(), this.d.agora());
    return r;
  }

  /** Fica com um dos lados; o outro vai para o backup de 7 dias. */
  resolver(c: Conflito, fica: 'aparelho' | 'nuvem'): void {
    const perde = fica === 'aparelho' ? c.nuvem : c.local;
    this.guardarBackup(c.slot, perde, fica === 'aparelho' ? 'nuvem' : 'aparelho');
    if (fica === 'nuvem') this.baixar(c.slot, c.nuvem);
    else {
      try { this.d.arm.setItem(this.chaveSlot(c.slot), c.local); } catch { /* */ }
      this.marcarPendente(c.slot, 'enviar');
      void this.enviar(c.slot);
    }
    this.avisar();
  }

  /** "Usar o mais recente em todos". */
  resolverTodosPeloMaisRecente(conflitos: Conflito[]): void {
    for (const c of conflitos) this.resolver(c, c.maisRecente);
  }

  /* ------------------------------ outro aparelho (6.4) ------------------------------ */

  /**
   * Ao voltar à aba: baixa o que mudou na nuvem (sem tocar no jogo em andamento). Devolve os slots
   * atualizados; quem chama mostra o "Ver" quando um manual ficou mais novo.
   */
  async conferirNuvem(): Promise<IdSlotNuvem[]> {
    const nuvem = this.porSlot(await this.d.nuvem.listarSaves());
    const base = this.base();
    const pend = this.pendentes();
    const novos: IdSlotNuvem[] = [];
    for (const slot of SLOTS) {
      const remoto = nuvem[slot] ?? null;
      const sn = salvoEmDe(remoto);
      if (remoto === null || pend[slot] || sn === (base[slot] ?? null) || sn === salvoEmDe(this.ler(slot))) continue;
      if (tempo(sn) <= tempo(salvoEmDe(this.ler(slot)))) continue;
      this.baixar(slot, remoto);
      novos.push(slot);
    }
    if (novos.length) { this.gravarJson(this.chaveSincronizado(), this.d.agora()); this.avisar(); }
    return novos;
  }

  /* ------------------------------ saves antigos e jogo do convidado ------------------------------ */

  /**
   * Põe um save antigo do aparelho (de antes das contas) na cópia local, sem enviar: o `reconciliar`
   * seguinte decide (envia, ou abre o conflito se a nuvem tiver outro). Só em slot vazio.
   */
  importarLocal(slot: IdSlotNuvem, json: string): boolean {
    if (this.ler(slot) !== null) return false;
    try { this.d.arm.setItem(this.chaveSlot(slot), json); } catch { return false; }
    return true;
  }

  /** Guarda o save atual do slot no backup de 7 dias (antes de o convidado gravar por cima). */
  guardarAtualNoBackup(slot: IdSlotNuvem): void {
    const atual = this.ler(slot);
    if (atual) this.guardarBackup(slot, atual, 'nuvem');
  }

  /* ------------------------------ backup de 7 dias ------------------------------ */

  private guardarBackup(slot: IdSlotNuvem, registro: string, origem: 'aparelho' | 'nuvem') {
    this.gravarJson(this.chaveBackup(slot), { slot, registro, guardadoEm: this.d.agora(), origem } satisfies Backup);
  }

  /** Os backups ainda dentro dos 7 dias (os vencidos saem do armazenamento). */
  backups(): Backup[] {
    const r: Backup[] = [];
    for (const slot of SLOTS) {
      const b = this.lerJson<Backup | null>(this.chaveBackup(slot), null);
      if (!b) continue;
      if (this.d.agora() - b.guardadoEm > BACKUP_MS) { try { this.d.arm.removeItem(this.chaveBackup(slot)); } catch { /* */ } continue; }
      r.push(b);
    }
    return r;
  }

  /** Desfaz a escolha: o backup volta para o slot (e sobe para a nuvem); o save atual vira o backup. */
  desfazer(slot: IdSlotNuvem): boolean {
    const b = this.backups().find((x) => x.slot === slot);
    if (!b) return false;
    const atual = this.ler(slot);
    try { this.d.arm.removeItem(this.chaveBackup(slot)); } catch { /* */ }
    if (atual) this.guardarBackup(slot, atual, b.origem === 'aparelho' ? 'nuvem' : 'aparelho');
    try { this.d.arm.setItem(this.chaveSlot(slot), b.registro); } catch { return false; }
    this.marcarPendente(slot, 'enviar');
    this.avisar();
    void this.enviar(slot);
    return true;
  }

  /* ------------------------------ conta excluída ------------------------------ */

  /** Apaga a cópia local, os backups e a fila desta conta (ao excluir a conta). */
  apagarTudoLocal(): void {
    this.limparTimerAuto();
    const meus = [`fdg.save.${this.uid}.`, `fdg.save.backup.${this.uid}.`, this.chaveBase(), this.chavePendentes(), this.chaveSincronizado()];
    for (const k of this.d.arm.chaves()) {
      if (meus.some((p) => k === p || k.startsWith(p))) { try { this.d.arm.removeItem(k); } catch { /* */ } }
    }
    this.avisar();
  }

  parar(): void {
    this.limparTimerAuto();
    this.ouvintes.clear();
  }
}
