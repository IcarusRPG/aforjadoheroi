import { animacoesReduzidas } from './estado';
import { turbo } from './turbo';
import { botao, h } from './ui';

/**
 * Fase 8: o aviso de reação (Fase 6G), separado da batalha para valer também fora dela (o "Defender!" do
 * Kusarikku na praça, momento 8). Uma caixa com botões que some sozinha depois de `ms` (barra de tempo);
 * `ms = null` espera a resposta (Punição Consagrada, Golpe Atordoante).
 *
 * Classes (as mesmas da Fase 6G, usadas nos testes): `.batalha-reacao`, `.batalha-reacao-usar[data-reacao]`,
 * `.batalha-reacao-nao` e `.batalha-reacao-tempo` (estilos em batalha.css).
 */
export function perguntarReacao<K extends string>(
  raiz: HTMLElement, texto: string, opcoes: { id: K; rotulo: string }[], ms: number | null = tempoReacao(),
): Promise<K | null> {
  return new Promise((ok) => {
    let timer = 0;
    const fechar = (r: K | null) => { clearTimeout(timer); caixa.remove(); ok(r); };
    const caixa = h('div', { class: 'batalha-reacao', role: 'alertdialog', 'aria-label': texto },
      h('p', { class: 'batalha-reacao-texto' }, texto),
      h('div', { class: 'batalha-reacao-botoes' }, ...opcoes.map((o) => {
        const b = botao(o.rotulo, () => fechar(o.id), { classe: 'btn-principal batalha-reacao-usar', som: 'ui-confirm' });
        b.dataset.reacao = o.id;
        return b;
      }), botao(ms ? 'Não' : 'Não usar', () => fechar(null), { classe: 'btn-discreto batalha-reacao-nao', som: 'ui-back' })));
    if (ms) {
      caixa.append(h('div', { class: 'batalha-reacao-tempo' }, h('span', { style: `animation-duration: ${ms}ms` })));
      timer = window.setTimeout(() => fechar(null), ms);
    }
    raiz.append(caixa);
    caixa.querySelector<HTMLButtonElement>('.batalha-reacao-usar')?.focus({ preventScroll: true });
  });
}

let tempoTeste: number | null = null;

/** Quanto a reação fica na tela: 3 s; 1,5 s no modo rápido (testes) ou com animações reduzidas. */
export const tempoReacao = (): number => tempoTeste ?? (turbo() || animacoesReduzidas() ? 1500 : 3000);

/** Só para testes e fotos: fixa o tempo da reação (null volta ao normal). */
export function definirTempoReacao(ms: number | null): void {
  tempoTeste = ms;
}
