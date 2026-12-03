import { forcarRoupa, roupaForcada } from '../core/aparencia';
import { normalizarBencaos } from '../segredos/bonus';
import { audio } from '../core/audio';
import { atualizarCampanha, getEstado } from '../core/estado';
import { pmMaxAtual, pvMaxAtual } from '../core/progresso';
import { irPara, telaAtual } from '../core/telas';
import { avisar } from '../core/toasts';
import { abrirModal, h } from '../core/ui';
import { IDS_BENCAOS, type IdBencao } from '../segredos/bonus';
import { descoberta, disparar } from '../segredos/registro';
import { editorDev, ligarEditorDev, pularCena } from './modo';

/**
 * Fase 6E · Ferramentas DEV (no MENU, durante o jogo em MODO DEV): curar, +100 Reais, pular a cena, ir
 * para outro ponto de início, as flags (liga/desliga), as Bênçãos de Alétris (ver, disparar e zerar),
 * grades e colisões (?editor=1 na hora) e forçar a roupa.
 */
export function abrirFerramentasDev(fecharMenu: () => void): void {
  audio.sfx('ui-click');
  let fechar = () => {};
  const corpo = h('div', { class: 'dev-ferramentas' });
  const acao = (rotulo: string, fn: () => void, nome: string) => {
    const b = h('button', { type: 'button', class: 'btn dev-ferramenta', 'data-dev': nome }, rotulo);
    b.addEventListener('click', () => { audio.sfx('ui-click'); fn(); });
    return b;
  };
  /** Recarrega a tela atual (o que a tela lê ao entrar: roupa, editor). */
  const refazerTela = () => { const t = telaAtual(); if (t) void irPara(t, undefined, { duracao: 200 }); };

  function desenhar() {
    const c = getEstado().campanha;
    const p = getEstado().personagem;
    const bencaos = h('div', { class: 'dev-bencaos' }, ...IDS_BENCAOS.map((id: IdBencao) => {
      const b = h('button', { type: 'button', class: 'dev-alternar', 'aria-pressed': String(descoberta(id)), 'data-dev': `bencao-${id}` }, id);
      b.addEventListener('click', () => { fechar(); fecharMenu(); disparar(id); });
      return b;
    }));
    const flags = h('div', { class: 'dev-flags' }, ...[...new Set(c.flags)].sort().map((f) => {
      const b = h('button', { type: 'button', class: 'dev-alternar', 'aria-pressed': 'true', 'data-dev': `flag-${f}` }, f);
      b.addEventListener('click', () => {
        const ligada = getEstado().campanha.flags.includes(f);
        atualizarCampanha({ flags: ligada ? getEstado().campanha.flags.filter((x) => x !== f) : [...getEstado().campanha.flags, f] });
        b.setAttribute('aria-pressed', String(!ligada));
      });
      return b;
    }));
    const novaFlag = h('input', { type: 'text', class: 'dev-texto', placeholder: 'nova flag', 'data-dev': 'nova-flag', autocomplete: 'off' }) as HTMLInputElement;
    novaFlag.addEventListener('change', () => {
      const f = novaFlag.value.trim();
      if (f && !getEstado().campanha.flags.includes(f)) atualizarCampanha({ flags: [...getEstado().campanha.flags, f] });
      desenhar();
    });
    const roupa = roupaForcada();
    corpo.replaceChildren(
      h('div', { class: 'dev-ferramentas-grade' },
        acao('Curar PV e PM', () => {
          atualizarCampanha({ pvAtual: pvMaxAtual() });
          window.dispatchEvent(new CustomEvent('fdg:ficha'));
          avisar(`PV ${pvMaxAtual()} · PM ${pmMaxAtual()}`, 'toast-mais');
        }, 'curar'),
        acao('+100 Reais', () => { atualizarCampanha({ reais: getEstado().campanha.reais + 100 }); avisar(`${getEstado().campanha.reais} Reais`); }, 'reais'),
        acao('Pular a cena atual', () => { fechar(); fecharMenu(); if (!pularCena()) avisar('Nada para pular aqui.'); }, 'pular'),
        acao('Ir para outro ponto de início', () => { fechar(); fecharMenu(); void irPara('modoDev'); }, 'pontos'),
        acao(editorDev() ? 'Esconder grades e colisões' : 'Mostrar grades e colisões', () => { ligarEditorDev(!editorDev()); fechar(); fecharMenu(); refazerTela(); }, 'editor'),
        acao(`Roupa: ${roupa ?? 'automática'} → ${roupa === null ? 'comum' : roupa === 'comum' ? 'classe' : 'automática'}`, () => {
          forcarRoupa(roupa === null ? 'comum' : roupa === 'comum' ? 'classe' : null);
          fechar(); fecharMenu(); refazerTela();
        }, 'roupa'),
      ),
      h('h3', {}, `Bênçãos de Alétris (${p?.bencaosAletris?.length ?? 0} de ${IDS_BENCAOS.length})`),
      h('p', { class: 'dev-nota' }, 'Tocar dispara a bênção (só as que ainda não aconteceram).'),
      bencaos,
      acao('Zerar as bênçãos deste herói', () => {
        if (!p) return;
        p.bencaosAletris = [];
        p.bonusPermanentes = undefined;
        normalizarBencaos(p);
        atualizarCampanha({});
        window.dispatchEvent(new CustomEvent('fdg:ficha'));
        desenhar();
      }, 'zerar-bencaos'),
      h('h3', {}, `Flags (${c.flags.length})`),
      flags,
      novaFlag,
    );
  }
  desenhar();
  fechar = abrirModal('Ferramentas DEV', corpo, 'Fechar');
}
