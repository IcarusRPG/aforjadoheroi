import type { Atributo, MapaAtributos } from '../core/estado';

/**
 * Fase 6D: as bênçãos de Alétris guardadas no save (por jornada) e os bônus permanentes que elas dão.
 *
 * Os bônus ficam SEPARADOS dos valores base (`atributosFinais` nunca muda): em todo recálculo da ficha
 * (a Forja, a subida de nível, o carregamento do save) eles são somados DEPOIS dos valores da classe.
 *
 * Arquivo puro (só `import type`): os testes de unidade importam direto.
 */

export type IdBencao =
  | 'estrela' | 'konami' | 'circulos' | 'tempestade' | 'artho' | 'alcapao'
  | 'dado' | 'paciencia' | 'meia-noite' | 'nome' | 'defesa' | '1pv';

/** A ordem da página do Compêndio. */
export const IDS_BENCAOS: readonly IdBencao[] = [
  'estrela', 'konami', 'circulos', 'tempestade', 'artho', 'alcapao', 'dado', 'paciencia', 'meia-noite', 'nome', 'defesa', '1pv',
];

export type Recompensa =
  | { tipo: 'atributo'; atributo?: Atributo }
  | { tipo: 'pericia'; pericia: string; valor: number }
  | { tipo: 'pv'; valor: number }
  | { tipo: 'pm'; valor: number }
  | { tipo: 'defesa'; valor: number }
  | { tipo: 'dano-combate'; valor: number }
  | { tipo: 'item'; item: string }
  | { tipo: 'dado' }
  | { tipo: 'titulo'; reais: number };

/** O que cada gatilho dá (o atributo à escolha é decidido na tela da bênção). */
export const RECOMPENSAS: Record<IdBencao, Recompensa> = {
  estrela: { tipo: 'atributo' },
  konami: { tipo: 'atributo' },
  circulos: { tipo: 'pericia', pericia: 'acrobacia', valor: 1 },
  tempestade: { tipo: 'dano-combate', valor: 1 },
  artho: { tipo: 'item', item: 'pena-arco-iris' },
  alcapao: { tipo: 'pericia', pericia: 'vontade', valor: 1 },
  dado: { tipo: 'dado' },
  paciencia: { tipo: 'pv', valor: 2 },
  'meia-noite': { tipo: 'pm', valor: 1 },
  nome: { tipo: 'titulo', reais: 20 },
  defesa: { tipo: 'defesa', valor: 1 },
  '1pv': { tipo: 'atributo' },
};

export interface RegistroBencao {
  id: IdBencao;
  /** ISO 8601. */
  quando: string;
  /** Nome legível do lugar ("Füllmun — Praça do mercado", "Tela de título"…). */
  local: string;
  /** A recompensa por extenso ("+1 FOR", "Pena de Arco-íris"…). */
  recompensa: string;
  /** A frase de Alétris que apareceu (a página do Compêndio repete). */
  frase?: string;
}

export interface BonusPermanentes {
  atributos: MapaAtributos;
  /** Por id de perícia (src/core/pericias.ts): acrobacia, vontade… */
  pericias: Record<string, number>;
  pv: number;
  pm: number;
  defesa: number;
}

export const bonusVazio = (): BonusPermanentes => ({
  atributos: { FOR: 0, DES: 0, CON: 0, INT: 0, SAB: 0, CAR: 0 },
  pericias: {},
  pv: 0,
  pm: 0,
  defesa: 0,
});

const SIGLAS: readonly Atributo[] = ['FOR', 'DES', 'CON', 'INT', 'SAB', 'CAR'];
const numero = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

/** Personagem com os campos da Fase 6D (saves antigos ganham as listas vazias). Muda e devolve o mesmo objeto. */
export function normalizarBencaos<T extends object>(p: T): T & { bencaosAletris: RegistroBencao[]; bonusPermanentes: BonusPermanentes } {
  const q = p as T & { bencaosAletris?: unknown; bonusPermanentes?: Partial<BonusPermanentes> };
  const lista = Array.isArray(q.bencaosAletris)
    ? (q.bencaosAletris as RegistroBencao[]).filter((b) => b && typeof b.id === 'string' && IDS_BENCAOS.includes(b.id))
    : [];
  const b = q.bonusPermanentes ?? {};
  const base = bonusVazio();
  for (const a of SIGLAS) base.atributos[a] = numero(b.atributos?.[a]);
  for (const [k, v] of Object.entries(b.pericias ?? {})) if (numero(v)) base.pericias[k] = numero(v);
  base.pv = numero(b.pv);
  base.pm = numero(b.pm);
  base.defesa = numero(b.defesa);
  return Object.assign(q, { bencaosAletris: lista, bonusPermanentes: base });
}

export const jaTem = (p: { bencaosAletris?: RegistroBencao[] } | null | undefined, id: IdBencao): boolean =>
  !!p?.bencaosAletris?.some((b) => b.id === id);

/** Registra a bênção; false se ela já tinha acontecido nesta jornada (uma vez só). */
export function registrar(p: { bencaosAletris: RegistroBencao[] }, r: RegistroBencao): boolean {
  if (p.bencaosAletris.some((b) => b.id === r.id)) return false;
  p.bencaosAletris.push(r);
  return true;
}

/** Soma a recompensa aos bônus permanentes (as que não mexem na ficha não fazem nada aqui). */
export function aplicarRecompensa(b: BonusPermanentes, r: Recompensa): void {
  if (r.tipo === 'atributo' && r.atributo) b.atributos[r.atributo] += 1;
  else if (r.tipo === 'pericia') b.pericias[r.pericia] = (b.pericias[r.pericia] ?? 0) + r.valor;
  else if (r.tipo === 'pv') b.pv += r.valor;
  else if (r.tipo === 'pm') b.pm += r.valor;
  else if (r.tipo === 'defesa') b.defesa += r.valor;
}

/** Atributos da ficha = os finais (criação) + os das bênçãos. */
export function atributosComBonus(finais: MapaAtributos, b: BonusPermanentes | undefined): MapaAtributos {
  const r = { ...finais };
  if (b) for (const a of SIGLAS) r[a] += numero(b.atributos?.[a]);
  return r;
}

const NOMES_PERICIA: Record<string, string> = { acrobacia: 'Acrobacia', vontade: 'Vontade' };

/** A recompensa por extenso, para o cartão, o Diário e o Compêndio. `{o|a}` flexiona no gênero do herói. */
export function rotuloRecompensa(r: Recompensa): string {
  switch (r.tipo) {
    case 'atributo': return r.atributo ? `+1 ${r.atributo}` : '+1 atributo à escolha';
    case 'pericia': return `+${r.valor} em ${NOMES_PERICIA[r.pericia] ?? r.pericia}`;
    case 'pv': return `+${r.valor} PV máximos`;
    case 'pm': return `+${r.valor} PM máximo`;
    case 'defesa': return `+${r.valor} de Defesa`;
    case 'dano-combate': return `+${r.valor} de dano até o fim deste combate`;
    case 'item': return 'Pena de Arco-íris';
    case 'dado': return 'Dado arco-íris';
    case 'titulo': return `Título “Escolhid{o|a} de Alétris” e ${r.reais} Reais`;
  }
}
