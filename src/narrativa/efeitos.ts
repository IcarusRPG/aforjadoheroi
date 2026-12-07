import { animacoesReduzidas } from '../core/estado';
import { h } from '../core/ui';
import type { EfeitoCena } from './capitulo';

/**
 * Efeitos desenhados por código por cima das imagens de cena (Fase 8 e 8B): brasas subindo (a praça em
 * chamas, a abertura do Ato II) e a garoa fina (o cemitério, numa próxima fase). A chuva forte da praça é
 * o `visual: "chuva"` do palco (src/styles/fase8.css).
 */

/** Brasas subindo (partículas em CSS); com animações reduzidas, poucas e lentas. */
export function brasas(n = animacoesReduzidas() ? 6 : 26): HTMLElement {
  const camada = h('div', { class: 'a2-brasas', 'aria-hidden': 'true' });
  for (let i = 0; i < n; i++) {
    const b = h('span', { class: 'a2-brasa' });
    b.style.left = `${Math.random() * 100}%`;
    b.style.animationDelay = `${-Math.random() * 6}s`;
    b.style.animationDuration = `${4 + Math.random() * 4}s`;
    b.style.setProperty('--deriva', `${(Math.random() - 0.5) * 80}px`);
    b.style.setProperty('--tam', `${2 + Math.random() * 4}px`);
    camada.append(b);
  }
  return camada;
}

/** A camada do efeito de uma cena (null: nenhum). */
export function camadaEfeito(efeito: EfeitoCena | null | undefined): HTMLElement | null {
  if (efeito === 'brasas') return brasas(animacoesReduzidas() ? 6 : 18);
  if (efeito === 'garoa') return h('div', { class: 'cena-garoa', 'aria-hidden': 'true' });
  return null;
}
