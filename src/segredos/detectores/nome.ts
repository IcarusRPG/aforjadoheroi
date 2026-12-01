/**
 * Fase 6D · gatilho `nome`: o herói se chama "Alétris" (sem maiúsculas, acento nem espaços nas pontas).
 *
 * Arquivo puro (sem imports): os testes de unidade importam direto.
 */
export const normalizarNome = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
export const ehNomeDeAletris = (nome: string): boolean => normalizarNome(nome) === 'aletris';
