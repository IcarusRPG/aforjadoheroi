import type { Direcao } from './tipos';

/**
 * Fase 8A: para onde o herói OLHA ao andar (mapas e fase lateral).
 *
 * - Prioridade horizontal: a vista de lado vale sempre que |x| ≥ 0,6 × |y| (até ~59° da horizontal).
 *   Frente ou costas só quando o movimento é claramente vertical. O joystick quase nunca é horizontal
 *   puro, e um pouco de "para cima" não pode mais virar o herói de costas.
 * - Histerese: andando, a direção só muda depois de 120 ms seguidos na nova direção (não pisca entre
 *   as linhas quando o dedo fica perto da fronteira). Sem atraso perceptível ao começar: saindo do
 *   PARADO, a primeira direção vale na hora; e a inversão clara (esquerda ↔ direita com o movimento
 *   horizontal, cima ↔ baixo) também, para o herói não andar 120 ms de costas ao voltar.
 */
export const PRIORIDADE_HORIZONTAL = 0.6;
export const HISTERESE_MS = 120;

/** A direção de um vetor de movimento (não nulo). */
export function direcaoDoVetor(x: number, y: number): Direcao {
  if (x !== 0 && Math.abs(x) >= PRIORIDADE_HORIZONTAL * Math.abs(y)) return x < 0 ? 'esquerda' : 'direita';
  return y < 0 ? 'cima' : 'baixo';
}

/** O movimento é claramente horizontal (o lado vence pela regra dos 0,6)? */
export const claramenteHorizontal = (x: number, y: number) => x !== 0 && Math.abs(x) >= PRIORIDADE_HORIZONTAL * Math.abs(y);

const OPOSTA: Record<Direcao, Direcao> = { esquerda: 'direita', direita: 'esquerda', cima: 'baixo', baixo: 'cima' };

/** Histerese de 120 ms para a direção do herói. Genérica: serve à fase lateral (só esquerda/direita). */
export class HistereseDirecao<D extends string = Direcao> {
  private candidata: D | null = null;
  private desde = 0;

  /**
   * A direção a mostrar agora. `atual`: a direção na tela; `alvo`: a que o movimento pede; `agora`: ms;
   * `imediata`: muda sem esperar (saindo do parado, inversão clara).
   */
  passo(atual: D, alvo: D, agora: number, imediata = false): D {
    if (alvo === atual) { this.candidata = null; return atual; }
    if (imediata) { this.candidata = null; return alvo; }
    if (this.candidata !== alvo) { this.candidata = alvo; this.desde = agora; return atual; }
    if (agora - this.desde >= HISTERESE_MS) { this.candidata = null; return alvo; }
    return atual;
  }

  /** Parou (ou foi virado por script): a próxima direção vale na hora. */
  zerar(): void { this.candidata = null; }
}

/** Nos mapas: a inversão (esquerda ↔ direita, cima ↔ baixo) vale na hora. */
export const ehOposta = (a: Direcao, b: Direcao) => OPOSTA[a] === b;
