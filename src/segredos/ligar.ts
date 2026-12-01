import { atributosDe, getEstado } from '../core/estado';
import { defesaDe } from '../core/pericias';
import { pmMaxAtual, pvMaxAtual } from '../core/progresso';
import { irPara } from '../core/telas';
import { agora, relogioSimuladoAtivo } from '../core/saves';
import { telaAtual, type NomeTela } from '../core/telas';
import { modoTeste } from '../core/ganchos';
import { DetectorEstrela } from './detectores/estrela';
import { DetectorKonami, passoDaTecla, passoDoDeslize } from './detectores/konami';
import { DetectorCirculos } from './detectores/circulos';
import { DetectorRabisco, DetectorSacudida } from './detectores/tempestade';
import { DetectorToques } from './detectores/artho';
import { DetectorParede } from './detectores/alcapao';
import { DetectorTrocas } from './detectores/dado';
import { DetectorPaciencia } from './detectores/paciencia';
import { INTERVALO_MEIA_NOITE, ehMeiaNoite } from './detectores/meiaNoite';
import { ehNomeDeAletris } from './detectores/nome';
import { DetectorDefesa } from './detectores/defesa';
import { venceuCom1Pv } from './detectores/umPv';
import { IDS_BENCAOS, type Recompensa } from './bonus';
import { bencaosDaJornada, cenaDeBencaoAberta, descoberta, disparar } from './registro';

/**
 * Fase 6D: liga os detectores (puros, em detectores/) ao jogo. Nada aqui chama preventDefault nem
 * stopPropagation nos toques do jogo: os gatilhos só escutam (toque para andar, botões, arrastar e
 * diálogo continuam iguais). Nenhuma dica aparece; o jogador descobre sozinho.
 */

/** Telas de mapa ou cena (estrela, paciência). */
const TELAS_CENA: readonly NomeTela[] = ['mapa', 'capitulo', 'lateral', 'salao', 'sonho', 'despertar'];
/** Telas de jogo em andamento (meia-noite: fora do MENU inicial, da criação e das telas de abertura). */
const FORA_DO_JOGO: readonly (NomeTela | null)[] = [null, 'loading', 'intro', 'menu', 'criacao', 'entrada', 'privacidade', 'contaLink'];

/** MENU de pausa, Compêndio, Caderno ou outra janela por cima do jogo. */
const menuAberto = (): boolean => !!document.querySelector('.modal-fundo, .compendio-fundo, .caderno-fundo, .bencao-fundo');

/* ------------------------------------------------------------ traços (dedo ou mouse pressionado) */

interface OuvinteTraco {
  /** Começou um traço em (x, y) sobre `alvo`; false = ignorar este traço. */
  inicio(x: number, y: number, alvo: Element | null): boolean;
  mover(x: number, y: number): void;
  /** Dedo levantado ou botão solto, em (x, y), sobre `alvo`. */
  fim(x: number, y: number, alvo: Element | null): void;
  cancelar(): void;
}

/**
 * Um traço de um dedo só. O toque é ouvido pelos eventos de toque (touchstart/move/end), que continuam
 * chegando mesmo quando o navegador assume o gesto (nas telas sem `touch-action: none` ele manda
 * `pointercancel` e o traço se perderia). O mouse e a caneta, pelos eventos de ponteiro. Tudo passivo:
 * nada é impedido nem parado.
 */
function ouvirTraco(alvo: EventTarget, o: OuvinteTraco, captura = true): () => void {
  const op = { capture: captura, passive: true } as const;
  let ponteiro: number | null = null;
  let dedo: number | null = null;
  const pd = (e: Event) => {
    const p = e as PointerEvent;
    if (p.pointerType === 'touch' || !p.isPrimary || p.button !== 0) return;
    ponteiro = o.inicio(p.clientX, p.clientY, p.target as Element) ? p.pointerId : null;
  };
  const pm = (e: Event) => {
    const p = e as PointerEvent;
    if (p.pointerId !== ponteiro) return;
    // Pontos intermediários (o navegador junta movimentos rápidos).
    const juntos = typeof p.getCoalescedEvents === 'function' ? p.getCoalescedEvents() : [];
    for (const c of juntos.length ? juntos : [p]) o.mover(c.clientX, c.clientY);
  };
  const pu = (e: Event) => {
    const p = e as PointerEvent;
    if (p.pointerId !== ponteiro) return;
    ponteiro = null;
    if (p.type === 'pointercancel') o.cancelar(); else o.fim(p.clientX, p.clientY, p.target as Element);
  };
  const ts = (e: Event) => {
    const t = e as TouchEvent;
    if (t.touches.length !== 1) { if (dedo !== null) { dedo = null; o.cancelar(); } return; }
    const d = t.changedTouches[0];
    dedo = o.inicio(d.clientX, d.clientY, t.target as Element) ? d.identifier : null;
  };
  const tm = (e: Event) => {
    const d = [...(e as TouchEvent).changedTouches].find((x) => x.identifier === dedo);
    if (d) o.mover(d.clientX, d.clientY);
  };
  const te = (e: Event) => {
    const d = [...(e as TouchEvent).changedTouches].find((x) => x.identifier === dedo);
    if (!d) return;
    dedo = null;
    if (e.type === 'touchcancel') { o.cancelar(); return; }
    o.fim(d.clientX, d.clientY, document.elementFromPoint(d.clientX, d.clientY));
  };
  const pares: [string, (e: Event) => void][] = [
    ['pointerdown', pd], ['pointermove', pm], ['pointerup', pu], ['pointercancel', pu],
    ['touchstart', ts], ['touchmove', tm], ['touchend', te], ['touchcancel', te],
  ];
  for (const [tipo, fn] of pares) alvo.addEventListener(tipo, fn, op);
  return () => { for (const [tipo, fn] of pares) alvo.removeEventListener(tipo, fn, op); };
}

