import { falha, type ClienteNuvem, type FormaLogin, type IdSlotNuvem, type SaveNuvem, type Usuario } from './tipos';

/**
 * PocketBase falso, em memória, só para os testes (`?test=1`). Imita as regras do servidor que o jogo
 * usa: e-mail único, senha de 8+, conta ativada pelo link, saves só da própria conta verificada.
 *
 * O "servidor" fica no localStorage (`fdg.pbfalso`), para sobreviver a um recarregar no meio do teste.
 * Na primeira vez, já começa com a conta de teste logada ("Teste", teste@exemplo.com, senha
 * "senha1234"), para os testes antigos seguirem direto ao menu; `&conta=nenhuma` começa sem sessão.
 *
 * Controles em `window.__pbFalso`: offline, limitar (429), e-mails enviados (com os tokens), próxima
 * conta do Google, popup bloqueado, vencer um token, invalidar a sessão e ver os saves "no servidor".
 */

const CHAVE = 'fdg.pbfalso';

interface UsuarioFalso extends Usuario { senha: string; google?: boolean }
interface EmailFalso { para: string; tipo: 'ativacao' | 'senha'; token: string }
interface Servidor {
  usuarios: UsuarioFalso[];
  sessao: string | null;
  forma: FormaLogin | null;
  saves: Record<string, Partial<Record<IdSlotNuvem, SaveNuvem>>>;
  emails: EmailFalso[];
  tokens: Record<string, { uid: string; tipo: 'ativacao' | 'senha'; vencido?: boolean }>;
  /** Próxima conta do "Google" (os testes definem antes de tocar no botão). */
  google: { email: string; name: string; birthDate?: string } | 'bloqueado' | null;
  offline: boolean;
  limitar: boolean;
  /** Quantas vezes cada save foi gravado (para conferir o debounce). */
  envios: number;
}

export const USUARIO_TESTE: UsuarioFalso = {
  id: 'teste1', name: 'Teste', email: 'teste@exemplo.com', senha: 'senha1234', verified: true, birthDate: '2000-01-01',
};

function servidorInicial(): Servidor {
  const semConta = new URLSearchParams(location.search).get('conta') === 'nenhuma';
  return {
    usuarios: [{ ...USUARIO_TESTE }],
    sessao: semConta ? null : USUARIO_TESTE.id,
    forma: semConta ? null : 'senha',
    saves: {}, emails: [], tokens: {}, google: null, offline: false, limitar: false, envios: 0,
  };
}

function ler(): Servidor {
  try {
    const bruto = localStorage.getItem(CHAVE);
    if (bruto) return JSON.parse(bruto) as Servidor;
  } catch { /* */ }
  const s = servidorInicial();
  gravar(s);
  return s;
}
function gravar(s: Servidor) {
  try { localStorage.setItem(CHAVE, JSON.stringify(s)); } catch { /* */ }
}

let seq = 0;
const novoId = (p: string) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
const publico = (u: UsuarioFalso): Usuario => ({ id: u.id, name: u.name, email: u.email, verified: u.verified, birthDate: u.birthDate, ...(u.bencaos ? { bencaos: [...u.bencaos] } : {}) });

