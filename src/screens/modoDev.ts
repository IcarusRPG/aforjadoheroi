import ITENS from '../data/itens.json';
import { caminhoBusto, roupaDaClasse, ligarBusto, cadeiaBusto, type Roupa } from '../core/aparencia';
import { src } from '../core/assets';
import { audio } from '../core/audio';
import { CLASSES, classePorId, nomeDaClasse } from '../core/classes';
import { ATRIBUTOS, type Atributo } from '../core/estado';
import { racaPorId } from '../core/regras';
import { irPara, type Tela } from '../core/telas';
import { registrarGanchos } from '../core/ganchos';
import { h } from '../core/ui';
import { dadosDeus } from '../narrativa/capitulo';
import { devPermitido, entrarModoDev, modoDevAtivo, sairModoDev } from '../dev/modo';
import {
  DADOS_DEV, DEUSES_DEV, RACAS_DEV, ajustesPadrao, atributosPadrao, comecarNoPonto, heroiAleatorio, heroiDoJogo, heroiPadrao,
  poderesDoDeus, pontoPorId, quantosPoderes, type AjustesDev, type HeroiDev, type PontoInicio,
} from '../dev/pontos';

/**
 * Fase 6E · a tela do MODO DEV: criar um herói na hora (com padrões e "Aleatório") e escolher onde
 * começar (os pontos de src/data/dev/pontos.json, com os ajustes de flags, relações, PV, PM, Reais e
 * itens). "Começar aqui" grava no slot DEV e vai para o ponto. Só para as contas de VITE_DEV_EMAILS.
 */

const ITENS_DEV = Object.entries(ITENS as Record<string, { nome: string; tipo: string }>);

