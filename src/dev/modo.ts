import { forcarRoupa } from '../core/aparencia';
import { travarArmazem, type IdSlot, type SaveStore } from '../core/saves';
import { modoConta, usuarioAtual } from '../nuvem/conta';

/**
 * Fase 6E · MODO DEV: um modo só para as contas de desenvolvimento (VITE_DEV_EMAILS), para criar um
 * herói na hora e começar em qualquer ponto do jogo.
 *
 * Quem vê: logado, com conta verificada e o e-mail da sessão na lista. A checagem é no navegador: quem
 * mexer no código do jogo consegue abrir o modo, mas num jogo de um jogador isso não afeta ninguém (os
 * saves do modo ficam num slot local separado e nunca vão para a nuvem).
 *
 * Separado do jogo de verdade:
 * - os saves vão para um slot local "DEV" (`fdg.save.dev`) e nunca sobem para a nuvem nem tocam nos
 *   slots normais (manual 1, manual 2 e automático);
 * - as bênçãos de Alétris do modo ficam no herói de teste (não mexem nas opções nem na conta);
 * - um selo "MODO DEV" fica no canto da tela o tempo todo.
 */

export const CHAVE_SAVE_DEV = 'fdg.save.dev';

/** Os e-mails com o MODO DEV (a variável de build; nos testes, também `?devEmails=`). */
export function emailsDev(): string[] {
  const doBuild = import.meta.env.VITE_DEV_EMAILS ?? '';
  const q = new URLSearchParams(location.search);
  const doTeste = q.has('test') ? q.get('devEmails') ?? '' : '';
  return `${doBuild},${doTeste}`.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
}

/** A conta atual pode ver o MODO DEV? */
export function devPermitido(): boolean {
  if (modoConta() !== 'conta') return false;
  const u = usuarioAtual();
  if (!u?.verified || !u.email) return false;
  return emailsDev().includes(u.email.trim().toLowerCase());
}

let ativo = false;

export const modoDevAtivo = (): boolean => ativo;

/** O slot "DEV": tudo o que o jogo gravar (automático ou manual) vai para uma chave local só. */
export const armazemDev: SaveStore = {
  tipo: 'local',
  ler(slot: IdSlot) {
    if (slot !== 'auto') return null;
    try { return localStorage.getItem(CHAVE_SAVE_DEV); } catch { return null; }
  },
  gravar(_slot: IdSlot, json: string) {
    try { localStorage.setItem(CHAVE_SAVE_DEV, json); return true; } catch { return false; }
  },
  apagar() {
    try { localStorage.removeItem(CHAVE_SAVE_DEV); } catch { /* sem armazenamento */ }
  },
};

function selo(sim: boolean) {
  let el = document.querySelector<HTMLElement>('.selo-dev');
  if (!sim) { el?.remove(); return; }
  if (!el) {
    el = document.createElement('div');
    el.className = 'selo-dev';
    el.setAttribute('role', 'status');
    el.textContent = 'MODO DEV';
    document.body.append(el);
  }
}

/** Entra no MODO DEV: os saves passam para o slot DEV e o selo aparece. */
export function entrarModoDev(): boolean {
  if (!devPermitido()) return false;
  travarArmazem(armazemDev);
  ativo = true;
  document.documentElement.classList.add('modo-dev');
  selo(true);
  return true;
}

/** Sai do MODO DEV: volta o armazém de antes (o da conta) e tira o selo e o que foi forçado. */
export function sairModoDev(): void {
  if (!ativo) return;
  ativo = false;
  travarArmazem(null);
  forcarRoupa(null);
  editorLigado = false;
  pedidoForja = null;
  document.documentElement.classList.remove('modo-dev');
  selo(false);
}

/* ---------- pedidos para as telas ---------- */

/** "Mostrar grades e colisões": liga o ?editor=1 na hora (as telas leem ao entrar). */
let editorLigado = false;
export const editorDev = (): boolean => ativo && editorLigado;
export function ligarEditorDev(sim: boolean): void { editorLigado = sim; }

/** Começar a Forja numa etapa (o ponto "A transformação"); a tela do Salão consome uma vez. */
let pedidoForja: 'transformacao' | null = null;
export function pedirForja(etapa: 'transformacao' | null): void { pedidoForja = etapa; }
export function consumirPedidoForja(): 'transformacao' | null {
  const p = pedidoForja;
  pedidoForja = null;
  return ativo ? p : null;
}

/** "Pular a cena atual": a tela (ou o palco) que estiver na frente registra como pular. */
const pulos: (() => boolean)[] = [];
export function registrarPulo(fn: () => boolean): () => void {
  pulos.push(fn);
  return () => { const i = pulos.lastIndexOf(fn); if (i >= 0) pulos.splice(i, 1); };
}
/** Pula a cena: tenta do registro mais recente para o mais antigo. */
export function pularCena(): boolean {
  for (let i = pulos.length - 1; i >= 0; i--) if (pulos[i]()) return true;
  return false;
}
