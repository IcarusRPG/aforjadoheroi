import { SLOTS, apagarSavesAntigos, armazemConvidado, savesAntigos, usarArmazem, type IdSlot, type SaveStore } from '../core/saves';
import { criarClienteFalso } from './falso';
import { criarClienteReal } from './real';
import { SincroniaSaves, type Armazenamento } from './sincronia';
import type { ClienteNuvem, FormaLogin, IdSlotNuvem, Usuario } from './tipos';

/**
 * Fase 4C: estado da conta do jogador.
 *
 * - `indefinido`: ainda não escolheu (tela de entrada). Nada é salvo.
 * - `convidado`: joga sem cadastro; nada é salvo (armazém do convidado).
 * - `conta`: conta ativada e com a data de nascimento: os saves sincronizam com a nuvem.
 * - `incompleto`: entrou pelo Google e ainda não completou o cadastro; os saves não liberam.
 *
 * O cliente é o PocketBase de verdade (VITE_PB_URL) ou, com `?test=1`, o falso em memória;
 * `?test=1&semnuvem=1` simula o build sem VITE_PB_URL (só "Jogar como convidado").
 */

export type ModoConta = 'indefinido' | 'convidado' | 'conta' | 'incompleto';

let cliente: ClienteNuvem | null = null;
let modo: ModoConta = 'indefinido';
let usuario: Usuario | null = null;
let sinc: SincroniaSaves | null = null;
const ouvintes = new Set<() => void>();

const params = () => new URLSearchParams(location.search);

/** localStorage com a lista das chaves (para apagar a cópia local de uma conta). */
const armNavegador: Armazenamento = {
  getItem: (k) => localStorage.getItem(k),
  setItem: (k, v) => localStorage.setItem(k, v),
  removeItem: (k) => localStorage.removeItem(k),
  chaves: () => { try { return Object.keys(localStorage); } catch { return []; } },
};

function avisarMudanca() { for (const fn of ouvintes) { try { fn(); } catch { /* */ } } }
export function aoMudarConta(fn: () => void): () => void {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

export const temNuvem = (): boolean => cliente !== null;
export const modoConta = (): ModoConta => modo;
export const usuarioAtual = (): Usuario | null => usuario;
export const formaLogin = (): FormaLogin | null => cliente?.forma() ?? null;
export const sincronia = (): SincroniaSaves | null => sinc;
export function clienteNuvem(): ClienteNuvem {
  if (!cliente) throw new Error('Sem servidor de contas (VITE_PB_URL).');
  return cliente;
}

/** Abre o jogo: escolhe o cliente e, se a sessão guardada for válida, já entra na conta (sem rede). */
export function iniciarConta(): void {
  const q = params();
  const url = import.meta.env.VITE_PB_URL;
  if (q.has('test')) cliente = q.has('semnuvem') ? null : criarClienteFalso();
  else cliente = url ? criarClienteReal(url) : null;
  usarArmazem(armazemConvidado);
  modo = 'indefinido';
  usuario = null;
  if (!cliente) return;
  const u = cliente.usuario();
  if (u?.verified) abrirConta(u);
  else if (u) cliente.sair();
  instalarEventos();
}

/** Entrou (ou abriu o jogo já conectado): os saves passam a ser os da conta. */
export function abrirConta(u: Usuario): void {
  usuario = u;
  if (!u.birthDate) {
    modo = 'incompleto';
    pararSincronia();
    usarArmazem(armazemConvidado);
    avisarMudanca();
    return;
  }
  modo = 'conta';
  if (sinc?.uid !== u.id) {
    pararSincronia();
    sinc = new SincroniaSaves({
      uid: u.id,
      nuvem: clienteNuvem(),
      arm: armNavegador,
      agora: () => Date.now(),
      temporizador: { definir: (fn, ms) => window.setTimeout(fn, ms), limpar: (h) => window.clearTimeout(h as number) },
    });
    sinc.aoMudar(avisarMudanca);
  }
  const s = sinc!;
  const store: SaveStore = {
    tipo: 'conta',
    ler: (slot: IdSlot) => s.ler(slot as IdSlotNuvem),
    gravar: (slot: IdSlot, json: string) => s.gravar(slot as IdSlotNuvem, json),
    apagar: (slot: IdSlot) => s.apagar(slot as IdSlotNuvem),
  };
  usarArmazem(store);
  avisarMudanca();
}

export function atualizarUsuario(u: Usuario): void {
  usuario = u;
  avisarMudanca();
}

export function virarConvidado(): void {
  pararSincronia();
  modo = 'convidado';
  usuario = null;
  usarArmazem(armazemConvidado);
  avisarMudanca();
}

/** Sai da conta. A cópia local fica no navegador e só volta quando a mesma conta entrar de novo. */
export function sairDaConta(): void {
  if (sinc) void sinc.enviarPendentes(true);
  cliente?.sair();
  pararSincronia();
  modo = 'indefinido';
  usuario = null;
  usarArmazem(armazemConvidado);
  avisarMudanca();
}

/** Exclui a conta no servidor (os saves vão junto, pelo cascade) e a cópia local dela. */
export async function excluirConta(): Promise<void> {
  const s = sinc;
  await clienteNuvem().excluirConta();
  s?.apagarTudoLocal();
  pararSincronia();
  modo = 'indefinido';
  usuario = null;
  usarArmazem(armazemConvidado);
  avisarMudanca();
}

function pararSincronia() {
  sinc?.parar();
  sinc = null;
}

/**
 * Só nos testes: a conta de teste que já abre logada leva sozinha os saves antigos do aparelho (os
 * testes das fases anteriores semeiam o save no formato antigo). No jogo, quem decide é o jogador,
 * na oferta "Levar para a sua conta?" ao entrar.
 */
export function levarAntigosNosTestes(): void {
  if (!params().has('test') || modo !== 'conta' || usuario?.id !== 'teste1' || !sinc) return;
  const antigos = savesAntigos();
  if (!Object.keys(antigos).length) return;
  for (const slot of SLOTS) { const j = antigos[slot]; if (j) sinc.importarLocal(slot as IdSlotNuvem, j); }
  apagarSavesAntigos();
}

/* ------------------------------ eventos do navegador ------------------------------ */

let novoManual: ((slots: IdSlotNuvem[]) => void) | null = null;
/** A interface registra o que fazer quando chega um save manual mais novo de outro aparelho. */
export function aoChegarDaNuvem(fn: (slots: IdSlotNuvem[]) => void): void { novoManual = fn; }

let instalados = false;
function instalarEventos() {
  if (instalados) return;
  instalados = true;
  window.addEventListener('online', () => { void sinc?.enviarPendentes(); });
  window.setInterval(() => { if (sinc?.temPendentes()) void sinc.enviarPendentes(); }, 60_000);
  // Fechando ou escondendo a aba: envia o que estiver pendente (keepalive).
  window.addEventListener('pagehide', () => { void sinc?.enviarPendentes(true); });
  document.addEventListener('visibilitychange', () => {
    if (!sinc) return;
    if (document.visibilityState === 'hidden') { void sinc.enviarPendentes(true); return; }
    // Voltou à aba: confere se outro aparelho salvou (nunca troca o jogo em andamento).
    void sinc.conferirNuvem().then((novos) => { if (novos.length) novoManual?.(novos); }).catch(() => {});
  });
}
