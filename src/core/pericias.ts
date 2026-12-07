import ORIGENS_JSON from '../data/origens.json';
import { racaPorId } from './regras';
import { atributosDe, bonusDe, type Atributo, type Personagem } from './estado';
import { pmExtraDaRaca } from './regras';
import { NIVEL_DA_FORJA, PERICIAS_NOVAS, atributoLuta, atributosNivel, classe3, defesaNivel, periciaNivel, type BaseFicha, type IdClasse } from '../regras/nivel3';

/**
 * Perícias do sistema Icarus (as usadas até aqui) e o bônus do herói em cada uma.
 *
 * Antes da Forja o herói ainda não despertou a classe: o treino de classe NÃO conta. Contam o atributo,
 * o +2 da origem (se a perícia for a da origem), os bônus raciais de perícia (ex.: variantes Azakar) e
 * o bônus do próximo teste (ex.: a prece do Religioso).
 */
export const PERICIAS = {
  intimidacao: { nome: 'Intimidação', atributo: 'CAR' },
  adestramento: { nome: 'Adestramento', atributo: 'CAR' },
  luta: { nome: 'Luta', atributo: 'FOR' },
  cura: { nome: 'Cura', atributo: 'SAB' },
  investigacao: { nome: 'Investigação', atributo: 'INT' },
  iniciativa: { nome: 'Iniciativa', atributo: 'DES' },
  fortitude: { nome: 'Fortitude', atributo: 'CON' },
  misticismo: { nome: 'Misticismo', atributo: 'INT' },
  religiao: { nome: 'Religião', atributo: 'SAB' },
  diplomacia: { nome: 'Diplomacia', atributo: 'CAR' },
  intuicao: { nome: 'Intuição', atributo: 'SAB' },
  enganacao: { nome: 'Enganação', atributo: 'CAR' },
  furtividade: { nome: 'Furtividade', atributo: 'DES' },
  atletismo: { nome: 'Atletismo', atributo: 'FOR' },
  barganha: { nome: 'Barganha', atributo: 'CAR' },
  reflexos: { nome: 'Reflexos', atributo: 'DES' },
  // Fase 6 (Ato I): Núcleo do Icarus.
  audicao: { nome: 'Audição', atributo: 'SAB' },
  visao: { nome: 'Visão', atributo: 'SAB' },
  vontade: { nome: 'Vontade', atributo: 'SAB' },
  // Fase 6D: a bênção dos círculos (Alétris).
  acrobacia: { nome: 'Acrobacia', atributo: 'DES' },
  // Fase 6G: as perícias das classes no nível 3.
  ...PERICIAS_NOVAS,
} as const satisfies Record<string, { nome: string; atributo: Atributo }>;

export type IdPericia = keyof typeof PERICIAS;

interface Origem { id: string; pericia: string; bonusPericia: number }
const ORIGENS = ((ORIGENS_JSON as unknown as { origens?: Origem[] }).origens ?? (ORIGENS_JSON as unknown as Origem[]));

export interface ParteBonus { rotulo: string; valor: number }

/** O atributo da perícia para este herói (Fase 8B: a Luta do Ladino usa a Destreza). */
export function atributoDaPericia(p: Pick<Personagem, 'classe'>, pericia: IdPericia): Atributo {
  return pericia === 'luta' ? atributoLuta(p.classe) : PERICIAS[pericia].atributo;
}

/** Partes do bônus do herói na perícia (sem o d20). `extra` = bônus do próximo teste. */
export function bonusPericia(p: Personagem, pericia: IdPericia, extra = 0): { total: number; partes: ParteBonus[] } {
  const def = { ...PERICIAS[pericia], atributo: atributoDaPericia(p, pericia) };
  const partes: ParteBonus[] = [{ rotulo: def.atributo, valor: atributosDe(p)[def.atributo] }];
  const origem = ORIGENS.find((o) => o.id === p.origem);
  if (origem && origem.pericia === def.nome) partes.push({ rotulo: 'origem', valor: origem.bonusPericia });
  const variante = racaPorId(p.raca)?.variantes?.find((v) => v.id === p.variante) as { pericias?: Record<string, number> } | undefined;
  const racial = variante?.pericias?.[def.nome];
  if (racial) partes.push({ rotulo: 'raça', valor: racial });
  // Fase 6D: bênção de Alétris na perícia (Acrobacia, Vontade).
  const bencao = bonusDe(p).pericias[pericia];
  if (bencao) partes.push({ rotulo: 'bênção', valor: bencao });
  // Fase 6G: no nível 3, metade do nível, o treino (+2) e os poderes; o atributo já conta o Aumento de Atributo.
  const b = baseFicha(p);
  if (b) {
    const n = periciaNivel(b, pericia, def.atributo);
    partes[0].valor = n.atributo;
    if (n.metade) partes.splice(1, 0, { rotulo: 'nível', valor: n.metade });
    if (n.treino) partes.splice(n.metade ? 2 : 1, 0, { rotulo: 'treino', valor: n.treino });
    if (n.poderes) partes.push({ rotulo: 'poderes', valor: n.poderes });
  }
  if (extra) partes.push({ rotulo: 'bônus', valor: extra });
  return { total: partes.reduce((s, x) => s + x.valor, 0), partes };
}

/* ---------- Fase 6G: o nível 3 ---------- */

/** Nível do herói (saves antigos e antes da Forja: 1). */
export const nivelDe = (p: Personagem | null | undefined): number => p?.nivel ?? 1;

/** A perícia da origem (id), treinada a partir do nível 3. */
export function periciaOrigemDe(p: Pick<Personagem, 'origem'>): IdPericia | null {
  const nome = ORIGENS.find((o) => o.id === p.origem)?.pericia;
  return (Object.entries(PERICIAS).find(([, d]) => d.nome === nome)?.[0] as IdPericia | undefined) ?? null;
}

/** Os dados da ficha para as regras do nível 3 (null: abaixo do nível da Forja ou sem classe jogável). */
export function baseFicha(p: Personagem, nivel = nivelDe(p), escolhas = p.nivel3 ?? null): BaseFicha | null {
  if (nivel < NIVEL_DA_FORJA || !classe3(p.classe)) return null;
  const bonus = bonusDe(p);
  return {
    classe: p.classe as IdClasse, nivel, atributos: atributosDe(p), pmRaca: pmExtraDaRaca(p.raca),
    periciaOrigem: periciaOrigemDe(p), bonus: { pv: bonus.pv, pm: bonus.pm, defesa: bonus.defesa }, escolhas,
  };
}

/** Atributos da ficha com o Aumento de Atributo do nível 3. */
export const atributosFicha = (p: Personagem) => atributosNivel(atributosDe(p), nivelDe(p) >= NIVEL_DA_FORJA ? p.nivel3 : null);

/** PV e Defesa antes da Forja (sem classe), com os bônus das bênçãos de Alétris somados por último. */
export const pvAntesDaForjaDe = (p: Personagem): number => 10 + atributosDe(p).CON + bonusDe(p).pv;
/** Defesa: antes do nível 3, 10 + DES; depois, a da peça abençoada (sem penalidade de armadura). */
export const defesaDe = (p: Personagem): number => {
  const b = baseFicha(p);
  return b ? defesaNivel(b) : 10 + atributosDe(p).DES + bonusDe(p).defesa;
};
