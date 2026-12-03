/**
 * Saves do jogo: 1 slot automático e 2 manuais, compartilhados entre todas as aventuras.
 *
 * - Chaves: `fdg.save.auto`, `fdg.save.manual1`, `fdg.save.manual2` (as opções ficam em `fdg.opcoes`).
 * - Cada save é um retrato completo do jogo (herói, sonho, campanha, tempo de jogo) mais os metadados
 *   do card, que dá para montar sem mexer no estado do jogo.
 * - Gravação segura: grava numa chave temporária, confere o JSON e só então troca. Se algo falhar
 *   (cota cheia, por exemplo), o save anterior fica intacto.
 *
 * Este módulo não conhece o jogo: o estado entra pronto (src/core/estado.ts monta o retrato).
 */

export type IdSlot = 'auto' | 'manual1' | 'manual2';
export const SLOTS: readonly IdSlot[] = ['auto', 'manual1', 'manual2'];
/** 5 = Fase 4B (slots). A campanha dentro do save segue a migração da Fase 4. */
export const VERSAO_SAVE = 7;
const FORMATO_SAVE = 'forja-do-heroi-save';
const FORMATO_COPIA = 'forja-do-heroi-saves';
const CHAVE_TMP = 'fdg.save.tmp';
export const chaveSlot = (s: IdSlot): string => `fdg.save.${s}`;

export interface MetaSave {
  nomeHeroi: string;
  raca: string;
  variante: string | null;
  genero: 'm' | 'f';
  classe: string | null;
  /** 0 = Prólogo (com a criação e o sonho); 1 = Ato I… */
  ato: number;
  /** Parte do ato (Ato I: 1 a 6). */
  parte?: string | number;
  /** Nome legível do lugar: "Füllmun — Praça do mercado", "Templo de Sólem — Biblioteca". */
  local: string;
  /** Segundos de jogo (só com a aba visível). */
  tempoDeJogo: number;
  salvoEm: string;
  tipo: 'auto' | 'manual';
  versaoSave: number;
  /** Dado escolhido quando o jogo foi salvo (aparece no card). */
  dado?: string;
  /** Fase 6D: o herói tem o título "Escolhid{o|a} de Alétris" (aparece no card). */
  escolhidoAletris?: boolean;
  /** Fase 6E: a roupa do herói (o busto do card). Saves antigos: a da classe a partir do Ato II. */
  roupa?: string;
}

/** O retrato do jogo guardado no save (o formato interno é do estado do jogo). */
export interface DadosJogo {
  personagem: Record<string, unknown>;
  sonho: Record<string, unknown>;
  campanha: Record<string, unknown>;
  tempoDeJogo: number;
}

export interface RegistroSave {
  formato: typeof FORMATO_SAVE;
  versaoSave: number;
  meta: MetaSave;
  jogo: DadosJogo;
}

export type InfoSlot =
  | { slot: IdSlot; estado: 'vazio' }
  | { slot: IdSlot; estado: 'ok'; meta: MetaSave; registro: RegistroSave }
  | { slot: IdSlot; estado: 'danificado' };

/* ------------------------------ relógio ------------------------------ */

let relogioSimulado: number | null = null;
/** Data "de agora" (os testes podem simular outra, para conferir o "há 3 dias"). */
export const agora = (): Date => (relogioSimulado === null ? new Date() : new Date(relogioSimulado));
/** Fase 6D: o relógio simulado (testes) está ligado? */
export const relogioSimuladoAtivo = (): boolean => relogioSimulado !== null;
export function definirRelogio(iso: string | null): void {
  relogioSimulado = iso === null ? null : new Date(iso).getTime();
}

/* ------------------------------ formato ------------------------------ */

const ehObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Confere o formato e a versão de um save (de um slot ou de um arquivo de cópia). */
export function validarRegistro(x: unknown): x is RegistroSave {
  if (!ehObjeto(x) || x.formato !== FORMATO_SAVE) return false;
  if (typeof x.versaoSave !== 'number' || x.versaoSave < 1 || x.versaoSave > VERSAO_SAVE) return false;
  const m = x.meta, j = x.jogo;
  if (!ehObjeto(m) || typeof m.salvoEm !== 'string' || Number.isNaN(Date.parse(m.salvoEm)) || typeof m.nomeHeroi !== 'string') return false;
  if (!ehObjeto(j) || !ehObjeto(j.personagem) || typeof j.personagem.nome !== 'string' || !ehObjeto(j.campanha) || !ehObjeto(j.sonho)) return false;
  return true;
}

