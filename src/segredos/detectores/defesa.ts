/**
 * Fase 6D · gatilho `defesa`: na luta dos ratos, só a guarda ("Aguardar") nos 3 primeiros turnos.
 *
 * Arquivo puro (sem imports): os testes de unidade importam direto.
 */
export const COMANDO_DEFENDER = 'aguardar';
export const TURNOS_DEFESA = 3;

export class DetectorDefesa {
  private turnos = 0;
  private valendo = true;
  /** O comando do turno do herói (no fim do turno); true no fim do 3º turno só de defesa. */
  turno(comando: string): boolean {
    if (!this.valendo) return false;
    if (comando !== COMANDO_DEFENDER) { this.valendo = false; return false; }
    this.turnos++;
    if (this.turnos === TURNOS_DEFESA) { this.valendo = false; return true; }
    return false;
  }
}
