/**
 * Fase 6D · gatilho `artho`: 7 toques no busto do Artho em até 4 s, durante uma fala dele.
 *
 * Arquivo puro (sem imports): os testes de unidade importam direto.
 */
export const TOQUES_ARTHO = 7;
export const JANELA_ARTHO = 4000;

export class DetectorToques {
  private toques: number[] = [];
  private readonly quantos: number;
  private readonly janela: number;
  constructor(quantos = TOQUES_ARTHO, janela = JANELA_ARTHO) { this.quantos = quantos; this.janela = janela; }
  /** Um toque no instante `t` (ms); true no 7º toque dentro da janela. */
  tocar(t: number): boolean {
    this.toques.push(t);
    this.toques = this.toques.filter((x) => t - x <= this.janela);
    if (this.toques.length >= this.quantos) { this.toques = []; return true; }
    return false;
  }
  zerar(): void { this.toques = []; }
}