/**
 * Card de um save antigo na numeração nova. Fase 5C (versaoSave 6): o antigo Capítulo 02 (Templo de
 * Sólem) virou a segunda parte do Capítulo 01, e o "Capítulo 03 · Em breve" virou o Capítulo 02. Fase 6
 * (versaoSave 7): o Capítulo 01 é o Prólogo (ato 0) e o Capítulo 02 é o começo do Ato I.
 */
export function metaAtual(r: RegistroSave): MetaSave {
  const m = r.meta as MetaSave & { capitulo?: number };
  if (r.versaoSave >= 7 && typeof m.ato === 'number') return m;
  let cap = m.capitulo ?? 0;
  if (r.versaoSave < 6 && cap >= 2) cap -= 1;
  const { capitulo: _velho, ...resto } = m;
  return cap >= 2 ? { ...resto, ato: 1, parte: 1, local: '' } : { ...resto, ato: 0 };
}

export function montarRegistro(meta: Omit<MetaSave, 'versaoSave'>, jogo: DadosJogo): RegistroSave {
  return { formato: FORMATO_SAVE, versaoSave: VERSAO_SAVE, meta: { ...meta, versaoSave: VERSAO_SAVE }, jogo };
}

/* ------------------------------ armazém (Fase 4C) ------------------------------ */

/**
 * Onde os 3 slots ficam. As telas não sabem qual é: falam com lerSlot/gravarSlot/apagarSlot.
 * - local: as chaves antigas `fdg.save.<slot>` (antes das contas; hoje só para a migração e o
 *   jogo sem servidor de contas);
 * - conta: a cópia local da conta (`fdg.save.<user>.<slot>`) que sincroniza com a nuvem;
 * - convidado: não grava nada.
 */
export interface SaveStore {
  readonly tipo: 'local' | 'conta' | 'convidado';
  ler(slot: IdSlot): string | null;
  /** Grava o JSON do registro; false se não deu. */
  gravar(slot: IdSlot, json: string): boolean;
  apagar(slot: IdSlot): void;
}

/** As chaves antigas, de antes das contas (gravação segura: temporária → confere → troca). */
export const armazemLocal: SaveStore = {
  tipo: 'local',
  ler(slot) {
    try { return localStorage.getItem(chaveSlot(slot)); } catch { return null; }
  },
  gravar(slot, json) {
    try {
      localStorage.setItem(CHAVE_TMP, json);
      const volta = localStorage.getItem(CHAVE_TMP);
      if (volta !== json || !validarRegistro(JSON.parse(volta))) throw new Error('save conferido diferente do gravado');
      localStorage.setItem(chaveSlot(slot), json);
      localStorage.removeItem(CHAVE_TMP);
      return true;
    } catch (erro) {
      try { localStorage.removeItem(CHAVE_TMP); } catch { /* sem armazenamento */ }
      console.warn(`Não foi possível gravar o save ${slot}.`, erro);
      return false;
    }
  },
  apagar(slot) {
    try { localStorage.removeItem(chaveSlot(slot)); } catch { /* sem armazenamento */ }
  },
};

/** O convidado não gera save nenhum (nem manual, nem automático, nem local). */
export const armazemConvidado: SaveStore = {
  tipo: 'convidado',
  ler: () => null,
  gravar: () => false,
  apagar: () => {},
};

let armazem: SaveStore = armazemLocal;
/** O armazém pedido pela conta (vale de novo quando a trava sai). */
let pedido: SaveStore = armazemLocal;
/** Fase 6E: o MODO DEV trava os saves no slot DEV; as trocas da conta ficam guardadas para depois. */
let travado: SaveStore | null = null;
export const armazemAtual = (): SaveStore => armazem;
export function usarArmazem(a: SaveStore): void { pedido = a; if (!travado) armazem = a; }
export function travarArmazem(a: SaveStore | null): void { travado = a; armazem = a ?? pedido; }

/** Os saves antigos deste aparelho (de antes das contas), para a oferta de "Levar para a sua conta". */
export function savesAntigos(): Partial<Record<IdSlot, string>> {
  const r: Partial<Record<IdSlot, string>> = {};
  for (const s of SLOTS) { const v = armazemLocal.ler(s); if (v !== null) r[s] = v; }
  return r;
}
export function apagarSavesAntigos(): void { for (const s of SLOTS) armazemLocal.apagar(s); }

/* ------------------------------ slots ------------------------------ */

export function lerSlot(slot: IdSlot): InfoSlot {
  const bruto = armazem.ler(slot);
  if (bruto === null) return { slot, estado: 'vazio' };
  try {
    const r: unknown = JSON.parse(bruto);
    return validarRegistro(r) ? { slot, estado: 'ok', meta: metaAtual(r), registro: r } : { slot, estado: 'danificado' };
  } catch {
    return { slot, estado: 'danificado' };
  }
}

