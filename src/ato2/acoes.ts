import { ASSETS, src, type NomeSfx } from '../core/assets';
import { audio } from '../core/audio';
import { animacoesReduzidas, getEstado } from '../core/estado';
import { modoTeste } from '../core/ganchos';
import { turbo } from '../core/turbo';
import { botao, esperar, h } from '../core/ui';
import { interpolar, type AcaoFala } from '../narrativa/capitulo';
import { aplicarEfeitos, registrarAcao, type ContextoAcao } from '../narrativa/palco';
import { mostrarRolagem } from '../narrativa/rolagem';
import { perguntarReacao } from '../core/reacao';
import { rolar, rolarD20 } from '../core/dados';
import { PERICIAS, bonusPericia } from '../core/pericias';
import TEMPOS from '../data/ato2/cancao-tempos.json';

/**
 * Fase 8 · as ações de tela do Ato II (a chave `acao` das falas em src/data/capitulos/ato2.json):
 *
 * - abertura: as 5 imagens da invasão, cada uma com câmera lenta (zoom 1,0 → 1,08 ou pan), brasas subindo,
 *   tremor de luz de fogo e vinheta avermelhada; legenda curta em fade; a música `invasao` desde a
 *   primeira imagem; PULAR sempre visível.
 * - imagem: uma ilustração por cima de tudo por alguns segundos (com sons em tempos marcados).
 * - preto: corte para preto (com um som, ou em silêncio). Nada aparece na tela.
 * - cartao: cartão de tempo ("No dia seguinte.").
 * - cura: o brilho dourado crescendo do centro (a Centelha da Forja), com o som da cura.
 * - mover: um figurante anda até outra posição (a mãe e Aylin se abraçando).
 * - figura: troca o quadro de um figurante (Kusarikku desarmado).
 * - cancao: a canção do herói (voz pelo gênero), as imagens em crossfade e os versos nos tempos de
 *   src/data/ato2/cancao-tempos.json; PULAR só depois de 5 s.
 *
 * Nos testes (?test=1, modo turbo) os tempos ficam bem mais curtos; `?cancaoSeg=N` encurta a canção.
 */

/** Duração na tela: no modo turbo dos testes, um décimo (no mínimo 120 ms). */
const dur = (ms: number) => (turbo() ? Math.max(120, ms / 10) : ms);

/** Espera `ms`, mas termina antes se `parar()` ficar verdadeiro (PULAR, saída da cena). */
async function esperarAte(ms: number, parar: () => boolean): Promise<void> {
  const fim = performance.now() + ms;
  while (performance.now() < fim) {
    if (parar()) return;
    await esperar(Math.min(80, fim - performance.now()));
  }
}

