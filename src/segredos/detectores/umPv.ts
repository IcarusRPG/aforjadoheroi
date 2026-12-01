/**
 * Fase 6D · gatilho `1pv`: vitória num combate de verdade com exatamente 1 PV.
 *
 * Arquivo puro (sem imports): os testes de unidade importam direto.
 */
export const venceuCom1Pv = (o: { vitoria: boolean; treino: boolean; pv: number }): boolean => o.vitoria && !o.treino && o.pv === 1;
