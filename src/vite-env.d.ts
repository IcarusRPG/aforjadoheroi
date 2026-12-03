/// <reference types="vite/client" />

/** Variáveis de ambiente do build (ver README → Variáveis de ambiente). */
interface ImportMetaEnv {
  /** Endereço do PocketBase (ex.: https://api.icarusrpg.com.br). Nunca fixo no código. */
  readonly VITE_PB_URL?: string;
  /**
   * Fase 6E: e-mails das contas que veem o MODO DEV, separados por vírgula (variável do repositório no
   * GitHub). Nunca fixos no código.
   */
  readonly VITE_DEV_EMAILS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Hash curto do commit do build (vite.config.ts → define). */
declare const __VERSAO_JOGO__: string;