/** Brasas subindo (partículas em CSS); com animações reduzidas, poucas e lentas. */
function brasas(n = animacoesReduzidas() ? 6 : 26): HTMLElement {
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

let estadoAcao: { tipo: string; passo?: number; legenda?: string; imagem?: string; verso?: string | null; pular?: boolean } | null = null;

/* ---------------------------------------------------------------- abertura */
const ABERTURA: { cena: string; ms: number; legenda?: string; som?: NomeSfx; mov: 'zoom' | 'pan-esq' | 'pan-dir' }[] = [
  { cena: 'cena-invasao-chegada', ms: 5000, legenda: 'Enquanto você descia para o escuro, eles chegaram.', mov: 'zoom' },
  { cena: 'cena-invasao-fogo', ms: 5000, legenda: 'Fülmun queimou.', som: 'fogo-loop', mov: 'pan-dir' },
  { cena: 'cena-invasao-praca', ms: 5000, legenda: 'Todos foram levados para a praça.', som: 'multidao', mov: 'zoom' },
  { cena: 'cena-invasao-bashmu', ms: 5000, legenda: "Ka'Ruun. As Escamas Rubras.", som: 'rugido', mov: 'pan-esq' },
  { cena: 'cena-invasao-artho', ms: 4000, mov: 'zoom' },
];

registrarAcao('abertura', async (_a, ctx) => {
  ctx.esconderPainel(true);
  let pulou = false;
  const img = h('img', { class: 'a2-cinema-img', alt: '', draggable: 'false' });
  const legenda = h('p', { class: 'a2-cinema-legenda', 'aria-live': 'polite' });
  const pular = botao('PULAR', () => { pulou = true; }, { classe: 'a2-pular', som: 'ui-back' });
  const camada = h('div', { class: 'a2-cinema' }, img, h('div', { class: 'a2-fogo-luz', 'aria-hidden': 'true' }), brasas(), h('div', { class: 'a2-vinheta', 'aria-hidden': 'true' }), legenda, pular);
  ctx.el.append(camada);
  audio.tocarVinheta(ASSETS.musica('invasao'));
  const fogo = audio.loopAmbiente('fogo-loop', 0.15, 800);
  try {
    for (let i = 0; i < ABERTURA.length && !pulou && !ctx.cancelada(); i++) {
      const q = ABERTURA[i];
      estadoAcao = { tipo: 'abertura', passo: i + 1, legenda: q.legenda ?? '', imagem: q.cena };
      img.classList.remove('visivel', 'zoom', 'pan-esq', 'pan-dir');
      img.src = src(ASSETS.cena(q.cena));
      img.dataset.cena = q.cena;
      void img.offsetWidth;
      img.style.animationDuration = `${q.ms + 1200}ms`;
      img.classList.add('visivel', animacoesReduzidas() ? 'parado' : q.mov);
      legenda.classList.remove('visivel');
      legenda.textContent = q.legenda ? interpolar(q.legenda) : '';
      if (q.legenda) window.setTimeout(() => legenda.classList.add('visivel'), dur(500));
      if (q.som === 'fogo-loop') fogo.ganho(0.7, 1500);
      else if (q.som) audio.sfx(q.som);
      await esperarAte(dur(q.ms), () => pulou || ctx.cancelada());
    }
  } finally {
    estadoAcao = null;
    fogo.ganho(0.3, 1200);
    window.setTimeout(() => fogo.parar(2500), 4000);
    camada.classList.add('saindo');
    await esperar(dur(600));
    camada.remove();
    ctx.esconderPainel(false);
  }
});

/* ---------------------------------------------------------------- imagem e preto */
registrarAcao('imagem', async (a, ctx) => {
  const cena = String(a.cena);
  const ms = Number(a.ms ?? 3000);
  ctx.esconderPainel(true);
  const img = h('img', { class: 'a2-imagem', alt: '', draggable: 'false', src: src(ASSETS.cena(cena)), 'data-cena': cena });
  const camada = h('div', { class: `a2-imagem-camada${a.corte ? ' corte' : ''}` }, img, h('div', { class: 'a2-vinheta suave', 'aria-hidden': 'true' }));
  if (a.brasas) camada.append(brasas(12));
  ctx.el.append(camada);
  estadoAcao = { tipo: 'imagem', imagem: cena };
  requestAnimationFrame(() => camada.classList.add('visivel'));
  const timers = ((a.sons ?? []) as { som: NomeSfx; atraso?: number }[]).map((s) => window.setTimeout(() => !ctx.cancelada() && audio.sfx(s.som), dur(s.atraso ?? 0)));
  if (a.som) audio.sfx(a.som as NomeSfx);
  await esperarAte(dur(ms), () => ctx.cancelada());
  timers.forEach((t) => window.clearTimeout(t));
  // `fica`: a imagem vira o fundo da cena (a cura de Artho, o juramento na chuva).
  if (a.fica) ctx.trocarFundo(cena, false, true);
  camada.classList.remove('visivel');
  await esperar(dur(500));
  camada.remove();
  estadoAcao = null;
  ctx.esconderPainel(false);
});

registrarAcao('preto', async (a, ctx) => {
  ctx.esconderPainel(true);
  const camada = h('div', { class: 'a2-preto' });
  ctx.el.append(camada);
  estadoAcao = { tipo: 'preto' };
  if (a.silencio) audio.pararMusica(0);
  requestAnimationFrame(() => camada.classList.add('visivel'));
  if (a.som) window.setTimeout(() => !ctx.cancelada() && audio.sfx(a.som as NomeSfx), dur(300));
  await esperarAte(dur(Number(a.ms ?? 2000)), () => ctx.cancelada());
  if (a.fundo) ctx.trocarFundo(String(a.fundo), false, true);
  // `fica`: o preto continua até a próxima cena (o fade para preto no fim de um momento).
  if (a.fica) camada.classList.add('acao-fica');
  else {
    camada.classList.remove('visivel');
    await esperar(dur(500));
    camada.remove();
  }
  estadoAcao = null;
  ctx.esconderPainel(false);
});

registrarAcao('cartao', async (a, ctx) => {
  ctx.esconderPainel(true);
  const camada = h('div', { class: 'a2-cartao-tempo' }, h('p', {}, interpolar(String(a.texto))));
  ctx.el.append(camada);
  estadoAcao = { tipo: 'cartao', legenda: String(a.texto) };
  requestAnimationFrame(() => camada.classList.add('visivel'));
  await esperarAte(dur(Number(a.ms ?? 2400)), () => ctx.cancelada());
  camada.classList.remove('visivel');
  await esperar(dur(700));
  camada.remove();
  estadoAcao = null;
  ctx.esconderPainel(false);
});

/* ---------------------------------------------------------------- cura */
registrarAcao('cura', async (_a, ctx) => {
  const brilho = h('div', { class: 'a2-cura', 'aria-hidden': 'true' });
  ctx.el.append(brilho);
  estadoAcao = { tipo: 'cura' };
  audio.sfx('cura-luz');
  requestAnimationFrame(() => brilho.classList.add('crescendo'));
  await esperarAte(dur(2200), () => ctx.cancelada());
  brilho.classList.add('fica', 'acao-fica');
  estadoAcao = null;
  // O brilho fica, mais fraco, enquanto a cena durar (sai com a troca de cena: a classe `acao-fica`, no palco).
});

/* ---------------------------------------------------------------- figurantes */
registrarAcao('mover', async (a, ctx) => {
  const f = ctx.figurante(String(a.id));
  if (!f) return;
  const ms = dur(Number(a.ms ?? 1600));
  f.style.transition = `left ${ms}ms ease-in-out, top ${ms}ms ease-in-out`;
  if (a.x !== undefined) f.style.left = `${Number(a.x) * 100}%`;
  if (a.y !== undefined) f.style.top = `${Number(a.y) * 100}%`;
  if (a.direcao !== undefined) f.style.setProperty('--linha', String(a.direcao));
  f.classList.add('andando');
  await esperarAte(ms, () => ctx.cancelada());
  f.classList.remove('andando');
});

registrarAcao('figura', async (a, ctx) => {
  const f = ctx.figurante(String(a.id));
  if (!f) return;
  if (a.quadroBatalha !== undefined) f.style.setProperty('--quadro', String(a.quadroBatalha));
  if (a.direcao !== undefined) f.style.setProperty('--linha', String(a.direcao));
  if (a.sumir) f.classList.add('sumindo');
});

/* ---------------------------------------------------------------- reação (momento 8) */
/**
 * "Defender!": o aviso de reação da Fase 6G (src/core/reacao.ts), fora da batalha. Reflexos CD 13, com +5
 * se o jogador apertar a tempo. Na falha, 1d10 de dano (nunca abaixo de 1 PV). Marca
 * `reacao_kusarikku:sucesso|falha`; as falas seguintes escolhem o texto pela flag.
 */
registrarAcao('reacao', async (_a, ctx) => {
  const p = getEstado().personagem;
  if (!p) return;
  estadoAcao = { tipo: 'reacao' };
  ctx.esconderPainel(true);
  audio.sfx('passos-garras');
  const r = await perguntarReacao(ctx.el, 'Defender!', [{ id: 'defender', rotulo: 'Defender!' }]);
  if (ctx.cancelada()) return;
  const bonus = bonusPericia(p, 'reflexos');
  const partes = r ? [...bonus.partes, { rotulo: 'reação', valor: 5 }] : bonus.partes;
  const rol = await mostrarRolagem(ctx.el, { titulo: PERICIAS.reflexos.nome, d20: rolarD20(), partes, alvo: 13 });
  if (ctx.cancelada()) return;
  if (!rol.sucesso) {
    aplicarEfeitos({ pv: -rolar(1, 10)[0] });
    ctx.tremer(true);
  }
  aplicarEfeitos({ flag: `reacao_kusarikku:${rol.sucesso ? 'sucesso' : 'falha'}` });
  estadoAcao = null;
  ctx.esconderPainel(false);
});

/* ---------------------------------------------------------------- canção */
interface Verso { inicio: number; fim: number; texto: string }
interface Voz { arquivo: string; duracao: number; versos: Verso[] }

/** A canção do herói. Fora de uma cena (o Compêndio › Memórias), `raiz` é o corpo da página. */
export async function tocarCancao(raiz: HTMLElement, cancelada: () => boolean = () => false): Promise<void> {
  const g = getEstado().personagem?.genero === 'f' ? 'f' : 'm';
  const voz = (TEMPOS as unknown as Record<'m' | 'f', Voz>)[g];
  const teste = new URLSearchParams(location.search).get('cancaoSeg');
  // Nos testes, a canção inteira cabe em `cancaoSeg` segundos (padrão: 3 s no modo turbo).
  const escala = teste ? Number(teste) / voz.duracao : modoTeste() && turbo() ? 3 / voz.duracao : 1;
  let pulou = false;
  const imgs = [1, 2, 3].map((n) => h('img', { class: 'a2-cancao-img', alt: '', draggable: 'false', src: src(ASSETS.cena(`cena-cancao-${n}`)), 'data-cena': `cena-cancao-${n}` }));
  const verso = h('p', { class: 'a2-cancao-verso', 'aria-live': 'polite' });
  const pular = botao('PULAR', () => { pulou = true; }, { classe: 'a2-pular', som: 'ui-back' });
  pular.hidden = true;
  const camada = h('div', { class: 'a2-cancao' }, ...imgs, h('div', { class: 'a2-vinheta suave', 'aria-hidden': 'true' }), verso, pular);
  camada.dataset.voz = voz.arquivo;
  raiz.append(camada);
  requestAnimationFrame(() => camada.classList.add('visivel'));
  estadoAcao = { tipo: 'cancao', verso: null, pular: false, imagem: 'cena-cancao-1' };
  let terminou = false;
  audio.tocarVinheta(ASSETS.musica(voz.arquivo), () => { terminou = true; });
  const t0 = performance.now();
  const total = voz.duracao * 1000 * escala;
  // O PULAR só aparece depois de 5 s (é o fecho do ato).
  const timerPular = window.setTimeout(() => { pular.hidden = false; if (estadoAcao) estadoAcao.pular = true; }, Math.min(5000, total * 0.4));
  let atualImg = -1;
  let atualVerso: Verso | null = null;
  while (!pulou && !cancelada() && !(terminou && escala === 1) && performance.now() - t0 < total + 400) {
    const t = (performance.now() - t0) / 1000 / escala;
    const k = Math.min(2, Math.floor((t / voz.duracao) * 3));
    if (k !== atualImg) {
      imgs.forEach((im, j) => im.classList.toggle('visivel', j === k));
      atualImg = k;
      if (estadoAcao) estadoAcao.imagem = `cena-cancao-${k + 1}`;
    }
    const v = voz.versos.find((x) => t >= x.inicio && t < x.fim) ?? null;
    if (v !== atualVerso) {
      atualVerso = v;
      verso.classList.remove('visivel');
      if (v) {
        verso.textContent = v.texto;
        void verso.offsetWidth;
        verso.classList.add('visivel');
      }
      if (estadoAcao) estadoAcao.verso = v?.texto ?? null;
    }
    await esperar(60);
  }
  window.clearTimeout(timerPular);
  if (pulou || escala !== 1) audio.pararMusica(800);
  camada.classList.remove('visivel');
  await esperar(dur(900));
  camada.remove();
  estadoAcao = null;
}

registrarAcao('cancao', async (_a, ctx: ContextoAcao) => {
  ctx.esconderPainel(true);
  await tocarCancao(ctx.el, ctx.cancelada);
  ctx.esconderPainel(false);
});

/** Para o MODO DEV e os testes: a ação em andamento. */
export const acaoAtual = (): typeof estadoAcao => estadoAcao;
export type { AcaoFala };
