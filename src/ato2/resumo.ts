import { getEstado } from '../core/estado';
import { interpolar } from '../narrativa/capitulo';

/**
 * Fase 8: o resumo do "Fim do Ato II": aldeões salvos, a sentinela (emboscada ou não), como venceu
 * Bashmu, o destino dos prisioneiros e o gesto para o par.
 */
export function resumoDoAto2(): string[] {
  const c = getEstado().campanha;
  const tem = (f: string) => c.flags.includes(f);
  const salvos = c.contadores.aldeoes_salvos ?? 0;
  const linhas = [
    salvos === 0 ? 'Você não conseguiu tirar ninguém das casas em chamas.' : salvos === 1 ? 'Você salvou um morador das casas em chamas.' : 'Você salvou dois moradores das casas em chamas.',
    tem('emboscada') ? 'Você emboscou a sentinela.' : 'Você enfrentou a sentinela de frente.',
    tem('finta_bashmu') ? 'Você enganou Bashmu e o venceu.' : 'Você venceu Bashmu na força.',
    tem('prisioneiros:executados') ? 'Os prisioneiros não saíram vivos da praça.'
      : tem('prisioneiros:julgados') ? 'Fülmun vai decidir o destino dos prisioneiros.'
        : tem('prisioneiros:libertados') ? 'Você deixou os prisioneiros irem embora.' : null,
    tem('gesto_par:olhos') ? 'Você fechou os olhos {par:dela|dele}.'
      : tem('gesto_par:capa') ? 'Você {par:a|o} cobriu com a sua capa.'
        : tem('gesto_par:prece') ? 'Você rezou por {par:ela|ele}.' : null,
  ];
  return linhas.filter((l): l is string => !!l).map((l) => interpolar(l));
}
