import PODERES_JSON from '../data/poderes-concedidos.json';
import ORIGENS_JSON from '../data/origens.json';
import { aparenciaDoHeroi, ligarBusto } from '../core/aparencia';
import { classePorId, nomeDaClasse } from '../core/classes';
import { ATRIBUTOS, atributosDe, getEstado, type Atributo } from '../core/estado';
import { PERICIAS, atributoDaPericia, atributosFicha, baseFicha, bonusPericia, defesaDe, nivelDe, type IdPericia } from '../core/pericias';
import { pmAtual, pmMaxAtual, pvAtual, pvMaxAtual } from '../core/progresso';
import { racaPorId } from '../core/regras';
import { abrirModal, h } from '../core/ui';
import { dadosDeus } from '../narrativa/capitulo';
import { CLASSES3, MAGIAS, VOTOS, atributoLuta, perfilAtaque, treinadas, type IdClasse } from '../regras/nivel3';
import { painelEquipado } from './inventario';

/**
 * Fase 6G · a ficha completa no MENU, em abas: Resumo · Atributos · Perícias · Poderes · Magias (só
 * Arcanista) · Equipamento.
 */

type Aba = 'resumo' | 'atributos' | 'pericias' | 'poderes' | 'magias' | 'equipamento';
const NOMES: Record<Aba, string> = { resumo: 'Resumo', atributos: 'Atributos', pericias: 'Perícias', poderes: 'Poderes', magias: 'Magias', equipamento: 'Equipamento' };
const NOMES_ATR: Record<Atributo, string> = { FOR: 'Força', DES: 'Destreza', CON: 'Constituição', INT: 'Inteligência', SAB: 'Sabedoria', CAR: 'Carisma' };
const PODERES_DE = (PODERES_JSON as unknown as { deuses: Record<string, { id: string; nome: string; descricao: string }[]> }).deuses;
const ORIGENS = ((ORIGENS_JSON as unknown as { origens?: { id: string; nome: string; poder?: { nome: string; descricao: string } }[] }).origens ?? []);
const sinal = (n: number) => (n < 0 ? `−${Math.abs(n)}` : `+${n}`);

