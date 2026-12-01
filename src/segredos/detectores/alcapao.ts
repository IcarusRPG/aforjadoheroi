/**
 * Fase 6D · gatilho `alcapao`: 10 batidas na parede invisível, cada uma depois de se afastar 1 passo.
 *
 * Arquivo puro (sem imports): os testes de unidade importam direto.
 */
export const BATIDAS = 10;
/** Um passo do herói na fase lateral (px do painel). */
export const PASSO_LATERAL = 40;

export class DetectorParede {
  private batidas = 0;
  /** Começa longe da parede: a primeira batida já conta. */
  private afastado = true;
  /** A cada quadro: `x` do herói, `parede` (x da parede) e se ele está empurrando contra ela. */
  quadro(x: number, parede: number, empurrando: boolean): boolean {
    if (x >= parede + PASSO_LATERAL) this.afastado = true;
    if (empurrando && x <= parede + 1 && this.afastado) {
      this.afastado = false;
      this.batidas++;
      if (this.batidas >= BATIDAS) { this.batidas = 0; return true; }
    }
    return false;
  }
  get contagem(): number { return this.batidas; }
}
