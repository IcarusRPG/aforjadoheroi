import { ASSETS, src } from '../core/assets';
import { audio } from '../core/audio';
import { atualizarCampanha, getEstado } from '../core/estado';
import { pvAntesDaForjaDe } from '../core/pericias';
import { pvMaxAtual } from '../core/progresso';
import { irPara, type Tela } from '../core/telas';
import { textos } from '../core/textos';
import { botao, h } from '../core/ui';

/**
 * Game Over genérico (não é usado no Capítulo 01, que não tem morte): fundo com fade-in lento, música,
 * "Sua jornada termina aqui…" e os botões "Tentar novamente" (volta à última cena salva antes da
 * batalha, com os PV cheios) e "Voltar ao menu". Para conferir: ?tela=gameover.
 * Fase 8: no Ato II, com checkpoint, o botão vira "Continuar" e recomeça a batalha do checkpoint.
 */
export function telaGameOver(params?: unknown): Tela {
  const T = textos.gameOver;
  // Fase lateral do Ato I (regra do LEVANTE): "Continuar" volta ao início da parte, sem a flag levantou.
  const lateral = !!(params as { lateral?: boolean } | undefined)?.lateral;
  // Fase 8 (Ato II): "Continuar" recomeça a batalha do checkpoint, com os PV, PM e flags do começo dela.
  // Também vale ao abrir a tela solta (?tela=gameover) com um checkpoint no save.
  const cp = lateral ? null : getEstado().campanha.checkpoint ?? null;
  const checkpoint = !!cp && (!!(params as { checkpoint?: boolean } | undefined)?.checkpoint || getEstado().campanha.ato >= 2);
  const tentar = botao(lateral || checkpoint ? textos.cenas.continuar : T.tentar, () => {
    const c = getEstado().campanha;
    const p = getEstado().personagem;
    if (!p) return void irPara('menu');
    if (checkpoint && cp) {
      // Os PV do começo da batalha, no mínimo a metade (como na fase lateral): sem isso, quem chega ao
      // Bashmu com 3 PV ficaria preso num game over sem saída (os PV não voltam entre as batalhas 2, 3 e 4).
      const max = pvMaxAtual();
      const pv = cp.pv === null ? null : Math.min(max, Math.max(cp.pv, Math.ceil(max / 2)));
      atualizarCampanha({ pvAtual: pv, pmAtual: cp.pm, flags: [...cp.flags] });
      return void irPara('batalha', {
        batalha: cp.batalha, vitoria: cp.vitoria, derrota: cp.derrota, retorno: cp.retorno, checkpoint: true,
        emboscada: cp.flags.includes('emboscada') && cp.batalha === 'a2-sentinela',
      });
    }
    if (lateral && c.inicioParte) {
      const ini = c.inicioParte;
      // Os PV do começo da parte (no mínimo a metade, para a parte não ficar impossível de vencer).
      const max = pvAntesDaForjaDe(p);
      atualizarCampanha({
        parte: ini.parte, cena: 'inicio', modo: 'falas',
        pvAtual: Math.max(ini.pv ?? max, Math.ceil(max / 2)),
        flags: ini.flags.filter((f) => f !== 'levantou'),
        coletados: ini.coletados, contadores: ini.contadores,
        local: { tela: 'lateral' },
      });
      return void irPara('lateral');
    }
    atualizarCampanha({ cena: c.cenaAntesDaBatalha ?? c.cena, modo: 'escolhas', pvAtual: pvAntesDaForjaDe(p) });
    void irPara('capitulo');
  }, { classe: 'btn-principal' });
  const menu = botao(T.menu, () => void irPara('menu'), { som: 'ui-back' });
  const el = h('div', { class: 'tela-game-over' },
    h('img', { class: 'go-fundo', src: src(ASSETS.gameOver), alt: '', draggable: 'false' }),
    h('div', { class: 'go-veu' }),
    h('div', { class: 'go-conteudo' },
      h('p', { class: 'go-texto' }, T.texto),
      h('div', { class: 'go-botoes' }, tentar, menu)));
  return {
    el,
    aoEntrar() {
      if (new URLSearchParams(location.search).has('test')) {
        (window as unknown as { __fdg: unknown }).__fdg = { state: () => ({ tela: 'gameOver', musica: audio.estadoMusica(), checkpoint: checkpoint ? cp : null }) };
      }
      audio.tocarMusica(ASSETS.musica('game-over'), 1500);
      requestAnimationFrame(() => el.classList.add('entrou'));
      setTimeout(() => tentar.focus({ preventScroll: true }), 3200);
    },
  };
}
