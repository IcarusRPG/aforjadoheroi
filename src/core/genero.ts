/**
 * Fase 6C: a flexão de gênero do herói, num lugar só (o jogo e o teste dos pares proibidos usam a
 * mesma função).
 *
 * `{masculino|feminino}` troca o TRECHO INTEIRO que muda com o gênero, não só a última palavra:
 * `{Bom menino|Boa menina}.`, `{o filho|a filha} de Liessa`, `{cansado e sozinho|cansada e sozinha}`.
 * (O formato `{chave}` das palavras soltas, como {heroi} e {o}, fica em textos.json → flexao.)
 *
 * Fase 6G: o par do herói (Nyme com herói, Lino com heroína). `{par}` é o nome dele; `{par:x|y}`
 * flexiona pelo gênero DO PAR (x quando o par é ela, a Nyme; y quando é ele, o Lino):
 * `{par:A|O} {par} caiu.`, `{par:ela|ele}`, `{par:meia-elfa|meio-elfo}`. É resolvido ANTES do `{a|b}`
 * do herói (a regex do herói comeria o `{par:x|y}`).
 *
 * Sem dependências: os testes de unidade importam este arquivo direto.
 */

export type GeneroHeroi = 'm' | 'f';

/** O que o texto precisa saber do par: o nome e o gênero dele. */
export interface ParTexto { nome: string; genero: GeneroHeroi }

const FLEXAO_AB = /\{([^{}|]*)\|([^{}|]*)\}/g;
const FLEXAO_PAR = /\{par:([^{}|]*)\|([^{}|]*)\}/g;
const NOME_PAR = /\{par\}/g;

/**
 * De onde vem o par quando quem chama não informa (o jogo registra em src/core/par.ts: o par do save,
 * ou o do gênero do herói). Sem registro, os marcadores do par ficam como estão.
 */
let fontePar: (genero: GeneroHeroi | null | undefined) => ParTexto | null = () => null;
export function definirFontePar(fn: (genero: GeneroHeroi | null | undefined) => ParTexto | null): void { fontePar = fn; }

/** Só os marcadores do par: `{par}` e `{par:x|y}`. */
export function flexionarPar(texto: string, par: ParTexto | null | undefined): string {
  if (!par) return texto;
  return texto.replace(FLEXAO_PAR, (_m, x: string, y: string) => (par.genero === 'f' ? x : y)).replace(NOME_PAR, par.nome);
}

export function flexionar(texto: string, genero: GeneroHeroi | null | undefined, par: ParTexto | null = fontePar(genero)): string {
  return flexionarPar(texto, par).replace(FLEXAO_AB, (_m, a: string, b: string) => (genero === 'f' ? b : a));
}

/** O texto tem alguma flexão `{a|b}`? */
export const temFlexao = (texto: string): boolean => new RegExp(FLEXAO_AB.source).test(texto);
/** O texto cita o par (`{par}` ou `{par:x|y}`)? */
export const citaPar = (texto: string): boolean => /\{par(:[^{}|]*\|[^{}|]*)?\}/.test(texto);
