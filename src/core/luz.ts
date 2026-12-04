import { atualizarCampanha, getEstado, temFlag } from './estado';
import { nivelDe } from './pericias';
import { pmAtual } from './progresso';

/**
 * Fase 6G · a magia Luz na exploração: nas cenas escuras, o Arcanista que conhece Luz (nível 3) conjura um
 * círculo de luz em volta de si, como a tocha, durante a cena. Gasta 1 PM. Devolve se conjurou.
 */
export function conjurarLuz(): boolean {
  const p = getEstado().personagem;
  if (!p || !temFlag('forjado') || nivelDe(p) < 3 || !p.nivel3?.magias?.includes('luz')) return false;
  const pm = pmAtual();
  if (pm < 1) return false;
  atualizarCampanha({ pmAtual: pm - 1 });
  return true;
}
