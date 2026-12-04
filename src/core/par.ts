import PAR_JSON from '../data/personagens/par.json';
import { definirResolverPar } from './assets';
import { definirFontePar, type GeneroHeroi, type ParTexto } from './genero';
import { atualizarCampanha, getEstado, type Campanha, type Personagem } from './estado';

/**
 * Fase 6G: o par do herói. Com herói, a Nyme; com heroína, o Lino (meio-elfo, da mesma idade, guarda do
 * templo, bom de espada curta, o mesmo jeito da Nyme). Decidido na criação pelo gênero e gravado no
 * personagem (`par`), nunca muda na jornada. Nos dados (cenas, mapas, batalhas, relações, flags) ele é
 * sempre o id genérico "par"; este módulo diz quem ele é. Os textos usam {par} e {par:x|y}
 * (src/core/genero.ts).
 */

export type IdPar = 'nyme' | 'lino';

export interface DadosPar {
  nome: string;
  genero: GeneroHeroi;
  raca: string;
  busto: string;
  retrato: string;
  sprite: string;
  batalha: string;
  inimigo: string;
  cenas: Record<string, string>;
}

const DADOS = PAR_JSON as unknown as { porGenero: Record<GeneroHeroi, IdPar>; aviso: string; personagens: Record<IdPar, DadosPar> };

/** O par que a criação dá a cada gênero (herói → Nyme, heroína → Lino). */
export const parDoGenero = (g: GeneroHeroi | null | undefined): IdPar => DADOS.porGenero[g === 'f' ? 'f' : 'm'];
export const ehIdPar = (x: unknown): x is IdPar => x === 'nyme' || x === 'lino';

/** O par do personagem (o gravado; saves sem o campo: o do gênero). */
export function idParDe(p: Pick<Personagem, 'genero' | 'par'> | null | undefined): IdPar {
  return ehIdPar(p?.par) ? p!.par! : parDoGenero(p?.genero);
}
/** O par da jornada em memória. */
export const idPar = (): IdPar => idParDe(getEstado().personagem);
export const dadosPar = (id: IdPar = idPar()): DadosPar => DADOS.personagens[id];
/** Nome e gênero do par, para os textos. */
export const parTexto = (p: Pick<Personagem, 'genero' | 'par'> | null | undefined = getEstado().personagem): ParTexto => {
  const d = dadosPar(idParDe(p));
  return { nome: d.nome, genero: d.genero };
};

/** O inimigo de batalha de um id ("par" vira o do par: nyme ou lino). */
export const inimigoReal = (id: string): string => (id === 'par' ? dadosPar().inimigo : id);

// O jogo inteiro passa a resolver o "par" por aqui (este módulo é carregado pelo estado, antes de tudo).
definirResolverPar({ id: () => dadosPar().retrato, cena: (chave) => dadosPar().cenas[chave] ?? `cena-${dadosPar().retrato}-${chave}` });
definirFontePar((g) => {
  const p = getEstado().personagem;
  return parTexto(p ?? { genero: g ?? 'm' });
});

/* ---------- migração (versaoSave 8) ---------- */

/** Nomes internos antigos (com a Nyme) → os genéricos do par. */
const FLAGS: Record<string, string> = {
  carinho_nyme: 'carinho_par', nyme_seguindo: 'par_seguindo', nyme_saiu: 'par_saiu', nyme_caiu: 'par_caiu',
};
const CENAS: Record<string, string> = {
  'c02-nyme': 'c02-par', 't-nyme-retorno': 't-par-retorno', 't-alcapao-nyme': 't-alcapao-par', 'e-nyme': 'e-par',
};
const USADAS: Record<string, string> = { 'ef:nyme-sem-reclamar': 'ef:par-sem-reclamar', 'balao:nyme-metade': 'balao:par-metade' };

const flag = (f: string) => FLAGS[f] ?? f;
const cena = <T extends string | null | undefined>(c: T): T => (c && CENAS[c] ? CENAS[c] : c) as T;
function usada(u: string): string {
  if (USADAS[u]) return USADAS[u];
  const i = u.lastIndexOf('#');
  return i > 0 ? `${cena(u.slice(0, i))}${u.slice(i)}` : u;
}
const sem = <T,>(o: Record<string, T>, chave: string): Record<string, T> => Object.fromEntries(Object.entries(o).filter(([k]) => k !== chave));

/**
 * Campanha de um save antigo: flags, cenas, escolhas usadas, relação e Compêndio da "nyme" passam a ser
 * do "par" (o mesmo progresso, com Nyme ou com Lino). Idempotente.
 */
export function migrarPar(c: Campanha): Campanha {
  const rel = c.relacoes ?? {};
  const comp = c.compendio;
  Object.assign(c, {
    flags: [...new Set((c.flags ?? []).map(flag))],
    cena: cena(c.cena),
    cenaAntesDaBatalha: cena(c.cenaAntesDaBatalha),
    caminho: (c.caminho ?? []).map((p) => ({ ...p, cena: cena(p.cena) })),
    usadas: (c.usadas ?? []).map(usada),
    relacoes: 'nyme' in rel ? { ...sem(rel, 'nyme'), par: rel.nyme } : rel,
  });
  if (comp) {
    c.compendio = {
      ...comp,
      conhecidos: [...new Set((comp.conhecidos ?? []).map((x) => (x === 'nyme' ? 'par' : x)))],
      vistos: 'nyme' in (comp.vistos ?? {}) ? { ...sem(comp.vistos, 'nyme'), par: comp.vistos.nyme } : comp.vistos ?? {},
    };
  }
  if (c.inicioParte) c.inicioParte = { ...c.inicioParte, flags: c.inicioParte.flags.map(flag) };
  return c;
}

/** Flag (na campanha) do aviso pendente: a heroína de um save antigo ganhou o Lino no lugar da Nyme. */
const AVISO = 'aviso_par';

/**
 * O par no personagem de um save. Sem o campo (saves antigos): o do gênero. Uma heroína antiga passa a
 * ter o Lino (mesmo depois da tragédia) e ganha o aviso, que aparece uma vez (verificarAvisoPar).
 */
export function prepararPar<J extends { personagem: Personagem | null; campanha: Campanha }>(jogo: J): J {
  const p = jogo.personagem;
  if (!p || ehIdPar(p.par)) return jogo;
  const par = parDoGenero(p.genero);
  if (par === 'lino' && !jogo.campanha.flags.includes(AVISO)) jogo.campanha.flags = [...jogo.campanha.flags, AVISO];
  return { ...jogo, personagem: { ...p, par } };
}

/**
 * Ao entrar numa tela de jogo (core/telas.ts): o texto do aviso da migração, uma vez só (a flag sai do
 * save na hora). null = nada a avisar.
 */
export function consumirAvisoPar(): string | null {
  const c = getEstado().campanha;
  if (!getEstado().personagem || !c.flags.includes(AVISO)) return null;
  atualizarCampanha({ flags: c.flags.filter((f) => f !== AVISO) });
  return DADOS.aviso;
}
