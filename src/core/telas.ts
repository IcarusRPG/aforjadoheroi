import { audio } from './audio';
import { esperar } from './ui';
import { contarTempo, limparInicioCena } from './estado';
import { registrarGanchosBase } from './ganchos';
import { definirTelaAtual } from './erros';
import { turbo } from './turbo';
import { consumirAvisoPar } from './par';
import { avisar } from './toasts';

/** Máquina de telas: uma tela visível por vez, com fade entre elas. */

export interface Tela {
  el: HTMLElement;
  /** Chamado depois que a tela entrou no DOM. */
  aoEntrar?: () => void;
  /** Chamado antes de sair (limpar timers, listeners, vídeo…). */
  aoSair?: () => void;
}

export type NomeTela =
  | 'loading' | 'intro' | 'menu' | 'criacao' | 'prologo' | 'sonho' | 'despertar'
  | 'introFullmun' | 'capitulo' | 'mapa' | 'batalha' | 'fimCapitulo' | 'gameOver' | 'emBreve'
  | 'lateral' | 'ruas' | 'salao' | 'entrada' | 'privacidade' | 'contaLink' | 'modoDev';
type Fabrica = (params?: unknown) => Tela;

const fabricas = new Map<NomeTela, Fabrica>();
let atual: Tela | null = null;
let trocando = false;
let nomeAtual: NomeTela | null = null;
/** A tela visível agora (Fase 6D: os segredos sabem onde o jogador está). */
export const telaAtual = (): NomeTela | null => nomeAtual;

export function registrarTela(nome: NomeTela, fabrica: Fabrica): void {
  fabricas.set(nome, fabrica);
}

/** A tela já existe no jogo? */
export const existeTela = (nome: NomeTela): boolean => fabricas.has(nome);

export interface OpcoesTroca {
  /** Toca o whoosh de transição (padrão: sim). */
  som?: boolean;
  /** Duração do fade de saída/entrada, em ms. */
  duracao?: number;
}

const SEM_TEMPO_DE_JOGO: NomeTela[] = ['loading', 'intro', 'menu', 'criacao'];
const TELAS_DE_JOGO: NomeTela[] = ['introFullmun', 'sonho', 'capitulo', 'mapa', 'batalha', 'lateral', 'salao', 'fimCapitulo'];

export async function irPara(nome: NomeTela, params?: unknown, opcoes: OpcoesTroca = {}): Promise<void> {
  if (trocando) return;
  trocando = true;
  const { som = true } = opcoes;
  const duracao = turbo() ? Math.min(opcoes.duracao ?? 450, 30) : opcoes.duracao ?? 450;
  const raiz = document.getElementById('app')!;
  try {
    if (som) audio.sfx('transition');
    if (atual) {
      atual.aoSair?.();
      atual.el.style.setProperty('--fade', `${duracao}ms`);
      atual.el.classList.add('tela-saindo');
      await esperar(duracao);
      atual.el.remove();
    }
    definirTelaAtual(nome);
    nomeAtual = nome;
    const fabrica = fabricas.get(nome);
    if (!fabrica) throw new Error(`Tela desconhecida: ${nome}`);
    // Tempo de jogo só conta jogando (não no menu, na criação nem nas telas de abertura).
    contarTempo(!SEM_TEMPO_DE_JOGO.includes(nome));
    limparInicioCena();
    // Fase 6G: save antigo de heroína (a Nyme virou o Lino): o aviso, uma vez, na primeira tela de jogo.
    // Consumido antes de montar a tela, para o início da cena (save no meio dela) já vir sem a flag.
    const aviso = TELAS_DE_JOGO.includes(nome) ? consumirAvisoPar() : null;
    const nova = fabrica(params);
    nova.el.classList.add('tela', 'tela-entrando');
    nova.el.style.setProperty('--fade', `${duracao}ms`);
    raiz.append(nova.el);
    atual = nova;
    // Força o reflow para a transição de entrada acontecer.
    void nova.el.offsetWidth;
    nova.el.classList.remove('tela-entrando');
    nova.aoEntrar?.();
    registrarGanchosBase();
    if (aviso) avisar(aviso, 'toast-par');
  } finally {
    trocando = false;
  }
}
