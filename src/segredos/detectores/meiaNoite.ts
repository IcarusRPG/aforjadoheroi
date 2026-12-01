/**
 * Fase 6D · gatilho `meia-noite`: jogando com o relógio do aparelho entre 00:00 e 00:05.
 *
 * Arquivo puro (sem imports): os testes de unidade importam direto.
 */
export const INTERVALO_MEIA_NOITE = 30_000;
export const ehMeiaNoite = (d: Date): boolean => d.getHours() === 0 && d.getMinutes() <= 5;
