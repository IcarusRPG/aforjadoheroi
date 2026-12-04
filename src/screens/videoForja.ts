import { existeAssetCache, src } from '../core/assets';
import { audio } from '../core/audio';
import { animacoesReduzidas, atualizarPersonagem, getEstado, type Personagem } from '../core/estado';
import { modoTeste } from '../core/ganchos';
import { botao, esperar, h } from '../core/ui';

/**
 * Fase 6G · o vídeo do renascimento (um por raça e gênero, já com música e narração).
 * - Pré-carrega só o da raça do herói, ao entrar no Salão (os outros 7 nunca são baixados).
 * - Tela cheia sobre o preto, `playsinline`, pôster enquanto carrega, com som (o toque na relíquia libera).
 * - "Pular" discreto depois de 3 s (na primeira vez da jornada, 8 s).
 * - Não carregou em 10 s ou deu erro: o pôster, "Não foi possível carregar o vídeo." e "Continuar". Nunca trava.
 * - Sem o vídeo daquela raça: pula direto para a transformação.
 * - O último quadro já é branco: o branco some em 0,6 s sobre o mapa do Salão (com animações reduzidas, corte).
 *
 * Testes: o Chromium do Playwright não decodifica H.264; `?videoForja=falso` usa um vídeo falso (um relógio
 * de 6 s com o mesmo comportamento) e `?videoForja=erro` força a falha.
 */

export const caminhoVideoForja = (p: Pick<Personagem, 'raca' | 'genero'>) => `video/forja-${p.raca}-${p.genero}`;
export const SEGUNDOS_PULAR = 3;
export const SEGUNDOS_PULAR_PRIMEIRA = 8;
const LIMITE_CARGA_MS = 10_000;

// Em teste, o padrão é o vídeo falso (`?videoForja=real` usa o arquivo de verdade).
const paramTeste = () => { if (!modoTeste()) return null; const v = new URLSearchParams(location.search).get('videoForja') ?? 'falso'; return v === 'real' ? null : v; };

let preCarregado: { caminho: string; video: HTMLVideoElement } | null = null;

/** Começa a baixar o vídeo da raça do herói (no início da Parte 6). */
export function preCarregarVideoForja(): void {
  const p = getEstado().personagem;
  if (!p || paramTeste() === 'falso') return;
  const caminho = caminhoVideoForja(p);
  if (preCarregado?.caminho === caminho) return;
  void existeAssetCache(`${caminho}.mp4`, 'video').then((ok) => {
    if (!ok || preCarregado?.caminho === caminho) return;
    const v = h('video', { class: 'video-forja-el', playsinline: true, preload: 'auto' }) as HTMLVideoElement;
    v.setAttribute('webkit-playsinline', '');
    v.poster = src(`${caminho}.webp`);
    v.src = src(`${caminho}.mp4`);
    v.load();
    preCarregado = { caminho, video: v };
  });
}

export type FimVideo = 'fim' | 'pulou' | 'falhou' | 'sem-video';
export interface EstadoVideo { estado: 'carregando' | 'tocando' | 'falhou' | 'fim'; pularVisivel: boolean; caminho: string; tempo: number }
let estadoAtual: EstadoVideo | null = null;
export const estadoVideoForja = () => estadoAtual;

/** Um vídeo falso (testes): um relógio com currentTime, play e os eventos de um <video>. */
function videoFalso(duracao = 6): HTMLVideoElement {
  const el = h('div', { class: 'video-forja-falso', 'data-falso': '1' }) as unknown as HTMLVideoElement & { _t?: number };
  let t = 0;
  let timer = 0;
  Object.defineProperty(el, 'currentTime', { get: () => t });
  Object.defineProperty(el, 'paused', { get: () => timer === 0 });
  Object.assign(el, {
    play: () => {
      if (!timer) {
        el.dispatchEvent(new Event('playing'));
        timer = window.setInterval(() => {
          t = Math.min(duracao, t + 0.1);
          el.dispatchEvent(new Event('timeupdate'));
          if (t >= duracao) { clearInterval(timer); timer = 0; el.dispatchEvent(new Event('ended')); }
        }, 100);
      }
      return Promise.resolve();
    },
    pause: () => { clearInterval(timer); timer = 0; },
    volume: 1, muted: false,
  });
  return el;
}

/**
 * Prepara o vídeo dentro do toque do jogador (para liberar o som no celular) e devolve a promessa do fim.
 * Chamar SÍNCRONO no clique da relíquia.
 */
