import { verificarCaderno } from '../core/caderno';
import { etapaDoCapitulo, garantirEtapa } from '../core/etapas';
import { SFX_ATO1_PARTE1, SFX_ATO2, SFX_CAPITULO, SFX_FASE4 } from '../core/assets';
import { pvMaxAtual } from '../core/progresso';
import { cartaoAto } from '../narrativa/cartoes';
import { audio } from '../core/audio';
import { atualizarCampanha, getEstado, marcarFlag } from '../core/estado';
import { terminarParte } from './fimCapitulo';
import { estadoProgresso, registrarGanchos } from '../core/ganchos';
import { pvAntesDaForjaDe } from '../core/pericias';
import { irPara, type Tela } from '../core/telas';
import { botaoMenu, esperar, h } from '../core/ui';
import { type Capitulo, PARTES, cenaPorId, interpolar, nomeAto, parteAtual } from '../narrativa/capitulo';
import COMPENDIO from '../data/compendio.json';
import TUTORIAL from '../data/tutorial.json';
import TEXTOS from '../data/textos.json';
import NPCS from '../data/npcs.json';
import { INIMIGOS } from '../batalha/inimigos';
import { inimigoReal } from '../core/par';
import { aplicarEfeitos, criarPalco, mundoOculto, tocarMusicaDaCena } from '../narrativa/palco';
import { abrirMenuPausa } from './pausa';
// Fase 8: as ações de tela do Ato II (abertura, imagens, cura, reação, canção) se registram no palco.
import { acaoAtual } from '../ato2/acoes';

/**
 * Tela de capítulo: cartão de título e o palco de cena (fundo ilustrado, falas, escolhas, testes) em
 * tela cheia. As conversas da exploração usam o mesmo palco por cima do mapa (tela de mapa).
 */

export { aplicarEfeitos, tocarMusicaDaCena };


export interface ParamsCapitulo {
  /** Vai direto para esta cena (volta de batalha, saída de um mapa…). */
  cena?: string;
}

/**
 * Fase 6G (testes): todos os textos do jogo como o jogador os veria agora (cenas, Compêndio, tutorial,
 * textos de tela, nomes e o inimigo do treino), já com o nome e as flexões do herói e do par.
 */
function textosDoJogo(): string[] {
  const r: string[] = [];
  const andar = (v: unknown): void => {
    if (typeof v === 'string') r.push(interpolar(v));
    else if (Array.isArray(v)) v.forEach(andar);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== '_sobre' && k !== '_comentario') andar(x);
  };
  andar([PARTES, COMPENDIO, TUTORIAL, TEXTOS, NPCS, INIMIGOS[inimigoReal('par')]]);
  return r;
}

