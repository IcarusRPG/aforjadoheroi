/**
 * Fase 6C: a flexão de gênero do herói, num lugar só (o jogo e o teste dos pares proibidos usam a
 * mesma função).
 *
 * `{masculino|feminino}` troca o TRECHO INTEIRO que muda com o gênero, não só a última palavra:
 * `{Bom menino|Boa menina}.`, `{o filho|a filha} de Liessa`, `{cansado e sozinho|cansada e sozinha}`.
 * (O formato `{chave}` das palavras soltas, como {heroi} e {o}, fica em textos.json → flexao.)
 *
 * Sem dependências: os testes de unidade importam este arquivo direto.
 */

export type GeneroHeroi = 'm' | 'f';

const FLEXAO_AB = /\{([^{}|]*)\|([^{}|]*)\}/g;

export function flexionar(texto: string, genero: GeneroHeroi | null | undefined): string {
  return texto.replace(FLEXAO_AB, (_m, a: string, b: string) => (genero === 'f' ? b : a));
}

/** O texto tem alguma flexão `{a|b}`? */
export const temFlexao = (texto: string): boolean => new RegExp(FLEXAO_AB.source).test(texto);
