/**
 * Idade mínima para criar conta. Pela LGPD, dados de crianças precisam do consentimento dos pais; o
 * Adam pode mudar este número depois de revisar com um advogado.
 */
export const IDADE_MINIMA_CONTA = 12;

/** Idade completa em `hoje` para a data "AAAA-MM-DD"; null se a data for inválida ou no futuro. */
export function calcularIdade(nascimento: string, hoje: Date): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nascimento.trim());
  if (!m) return null;
  const ano = Number(m[1]), mes = Number(m[2]), dia = Number(m[3]);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  if (data.getUTCFullYear() !== ano || data.getUTCMonth() !== mes - 1 || data.getUTCDate() !== dia) return null;
  const hAno = hoje.getFullYear(), hMes = hoje.getMonth() + 1, hDia = hoje.getDate();
  let idade = hAno - ano;
  if (hMes < mes || (hMes === mes && hDia < dia)) idade--;
  return idade < 0 || idade > 130 ? null : idade;
}

export const podeCriarConta = (idade: number | null): boolean => idade !== null && idade >= IDADE_MINIMA_CONTA;
