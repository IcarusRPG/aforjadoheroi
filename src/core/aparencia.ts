import { existeAssetCache, src, type Genero } from './assets';
import type { Campanha, Personagem } from './estado';

/**
 * Fase 6E: a aparência do herói. Antes da Forja ele usa a roupa comum; depois (no momento da
 * transformação, Ato I · Parte 6), a roupa da classe, em tudo: bustos com expressões, chibi do mapa,
 * folha lateral, batalha, ficha, saves, Caderno. Todo caminho de imagem do herói sai DAQUI.
 *
 * Arquivos (scripts/prepare-herois.mjs e npm run sprites):
 * - busto:   img/retratos/herois/<raca>-<m|f>-<roupa>[-<expressão>].webp
 * - chibi:   sprites/chibi-<raca>-<m|f>[-<classe>].png   (a roupa comum sem sufixo)
 * - lateral: sprites/lateral-<raca>-<m|f>[-<classe>].png
 * - batalha: img/batalha/herois/<raca>-<m|f>[-<classe>].{png,json} (as de classe ainda não chegaram)
 * - retrato de corpo inteiro (criação, cura da Forja, "Em breve"): img/herois/<raca>-<m|f>-<roupa>.webp
 * O id da roupa é o id interno da classe (o "paladino" serve à paladina: o nome feminino fica só nos
 * originais). Arquivo faltando: o busto cai para o normal da mesma roupa e, depois, para o comum; o
 * sprite de classe cai para o comum. Nunca fica uma imagem vazia.
 */

export const CLASSES_ROUPA = ['guerreiro', 'paladino', 'ladino', 'monge', 'arcanista'] as const;
export type Roupa = 'comum' | (typeof CLASSES_ROUPA)[number];
export const ROUPAS: Roupa[] = ['comum', ...CLASSES_ROUPA];
export const EXPRESSOES = ['normal', 'choque', 'determinado', 'dor', 'raiva'] as const;
export type Expressao = (typeof EXPRESSOES)[number];

const ehRoupa = (r: unknown): r is Roupa => typeof r === 'string' && (ROUPAS as string[]).includes(r);
/** A roupa da classe do herói (a comum se a classe não tem roupa). */
export const roupaDaClasse = (classe: string | null | undefined): Roupa => (ehRoupa(classe) && classe !== 'comum' ? classe : 'comum');

/* ---------- MODO DEV: forçar a roupa (só nesta sessão; não vai para o save) ---------- */
let forcada: 'comum' | 'classe' | null = null;
export function forcarRoupa(r: 'comum' | 'classe' | null): void { forcada = r; }
export const roupaForcada = () => forcada;

/** A roupa que o herói veste agora. */
export function roupaDe(p: Pick<Personagem, 'classe' | 'roupa'> | null | undefined): Roupa {
  if (!p) return 'comum';
  if (forcada) return forcada === 'comum' ? 'comum' : roupaDaClasse(p.classe);
  return p.roupa && p.roupa !== 'comum' ? roupaDaClasse(p.classe) : 'comum';
}

/**
 * Saves sem o campo `roupa` (de antes da Fase 6E): com o Ato I concluído (ato ≥ 2) ou já forjado, a
 * roupa da classe; antes, a comum.
 */
export function roupaInicial(p: Personagem, c: Pick<Campanha, 'ato' | 'flags'> | null | undefined): Roupa {
  if (ehRoupa(p.roupa)) return p.roupa;
  const depois = !!c && (c.ato >= 2 || (c.ato === 1 && c.flags?.includes('forjado')));
  return depois ? roupaDaClasse(p.classe) : 'comum';
}

/* ---------- caminhos (para quem ainda não tem um herói: criação, saves, MODO DEV) ---------- */
interface Corpo { raca: string; genero: Genero }
const sufixo = (roupa: Roupa) => (roupa === 'comum' ? '' : `-${roupa}`);
export const caminhoBusto = (c: Corpo, roupa: Roupa, expressao?: string | null) =>
  `img/retratos/herois/${c.raca}-${c.genero}-${roupa}${expressao && expressao !== 'normal' ? `-${expressao}` : ''}.webp`;