/* ------------------------------------------------------------ estrela (mapa e cenas) */

const estrela = new DetectorEstrela();

function instalarEstrela(): void {
  const vale = () => TELAS_CENA.includes(telaAtual()!) && !menuAberto() && !cenaDeBencaoAberta();
  ouvirTraco(document, {
    inicio: (x, y) => { if (!vale()) return false; estrela.apertar(x, y); return true; },
    mover: (x, y) => estrela.mover(x, y),
    fim: () => { if (estrela.soltar() && vale()) disparar('estrela'); },
    cancelar: () => estrela.cancelar(),
  });
}

/* ------------------------------------------------------------ konami (tela de título) */

const konami = new DetectorKonami();

function instalarKonami(): void {
  const naTitulo = () => telaAtual() === 'menu' && !menuAberto() && !cenaDeBencaoAberta();
  window.addEventListener('keydown', (e) => {
    if (!naTitulo() || e.repeat) return;
    const p = passoDaTecla(e.key);
    if (p && konami.passo(p, performance.now())) disparar('konami');
  }, { capture: true, passive: true });
  // Toque: deslizes do dedo e, no fim, dois toques na logo.
  let inicio: { x: number; y: number } | null = null;
  ouvirTraco(document, {
    inicio: (x, y) => { if (!naTitulo()) return false; inicio = { x, y }; return true; },
    mover: () => {},
    fim: (x, y, alvo) => {
      if (!inicio || !naTitulo()) { inicio = null; return; }
      const dx = x - inicio.x, dy = y - inicio.y;
      inicio = null;
      const passo = passoDoDeslize(dx, dy) ?? (Math.hypot(dx, dy) < 12 && alvo?.closest('.menu-logo-forja') ? 'logo' : null);
      if (passo && konami.passo(passo, performance.now())) disparar('konami');
    },
    cancelar: () => { inicio = null; },
  });
}

/* ------------------------------------------------------------ paciência e meia-noite */

const paciencia = new DetectorPaciencia();

function instalarRelogios(): void {
  for (const tipo of ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const) {
    window.addEventListener(tipo, () => paciencia.mexeu(), { capture: true, passive: true });
  }
  window.setInterval(() => verificarPaciencia(1000), 1000);
  window.setInterval(() => verificarMeiaNoite(), INTERVALO_MEIA_NOITE);
}

const contaPaciencia = (): boolean =>
  !!getEstado().personagem && TELAS_CENA.includes(telaAtual()!) && document.visibilityState === 'visible' && !menuAberto() && !cenaDeBencaoAberta();

function verificarPaciencia(ms: number): void {
  if (paciencia.passar(ms, contaPaciencia())) disparar('paciencia');
}

function verificarMeiaNoite(): void {
  // Nos testes, só com o relógio simulado (a suíte pode rodar perto da meia-noite).
  if (modoTeste() && !relogioSimuladoAtivo()) return;
  if (!getEstado().personagem || FORA_DO_JOGO.includes(telaAtual()) || menuAberto()) return;
  if (ehMeiaNoite(agora())) disparar('meia-noite');
}

/* ------------------------------------------------------------ para as telas */

/** Mapa de exploração: a posição do herói a cada quadro (círculos). */
let circulosAtual: DetectorCirculos | null = null;
let amostrasCirculos = 0;
export function segredosDoMapa(): { posicao(x: number, y: number): void } {
  const d = new DetectorCirculos();
  circulosAtual = d;
  return { posicao: (x, y) => { amostrasCirculos++; if (!descoberta('circulos') && d.posicao(x, y, performance.now())) disparar('circulos'); } };
}

/** Fase lateral com parede invisível à esquerda: a cada quadro (alcapão). */
export function segredosDaParede(): { quadro(x: number, parede: number, empurrando: boolean): void } {
  const d = new DetectorParede();
  return { quadro: (x, parede, empurrando) => { if (d.quadro(x, parede, empurrando)) disparar('alcapao'); } };
}

/** Busto do Artho tocado durante uma fala dele (7 toques em 4 s). */
const toquesArtho = new DetectorToques();
export function tocouBustoArtho(): void {
  if (toquesArtho.tocar(performance.now())) disparar('artho');
}