export function abrirFicha(abaInicial: Aba = 'resumo'): void {
  const e = getEstado();
  const p = e.personagem;
  if (!p) return;
  const classe = classePorId(p.classe);
  const c3 = p.classe && p.classe in CLASSES3 ? CLASSES3[p.classe as IdClasse] : null;
  const abas: Aba[] = ['resumo', 'atributos', 'pericias', 'poderes', ...(p.classe === 'arcanista' && nivelDe(p) >= 3 ? ['magias' as const] : []), 'equipamento'];
  const painel = h('div', { class: 'ficha-painel', role: 'tabpanel' });
  const botoes = abas.map((a) => {
    const b = h('button', { type: 'button', class: 'btn ficha-aba', role: 'tab', 'data-aba': a, 'aria-selected': 'false' }, NOMES[a]) as HTMLButtonElement;
    b.addEventListener('click', () => mostrar(a));
    return b;
  });
  const corpo = h('div', { class: 'ficha' }, h('div', { class: 'ficha-abas', role: 'tablist' }, ...botoes), painel);

  /**
   * Fase 8B: o ataque corpo a corpo e o dano, com o atributo de cada um ("Luta (DES) +5", "1d4 + DES").
   * Antes da Forja, a Bicuda; no nível 3, as armas da relíquia.
   */
  function ataqueEDano(p2: NonNullable<typeof p>): [string, string][] {
    const luta = bonusPericia(p2, 'luta').total;
    const b = baseFicha(p2);
    if (!b) {
      const atr = atributoLuta(p2.classe);
      return [['Ataque', `Bicuda · Luta (${atr}) ${sinal(luta)}`], ['Dano', `1d4 + ${atr} (${sinal(atributosDe(p2)[atr])})`]];
    }
    const perfil = perfilAtaque(b);
    const a = atributosFicha(p2);
    const atrLuta = atributoLuta(p2.classe);
    const troca = perfil.atributo !== atrLuta ? a[perfil.atributo] - a[atrLuta] : 0;
    const arma = perfil.armas[0];
    const unicos = perfil.armas.map((x) => x.nome).filter((x, k, l) => l.indexOf(x) === k);
    // As duas adagas do Ladino: "Adagas".
    const nomes = unicos.length === 1 && perfil.armas.length > 1 ? `${unicos[0]}s` : unicos.join(' e ');
    const duas = perfil.armas.length > 1 ? ' (cada uma)' : '';
    return [
      ['Ataque', `${nomes} · Luta (${perfil.atributo}) ${sinal(luta + troca)}`],
      ['Dano', `${arma.qtd}d${arma.lados} + ${perfil.danoBase} (${sinal(perfil.danoAtributo)})${perfil.danoExtra ? ` + ${perfil.danoExtra}` : ''}${duas}`],
    ];
  }

  function mostrar(a: Aba) {
    for (const b of botoes) b.setAttribute('aria-selected', String(b.dataset.aba === a));
    painel.dataset.aba = a;
    painel.replaceChildren(...conteudo(a));
  }

  function conteudo(a: Aba): Node[] {
    const p2 = getEstado().personagem!;
    if (a === 'resumo') {
      const d = dadosDeus(getEstado().campanha.divindade);
      const linhas: [string, string][] = [
        ['Raça', racaPorId(p2.raca)?.nome ?? p2.raca],
        ['Classe', classe ? nomeDaClasse(classe, p2.genero) : '—'],
        ['Divindade', d?.nome ?? '—'],
        ['Nível', String(nivelDe(p2))],
        ['PV', `${pvAtual()} / ${pvMaxAtual()}`],
        ['PM', `${pmAtual()} / ${pmMaxAtual()}`],
        ['Defesa', String(defesaDe(p2))],
        ...ataqueEDano(p2),
      ];
      return [
        h('div', { class: 'ficha-resumo-topo' },
          ligarBusto(h('img', { class: 'ficha-busto', alt: '', draggable: 'false' }) as HTMLImageElement, aparenciaDoHeroi(getEstado())!.bustos()),
          h('p', { class: 'ficha-nome' }, h('strong', {}, p2.nome))),
        h('table', { class: 'ficha-tabela' }, h('tbody', {}, ...linhas.map(([k, v]) => h('tr', { 'data-linha': k }, h('th', {}, k), h('td', { class: 'num' }, v))))),
      ];
    }
    if (a === 'atributos') {
      const base = atributosDe(p2);
      const ficha = atributosFicha(p2);
      const bencao = p2.bonusPermanentes?.atributos ?? {};
      return [h('table', { class: 'ficha-tabela' }, h('tbody', {}, ...ATRIBUTOS.map((at) => {
        const marcas = [
          (bencao as Record<string, number>)[at] ? `Alétris ${sinal((bencao as Record<string, number>)[at])}` : null,
          ficha[at] !== base[at] ? `Aumento ${sinal(ficha[at] - base[at])}` : null,
        ].filter(Boolean).join(' · ');
        return h('tr', { 'data-atributo': at }, h('th', {}, `${NOMES_ATR[at]} (${at})`), h('td', { class: 'num' }, sinal(ficha[at])), h('td', {}, marcas ? h('span', { class: 'ficha-marca' }, marcas) : ''));
      })))];
    }
    if (a === 'pericias') {
      const b = baseFicha(p2);
      const t = b ? treinadas(b) : new Map<string, string>();
      const ids = (Object.keys(PERICIAS) as IdPericia[]).sort((x, y) => PERICIAS[x].nome.localeCompare(PERICIAS[y].nome, 'pt'));
      return [h('table', { class: 'ficha-tabela' }, h('tbody', {}, ...ids.map((id) => h('tr', { 'data-pericia': id, class: t.has(id) ? 'treinada' : '' },
        h('td', {}, PERICIAS[id].nome), h('td', {}, atributoDaPericia(p2, id)), h('td', {}, t.has(id) ? 'Treinada' : ''), h('td', { class: 'num' }, sinal(bonusPericia(p2, id).total))))))];
    }
    if (a === 'poderes') {
      const grupo = (titulo: string, itens: { nome: string; texto: string }[]) => itens.length
        ? [h('h3', { class: 'ficha-grupo', 'data-grupo': titulo }, titulo), ...itens.map((x) => h('div', { class: 'ficha-poder' }, h('strong', {}, x.nome), h('p', {}, x.texto)))] : [];
      const raca = racaPorId(p2.raca) as { nome: string; naPratica?: string } | null;
      const origem = ORIGENS.find((o) => o.id === p2.origem);
      const concedidos = (getEstado().campanha.poderes ?? []).map((id) => Object.values(PODERES_DE).flat().find((x) => x.id === id)).filter(Boolean) as { nome: string; descricao: string }[];
      const e3 = nivelDe(p2) >= 3 ? p2.nivel3 : null;
      const deClasse = [
        ...(c3 && nivelDe(p2) >= 3 ? c3.habilidades.map((x) => ({ nome: x.nome, texto: x.resumo })) : []),
        ...(e3 && c3 ? e3.poderes.map((id) => c3.poderes.find((x) => x.id === id)!).filter(Boolean).map((x) => ({ nome: x.id === 'aumento-de-atributo' && e3.atributo ? `${x.nome} (${e3.atributo})` : x.nome, texto: x.texto })) : []),
        ...(e3?.voto ? [{ nome: `${VOTOS[e3.voto].nome}: ${VOTOS[e3.voto].habilidade.nome}`, texto: VOTOS[e3.voto].habilidade.texto }] : []),
      ];
      return [
        ...grupo('Raça', raca?.naPratica ? [{ nome: raca.nome, texto: raca.naPratica }] : []),
        ...grupo('Origem', origem?.poder ? [{ nome: origem.poder.nome, texto: origem.poder.descricao }] : []),
        ...grupo('Divindade', concedidos.map((x) => ({ nome: x.nome, texto: x.descricao }))),
        ...grupo('Classe', deClasse),
        ...grupo('Bênçãos de Alétris', (p2.bencaosAletris ?? []).map((x) => ({ nome: x.recompensa, texto: x.local }))),
      ];
    }
    if (a === 'magias') {
      const ms = (p2.nivel3?.magias ?? []).map((id) => MAGIAS.find((m) => m.id === id)!).filter(Boolean);
      return ms.map((m) => h('div', { class: 'ficha-poder', 'data-magia': m.id }, h('strong', {}, `${m.nome} · ${m.custo} PM`),
        h('p', {}, `${m.escola} · ${m.execucao} · ${m.alcance} · ${m.alvo} · ${m.duracao}${m.resistencia ? ` · ${m.resistencia}` : ''}`), h('p', {}, m.texto)));
    }
    return [h('div', { class: 'inventario' }, painelEquipado())];
  }

  mostrar(abas.includes(abaInicial) ? abaInicial : 'resumo');
  abrirModal('Ficha', corpo, 'Fechar');
}
