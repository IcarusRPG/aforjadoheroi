import { atualizarConfig } from '../core/estado';
import { audio } from '../core/audio';
import { h } from '../core/ui';
import { DADO_ARCO_IRIS, criarDado, dadoEscolhido, listaDados } from '../narrativa/dado';
import { textos } from '../core/textos';

/**
 * Escolha do dado (Fase 5): os dados lado a lado (src/data/dados.json); tocar escolhe e gira a prévia.
 * Fica em fdg.opcoes.dado (vale para todas as aventuras). Usado na revisão da criação e em Opções.
 */
export function escolhaDoDado(aoMudar?: (id: string) => void): HTMLElement {
  const grupo = h('div', { class: 'escolha-dado', role: 'radiogroup', 'aria-label': 'Seu dado' });
  const opcoes = listaDados().map((d) => {
    // Prévia: o dado parado na face 20, sem "CRÍTICO!" por cima (ele continua nas rolagens de verdade).
    const dado = criarDado({ dado: d, tamanho: 84, previa: true });
    dado.mostrar(20);
    const b = h('button', { type: 'button', class: 'escolha-dado-opcao', role: 'radio', 'data-dado': d.id, 'aria-label': d.nome },
      dado.el, h('span', { class: 'escolha-dado-nome' }, d.nome),
      // Fase 6D: o selo do Dado arco-íris.
      d.id === DADO_ARCO_IRIS.id ? h('span', { class: 'escolha-dado-selo' }, textos.bencaos.seloDado) : null) as HTMLButtonElement;
    b.addEventListener('click', () => {
      atualizarConfig({ dado: d.id });
      audio.sfx('ui-click');
      marcar();
      // Gira uma vez e para no 20, ainda sem o texto de crítico.
      void dado.rolar(20);
      aoMudar?.(d.id);
    });
    return b;
  });
  const marcar = () => {
    const atual = dadoEscolhido().id;
    for (const b of opcoes) b.setAttribute('aria-checked', String(b.dataset.dado === atual));
  };
  grupo.append(...opcoes);
  marcar();
  return grupo;
}