export function telaCapitulo(params?: unknown): Tela {
  const prm = (params ?? {}) as ParamsCapitulo;
  const estado = getEstado();
  const p = estado.personagem;
  const cap: Capitulo = parteAtual(estado.campanha);

  let saiu = false;
  let fecharPausa: (() => void) | null = null;

  const palco = criarPalco({
    aoBatalha: (d) => {
      marcarFlag('lutou');
      atualizarCampanha({ cenaAntesDaBatalha: d.cenaOrigem });
      // Fase 8: no Ato II, a derrota volta ao começo da batalha (checkpoint), pelo game over.
      void irPara('batalha', { batalha: d.batalha, vitoria: d.vitoria, derrota: d.derrota, retorno: 'capitulo', checkpoint: getEstado().campanha.ato >= 2 });
    },
    // Fim de uma parte (Fülmun): a próxima, com o cartão de local; fim da última: "Fim do Capítulo".
    aoFim: terminarParte,
    aoMapa: (m) => void irPara('mapa', { mapa: m.mapa, x: m.x, y: m.y }),
    aoEntrarCena: (c, modo) => atualizarCampanha({ cena: c.id, modo, local: { tela: 'capitulo' } }),
  });
  // Começo do capítulo: o cartão "Capítulo 01 — Amanhecer Tardio". Começo de uma parte seguinte: o cartão
  // de local, menor ("Templo de Sólem · Mais tarde, naquela manhã").
  const cartao = cap.cartaoLocal
    ? h('div', { class: 'cena-cartao-titulo cartao-local', hidden: true },
        h('h1', { class: 'cartao-local-titulo' }, cap.cartaoLocal.titulo),
        cap.cartaoLocal.subtitulo ? h('p', { class: 'cartao-local-subtitulo' }, cap.cartaoLocal.subtitulo) : null)
    : h('div', { class: 'cena-cartao-titulo', hidden: true },
        h('p', { class: 'cartao-capitulo' }, nomeAto(cap.numero)),
        h('h1', { class: 'cartao-titulo' }, cap.titulo));
  const btnPausa = botaoMenu('cena-btn-pausa');
  const el = h('div', { class: 'tela-capitulo' }, palco.el, btnPausa, cartao);

  const abrirPausa = () => {
    if (fecharPausa) return;
    fecharPausa = abrirMenuPausa({ aoFechar: () => { fecharPausa = null; } });
  };
  btnPausa.addEventListener('click', (e) => { e.stopPropagation(); abrirPausa(); });
  const teclado = (e: KeyboardEvent) => {
    if (fecharPausa || document.querySelector('.modal-fundo, .rolagem-fundo, .compendio-fundo, .bencao-fundo')) return;
    if (e.key === 'Escape') { e.preventDefault(); return abrirPausa(); }
    // Espaço e Enter: o próprio palco (avança, completa e escolhe; ver narrativa/palco.ts).
  };
  window.addEventListener('keydown', teclado);

  async function cartaoDeTitulo() {
    cartao.hidden = false;
    requestAnimationFrame(() => cartao.classList.add('visivel'));
    await esperar(cap.cartaoLocal ? 2000 : 3000);
    cartao.classList.remove('visivel');
    await esperar(700);
    cartao.hidden = true;
  }

  registrarGanchos({
    goto: (id: string) => void palco.entrar(id, 'falas'),
    avancar: () => palco.tocar(),
    textosDoJogo,
    state: () => ({
      ...estadoProgresso(),
      tela: 'capitulo',
      cena: palco.cenaAtual()?.id ?? null,
      modo: getEstado().campanha.modo,
      pvMax: p ? pvAntesDaForjaDe(p) : null,
      bonusProximoTeste: getEstado().campanha.bonusProximoTeste,
      caminho: getEstado().campanha.caminho,
      digitando: palco.digitando(),
      escolhas: palco.escolhasVisiveis(),
      fundo: palco.fundo(),
      bustoHeroi: palco.bustoHeroi(),
      nomeFala: document.querySelector('.tela-capitulo .cena-nome')?.textContent ?? null,
      acao: acaoAtual(),
      figurantes: [...document.querySelectorAll<HTMLElement>('.tela-capitulo .figurante')].map((f) => f.dataset.figurante),
      // Fase 8B: os figurantes que estão de fato na tela (sobre uma ilustração, nenhum) e o mundo escondido.
      figurantesVisiveis: [...document.querySelectorAll<HTMLElement>('.tela-capitulo .figurante')]
        .filter((f) => getComputedStyle(f).visibility === 'visible' && f.getBoundingClientRect().width > 0).map((f) => f.dataset.figurante),
      mundoOculto: mundoOculto(),
      ilustracao: palco.ilustracao(),
      efeito: palco.efeito(),
      ilustracoesFaltando: palco.ilustracoesFaltando(),
      momento: getEstado().campanha.momento ?? null,
      parte: getEstado().campanha.parte,
      ato: getEstado().campanha.ato,
    }),
  });

  return {
    el,
    aoEntrar() {
      const ato = getEstado().campanha.ato;
      const sons = audio.carregarEfeitos(ato >= 2 ? [...SFX_CAPITULO, ...SFX_ATO2] : ato >= 1 ? [...SFX_CAPITULO, ...SFX_ATO1_PARTE1] : [...SFX_CAPITULO, ...SFX_FASE4]);
      void (async () => {
        // Cenas, bustos, mapas e batalhas do capítulo em memória antes da primeira cena (no Ato I, também
        // os sons da Parte 1, antes do cartão do ato).
        await garantirEtapa(etapaDoCapitulo(), el);
        if (ato >= 1) await sons;
        if (saiu) return;
        // Caderno de estudos: saves antigos e jogo novo começam coerentes (sem aviso do que já existe).
        verificarCaderno();
        const c = getEstado().campanha;
        if (prm.cena) return palco.entrar(prm.cena, 'falas');
        if ((!c.cena || c.cena === 'inicio') && c.ato >= 1) {
          // Ato I: o cartão do ato (só na primeira parte) e a primeira cena. Sem cartão de "Parte N" (Fase 6B).
          audio.pararMusica(1200);
          if (p && c.pvAtual === null) atualizarCampanha({ pvAtual: c.ato >= 2 ? pvMaxAtual() : pvAntesDaForjaDe(p) });
          const parte = typeof c.parte === 'number' ? c.parte : 1;
          if (parte === 1) await cartaoAto(c.ato);
          if (saiu) return;
          // Fase 8: cada parte (momento) do Ato II começa na própria cena.
          return palco.entrar(cap.iniciosPartes?.[parte] ?? cap.inicio, 'falas');
        }
        if (!c.cena || c.cena === 'inicio') {
          if (p && c.pvAtual === null) atualizarCampanha({ pvAtual: pvAntesDaForjaDe(p) });
          tocarMusicaDaCena(cenaPorId(cap, cap.inicio).musica, 2500);
          await cartaoDeTitulo();
          if (saiu) return;
          return palco.entrar(cap.inicio, 'falas');
        }
        return palco.entrar(c.cena, c.modo);
      })();
    },
    aoSair() {
      saiu = true;
      palco.destruir();
      window.removeEventListener('keydown', teclado);
      document.querySelectorAll('.modal-fundo, .compendio-fundo').forEach((m) => m.remove());
    },
  };
}
