import PocketBase, { ClientResponseError, type RecordModel } from 'pocketbase';
import { falha, type ClienteNuvem, type DadosCadastro, type FormaLogin, type IdSlotNuvem, type SaveNuvem, type TipoFalha, type Usuario } from './tipos';

/**
 * O PocketBase de verdade, pelo SDK oficial. O endereço vem de VITE_PB_URL (nunca fixo no código).
 * A sessão fica no authStore padrão do SDK (localStorage, chave `pocketbase_auth`).
 */

const CHAVE_FORMA = 'fdg.conta.forma';

const paraUsuario = (r: RecordModel | null | undefined): Usuario | null =>
  r ? {
    id: r.id,
    name: String(r.name ?? ''),
    email: String(r.email ?? ''),
    verified: !!r.verified,
    birthDate: typeof r.birthDate === 'string' ? r.birthDate.slice(0, 10) : '',
    ...(Array.isArray(r.bencaos) ? { bencaos: (r.bencaos as unknown[]).filter((x): x is string => typeof x === 'string') } : {}),
  } : null;

/** Traduz o erro do SDK para os casos que a interface sabe explicar. */
function traduzir(e: unknown, contexto: 'login' | 'cadastro' | 'token' | 'sessao' | 'geral' = 'geral'): Error {
  if (!(e instanceof ClientResponseError)) return e instanceof Error ? e : falha('desconhecido');
  if (e.isAbort) return falha('cancelado');
  const s = e.status;
  let tipo: TipoFalha = 'desconhecido';
  if (s === 0) tipo = 'sem-conexao';
  else if (s === 429) tipo = 'muitas-tentativas';
  else if (contexto === 'cadastro' && s === 400 && (e.response?.data as Record<string, { code?: string }> | undefined)?.email?.code === 'validation_not_unique') tipo = 'email-em-uso';
  else if (contexto === 'login' && s === 403) tipo = 'nao-verificada';
  else if (contexto === 'login' && s === 400) tipo = 'credenciais';
  else if (contexto === 'token' && (s === 400 || s === 404)) tipo = 'token-invalido';
  else if (contexto === 'sessao' && (s === 401 || s === 403 || s === 404)) tipo = 'sessao-invalida';
  return falha(tipo, e.message);
}