export const caminhoChibi = (c: Corpo, roupa: Roupa) => `sprites/chibi-${c.raca}-${c.genero}${sufixo(roupa)}.png`;
export const caminhoLateral = (c: Corpo, roupa: Roupa) => `sprites/lateral-${c.raca}-${c.genero}${sufixo(roupa)}.png`;
export const caminhoBatalha = (c: Corpo, roupa: Roupa) => `img/batalha/herois/${c.raca}-${c.genero}${sufixo(roupa)}`;
export const caminhoRetrato = (c: Corpo, roupa: Roupa) => `img/herois/${c.raca}-${c.genero}-${roupa}.webp`;

/** A ordem de queda de um busto: a expressão na roupa → o normal da roupa → o normal comum. */
export function cadeiaBusto(c: Corpo, roupa: Roupa, expressao?: string | null): string[] {
  const lista = [caminhoBusto(c, roupa, expressao), caminhoBusto(c, roupa), caminhoBusto(c, 'comum')];
  return [...new Set(lista)];
}

/** O primeiro caminho da lista que existe (o último, se nenhum existir: o comum sempre existe). */
export async function primeiroQueExiste(caminhos: string[]): Promise<string> {
  for (const c of caminhos.slice(0, -1)) if (await existeAssetCache(c, 'image')) return c;
  return caminhos[caminhos.length - 1];
}

/**
 * Põe um busto num <img> já com a queda: se a imagem falhar, tenta a próxima da cadeia. `data-retrato`
 * fica com o caminho que está na tela.
 */
export function ligarBusto(img: HTMLImageElement, caminhos: string[]): HTMLImageElement {
  let i = 0;
  const por = () => { img.src = src(caminhos[i]); img.dataset.retrato = caminhos[i]; };
  img.onerror = () => { if (i < caminhos.length - 1) { i++; por(); } else img.onerror = null; };
  por();
  return img;
}

export interface Aparencia {
  roupa: Roupa;
  /** Caminho direto do busto (sem checar se existe). */
  busto(expressao?: string | null): string;
  /** A cadeia de queda do busto. */
  bustos(expressao?: string | null): string[];
  /** O busto que existe (com a queda). */
  bustoResolvido(expressao?: string | null): Promise<string>;
  sprite: string;
  /** O chibi que existe: o da roupa ou, sem ele, o comum. */
  spriteResolvido(): Promise<string>;
  lateral: string;
  lateralResolvida(): Promise<string>;
  /** Folha de batalha (sem extensão): a da classe quando existir; até lá, a comum. */
  batalhaResolvida(): Promise<string>;
  retrato: string;
}

/** A aparência do herói em jogo (ou de um herói qualquer: criação, saves, MODO DEV). */
export function aparenciaDoHeroi(e: { personagem: (Corpo & Pick<Personagem, 'classe' | 'roupa'>) | null } | null, roupaPedida?: Roupa): Aparencia | null {
  const p = e?.personagem;
  if (!p) return null;
  const roupa = roupaPedida ?? roupaDe(p);
  const comSprite = async (fn: (c: Corpo, r: Roupa) => string) =>
    roupa === 'comum' || !(await existeAssetCache(fn(p, roupa), 'image')) ? fn(p, 'comum') : fn(p, roupa);
  return {
    roupa,
    busto: (x) => caminhoBusto(p, roupa, x),
    bustos: (x) => cadeiaBusto(p, roupa, x),
    bustoResolvido: (x) => primeiroQueExiste(cadeiaBusto(p, roupa, x)),
    sprite: caminhoChibi(p, roupa),
    spriteResolvido: () => comSprite(caminhoChibi),
    lateral: caminhoLateral(p, roupa),
    lateralResolvida: () => comSprite(caminhoLateral),
    batalhaResolvida: async () => {
      if (roupa === 'comum') return caminhoBatalha(p, 'comum');
      return (await existeAssetCache(`${caminhoBatalha(p, roupa)}.png`, 'image')) ? caminhoBatalha(p, roupa) : caminhoBatalha(p, 'comum');
    },
    retrato: caminhoRetrato(p, roupa),
  };
}
