import { aparenciaDoHeroi, ligarBusto } from '../core/aparencia';
import { src } from '../core/assets';
import { audio } from '../core/audio';
import { animacoesReduzidas, atualizarPersonagem, getEstado, temFlag, type Personagem } from '../core/estado';
import { abrirModal, esperar, h } from '../core/ui';
import { CLASSES3, ITENS_FORJA, OCUPADA, SELO_VINCULADA, TEXTO_PECA, TEXTO_RELIQUIA, classe3, type Equipado, type Espaco } from '../regras/nivel3';

/**
 * Fase 6G · o inventário vestido: o busto (o de classe depois da Forja, o comum antes) com os espaços do
 * corpo e das mãos em volta, cada um com o ícone do item ou um contorno tracejado. A mochila fica embaixo
 * (src/screens/pausa.ts › abrirItens). As relíquias nunca saem; a peça abençoada pode ser trocada no futuro.
 */

export const ICONE_ITEM = (icone: string, tam: 96 | 256 = 96) => `img/itens/${icone}${tam === 96 ? '-96' : ''}.webp`;
const VAZIO: Equipado = { corpo: null, maoPrincipal: null, maoSecundaria: null };

/** O que o herói veste (antes da Forja: nada). */
export function equipadoDe(p: Personagem | null | undefined): Equipado {
  return p?.equipado ?? VAZIO;
}

/** O equipamento da classe (o que a Forja veste). */
export const equipamentoDaClasse = (classe: string | null): Equipado => classe3(classe)?.equipado ?? VAZIO;

const ROTULOS: Record<Espaco, string> = { corpo: 'Corpo', maoPrincipal: 'Mão principal', maoSecundaria: 'Mão secundária' };
export function rotuloEspaco(p: Personagem | null | undefined, e: Espaco): string {
  const maos = p?.classe ? CLASSES3[p.classe as keyof typeof CLASSES3]?.maos : undefined;
  if (maos && e === 'maoPrincipal') return maos.principal;
  if (maos && e === 'maoSecundaria') return maos.secundaria;
  return ROTULOS[e];
}

/** O detalhe de um item: ícone grande, nome, tipo, números e o texto (relíquia: "Vinculada" e as 4 pedras). */
export function abrirDetalheItem(id: string): void {
  const it = ITENS_FORJA[id];
  if (!it) return;
  const reliquia = it.categoria === 'reliquia';
  const tolerancia = temFlag('caminho_tolerancia');
  const corpo = h('div', { class: 'item-detalhe', 'data-item': id },
    h('img', { class: 'item-detalhe-icone', src: src(ICONE_ITEM(it.icone, 256)), alt: '', draggable: 'false' }),
    h('p', { class: 'item-detalhe-nome' }, it.nome),
    h('p', { class: 'item-detalhe-tipo' }, it.tipo),
    h('ul', { class: 'item-detalhe-numeros' }, ...it.numeros.map((n) => h('li', {}, n))),
    reliquia ? h('div', { class: 'item-pedras', 'aria-label': 'As quatro pedras' },
      ...(['tolerancia', 'egide', 'verdade', 'preco'] as const).map((pd) =>
        h('span', { class: `forja-pedra pedra-${pd === 'preco' ? 'vermelha' : 'azul'}${pd === 'tolerancia' && tolerancia ? ' brilha' : ''}`, 'data-pedra': pd }))) : null,
    h('p', { class: 'item-detalhe-texto' }, reliquia ? TEXTO_RELIQUIA : TEXTO_PECA),
    reliquia ? h('p', { class: 'item-detalhe-selo' }, SELO_VINCULADA) : null);
  abrirModal(reliquia ? `${it.nome} · ${it.tipo}` : it.nome, corpo, 'Fechar');
}

