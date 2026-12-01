/**
 * Fase 6D · gatilho `dado`: 7 trocas de cor seguidas nas Opções, em até 10 s.
 *
 * Arquivo puro (sem imports): os testes de unidade importam direto.
 */
export const TROCAS = 7;
export const JANELA_TROCAS = 10_000;

export class DetectorTrocas {
  private trocas: number[] = [];
  private ultimo: string | null = null;
  /** A cor já escolhida ao abrir as Opções (a primeira troca parte dela). */
  inicio(id: string): void { this.ultimo = id; this.trocas = []; }
  /** O jogador escolheu o dado `id` no instante `t`; só conta se mudou de cor. */
  escolher(id: string, t: number): boolean {
    if (id === this.ultimo) return false;
    const primeira = this.ultimo === null;
    this.ultimo = id;
    if (primeira) return false;
    this.trocas.push(t);
    this.trocas = this.trocas.filter((x) => t - x <= JANELA_TROCAS);
    if (this.trocas.length >= TROCAS) { this.trocas = []; return true; }
    return false;
  }
}
