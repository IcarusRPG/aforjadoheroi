/**
 * Fase 6D · gatilho `paciencia`: 3 minutos sem tocar em nada (sem MENU aberto e com a aba visível).
 *
 * Arquivo puro (sem imports): os testes de unidade importam direto.
 */
export const OCIOSO_MS = 180_000;

export class DetectorPaciencia {
  private ocioso = 0;
  /** Qualquer toque, clique ou tecla zera. */
  mexeu(): void { this.ocioso = 0; }
  /** Passou `ms`; `conta` = a tela vale (jogo em andamento, aba visível, sem MENU). true aos 3 min. */
  passar(ms: number, conta: boolean): boolean {
    if (!conta) return false;
    this.ocioso += ms;
    if (this.ocioso >= OCIOSO_MS) { this.ocioso = 0; return true; }
    return false;
  }
  get segundos(): number { return Math.floor(this.ocioso / 1000); }
}