export function telaModoDev(params?: unknown): Tela {
  // Sem permissão (convidado, outra conta): volta ao menu sem mostrar nada.
  if (!devPermitido()) {
    return { el: h('div', { class: 'tela-dev' }), aoEntrar() { void irPara('menu', undefined, { duracao: 0 }); } };
  }
  entrarModoDev();
  const prm = (params ?? {}) as { ponto?: string };
  let heroi: HeroiDev = heroiDoJogo() ?? heroiPadrao();
  let atributosEditaveis = false;
  let ponto: PontoInicio = pontoPorId(prm.ponto ?? '') ?? DADOS_DEV.pontos[0];
  let ajustes: AjustesDev = ajustesPadrao(ponto);

  const corpo = h('div', { class: 'dev-corpo' });
  const el = h('div', { class: 'tela-dev' },
    h('header', { class: 'dev-topo' },
      h('h1', {}, 'MODO DEV'),
      h('p', {}, 'Saves no slot DEV (local, fora da nuvem). Nada aqui conta para a jornada de verdade.')),
    corpo);

  /* ---------- campos ---------- */
  const campo = (rotulo: string, ...filhos: (Node | null)[]) => h('label', { class: 'dev-campo' }, h('span', { class: 'dev-rotulo' }, rotulo), ...filhos);
  const select = (valor: string, opcoes: [string, string][], aoMudar: (v: string) => void, nome: string) => {
    const s = h('select', { class: 'dev-select', name: nome, 'data-dev': nome }, ...opcoes.map(([v, t]) => h('option', { value: v, selected: v === valor }, t))) as HTMLSelectElement;
    s.value = valor;
    s.addEventListener('change', () => { aoMudar(s.value); audio.sfx('ui-click'); });
    return s;
  };
  const numero = (valor: number | null, aoMudar: (v: number | null) => void, nome: string, placeholder = '') => {
    const i = h('input', { type: 'number', inputmode: 'numeric', class: 'dev-numero', name: nome, 'data-dev': nome, value: valor === null ? '' : String(valor), placeholder }) as HTMLInputElement;
    i.addEventListener('change', () => aoMudar(i.value === '' ? null : Number(i.value)));
    return i;
  };
  const alternar = (rotulo: string, ligado: boolean, aoMudar: (v: boolean) => void, nome: string) => {
    const b = h('button', { type: 'button', class: 'dev-alternar', 'aria-pressed': String(ligado), 'data-dev': nome }, rotulo) as HTMLButtonElement;
    b.addEventListener('click', () => { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(v)); aoMudar(v); audio.sfx('ui-click'); });
    return b;
  };

  function roupaPrevia(): Roupa {
    const nivel = heroi.nivel ?? ponto.nivel;
    if (heroi.roupa === 'comum') return 'comum';
    if (heroi.roupa === 'classe' || nivel >= 3) return roupaDaClasse(heroi.classe);
    return 'comum';
  }

  /* ---------- criação rápida ---------- */
  function secaoHeroi(): HTMLElement {
    const busto = ligarBusto(h('img', { class: 'dev-busto', alt: '', draggable: 'false' }) as HTMLImageElement, cadeiaBusto(heroi, roupaPrevia()));
    busto.dataset.roupa = roupaPrevia();
    const combos = RACAS_DEV.flatMap((r) => (['m', 'f'] as const).map((g) => {
      const b = h('button', { type: 'button', class: 'dev-combo', 'aria-pressed': String(heroi.raca === r && heroi.genero === g), 'data-combo': `${r}-${g}` },
        h('img', { src: src(caminhoBusto({ raca: r, genero: g }, 'comum')), alt: '', draggable: 'false' }),
        h('span', {}, `${racaPorId(r)?.nome ?? r} ${g === 'm' ? '♂' : '♀'}`));
      b.addEventListener('click', () => { heroi = { ...heroi, raca: r, genero: g }; desenhar(); });
      return b;
    }));
    const classes = CLASSES.filter((c) => c.jogavelDemo).map((c) => [c.id, nomeDaClasse(c, heroi.genero)] as [string, string]);
    const deuses = DEUSES_DEV.map((d) => [d, dadosDeus(d)?.nome ?? d] as [string, string]);
    const lista = poderesDoDeus(heroi.divindade);
    const max = quantosPoderes(heroi.classe);
    const poderes = h('div', { class: 'dev-poderes' },
      alternar('Automáticos', heroi.poderes === null, (v) => { heroi = { ...heroi, poderes: v ? null : lista.slice(0, max).map((x) => x.id) }; desenhar(); }, 'poderes-auto'),
      ...(heroi.poderes === null ? [] : lista.map((pd) => alternar(pd.nome, heroi.poderes!.includes(pd.id), (v) => {
        const atual = heroi.poderes ?? [];
        heroi = { ...heroi, poderes: v ? [...atual, pd.id].slice(-max) : atual.filter((x) => x !== pd.id) };
        desenhar();
      }, `poder-${pd.id}`))));
    const atributos = h('div', { class: 'dev-atributos' },
      alternar('Padrão da classe', !atributosEditaveis, (v) => { atributosEditaveis = !v; if (v) heroi = { ...heroi, atributos: atributosPadrao(heroi.classe) }; desenhar(); }, 'atributos-padrao'),
      ...(atributosEditaveis ? ATRIBUTOS.map((a) => campo(a, numero(heroi.atributos[a], (v) => { heroi = { ...heroi, atributos: { ...heroi.atributos, [a as Atributo]: Math.max(-1, Math.min(4, v ?? 0)) } }; }, `atributo-${a}`))) : [
        h('p', { class: 'dev-nota' }, ATRIBUTOS.map((a) => `${a} ${heroi.atributos[a]}`).join(' · ')),
      ]));
    const aleatorio = h('button', { type: 'button', class: 'btn dev-aleatorio' }, 'Aleatório');
    aleatorio.addEventListener('click', () => { heroi = heroiAleatorio(); atributosEditaveis = false; audio.sfx('ui-confirm'); desenhar(); });
    const nome = h('input', { type: 'text', class: 'dev-texto', name: 'nome', 'data-dev': 'nome', value: heroi.nome, maxlength: '24', autocomplete: 'off' }) as HTMLInputElement;
    nome.addEventListener('input', () => { heroi = { ...heroi, nome: nome.value }; });
    return h('section', { class: 'dev-secao dev-heroi' },
      h('h2', {}, 'Herói'),
      h('div', { class: 'dev-heroi-grade' },
        h('figure', { class: 'dev-previa' }, busto,
          h('figcaption', {}, `${classePorId(heroi.classe) ? nomeDaClasse(classePorId(heroi.classe)!, heroi.genero) : ''} · roupa ${roupaPrevia()}`)),
        h('div', { class: 'dev-campos' },
          campo('Nome', nome),
          h('div', { class: 'dev-campo' }, h('span', { class: 'dev-rotulo' }, 'Raça e gênero'), h('div', { class: 'dev-combos' }, ...combos)),
          campo('Classe', select(heroi.classe, classes, (v) => { heroi = { ...heroi, classe: v, poderes: null, atributos: atributosEditaveis ? heroi.atributos : atributosPadrao(v) }; desenhar(); }, 'classe')),
          campo('Divindade', select(heroi.divindade, deuses, (v) => { heroi = { ...heroi, divindade: v, poderes: null }; desenhar(); }, 'divindade')),
          campo('Nível', select(String(heroi.nivel ?? 'auto'), [['auto', `do ponto (${ponto.nivel})`], ['1', '1 (antes da Forja)'], ['3', '3 (depois da Forja)']], (v) => { heroi = { ...heroi, nivel: v === 'auto' ? null : (Number(v) as 1 | 3) }; desenhar(); }, 'nivel')),
          campo('Roupa', select(heroi.roupa, [['auto', 'automática'], ['comum', 'comum'], ['classe', 'da classe']], (v) => { heroi = { ...heroi, roupa: v as HeroiDev['roupa'] }; desenhar(); }, 'roupa')),
          // Fase 6G: o par segue o gênero; aqui dá para forçar o outro (só para testar).
          campo('Forçar par', select(heroi.par, [['auto', `pelo gênero (${heroi.genero === 'f' ? 'Lino' : 'Nyme'})`], ['nyme', 'Nyme'], ['lino', 'Lino']], (v) => { heroi = { ...heroi, par: v as HeroiDev['par'] }; desenhar(); }, 'par')),
          h('div', { class: 'dev-campo' }, h('span', { class: 'dev-rotulo' }, 'Atributos'), atributos),
          h('div', { class: 'dev-campo' }, h('span', { class: 'dev-rotulo' }, `Poderes (${dadosDeus(heroi.divindade)?.nome ?? ''}, ${max})`), poderes),
          aleatorio)));
  }

  /* ---------- pontos de início ---------- */
  function secaoPontos(): HTMLElement {
    const grupos = DADOS_DEV.grupos.map((g) => h('div', { class: 'dev-grupo' },
      h('h3', {}, g.nome),
      h('div', { class: 'dev-pontos' }, ...DADOS_DEV.pontos.filter((pt) => pt.grupo === g.id).map((pt) => {
        const b = h('button', { type: 'button', class: 'dev-ponto', 'aria-pressed': String(pt.id === ponto.id), 'data-ponto': pt.id }, pt.nome);
        b.addEventListener('click', () => { ponto = pt; ajustes = ajustesPadrao(pt); audio.sfx('ui-click'); desenhar(); });
        return b;
      }))));
    const flags = [...new Set([...DADOS_DEV.flagsAjustaveis, ...ajustes.flags])];
    return h('section', { class: 'dev-secao dev-inicio' },
      h('h2', {}, 'Onde começar'),
      ...grupos,
      h('h3', { class: 'dev-ajustes-titulo' }, `Ajustes · ${ponto.nome}`),
      h('div', { class: 'dev-flags' }, ...flags.map((f) => alternar(f, ajustes.flags.includes(f), (v) => {
        ajustes = { ...ajustes, flags: v ? [...ajustes.flags, f] : ajustes.flags.filter((x) => x !== f) };
      }, `flag-${f}`))),
      h('div', { class: 'dev-linha' },
        ...DADOS_DEV.relacoesAjustaveis.map((id) => campo(`Relação ${id}`, numero(ajustes.relacoes[id] ?? 0, (v) => { ajustes = { ...ajustes, relacoes: { ...ajustes.relacoes, [id]: v ?? 0 } }; }, `relacao-${id}`))),
        campo('PV', numero(ajustes.pv, (v) => { ajustes = { ...ajustes, pv: v }; }, 'pv', 'cheio')),
        campo('PM', numero(ajustes.pm, (v) => { ajustes = { ...ajustes, pm: v }; }, 'pm', 'cheio')),
        campo('Reais', numero(ajustes.reais, (v) => { ajustes = { ...ajustes, reais: v ?? 0 }; }, 'reais'))),
      h('div', { class: 'dev-linha dev-itens' },
        ...ITENS_DEV.filter(([, i]) => i.tipo === 'cura' || i.tipo === 'chave').map(([id, i]) => campo(i.nome, numero(ajustes.itens[id] ?? 0, (v) => {
          const itens = { ...ajustes.itens };
          if (v && v > 0) itens[id] = v; else delete itens[id];
          ajustes = { ...ajustes, itens };
        }, `item-${id}`)))));
  }

  const comecar = h('button', { type: 'button', class: 'btn btn-principal dev-comecar' }, 'Começar aqui');
  comecar.addEventListener('click', () => { audio.sfx('ui-confirm'); comecarNoPonto(heroi, ponto, ajustes); });
  const sair = h('button', { type: 'button', class: 'btn dev-sair' }, 'Sair do MODO DEV');
  sair.addEventListener('click', () => { audio.sfx('ui-back'); sairModoDev(); void irPara('menu'); });

  function desenhar() {
    const rolagem = corpo.scrollTop;
    corpo.replaceChildren(secaoHeroi(), secaoPontos(), h('div', { class: 'dev-acoes' }, comecar, sair));
    corpo.scrollTop = rolagem;
  }
  desenhar();

  registrarGanchos({
    state: () => ({ tela: 'modoDev', devAtivo: modoDevAtivo(), heroi, ponto: ponto.id, ajustes }),
    devEscolherPonto: (id: string) => { const pt = pontoPorId(id); if (pt) { ponto = pt; ajustes = ajustesPadrao(pt); desenhar(); } },
  });

  return {
    el,
    aoEntrar() { requestAnimationFrame(() => el.classList.add('entrou')); },
  };
}