export function criarClienteReal(url: string): ClienteNuvem {
  const pb = new PocketBase(url);
  pb.autoCancellation(false);
  const users = () => pb.collection('users');
  const saves = () => pb.collection('saves');
  /** id do registro de cada slot na nuvem (para o upsert sem buscar toda vez). */
  const ids = new Map<IdSlotNuvem, string>();

  const lembrarForma = (f: FormaLogin | null) => {
    try { if (f) localStorage.setItem(CHAVE_FORMA, f); else localStorage.removeItem(CHAVE_FORMA); } catch { /* */ }
  };
  const uid = () => {
    const u = pb.authStore.record?.id;
    if (!u) throw falha('sessao-invalida');
    return u;
  };

  async function buscarId(slot: IdSlotNuvem): Promise<string | null> {
    const r = await saves().getList(1, 1, { filter: pb.filter('user = {:u} && slot = {:s}', { u: uid(), s: slot }) });
    const id = r.items[0]?.id ?? null;
    if (id) ids.set(slot, id); else ids.delete(slot);
    return id;
  }

  return {
    usuario: () => (pb.authStore.isValid ? paraUsuario(pb.authStore.record) : null),
    forma: () => {
      try { return (localStorage.getItem(CHAVE_FORMA) as FormaLogin | null) ?? 'senha'; } catch { return 'senha'; }
    },
    async renovar() {
      try {
        const r = await users().authRefresh();
        return paraUsuario(r.record)!;
      } catch (e) {
        throw traduzir(e, 'sessao');
      }
    },
    async criarConta(d: DadosCadastro) {
      try {
        await users().create({ ...d, passwordConfirm: d.password, emailVisibility: false });
      } catch (e) {
        throw traduzir(e, 'cadastro');
      }
    },
    async pedirAtivacao(email) {
      try { await users().requestVerification(email); } catch (e) { throw traduzir(e); }
    },
    async confirmarAtivacao(token) {
      try { await users().confirmVerification(token); } catch (e) { throw traduzir(e, 'token'); }
    },
    async entrar(email, senha) {
      try {
        const r = await users().authWithPassword(email, senha);
        lembrarForma('senha');
        return paraUsuario(r.record)!;
      } catch (e) {
        throw traduzir(e, 'login');
      }
    },
    async entrarComGoogle(janela) {
      if (!janela) throw falha('popup-bloqueado');
      // A janela já foi aberta no toque (Safari do iPhone); o SDK só troca o endereço dela.
      let vigia = 0;
      const fechou = new Promise<never>((_, rejeitar) => {
        vigia = window.setInterval(() => { if (janela.closed) rejeitar(falha('cancelado')); }, 800);
      });
      try {
        const r = await Promise.race([
          users().authWithOAuth2({ provider: 'google', urlCallback: (u) => { janela.location.href = u; } }),
          fechou,
        ]);
        lembrarForma('google');
        return paraUsuario(r.record)!;
      } catch (e) {
        throw traduzir(e, 'login');
      } finally {
        window.clearInterval(vigia);
        try { if (!janela.closed) janela.close(); } catch { /* */ }
      }
    },
    async pedirNovaSenha(email) {
      try { await users().requestPasswordReset(email); } catch (e) { throw traduzir(e); }
    },
    async confirmarNovaSenha(token, senha, confirmacao) {
      try { await users().confirmPasswordReset(token, senha, confirmacao); } catch (e) { throw traduzir(e, 'token'); }
    },
    async atualizar(dados) {
      try {
        const r = await users().update(uid(), dados);
        return paraUsuario(r)!;
      } catch (e) {
        throw traduzir(e);
      }
    },
    async trocarSenha(atual, nova, confirmacao) {
      const email = pb.authStore.record?.email as string;
      try {
        await users().update(uid(), { oldPassword: atual, password: nova, passwordConfirm: confirmacao });
      } catch (e) {
        // Senha atual errada volta como erro de validação (400).
        const t = traduzir(e);
        throw (t as { tipo?: string }).tipo === 'desconhecido' && e instanceof ClientResponseError && e.status === 400 ? falha('credenciais') : t;
      }
      // A troca de senha invalida a sessão: entra de novo com a senha nova.
      await users().authWithPassword(email, nova).catch((e) => { throw traduzir(e, 'login'); });
    },
    sair() {
      pb.authStore.clear();
      ids.clear();
      lembrarForma(null);
    },
    async excluirConta() {
      try {
        await users().delete(uid());
      } catch (e) {
        throw traduzir(e);
      }
      pb.authStore.clear();
      ids.clear();
      lembrarForma(null);
    },
    async listarSaves() {
      try {
        const lista = await saves().getFullList({ filter: pb.filter('user = {:u}', { u: uid() }) });
        ids.clear();
        return lista.map((r): SaveNuvem => {
          ids.set(r.slot as IdSlotNuvem, r.id);
          return { slot: r.slot as IdSlotNuvem, salvoEm: String(r.salvoEm), meta: r.meta as Record<string, unknown>, data: r.data };
        });
      } catch (e) {
        throw traduzir(e);
      }
    },
    async gravarSave(s, urgente = false) {
      const corpo = { user: uid(), slot: s.slot, meta: s.meta, data: s.data, salvoEm: s.salvoEm };
      // No pagehide, keepalive deixa o envio terminar com a aba fechando.
      const opcoes = urgente ? { fetch: (u: RequestInfo | URL, c?: RequestInit) => fetch(u, { ...c, keepalive: true }) } : {};
      try {
        const id = ids.get(s.slot) ?? (await buscarId(s.slot));
        if (id) {
          const { user: _u, ...semDono } = corpo;
          await saves().update(id, semDono, opcoes);
        } else {
          const r = await saves().create(corpo, opcoes);
          ids.set(s.slot, r.id);
        }
      } catch (e) {
        // Registro sumiu (apagado em outro aparelho) ou já existe (criado em outro aparelho): busca e tenta de novo.
        if (e instanceof ClientResponseError && (e.status === 404 || e.status === 400)) {
          ids.delete(s.slot);
          try {
            const id = await buscarId(s.slot);
            if (id) await saves().update(id, { slot: s.slot, meta: s.meta, data: s.data, salvoEm: s.salvoEm }, opcoes);
            else ids.set(s.slot, (await saves().create(corpo, opcoes)).id);
            return;
          } catch (e2) {
            throw traduzir(e2);
          }
        }
        throw traduzir(e);
      }
    },
    async apagarSave(slot) {
      try {
        const id = ids.get(slot) ?? (await buscarId(slot));
        if (id) await saves().delete(id);
        ids.delete(slot);
      } catch (e) {
        if (e instanceof ClientResponseError && e.status === 404) { ids.delete(slot); return; }
        throw traduzir(e);
      }
    },
  };
}
