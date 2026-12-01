import { animacoesReduzidas } from './estado';
import { h } from './ui';

/**
 * Fase 6C: os números de dano, cura, PM e efeitos, iguais em todo o jogo (batalha, corredores, mapa).
 *
 * - Ficam numa camada própria (`.camada-numeros`), acima dos sprites e efeitos e abaixo das caixas de
 *   diálogo e dos menus.
 * - Surgem um pouco acima da cabeça (10% da altura do sprite acima do topo), com um "pop" (0,8× → 1,1× →
 *   1,0× em 120 ms), sobem 40 px em 0,9 s e somem nos últimos 0,3 s. O crítico treme de leve (150 ms).
 * - Vários números no mesmo alvo em sequência: o seguinte começa 18 px mais alto e 120 ms depois.
 * - Animações reduzidas: o número fica parado 1 s acima da cabeça.
 */

export type TipoNumero = 'dano' | 'critico' | 'cura' | 'errou' | 'pm' | 'pm-cura' | 'efeito';

/** Onde fica o alvo, em px relativos à camada: centro (x), topo da cabeça e altura do sprite. */
export interface AlvoNumero { x: number; topo: number; altura: number; chave: string }

const POP_MS = 120;
const SOBE_MS = 900;
const SOME_MS = 300;
const SUBIDA = 40;
const DEGRAU = 18;
const ATRASO = 120;
const PARADO_MS = 1000;

/** Para empilhar: quantos números o alvo recebeu "agora há pouco", e o último deles. */
const recentes = new Map<string, { ate: number; n: number; ultimo: HTMLElement }>();

/** A camada dos números dentro de um contêiner (cria na primeira vez). */
export function camadaNumeros(dentro: HTMLElement): HTMLElement {
  let c = dentro.querySelector<HTMLElement>(':scope > .camada-numeros');
  if (!c) {
    c = h('div', { class: 'camada-numeros', 'aria-hidden': 'true' });
    dentro.append(c);
  }
  return c;
}

/** O alvo a partir do retângulo de um elemento (sprite da batalha), relativo à camada. */
export function alvoDoElemento(camada: HTMLElement, el: Element | { left: number; top: number; width: number; height: number }, chave: string): AlvoNumero {
  const r = 'getBoundingClientRect' in el ? el.getBoundingClientRect() : el;
  const c = camada.getBoundingClientRect();
  return { x: r.left - c.left + r.width / 2, topo: r.top - c.top, altura: r.height, chave };
}

/** Mostra um número sobre o alvo. Devolve o elemento (some sozinho). */
export function mostrarNumero(camada: HTMLElement, alvo: AlvoNumero, texto: string, tipo: TipoNumero): HTMLElement {
  const agora = performance.now();
  const r = recentes.get(alvo.chave);
  const empilha = !!r && agora < r.ate && r.ultimo.isConnected;
  const n = empilha ? r!.n + 1 : 0;

  const reduzidas = animacoesReduzidas();
  const atraso = reduzidas ? 0 : n * ATRASO;
  // Acima da cabeça; empilhado, começa 18 px acima de onde o anterior está agora (ele sobe enquanto o
  // novo espera os 120 ms, então a conta parte da posição atual dele, não da inicial).
  let y = alvo.topo - alvo.altura * 0.1;
  if (empilha) {
    const topoAnterior = r!.ultimo.getBoundingClientRect().top - camada.getBoundingClientRect().top;
    y = Math.min(y - n * DEGRAU, topoAnterior - DEGRAU);
  }
  const valor = h('span', { class: 'numero-valor' }, texto);
  const el = h('div', { class: `numero-flutuante ${tipo}`, 'data-tipo': tipo, 'data-alvo': alvo.chave },
    tipo === 'critico' ? h('span', { class: 'numero-rotulo' }, 'CRÍTICO') : null, valor);
  el.style.left = `${Math.round(alvo.x)}px`;
  el.style.top = `${Math.round(y)}px`;
  // Para os testes: o topo da cabeça do alvo (px da camada).
  el.dataset.cabeca = String(Math.round(alvo.topo));
  camada.append(el);
  recentes.set(alvo.chave, { ate: agora + 600, n, ultimo: el });

  if (reduzidas) {
    el.classList.add('parado');
    window.setTimeout(() => el.remove(), PARADO_MS);
    return el;
  }
  const total = POP_MS + SOBE_MS;
  el.style.opacity = '0';
  const base = 'translate(-50%, -100%)';
  const anim = el.animate([
    { opacity: 1, transform: `${base} translateY(0) scale(0.8)` },
    { opacity: 1, transform: `${base} translateY(0) scale(1.1)`, offset: (POP_MS / 2) / total },
    { opacity: 1, transform: `${base} translateY(0) scale(1)`, offset: POP_MS / total, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
    { opacity: 1, transform: `${base} translateY(${-SUBIDA * 0.8}px) scale(1)`, offset: (total - SOME_MS) / total },
    { opacity: 0, transform: `${base} translateY(${-SUBIDA}px) scale(1)` },
  ], { duration: total, delay: atraso, fill: 'forwards' });
  if (tipo === 'critico') {
    valor.animate([
      { transform: 'translateX(0)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' },
      { transform: 'translateX(-2px)' }, { transform: 'translateX(0)' },
    ], { duration: 150, delay: atraso });
  }
  anim.onfinish = () => el.remove();
  // Garantia: se a aba ficar escondida e a animação não terminar, o número sai do mesmo jeito.
  window.setTimeout(() => el.remove(), atraso + total + 1500);
  return el;
}

/** Fase 6C: avisa a tela atual que os PV do herói mudaram fora da batalha (o mapa mostra o número). */
export function avisarPv(delta: number): void {
  if (delta && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('fdg:pv', { detail: delta }));
}

/** Texto do número: −7, +5, −2 PM… (o "−" é o sinal de menos de verdade). */
export function textoDoNumero(tipo: TipoNumero, valor = 0): string {
  if (tipo === 'cura') return `+${valor}`;
  if (tipo === 'pm') return `−${valor} PM`;
  if (tipo === 'pm-cura') return `+${valor} PM`;
  return `−${valor}`;
}