export const listarSlots = (): InfoSlot[] => SLOTS.map(lerSlot);

/** O save válido mais recente (pelo `salvoEm`), entre os três. */
export function maisRecente(): Extract<InfoSlot, { estado: 'ok' }> | null {
  let melhor: Extract<InfoSlot, { estado: 'ok' }> | null = null;
  for (const s of listarSlots()) {
    if (s.estado !== 'ok') continue;
    if (!melhor || Date.parse(s.meta.salvoEm) > Date.parse(melhor.meta.salvoEm)) melhor = s;
  }
  return melhor;
}

export const temAlgumSave = (): boolean => listarSlots().some((s) => s.estado !== 'vazio');

/** Grava no armazém atual. Devolve false (e não mexe no slot) se falhar. */
export function gravarSlot(slot: IdSlot, registro: RegistroSave): boolean {
  let json: string;
  try { json = JSON.stringify(registro); } catch { return false; }
  return armazem.gravar(slot, json);
}

export function apagarSlot(slot: IdSlot): void {
  armazem.apagar(slot);
}

/** Pede ao navegador para não limpar os saves por falta de espaço (uma vez por sessão). */
let persistenciaPedida = false;
export function pedirPersistencia(): void {
  if (persistenciaPedida) return;
  persistenciaPedida = true;
  const st = navigator.storage;
  if (!st?.persist) return;
  void st.persisted().then((ja) => (ja ? true : st.persist())).catch(() => {});
}

/* ------------------------------ cópia de segurança ------------------------------ */

export interface CopiaSaves {
  formato: typeof FORMATO_COPIA;
  versao: 1;
  exportadoEm: string;
  slots: Record<IdSlot, RegistroSave | null>;
}

export function montarCopia(): CopiaSaves {
  const slots = {} as Record<IdSlot, RegistroSave | null>;
  for (const s of listarSlots()) slots[s.slot] = s.estado === 'ok' ? s.registro : null;
  return { formato: FORMATO_COPIA, versao: 1, exportadoEm: agora().toISOString(), slots };
}

export const nomeArquivoCopia = (d = agora()): string =>
  `forja-do-heroi-saves-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;

/** Lê um arquivo de cópia. Devolve null se o formato, a versão ou algum save não for válido. */
export function lerCopia(texto: string): CopiaSaves | null {
  try {
    const c: unknown = JSON.parse(texto);
    if (!ehObjeto(c) || c.formato !== FORMATO_COPIA || c.versao !== 1 || !ehObjeto(c.slots)) return null;
    const slots = {} as Record<IdSlot, RegistroSave | null>;
    let algum = false;
    for (const s of SLOTS) {
      const r = c.slots[s] ?? null;
      if (r === null) { slots[s] = null; continue; }
      if (!validarRegistro(r)) return null;
      slots[s] = r;
      algum = true;
    }
    return algum ? { formato: FORMATO_COPIA, versao: 1, exportadoEm: String(c.exportadoEm ?? ''), slots } : null;
  } catch {
    return null;
  }
}

/** Troca os 3 slots pelos da cópia (slot vazio na cópia = slot apagado). */
export function aplicarCopia(c: CopiaSaves): boolean {
  let ok = true;
  for (const s of SLOTS) {
    const r = c.slots[s];
    if (r) ok = gravarSlot(s, r) && ok;
    else apagarSlot(s);
  }
  return ok;
}

/* ------------------------------ textos do card ------------------------------ */

/** "1h 12min", "12min". */
export function formatarTempo(seg: number): string {
  const min = Math.floor(Math.max(0, seg) / 60);
  const h = Math.floor(min / 60);
  return h > 0 ? `${h}h ${String(min % 60).padStart(2, '0')}min` : `${min}min`;
}

/** "18/11/2026 · 15:20" */
export function formatarData(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} · ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** "hoje", "ontem", "há 3 dias", "há 2 semanas", "há 3 meses" (pelo calendário, não por 24 h). */
export function tempoRelativo(iso: string, ref = agora()): string {
  const dia = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const dias = Math.round((dia(ref) - dia(new Date(iso))) / 86_400_000);
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'ontem';
  if (dias < 14) return `há ${dias} dias`;
  if (dias < 60) return `há ${Math.floor(dias / 7)} semanas`;
  if (dias < 730) return `há ${Math.floor(dias / 30)} meses`;
  return `há ${Math.floor(dias / 365)} anos`;
}
