import { src } from '../core/assets';
import { audio } from '../core/audio';
import { classePorId } from '../core/classes';
import { ATRIBUTOS, animacoesReduzidas, atributosDe, getEstado, temFlag, type Atributo, type Personagem } from '../core/estado';
import { sinal } from '../core/regras';
import { fmt, textos } from '../core/textos';
import { turbo } from '../core/turbo';
import { botao, h } from '../core/ui';
import { rotuloRecompensa, type IdBencao, type Recompensa } from './bonus';

/**
 * Fase 6D: a cena da bênção. O jogo pausa; a tela pisca com as cores do arco-íris (0,6 s; com
 * animações reduzidas, só um fade); Alétris aparece grande no centro, com um brilho que muda de cor; a
 * frase em dourado; e o cartão com a recompensa. Se for um atributo, a escolha fica no cartão: não dá
 * para fechar sem escolher (nem Esc, nem toque fora).
 *
 * Resolve com o atributo escolhido (ou null quando a recompensa não é de atributo).
 */

export const IMAGEM_ALETRIS = 'img/panteao/aletris.webp';
const T = () => textos.bencaos;

export interface OpcoesCena {
  id: IdBencao;
  frase: string;
  recompensa: Recompensa;
  /** null = sem herói em memória (tela de título num aparelho novo): o presente fica para o próximo. */
  personagem: Personagem | null;
}

/** O que muda na ficha com +1 no atributo (a ficha recalcula sozinha: tudo vem de atributosDe). */
function efeitoDoAtributo(p: Personagem, a: Atributo): string {
  const classe = classePorId(p.classe);
  const linhas: string[] = [];
  if (a === 'CON') linhas.push(T().efeitos.CON);
  else if (a === 'DES') linhas.push(T().efeitos.DES);
  else linhas.push((T().efeitos as Record<Atributo, string>)[a]);
  if (classe?.pm?.atributo === a && temFlag('forjado')) linhas.push(T().efeitoPm);
  return linhas.join(' · ');
}

export function abrirCenaBencao(o: OpcoesCena): Promise<Atributo | null> {
  return new Promise((resolver) => {
    const reduzidas = animacoesReduzidas();
    const genero = o.personagem?.genero ?? getEstado().personagem?.genero ?? 'm';
    const ehAtributo = o.recompensa.tipo === 'atributo';
    let escolhido: Atributo | null = null;

    const receber = botao(T().receber, () => fechar(), { classe: 'btn-principal bencao-receber', desabilitado: ehAtributo && !!o.personagem, som: null });
    const premio = h('p', { class: 'bencao-premio' }, fmt(rotuloRecompensa(o.recompensa), genero));
    const cartao = h('section', { class: 'bencao-cartao', 'aria-live': 'polite' },
      h('p', { class: 'bencao-rotulo' }, T().voceGanhou), premio);

    if (ehAtributo && o.personagem) {
      const p = o.personagem;
      const atual = atributosDe(p);
      const efeito = h('p', { class: 'bencao-efeito' }, ' ');
      const grade = h('div', { class: 'bencao-atributos', role: 'radiogroup', 'aria-label': T().escolhaAtributo });
      for (const a of ATRIBUTOS) {
        const b = h('button', { type: 'button', class: 'bencao-atributo', role: 'radio', 'aria-checked': 'false', 'data-atributo': a },
          h('span', { class: 'bencao-sigla' }, a),
          h('span', { class: 'bencao-valores' }, `${sinal(atual[a])} → ${sinal(atual[a] + 1)}`)) as HTMLButtonElement;
        b.addEventListener('click', () => {
          escolhido = a;
          audio.sfx('ui-click');
          for (const x of grade.children) x.setAttribute('aria-checked', String((x as HTMLElement).dataset.atributo === a));
          premio.textContent = `+1 ${a}`;
          efeito.textContent = efeitoDoAtributo(p, a);
          receber.disabled = false;
        });
        grade.append(b);
      }
      cartao.append(h('p', { class: 'bencao-instrucao' }, T().escolhaAtributo), grade, efeito);
    } else if (!o.personagem) {
      cartao.append(h('p', { class: 'bencao-instrucao' }, T().proximoHeroi));
    }
    cartao.append(receber);

    const aura = h('div', { class: 'bencao-aura', 'aria-hidden': 'true' });
    const imagem = h('img', { class: 'bencao-aletris', src: src(IMAGEM_ALETRIS), alt: 'Alétris', draggable: 'false' });
    const fundo = h('div', { class: `bencao-fundo${reduzidas ? ' reduzida' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': T().rotulo, 'data-bencao': o.id },
      reduzidas ? null : h('div', { class: 'bencao-arco', 'aria-hidden': 'true' }),
      h('div', { class: 'bencao-conteudo' },
        h('div', { class: 'bencao-figura' }, aura, imagem),
        h('div', { class: 'bencao-lado' },
          h('p', { class: 'bencao-frase' }, o.frase),
          cartao)));

    // Não fecha por Esc nem por toque fora; as teclas não chegam ao jogo por baixo (o Enter e o Espaço
    // ainda ativam o botão em foco na cena: é a ação padrão do navegador, que continua).
    const tecla = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.key === 'Escape') e.preventDefault();
    };
    window.addEventListener('keydown', tecla, true);

    function fechar() {
      if (ehAtributo && o.personagem && !escolhido) return;
      audio.sfx('ui-confirm');
      window.removeEventListener('keydown', tecla, true);
      fundo.classList.add('saindo');
      window.setTimeout(() => fundo.remove(), turbo() ? 20 : 350);
      resolver(escolhido);
    }

    document.body.append(fundo);
    audio.acordeBencao();
    requestAnimationFrame(() => {
      fundo.classList.add('visivel');
      window.setTimeout(() => {
        const alvo = fundo.querySelector<HTMLButtonElement>('.bencao-atributo') ?? receber;
        alvo.focus({ preventScroll: true });
      }, turbo() ? 0 : 650);
    });
  });
}
