import MAPA_JSON from '../data/mapas/salao-forja.json';
import { src, type NomeSfx } from '../core/assets';
import { audio } from '../core/audio';
import { animacoesReduzidas } from '../core/estado';
import { modoTeste } from '../core/ganchos';
import { textos } from '../core/textos';
import { turbo } from '../core/turbo';
import { botao, esperar, h } from '../core/ui';
import { dadosDeus } from '../narrativa/capitulo';

/**
 * Fase 8A: as sete vozes do Salão da Forja, um deus por vez (Sólem, Justar, Ardor, Expiria, Eternus,
 * Mentis, Irae). Para cada um: a estátua acende (quem chama cuida do mapa), a imagem do panteão entra do
 * lado da estátua, o nome e o domínio embaixo, e a frase do sonho digitada com as letras tremendo. Avança
 * sozinha 2,5 s depois da frase, ou com toque, clique ou Espaço. O PULAR vai direto para o fim.
 * Também roda sem o mapa (Compêndio → Memórias → "As sete vozes").
 */

export const ORDEM_VOZES = ['solem', 'justar', 'ardor', 'expiria', 'eternus', 'mentis', 'irae'] as const;
export type Lado = 'esquerda' | 'direita' | 'centro';
export interface VozDaSequencia { id: string; cor: string; lado: Lado }

const VOZES_SONHO = textos.sonho.vozes as Record<string, { titulo: string; mensagem: string }>;
const ESTATUAS = (MAPA_JSON as unknown as { estatuas: { id: string; cor: string; foco: { x: number } }[]; largura: number }).estatuas;
const MEIO = (MAPA_JSON as unknown as { largura: number }).largura / 2;

/** As vozes na ordem da sequência, com a cor e o lado da estátua no Salão (Sólem, no alto: centro). */
export function vozesDoSalao(): VozDaSequencia[] {
  return ORDEM_VOZES.map((id) => {
    const e = ESTATUAS.find((x) => x.id === id)!;
    const dx = e.foco.x - MEIO;
    return { id, cor: e.cor, lado: Math.abs(dx) < 80 ? 'centro' : dx < 0 ? 'esquerda' : 'direita' };
  });
}

/** O acorde baixo de cada deus (provisório: scripts/generate-sfx.mjs). */
export const SFX_VOZES = ORDEM_VOZES.map((id) => `voz-${id}` as NomeSfx);

export interface OpcoesSeteVozes {
  raiz: HTMLElement;
  vozes?: VozDaSequencia[];
  /** A estátua de um deus acende (null: apaga). */
  aoAcender?: (id: string | null) => void;
  /** Depois do sétimo (ou do PULAR): as sete acendem juntas. */
  aoTodas?: () => void;
  /** Sem o mapa (Compêndio): a própria camada escurece o fundo. */
  sozinha?: boolean;
  cancelada?: () => boolean;
}

export interface VozVista { deus: string; nome: string; dominio: string; frase: string; imagem: string; lado: Lado }
export interface EstadoSeteVozes {
  ativa: boolean;
  indice: number;
  deus: string | null;
  frase: string;
  completa: boolean;
  lado: Lado | null;
  /** Quantos deuses estão na tela agora (sempre 0 ou 1). */
  naTela: number;
  vistos: VozVista[];
  juntas: boolean;
  pulou: boolean;
  fim: boolean;
}

let estado: EstadoSeteVozes | null = null;
/** Para os testes (ganchos): a sequência em andamento ou a última. */
export function estadoSeteVozes(): EstadoSeteVozes | null {
  return estado ? { ...estado, vistos: [...estado.vistos], naTela: document.querySelectorAll('.voz-deus:not(.saindo)').length } : null;
}