export function criarClienteFalso(): ClienteNuvem {
  /** Toda chamada "de rede" passa por aqui: assíncrona, e falha se o teste desligou a conexão. */
  async function rede<T>(fn: (s: Servidor) => T): Promise<T> {
    await new Promise((r) => setTimeout(r, 20));
    const s = ler();
    if (s.offline) throw falha('sem-conexao');
    if (s.limitar) throw falha('muitas-tentativas');
    const r = fn(s);
    gravar(s);
    return r;
  }
  const logado = (s: Servidor): UsuarioFalso => {
    const u = s.usuarios.find((x) => x.id === s.sessao);
    if (!u) throw falha('sessao-invalida');
    return u;
  };
  const exigirVerificado = (s: Servidor) => {
    const u = logado(s);
    if (!u.verified) throw falha('desconhecido', '403: conta não verificada');
    return u;
  };
  /** Token no formato do PocketBase (JWT): o e-mail vai dentro, como no servidor de verdade. */
  const token = (s: Servidor, uid: string, tipo: 'ativacao' | 'senha', para: string) => {
    const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const t = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ email: para, id: uid, type: tipo === 'ativacao' ? 'verification' : 'passwordReset' })}.${novoId('sig')}`;
    s.tokens[t] = { uid, tipo };
    s.emails.push({ para, tipo, token: t });
  };

  const cliente: ClienteNuvem = {
    usuario() {
      const s = ler();
      const u = s.usuarios.find((x) => x.id === s.sessao);
      return u ? publico(u) : null;
    },
    forma: () => ler().forma,
    renovar: () => rede((s) => publico(logado(s))),
    criarConta: (d) => rede((s) => {
      if (s.usuarios.some((u) => u.email.toLowerCase() === d.email.toLowerCase())) throw falha('email-em-uso');
      s.usuarios.push({ id: novoId('u'), name: d.name, email: d.email, senha: d.password, verified: false, birthDate: d.birthDate });
    }),
    pedirAtivacao: (email) => rede((s) => {
      const u = s.usuarios.find((x) => x.email.toLowerCase() === email.toLowerCase());
      if (u && !u.verified) token(s, u.id, 'ativacao', u.email);
    }),
    confirmarAtivacao: (t) => rede((s) => {
      const k = s.tokens[t];
      const u = k && s.usuarios.find((x) => x.id === k.uid);
      if (!k || k.vencido || k.tipo !== 'ativacao' || !u) throw falha('token-invalido');
      u.verified = true;
      delete s.tokens[t];
    }),
    entrar: (email, senha) => rede((s) => {
      const u = s.usuarios.find((x) => x.email.toLowerCase() === email.toLowerCase() && x.senha === senha && !x.google);
      if (!u) throw falha('credenciais');
      s.sessao = u.id;
      s.forma = 'senha';
      return publico(u);
    }),
    entrarComGoogle: () => rede((s) => {
      const g = s.google;
      if (g === 'bloqueado') throw falha('popup-bloqueado');
      if (!g) throw falha('cancelado');
      let u = s.usuarios.find((x) => x.email.toLowerCase() === g.email.toLowerCase());
      if (!u) {
        u = { id: novoId('g'), name: g.name, email: g.email, senha: novoId('x'), verified: true, birthDate: g.birthDate ?? '', google: true };
        s.usuarios.push(u);
      }
      u.verified = true;
      s.sessao = u.id;
      s.forma = 'google';
      return publico(u);
    }),
    pedirNovaSenha: (email) => rede((s) => {
      const u = s.usuarios.find((x) => x.email.toLowerCase() === email.toLowerCase());
      if (u) token(s, u.id, 'senha', u.email);
    }),
    confirmarNovaSenha: (t, senha, confirmacao) => rede((s) => {
      const k = s.tokens[t];
      const u = k && s.usuarios.find((x) => x.id === k.uid);
      if (!k || k.vencido || k.tipo !== 'senha' || !u) throw falha('token-invalido');
      if (senha.length < 8 || senha !== confirmacao) throw falha('desconhecido');
      u.senha = senha;
      u.google = false;
      delete s.tokens[t];
    }),
    atualizar: (d) => rede((s) => {
      const u = logado(s);
      if (d.name !== undefined) u.name = d.name;
      if (d.birthDate !== undefined) u.birthDate = d.birthDate;
      if (d.bencaos !== undefined) u.bencaos = [...d.bencaos];
      return publico(u);
    }),
    trocarSenha: (atual, nova, confirmacao) => rede((s) => {
      const u = logado(s);
      if (u.senha !== atual) throw falha('credenciais');
      if (nova.length < 8 || nova !== confirmacao) throw falha('desconhecido');
      u.senha = nova;
    }),
    sair() {
      const s = ler();
      s.sessao = null;
      s.forma = null;
      gravar(s);
    },
    excluirConta: () => rede((s) => {
      const u = logado(s);
      s.usuarios = s.usuarios.filter((x) => x.id !== u.id);
      delete s.saves[u.id];
      s.sessao = null;
      s.forma = null;
    }),
    listarSaves: () => rede((s) => Object.values(s.saves[exigirVerificado(s).id] ?? {}) as SaveNuvem[]),
    gravarSave: (sv) => rede((s) => {
      const u = exigirVerificado(s);
      (s.saves[u.id] ??= {})[sv.slot] = JSON.parse(JSON.stringify(sv)) as SaveNuvem;
      s.envios++;
    }),
    apagarSave: (slot) => rede((s) => {
      const u = exigirVerificado(s);
      if (s.saves[u.id]) delete s.saves[u.id][slot];
    }),
  };

  // Controles dos testes.
  const mudar = (fn: (s: Servidor) => void) => { const s = ler(); fn(s); gravar(s); };
  Object.assign(window, {
    __pbFalso: {
      estado: () => ler(),
      emails: () => ler().emails,
      ultimoToken: (tipo: 'ativacao' | 'senha') => [...ler().emails].reverse().find((e) => e.tipo === tipo)?.token ?? null,
      offline: (sim: boolean) => { mudar((s) => { s.offline = sim; }); window.dispatchEvent(new Event(sim ? 'offline' : 'online')); },
      limitar: (sim: boolean) => mudar((s) => { s.limitar = sim; }),
      google: (g: Servidor['google']) => mudar((s) => { s.google = g; }),
      vencerToken: (t: string) => mudar((s) => { if (s.tokens[t]) s.tokens[t].vencido = true; }),
      invalidarSessao: () => mudar((s) => { s.usuarios = s.usuarios.filter((u) => u.id !== s.sessao); }),
      saves: (uid = USUARIO_TESTE.id) => ler().saves[uid] ?? {},
      /** Põe um save "na nuvem" como se viesse de outro aparelho. */
      porNaNuvem: (slot: IdSlotNuvem, registro: { meta: { salvoEm: string } }, uid = USUARIO_TESTE.id) =>
        mudar((s) => { (s.saves[uid] ??= {})[slot] = { slot, salvoEm: registro.meta.salvoEm, meta: registro.meta, data: registro }; }),
      criarUsuario: (u: Partial<UsuarioFalso> & { email: string; senha: string }) =>
        mudar((s) => { s.usuarios.push({ id: novoId('u'), name: 'Outra', verified: true, birthDate: '2000-01-01', ...u }); }),
    },
  });
  return cliente;
}