/** Opções: o dado foi trocado (7 trocas seguidas em 10 s). */
export function segredosDasOpcoes(dadoAtual: string, local: string, aoAplicar: () => void): (id: string) => void {
  const d = new DetectorTrocas();
  d.inicio(dadoAtual);
  return (id) => { if (d.escolher(id, performance.now())) disparar('dado', { local, aoAplicar }); };
}

/** Criação do herói: o nome confirmado. */
export function nomeConfirmado(nome: string): void {
  if (ehNomeDeAletris(nome)) disparar('nome');
}

export interface SegredosBatalha {
  /** O comando do turno do herói (luta dos ratos: só "Aguardar" nos 3 primeiros). */
  turno(comando: string): void;
  /** Fim do combate. */
  fim(o: { vitoria: boolean; pv: number }): void;
  destruir(): void;
}

/**
 * Batalha (não o treino): rabisco no fundo (todos os aparelhos), sacudir o celular (sem pedir
 * permissão: no iPhone, que exige, fica só o rabisco), defesa nos ratos e vitória com 1 PV.
 */
export function segredosDaBatalha(o: { arena: HTMLElement; idBatalha: string; treino: boolean; aoTempestade: (r: Recompensa) => void }): SegredosBatalha {
  const defesa = new DetectorDefesa();
  const nada = () => {};
  if (o.treino) return { turno: nada, fim: nada, destruir: nada };
  const rabisco = new DetectorRabisco();
  const sacudida = new DetectorSacudida();
  const tempestade = () => disparar('tempestade', { aoAplicar: o.aoTempestade });
  const pararTraco = ouvirTraco(o.arena, {
    // Só no fundo: fora dos botões, da janela de comandos e das caixas por cima.
    inicio: (x, y, alvo) => {
      if (alvo?.closest('button, .batalha-janela, .batalha-caixa-log, .rolagem-oposta, .pena-oferta')) return false;
      rabisco.apertar(x, y, performance.now());
      return true;
    },
    mover: (x, y) => { if (rabisco.mover(x, y, performance.now())) { rabisco.soltar(); tempestade(); } },
    fim: () => rabisco.soltar(),
    cancelar: () => rabisco.soltar(),
  }, false);
  const movimento = (e: DeviceMotionEvent) => {
    const a = e.acceleration;
    if (!a || a.x === null || a.y === null || a.z === null) return;
    if (sacudida.medir(Math.hypot(a.x, a.y, a.z), performance.now())) tempestade();
  };
  // Só escutar o sensor nunca abre pedido de permissão (o jogo NUNCA chama requestPermission, que
  // entregaria o segredo). No iPhone, sem permissão, os eventos simplesmente não chegam: lá, só o rabisco.
  window.addEventListener('devicemotion', movimento, { passive: true });
  return {
    turno: (c) => { if (o.idBatalha === 'ratazanas' && defesa.turno(c)) disparar('defesa'); },
    fim: ({ vitoria, pv }) => { if (venceuCom1Pv({ vitoria, treino: o.treino, pv })) disparar('1pv'); },
    destruir() {
      pararTraco();
      window.removeEventListener('devicemotion', movimento);
    },
  };
}

/* ------------------------------------------------------------ início e ganchos de teste */

let instalado = false;
export function iniciarSegredos(): void {
  if (instalado) return;
  instalado = true;
  instalarEstrela();
  instalarKonami();
  instalarRelogios();
}

/** Ganchos de teste (só com ?test=1): estado, relógio da paciência e da meia-noite. */
export function ganchosSegredos() {
  return {
    segredos: {
      estado: () => ({
        descobertas: bencaosDaJornada().map((b) => b.id),
        bencaos: bencaosDaJornada(),
        bonus: getEstado().personagem?.bonusPermanentes ?? null,
        cena: document.querySelector<HTMLElement>('.bencao-fundo')?.dataset.bencao ?? null,
        ocioso: paciencia.segundos,
        circulos: { graus: circulosAtual?.graus ?? 0, amostras: amostrasCirculos },
        total: IDS_BENCAOS.length,
        ficha: getEstado().personagem ? {
          atributos: atributosDe(getEstado().personagem!), pvMax: pvMaxAtual(), pmMax: pmMaxAtual(), defesa: defesaDe(getEstado().personagem!),
        } : null,
      }),
      /** Passa `s` segundos de relógio da paciência (como se o jogador não tocasse em nada). */
      ocioso: (s: number) => { for (let i = 0; i < s; i++) verificarPaciencia(1000); },
      /** Roda a verificação da meia-noite agora (sem esperar os 30 s). */
      meiaNoite: () => verificarMeiaNoite(),
      /** Abre uma tela direto (a batalha dos ratos, por exemplo), com os parâmetros dela. */
      abrirTela: (nome: NomeTela, params?: unknown) => void irPara(nome, params),
      /** Abre o Compêndio na aba pedida. */
      compendio: async (aba: 'personagens' | 'bencaos' = 'bencaos') => (await import('../screens/compendio')).abrirCompendio(aba),
    },
  };
}
