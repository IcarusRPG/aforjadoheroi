/**
 * Fase 6D · gatilho `konami` (só na tela de título):
 * - teclado: ↑ ↑ ↓ ↓ ← → ← → B A;
 * - toque: 8 deslizes do dedo na mesma ordem e depois 2 toques na logo do jogo.
 * Cada passo em até 2 s depois do anterior.
 *
 * Arquivo puro (sem imports): os testes de unidade importam direto.
 */

export type PassoKonami = 'cima' | 'baixo' | 'esquerda' | 'direita' | 'b' | 'a' | 'logo';

const SETAS: PassoKonami[] = ['cima', 'cima', 'baixo', 'baixo', 'esquerda', 'direita', 'esquerda', 'direita'];
export const INTERVALO_KONAMI = 2000;

/** Tecla do teclado → passo (ou null). */
export function passoDaTecla(key: string): PassoKonami | null {
  const k = key.toLowerCase();
  if (k === 'arrowup') return 'cima';
  if (k === 'arrowdown') return 'baixo';
  if (k === 'arrowleft') return 'esquerda';
  if (k === 'arrowright') return 'direita';
  if (k === 'b') return 'b';
  if (k === 'a') return 'a';
  return null;
}

/** Deslize do dedo (dx, dy em px) → direção, se for um deslize de verdade (≥ 40 px, mais reto que torto). */
export function passoDoDeslize(dx: number, dy: number): PassoKonami | null {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (Math.max(ax, ay) < 40) return null;
  if (ax > ay * 1.5) return dx < 0 ? 'esquerda' : 'direita';
  if (ay > ax * 1.5) return dy < 0 ? 'cima' : 'baixo';
  return null;
}

function prefixoValido(f: PassoKonami[]): boolean {
  if (f.length > 10) return false;
  for (let i = 0; i < Math.min(8, f.length); i++) if (f[i] !== SETAS[i]) return false;
  if (f.length <= 8) return true;
  // Final: B A no teclado, ou dois toques na logo.
  const fim = f.slice(8);
  if (fim[0] === 'b') return fim[1] === undefined || fim[1] === 'a';
  if (fim[0] === 'logo') return fim[1] === undefined || fim[1] === 'logo';
  return false;
}

export class DetectorKonami {
  private feitos: PassoKonami[] = [];
  private ultimo = -Infinity;

  /** Mais um passo no instante `t` (ms); true quando o código fecha. */
  passo(p: PassoKonami, t: number): boolean {
    if (t - this.ultimo > INTERVALO_KONAMI) this.feitos = [];
    this.ultimo = t;
    this.feitos.push(p);
    // Um passo errado recomeça, aproveitando o que ainda for um começo válido.
    while (this.feitos.length && !prefixoValido(this.feitos)) this.feitos.shift();
    if (this.feitos.length === 10) { this.feitos = []; return true; }
    return false;
  }
}
