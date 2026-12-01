import { qtdItem, darItem } from '../core/progresso';
import { textos } from '../core/textos';
import { avisar } from '../core/toasts';
import { h } from '../core/ui';
import { modoTeste } from '../core/ganchos';

/**
 * Fase 6D: a Pena de Arco-íris. Item consumível de uma carga: depois de qualquer rolagem do herói
 * (teste, ataque ou dano), aparece um botão pequeno "Usar a Pena" por 3 s. Ao usar, a rolagem é feita
 * de novo e o resultado novo vale, mesmo se for pior. Depois, a pena some do inventário.
 */

export const ITEM_PENA = 'pena-arco-iris';
export const temPena = (): boolean => qtdItem(ITEM_PENA) > 0;
/** Tempo do botão na tela (os testes podem pedir mais, com ?pena=ms). */
const TEMPO = (): number => {
  const pedido = Number(new URLSearchParams(location.search).get('pena'));
  return modoTeste() && pedido > 0 ? pedido : 3000;
};

/** A pena desenhada por código: um SVG com gradiente de arco-íris (a cor gira pelo CSS). */
export function iconePena(classe = ''): HTMLElement {
  const el = h('span', { class: `icone-pena ${classe}`.trim(), 'aria-hidden': 'true' });
  const id = `pena-grad-${Math.random().toString(36).slice(2, 8)}`;
  el.innerHTML = `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="${id}" x1="0" y1="1" x2="1" y2="0">
      <stop offset="0" stop-color="#ff4d6d"/><stop offset="0.2" stop-color="#ff9f40"/><stop offset="0.4" stop-color="#ffe066"/>
      <stop offset="0.6" stop-color="#5ee07a"/><stop offset="0.8" stop-color="#4cc3ff"/><stop offset="1" stop-color="#b06cff"/>
    </linearGradient></defs>
    <path d="M40 6C26 8 13 20 10 36l-2 6 4-3c4-1 9-2 13-6 7-6 13-15 15-27z" fill="url(#${id})" stroke="#2a1838" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M38 9C29 17 20 27 9 42" fill="none" stroke="#fff6e0" stroke-width="1.4" stroke-linecap="round" opacity="0.9"/>
    <path d="M27 20l-6-1M24 25l-7-1M30 15l-5-1M21 30l-6 0" stroke="#2a1838" stroke-width="1" opacity="0.45" stroke-linecap="round"/>
  </svg>`;
  return el;
}

/**
 * Oferece a pena por 3 s depois de uma rolagem. Resolve true se o jogador usou (a pena já saiu do
 * inventário: quem chamou refaz a rolagem). Sem pena, resolve false na hora.
 */
export function ofertaPena(raiz: HTMLElement): Promise<boolean> {
  if (!temPena()) return Promise.resolve(false);
  const tempo = TEMPO();
  return new Promise((resolver) => {
    const b = h('button', { type: 'button', class: 'pena-oferta' }, iconePena(), textos.bencaos.pena.usar, h('span', { class: 'pena-oferta-barra', 'aria-hidden': 'true' })) as HTMLButtonElement;
    b.style.setProperty('--tempo', `${tempo}ms`);
    let feito = false;
    const terminar = (usou: boolean) => {
      if (feito) return;
      feito = true;
      window.clearTimeout(timer);
      b.remove();
      if (usou) {
        darItem(ITEM_PENA, -1);
        avisar(textos.bencaos.pena.usou, 'toast-mais');
      }
      resolver(usou);
    };
    // O toque na pena não vale como toque na tela de baixo (pular o dado, seguir).
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => { e.stopPropagation(); terminar(true); });
    const timer = window.setTimeout(() => terminar(false), tempo);
    raiz.append(b);
  });
}