export async function tocarSeteVozes(o: OpcoesSeteVozes): Promise<'fim' | 'pulou'> {
  const vozes = o.vozes ?? vozesDoSalao();
  const rapido = modoTeste() && turbo();
  const reduz = animacoesReduzidas();
  const T = rapido
    ? { letra: 4, espera: 700, entra: 120, fade: 120, juntas: 500 }
    : { letra: 1000 / 35, espera: 2500, entra: 700, fade: 500, juntas: 1800 };
  // Testes: `window.__fdgVozesEspera` troca a espera antes de avançar sozinha (para fotografar cada deus).
  const esperaTeste = (window as { __fdgVozesEspera?: number }).__fdgVozesEspera;
  if (modoTeste() && typeof esperaTeste === 'number') T.espera = esperaTeste;
  const st: EstadoSeteVozes = estado = { ativa: true, indice: -1, deus: null, frase: '', completa: false, lado: null, naTela: 0, vistos: [], juntas: false, pulou: false, fim: false };
  // As imagens já pedidas antes, para nenhuma entrar vazia.
  for (const v of vozes) { const im = new Image(); im.src = src(`img/panteao/${dadosDeus(v.id)?.imagem ?? v.id}.webp`); }

  let acordar: (() => void) | null = null;
  let completar = false;
  let digitando = false;
  const parar = () => st.pulou || !!o.cancelada?.();
  /** Espera `ms`, ou até um toque (ou o PULAR). */
  const aguardar = (ms: number) => new Promise<void>((ok) => {
    if (parar()) return ok();
    const fim = () => { window.clearTimeout(t); acordar = null; ok(); };
    const t = window.setTimeout(fim, ms);
    acordar = fim;
  });
  const tocar = () => {
    if (digitando) completar = true;
    else acordar?.();
  };

  const pular = botao('PULAR', () => { st.pulou = true; acordar?.(); }, { classe: 'voz-pular', som: 'ui-back' });
  pular.setAttribute('aria-label', 'Pular as sete vozes');
  pular.addEventListener('pointerdown', (e) => e.stopPropagation());
  pular.addEventListener('click', (e) => e.stopPropagation());
  const palco = h('div', { class: 'voz-palco' });
  const camada = h('div', { class: `voz-camada${o.sozinha ? ' sozinha' : ''}${reduz ? ' reduzidas' : ''}`, role: 'dialog', 'aria-label': 'As sete vozes', style: `--fade: ${T.fade}ms; --entra: ${T.entra}ms` }, palco, pular);
  camada.addEventListener('click', tocar);
  const tecla = (e: KeyboardEvent) => {
    if (e.key === ' ' || e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); tocar(); }
    else if (e.key === 'Escape' && o.sozinha) { e.preventDefault(); e.stopPropagation(); st.pulou = true; acordar?.(); }
  };
  window.addEventListener('keydown', tecla, true);
  o.raiz.append(camada);
  requestAnimationFrame(() => camada.classList.add('visivel'));
  await esperar(o.sozinha ? T.fade : 0);

  for (const [i, v] of vozes.entries()) {
    if (parar()) break;
    const d = dadosDeus(v.id);
    const nome = d?.nome ?? v.id;
    const dominio = d?.dominio ?? '';
    const imagem = `img/panteao/${d?.imagem ?? v.id}.webp`;
    const frase = VOZES_SONHO[v.id]?.mensagem ?? '';
    Object.assign(st, { indice: i, deus: v.id, frase: '', completa: false, lado: v.lado });
    o.aoAcender?.(v.id);
    audio.sfx(`voz-${v.id}` as NomeSfx, { ganho: 0.8 });
    const texto = h('span', { class: 'voz-frase-texto' });
    const card = h('div', { class: `voz-deus lado-${v.lado}`, 'data-deus': v.id, style: `--cor: ${v.cor}` },
      h('div', { class: 'voz-figura' }, h('img', { class: 'voz-img', src: src(imagem), alt: nome, draggable: 'false', 'data-imagem': imagem })),
      h('div', { class: 'voz-legenda' }, h('p', { class: 'voz-nome' }, nome), h('p', { class: 'voz-dominio' }, dominio)),
      h('p', { class: 'voz-frase', 'aria-live': 'polite' }, texto));
    palco.replaceChildren(card);
    st.vistos.push({ deus: v.id, nome, dominio, frase, imagem, lado: v.lado });
    requestAnimationFrame(() => card.classList.add('visivel'));
    await esperar(T.entra);
    // A frase, letra por letra (~35 por segundo); um toque completa.
    digitando = true;
    completar = false;
    for (let k = 1; k <= frase.length && !parar() && !completar; k++) {
      texto.textContent = frase.slice(0, k);
      st.frase = texto.textContent;
      await esperar(T.letra);
    }
    digitando = false;
    texto.textContent = frase;
    st.frase = frase;
    st.completa = true;
    await aguardar(T.espera);
    card.classList.add('saindo');
    o.aoAcender?.(null);
    if (!parar()) await esperar(T.fade);
    card.remove();
  }

  // Depois do sétimo (ou do PULAR): as sete acendem juntas, os feixes no pedestal.
  if (!o.cancelada?.()) {
    st.deus = null;
    st.juntas = true;
    o.aoTodas?.();
    if (o.sozinha) {
      palco.replaceChildren(h('div', { class: 'voz-juntas visivel' }, ...vozes.map((v) =>
        h('img', { class: 'voz-junta-img', src: src(`img/panteao/${dadosDeus(v.id)?.imagem ?? v.id}.webp`), alt: dadosDeus(v.id)?.nome ?? v.id, style: `--cor: ${v.cor}`, draggable: 'false' }))));
    }
    pular.hidden = true;
    await esperar(T.juntas);
  }
  window.removeEventListener('keydown', tecla, true);
  camada.classList.remove('visivel');
  await esperar(T.fade);
  camada.remove();
  st.ativa = false;
  st.fim = true;
  return st.pulou ? 'pulou' : 'fim';
}
