/**
 * Fase 4C: tipos comuns da conta e dos saves na nuvem. O jogo fala com o PocketBase só por esta
 * interface (`ClienteNuvem`), implementada pelo SDK de verdade (real.ts) e por um falso em memória
 * (falso.ts), que os testes usam com `?test=1`.
 *
 * Só sintaxe que o Node consegue apagar (sem enum nem parâmetros de construtor): os testes de unidade
 * importam estes arquivos direto, sem build.
 */

export type IdSlotNuvem = 'auto' | 'manual1' | 'manual2';
export const SLOTS_NUVEM: readonly IdSlotNuvem[] = ['auto', 'manual1', 'manual2'];

/** A conta logada (coleção `users`). */
export interface Usuario {
  id: string;
  name: string;
  email: string;
  verified: boolean;
  /** "AAAA-MM-DD" ou "" (contas do Google antes de completar o cadastro). */
  birthDate: string;
  /**
   * Fase 6D, só com ALCANCE_BENCAOS = 'conta' (src/segredos/registro.ts): ids das bênçãos de Alétris já
   * descobertas pela conta. Campo json `bencaos` da coleção `users` (ainda não criado no PocketBase).
   */
  bencaos?: string[];
}

/** Como a pessoa entrou: só quem entrou com senha vê "Trocar senha". */
export type FormaLogin = 'senha' | 'google';

/** Um save na nuvem: `data` é o registro inteiro do save (o mesmo JSON do slot local). */
export interface SaveNuvem {
  slot: IdSlotNuvem;
  salvoEm: string;
  meta: Record<string, unknown>;
  data: unknown;
}

/** Erros que a interface sabe explicar ao jogador (as mensagens ficam em src/data/conta.json). */
export type TipoFalha =
  | 'sem-conexao' | 'muitas-tentativas' | 'email-em-uso' | 'credenciais' | 'nao-verificada'
  | 'token-invalido' | 'popup-bloqueado' | 'cancelado' | 'sessao-invalida' | 'desconhecido';

export interface FalhaNuvem extends Error {
  tipo: TipoFalha;
}

export function falha(tipo: TipoFalha, mensagem?: string): FalhaNuvem {
  const e = new Error(mensagem ?? tipo) as FalhaNuvem;
  e.tipo = tipo;
  return e;
}

export const tipoDaFalha = (e: unknown): TipoFalha =>
  (typeof e === 'object' && e !== null && typeof (e as FalhaNuvem).tipo === 'string' ? (e as FalhaNuvem).tipo : 'desconhecido');

export interface DadosCadastro {
  name: string;
  email: string;
  birthDate: string;
  password: string;
}

export interface ClienteNuvem {
  /** A conta da sessão guardada (localStorage), ou null. Síncrono: decide a tela ao abrir o jogo. */
  usuario(): Usuario | null;
  forma(): FormaLogin | null;
  /** authRefresh. Falha com 'sessao-invalida' (sessão vencida ou conta apagada) ou 'sem-conexao'. */
  renovar(): Promise<Usuario>;

  criarConta(d: DadosCadastro): Promise<void>;
  /** Manda o e-mail com o link de ativação ({APP_URL}/#/confirmar-email/{TOKEN}). */
  pedirAtivacao(email: string): Promise<void>;
  confirmarAtivacao(token: string): Promise<void>;
  /** Entra com senha. Devolve a conta mesmo se ainda não ativada (quem chama confere `verified`). */
  entrar(email: string, senha: string): Promise<Usuario>;
  /** OAuth2 do Google. `janela` é a aba aberta no próprio toque (Safari do iPhone). */
  entrarComGoogle(janela: Window | null): Promise<Usuario>;
  pedirNovaSenha(email: string): Promise<void>;
  confirmarNovaSenha(token: string, senha: string, confirmacao: string): Promise<void>;
  atualizar(dados: { name?: string; birthDate?: string; bencaos?: string[] }): Promise<Usuario>;
  trocarSenha(atual: string, nova: string, confirmacao: string): Promise<void>;
  sair(): void;
  excluirConta(): Promise<void>;

  listarSaves(): Promise<SaveNuvem[]>;
  /** Upsert por (user, slot). `urgente`: no pagehide (fetch com keepalive). */
  gravarSave(s: SaveNuvem, urgente?: boolean): Promise<void>;
  apagarSave(slot: IdSlotNuvem): Promise<void>;
}