export function tocarVideoForja(): Promise<FimVideo> {
  const p = getEstado().personagem!;
  const caminho = caminhoVideoForja(p);
  const teste = paramTeste();
  const primeira = !p.viuVideoForja;
  const pularEm = primeira ? SEGUNDOS_PULAR_PRIMEIRA : SEGUNDOS_PULAR;

  let video: HTMLVideoElement;
  // `?videoForjaSeg=12`: um vídeo falso mais longo (para conferir o tempo do "Pular").
  if (teste === 'falso') video = videoFalso(Number(new URLSearchParams(location.search).get('videoForjaSeg')) || 6);
  else if (preCarregado?.caminho === caminho) video = preCarregado.video;
  else {
    video = h('video', { class: 'video-forja-el', playsinline: true, preload: 'auto' }) as HTMLVideoElement;
    video.setAttribute('webkit-playsinline', '');
    video.poster = src(`${caminho}.webp`);
    video.src = src(`${caminho}.mp4`);
  }
  if (teste === 'erro') video = Object.assign(h('div', { class: 'video-forja-falso' }) as unknown as HTMLVideoElement, { play: () => Promise.reject(new Error('teste')), pause: () => {} });
  // Dentro do toque: começa a tocar já (o som fica liberado no celular).
  const tentativa = video.play?.().catch(() => 'erro' as const) ?? Promise.resolve('erro' as const);

  return (async () => {
    const existe = teste ? true : await existeAssetCache(`${caminho}.mp4`, 'video');
    if (!existe) { video.pause?.(); return 'sem-video' as const; }
    // A música do Salão sai em 1 s, antes do vídeo.
    audio.pararMusica(1000);
    estadoAtual = { estado: 'carregando', pularVisivel: false, caminho, tempo: 0 };
    const pular = h('button', { type: 'button', class: 'video-forja-pular', 'aria-label': 'Pular o vídeo' }, 'Pular') as HTMLButtonElement;
    const branco = h('div', { class: 'video-forja-branco sumir' });
    const camada = h('div', { class: 'video-forja', role: 'dialog', 'aria-label': 'O renascimento' }, video, branco, pular);
    if (!video.poster && teste !== 'falso') camada.style.background = `#000 center / contain no-repeat url("${src(`${caminho}.webp`)}")`;
    document.body.append(camada);
    const desregistrar = audio.registrarVideo(video);

    const fim = await new Promise<FimVideo>((ok) => {
      let tocou = false;
      const limite = window.setTimeout(() => { if (!tocou) ok('falhou'); }, LIMITE_CARGA_MS);
      const tempo = () => {
        estadoAtual = { ...estadoAtual!, tempo: video.currentTime };
        if (video.currentTime >= pularEm && !pular.classList.contains('visivel')) {
          pular.classList.add('visivel');
          estadoAtual = { ...estadoAtual!, pularVisivel: true };
        }
      };
      const tocando = () => { tocou = true; clearTimeout(limite); estadoAtual = { ...estadoAtual!, estado: 'tocando' }; };
      video.addEventListener('playing', tocando);
      // O play() começou dentro do toque: se já está tocando, o evento "playing" passou antes daqui.
      if (!video.paused && ((video as { readyState?: number }).readyState ?? 4) >= 3) tocando();
      video.addEventListener('timeupdate', tempo);
      video.addEventListener('ended', () => { clearTimeout(limite); ok('fim'); });
      video.addEventListener('error', () => { clearTimeout(limite); ok('falhou'); });
      pular.addEventListener('click', () => { clearTimeout(limite); ok('pulou'); });
      void tentativa.then((r) => { if (r === 'erro') { clearTimeout(limite); ok('falhou'); } });
    });
    video.pause?.();
    desregistrar();

    if (fim === 'falhou') {
      estadoAtual = { ...estadoAtual!, estado: 'falhou' };
      await new Promise<void>((ok) => {
        const continuar = botao('Continuar', () => ok(), { classe: 'btn-principal video-forja-continuar' });
        const falha = h('div', { class: 'video-forja-falha', role: 'alert' }, h('p', {}, 'Não foi possível carregar o vídeo.'), continuar);
        falha.style.backgroundImage = `url("${src(`${caminho}.webp`)}")`;
        video.remove();
        pular.remove();
        camada.append(falha);
        continuar.focus({ preventScroll: true });
      });
    }
    // O vídeo termina em branco: o branco cobre, o mapa aparece por baixo e o branco some em 0,6 s.
    estadoAtual = { ...estadoAtual!, estado: 'fim' };
    atualizarPersonagem({ viuVideoForja: true });
    branco.style.transition = 'none';
    branco.classList.remove('sumir');
    void branco.offsetWidth;
    camada.style.background = 'transparent';
    for (const x of [...camada.children]) if (x !== branco) x.remove();
    if (!animacoesReduzidas()) await esperar(60);
    branco.style.transition = '';
    branco.classList.add('sumir');
    await esperar(animacoesReduzidas() ? 0 : 650);
    camada.remove();
    estadoAtual = null;
    if (preCarregado?.caminho === caminho) preCarregado = null;
    return fim;
  })();
}