/** O painel vestido (busto + espaços). `vazio`: mostra os espaços vazios (antes de vestir, na Forja). */
export function painelEquipado(o: { vazio?: boolean } = {}): HTMLElement {
  const e = getEstado();
  const p = e.personagem;
  const eq = o.vazio ? VAZIO : equipadoDe(p);
  const busto = ligarBusto(h('img', { class: 'equipado-busto', alt: p?.nome ?? '', draggable: 'false' }) as HTMLImageElement, aparenciaDoHeroi(e)!.bustos());
  const espacos = (['corpo', 'maoPrincipal', 'maoSecundaria'] as Espaco[]).map((esp) => {
    const id = eq[esp];
    const it = id && id !== OCUPADA ? ITENS_FORJA[id] : null;
    const ocupada = id === OCUPADA;
    const nomeOcupada = ocupada ? ITENS_FORJA[eq.maoPrincipal ?? '']?.tipo ?? '' : '';
    const quadro = h('button', {
      type: 'button',
      class: `espaco-quadro${it ? '' : ocupada ? ' ocupada' : ' vazio'}`,
      'data-quadro': esp,
      'aria-label': it ? `${rotuloEspaco(p, esp)}: ${it.nome}${it.categoria === 'reliquia' ? ` (${it.tipo})` : ''}` : ocupada ? `${rotuloEspaco(p, esp)}: ocupada (${nomeOcupada})` : `${rotuloEspaco(p, esp)}: vazio`,
    }, it ? h('img', { src: src(ICONE_ITEM(it.icone)), alt: '', draggable: 'false' })
      : ocupada && eq.maoPrincipal ? h('img', { src: src(ICONE_ITEM(ITENS_FORJA[eq.maoPrincipal].icone)), alt: '', draggable: 'false' }) : null) as HTMLButtonElement;
    if (it) quadro.addEventListener('click', () => { audio.sfx('ui-click'); abrirDetalheItem(it.id); });
    else quadro.disabled = !ocupada;
    return h('div', { class: 'espaco', 'data-espaco': esp, 'data-item': id ?? '' }, quadro,
      h('span', { class: 'espaco-rotulo' }, ocupada ? `${rotuloEspaco(p, esp)} · ocupada` : rotuloEspaco(p, esp)));
  });
  return h('div', { class: 'equipado' }, busto, ...espacos);
}

/**
 * Etapa 5 da Forja: os ícones voam do centro da tela para os espaços, primeiro a peça e depois a relíquia,
 * com um brilho. Grava `equipado` no save.
 */
export async function vestir(raiz: HTMLElement): Promise<void> {
  const p = getEstado().personagem!;
  const eq = equipamentoDaClasse(p.classe);
  const painel = painelEquipado({ vazio: true });
  raiz.replaceChildren(h('div', { class: 'inventario' }, painel));
  const reduz = animacoesReduzidas();
  const camada = h('div', { class: 'vestindo', 'aria-hidden': 'true' });
  document.body.append(camada);
  const ordem: Espaco[] = ['corpo', 'maoPrincipal', 'maoSecundaria'];
  for (const esp of ordem) {
    const id = eq[esp];
    if (!id) continue;
    const quadro = painel.querySelector<HTMLButtonElement>(`[data-quadro="${esp}"]`)!;
    if (id !== OCUPADA) {
      const it = ITENS_FORJA[id];
      const icone = h('img', { class: 'vestindo-icone', src: src(ICONE_ITEM(it.icone, 256)), alt: '' }) as HTMLImageElement;
      const alvo = quadro.getBoundingClientRect();
      icone.style.left = `${innerWidth / 2 - 48}px`;
      icone.style.top = `${innerHeight / 2 - 48}px`;
      camada.append(icone);
      audio.sfx('statue-glow', { ganho: 0.5 });
      if (!reduz) {
        await esperar(30);
        const dx = alvo.left + alvo.width / 2 - innerWidth / 2;
        const dy = alvo.top + alvo.height / 2 - innerHeight / 2;
        icone.style.transform = `translate(${dx}px, ${dy}px) scale(${alvo.width / 96})`;
        await esperar(950);
      }
      icone.remove();
      quadro.replaceChildren(h('img', { src: src(ICONE_ITEM(it.icone)), alt: '', draggable: 'false' }));
      quadro.classList.remove('vazio');
    } else {
      quadro.classList.remove('vazio');
      quadro.classList.add('ocupada');
      quadro.replaceChildren(h('img', { src: src(ICONE_ITEM(ITENS_FORJA[eq.maoPrincipal!].icone)), alt: '', draggable: 'false' }));
    }
    quadro.classList.add('chegou');
    quadro.parentElement!.dataset.item = id;
    if (!reduz) await esperar(250);
  }
  camada.remove();
  atualizarPersonagem({ equipado: { ...eq } });
  // Redesenha com os itens clicáveis.
  raiz.replaceChildren(h('div', { class: 'inventario' }, painelEquipado()));
}
