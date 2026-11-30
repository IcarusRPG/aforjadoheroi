import TC from '../data/conta.json';
import { audio } from '../core/audio';
import { getEstado, recarregarDoArmazem, salvarAgora } from '../core/estado';
import { metaAtual, savesAntigos, apagarSavesAntigos, tempoRelativo, validarRegistro, SLOTS, type IdSlot, type InfoSlot } from '../core/saves';
import { textos } from '../core/textos';
import { avisar } from '../core/toasts';
import { botao, h } from '../core/ui';
import { irPara } from '../core/telas';
import { urlDaRota } from '../core/rotas';
import { calcularIdade, podeCriarConta } from '../nuvem/idade';
import {
  abrirConta, aoChegarDaNuvem, aoMudarConta, atualizarUsuario, clienteNuvem, excluirConta, formaLogin, modoConta,
  sairDaConta, sincronia, temNuvem, usuarioAtual, virarConvidado,
} from '../nuvem/conta';
import type { Conflito } from '../nuvem/sincronia';
import { tipoDaFalha, type IdSlotNuvem, type TipoFalha, type Usuario } from '../nuvem/tipos';
import { abrirCarregarDaConta, cardSave } from './saves';

/**
 * Fase 4C: telas e painéis da conta. Os fluxos (criar conta, ativação, entrar, esqueci a senha,
 * Google, completar o cadastro) abrem num painel por cima da tela atual: na tela de entrada e também
 * no meio do jogo (o convidado que cria conta pelo MENU não perde o progresso).
 */

export const T = TC;
const fmtT = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));
const teste = () => new URLSearchParams(location.search).has('test');

/** "texto com **negrito**" → nós. */
export function comNegrito(s: string): Node[] {
  return s.split(/\*\*(.+?)\*\*/g).map((p, i) => (i % 2 ? h('strong', {}, p) : document.createTextNode(p)));
}

const mensagemDoErro = (e: unknown): string => {
  const t: TipoFalha = tipoDaFalha(e);
  return (T.erros as Record<string, string>)[t] ?? T.erros.desconhecido;
};

/* ------------------------------ campos ------------------------------ */

let seqCampo = 0;
interface Campo { el: HTMLElement; input: HTMLInputElement; erro(msg: string | null): void }

function campo(rotulo: string, attrs: Record<string, string | boolean>, extra?: Node | null, ajuda?: string): Campo {
  const id = `campo-conta-${++seqCampo}`;
  const input = h('input', { id, class: 'conta-input', ...attrs }) as HTMLInputElement;
  const msg = h('p', { class: 'conta-erro', id: `${id}-erro`, hidden: true });
  const el = h('div', { class: 'conta-campo' },
    h('label', { for: id }, rotulo),
    h('div', { class: 'conta-linha' }, input, extra ?? null),
    ajuda ? h('p', { class: 'conta-ajuda' }, ajuda) : null,
    msg);
  return {
    el, input,
    erro(m) {
      msg.textContent = m ?? '';
      msg.hidden = !m;
      if (m) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', msg.id); }
      else { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }
    },
  };
}

function campoSenha(rotulo: string, autocomplete: string): Campo {
  const alternar = h('button', { type: 'button', class: 'conta-mostrar', 'aria-pressed': 'false' }, T.campos.mostrar);
  const c = campo(rotulo, { type: 'password', autocomplete, minlength: '8', required: true }, alternar);
  alternar.addEventListener('click', () => {
    const ver = c.input.type === 'password';
    c.input.type = ver ? 'text' : 'password';
    alternar.textContent = ver ? T.campos.ocultar : T.campos.mostrar;
    alternar.setAttribute('aria-pressed', String(ver));
  });
  return c;
}

const hojeIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function campoNascimento(): Campo & { idade(): number | null } {
  const idade = h('span', { class: 'conta-idade', 'aria-live': 'polite' });
  const c = campo(T.campos.nascimento, { type: 'date', max: hojeIso(), min: '1900-01-01', required: true, autocomplete: 'bday' }, idade);
  const calcular = () => calcularIdade(c.input.value, new Date());
  const mostrar = () => {
    const n = calcular();
    idade.textContent = n === null ? '' : n === 1 ? T.campos.idade1 : fmtT(T.campos.idade, { n });
  };
  c.input.addEventListener('input', mostrar);
  c.input.addEventListener('change', mostrar);
  return { ...c, idade: calcular };
}

function campoAceite(): { el: HTMLElement; input: HTMLInputElement; erro(m: string | null): void } {
  const input = h('input', { type: 'checkbox', class: 'conta-aceite-caixa', required: true }) as HTMLInputElement;
  const link = h('a', { href: urlDaRota('privacidade'), target: '_blank', rel: 'noopener' }, T.campos.aceiteLink);
  const msg = h('p', { class: 'conta-erro', hidden: true });
  const el = h('div', { class: 'conta-campo conta-aceite' },
    h('label', { class: 'conta-aceite-rotulo' }, input, h('span', {}, T.campos.aceitePre, link, T.campos.aceitePos)), msg);
  return { el, input, erro(m) { msg.textContent = m ?? ''; msg.hidden = !m; } };
}

const emailValido = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/** Botão de envio com "…" enquanto espera a rede (e sem clique duplo). */
async function ocupado<T>(btn: HTMLButtonElement, fn: () => Promise<T>): Promise<T> {
  const texto = btn.textContent;
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  btn.textContent = `${texto}…`;
  try { return await fn(); } finally {
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    btn.textContent = texto;
  }
}

/* ------------------------------ painel dos fluxos ------------------------------ */

interface Painel {
  mostrar(titulo: string, ...conteudo: (Node | null)[]): void;
  mensagem(texto: string | (Node | string)[] | null, tipo?: 'erro' | 'ok'): void;
  fechar(): void;
  caixa: HTMLElement;
}

function abrirPainel(o: { classe?: string; aoFechar?: () => void; semFechar?: boolean } = {}): Painel {
  const anterior = document.activeElement as HTMLElement | null;
  const titulo = h('h2', { class: 'conta-titulo' });
  const msg = h('div', { class: 'conta-msg', role: 'alert', hidden: true });
  const corpo = h('div', { class: 'conta-corpo' });
  let fechado = false;
  const fechar = () => {
    if (fechado) return;
    fechado = true;
    window.removeEventListener('keydown', teclado);
    fundo.classList.add('saindo');
    setTimeout(() => fundo.remove(), 200);
    anterior?.focus?.({ preventScroll: true });
    o.aoFechar?.();
  };
  const teclado = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !o.semFechar && !document.querySelector('.confirmar-fundo')) { audio.sfx('ui-back'); fechar(); }
  };
  const btnFechar = o.semFechar ? null : botao(T.painel.fechar, fechar, { som: 'ui-back', classe: 'conta-fechar' });
  const caixa = h('section', { class: `conta-caixa ${o.classe ?? ''}`.trim(), role: 'dialog', 'aria-modal': 'true' },
    h('header', { class: 'conta-topo' }, titulo, btnFechar), msg, corpo);
  const fundo = h('div', { class: 'conta-fundo' }, caixa);
  window.addEventListener('keydown', teclado);
  document.body.append(fundo);
  return {
    caixa,
    mostrar(t, ...conteudo) {
      titulo.textContent = t;
      caixa.setAttribute('aria-label', t);
      msg.hidden = true;
      corpo.replaceChildren(...conteudo.filter((x): x is Node => !!x));
      corpo.scrollTop = 0;
      const primeiro = corpo.querySelector<HTMLElement>('input, button');
      if (primeiro && !('ontouchstart' in window)) primeiro.focus({ preventScroll: true });
    },
    mensagem(texto, tipo = 'erro') {
      msg.hidden = !texto;
      msg.className = `conta-msg ${tipo}`;
      if (texto) msg.replaceChildren(...(typeof texto === 'string' ? [texto] : texto));
    },
    fechar,
  };
}

const formulario = (...filhos: (Node | null)[]) => {
  const f = h('form', { class: 'conta-form', novalidate: true }, ...filhos);
  return f;
};
const aoEnviar = (f: HTMLFormElement, fn: () => void) => f.addEventListener('submit', (e) => { e.preventDefault(); fn(); });
const link = (texto: string, fn: () => void, classe = '') => {
  const b = h('button', { type: 'button', class: `conta-link ${classe}`.trim() }, texto);
  b.addEventListener('click', fn);
  return b;
};

/* ------------------------------ depois de entrar ------------------------------ */

export interface OpcoesFluxo {
  /** Chamado com a conta pronta (ativada e com o cadastro completo). */
  aoConcluir?: () => void;
  /** No meio do jogo (convidado criando conta pelo MENU): grava o jogo atual no automático. */
  emJogo?: boolean;
  email?: string;
}

/**
 * Conta pronta: saves antigos do aparelho (uma vez), o jogo do convidado no automático, a comparação
 * com a nuvem (com a tela de conflito) e, fora do jogo, o save mais recente em memória.
 */
async function posLogin(u: Usuario, painel: Painel, o: OpcoesFluxo): Promise<boolean> {
  abrirConta(u);
  if (modoConta() === 'incompleto') {
    const ok = await completarCadastro(painel, u);
    if (!ok) return false;
  }
  painel.fechar();
  const s = sincronia();
  if (!s) return true;
  await oferecerSavesAntigos();
  try {
    const r = await s.reconciliar();
    if (r.autoResolvido) avisar(r.autoResolvido === 'aparelho' ? T.conflito.autoAparelho : T.conflito.autoNuvem);
    if (r.conflitos.length) await telaConflito(r.conflitos);
  } catch { /* sem conexão: fica pendente e tenta de novo depois */ }
  if (o.emJogo && getEstado().personagem) {
    s.guardarAtualNoBackup('auto');
    if (salvarAgora()) avisar(T.convidado.salvo, 'aviso-conta', 'ui-confirm');
  } else {
    recarregarDoArmazem();
  }
  o.aoConcluir?.();
  return true;
}

const CHAVE_ANTIGOS = 'fdg.antigos.oferecido';

/** Primeira vez que alguém entra numa conta neste navegador: leva (ou descarta) os saves antigos. */
async function oferecerSavesAntigos(): Promise<void> {
  const s = sincronia();
  const antigos = savesAntigos();
  let oferecido = false;
  try { oferecido = localStorage.getItem(CHAVE_ANTIGOS) === '1'; } catch { /* */ }
  if (!s || oferecido || !Object.keys(antigos).length) return;
  const levar = await perguntar(T.antigos.titulo, [document.createTextNode(T.antigos.texto)], T.antigos.levar, T.antigos.descartar, 'conta-antigos');
  if (levar) for (const slot of SLOTS) { const j = antigos[slot]; if (j) s.importarLocal(slot, j); }
  apagarSavesAntigos();
  try { localStorage.setItem(CHAVE_ANTIGOS, '1'); } catch { /* */ }
  if (levar) avisar(T.antigos.levados);
}

/** Pergunta com dois botões, por cima de tudo (o "Esc" escolhe o segundo). */
function perguntar(titulo: string, texto: Node[], sim: string, nao: string, classe = ''): Promise<boolean> {
  return new Promise((resolver) => {
    let resposta = false;
    const p = abrirPainel({ classe: `conta-pergunta ${classe}`, aoFechar: () => resolver(resposta) });
    const bSim = botao(sim, () => { resposta = true; p.fechar(); }, { classe: 'btn-principal', som: 'ui-confirm' });
    const bNao = botao(nao, () => p.fechar(), { som: 'ui-back' });
    p.mostrar(titulo, h('p', { class: 'conta-texto' }, ...texto), h('div', { class: 'conta-acoes' }, bSim, bNao));
  });
}

/* ------------------------------ criar conta e ativação ------------------------------ */

export function abrirCriarConta(o: OpcoesFluxo = {}): void {
  const p = abrirPainel({ classe: 'conta-criar' });
  formCriar(p, o);
}

function formCriar(p: Painel, o: OpcoesFluxo, antes?: { nome: string; email: string; nasc: string }): void {
  const nome = campo(T.campos.nome, { type: 'text', autocomplete: 'name', maxlength: '40', required: true }, null, T.campos.nomeAjuda);
  const email = campo(T.campos.email, { type: 'email', autocomplete: 'email', inputmode: 'email', required: true, autocapitalize: 'off', spellcheck: false });
  const nasc = campoNascimento();
  const senha = campoSenha(T.campos.senha, 'new-password');
  const conf = campoSenha(T.campos.confirmar, 'new-password');
  const aceite = campoAceite();
  if (antes) { nome.input.value = antes.nome; email.input.value = antes.email; nasc.input.value = antes.nasc; nasc.input.dispatchEvent(new Event('input')); }
  else if (o.email) email.input.value = o.email;
  const enviar = h('button', { type: 'submit', class: 'btn btn-principal conta-enviar' }, T.criar.enviar);
  const f = formulario(nome.el, email.el, nasc.el, senha.el, conf.el, aceite.el, enviar,
    link(T.criar.jaTenho, () => formEntrar(p, { ...o, email: email.input.value })));
  p.mostrar(T.criar.titulo, f);

  aoEnviar(f, () => {
    const n = nome.input.value.trim(), e = email.input.value.trim();
    const erros: [Campo | ReturnType<typeof campoAceite>, string | null][] = [
      [nome, !n ? T.validacao.nome : n.length < 2 || n.length > 40 ? T.validacao.nomeTamanho : null],
      [email, emailValido(e) ? null : T.validacao.email],
      [nasc, !nasc.input.value ? T.validacao.nascimento : nasc.idade() === null ? T.validacao.nascimentoInvalida : null],
      [senha, senha.input.value.length >= 8 ? null : T.validacao.senha],
      [conf, conf.input.value === senha.input.value ? null : T.validacao.confirmar],
      [aceite, aceite.input.checked ? null : T.validacao.aceite],
    ];
    for (const [c, m] of erros) c.erro(m);
    const primeiro = erros.find(([, m]) => m);
    if (primeiro) { primeiro[0].input.focus(); p.mensagem(null); return; }
    if (!podeCriarConta(nasc.idade())) {
      p.mensagem([document.createTextNode(T.validacao.menor), ' ', botaoConvidado(p)]);
      return;
    }
    void ocupado(enviar, async () => {
      try {
        await clienteNuvem().criarConta({ name: n, email: e, birthDate: nasc.input.value, password: senha.input.value });
      } catch (erro) {
        if (tipoDaFalha(erro) === 'email-em-uso') {
          email.erro(T.erros['email-em-uso']);
          p.mensagem([document.createTextNode(T.erros['email-em-uso']), ' ', link(T.entrar.enviar, () => formEntrar(p, { ...o, email: e }), 'conta-link-forte')]);
        } else p.mensagem(mensagemDoErro(erro));
        return;
      }
      try { await clienteNuvem().pedirAtivacao(e); } catch { /* o "Reenviar" cobre */ }
      telaAtivacao(p, o, { email: e, senha: senha.input.value, nome: n, novo: true, voltar: () => formCriar(p, o, { nome: n, email: e, nasc: nasc.input.value }) });
    });
  });
}

function botaoConvidado(p: Painel): HTMLElement {
  return link(T.entrada.convidado, () => { p.fechar(); entrarComoConvidado(); }, 'conta-link-forte');
}

/** Espera a ativação pelo link do e-mail. "Já ativei" (ou voltar à aba) entra com a senha. */
function telaAtivacao(p: Painel, o: OpcoesFluxo, d: { email: string; senha: string; nome: string; novo: boolean; voltar: () => void }): void {
  const texto = fmtT(d.novo ? T.ativacao.texto : T.ativacao.naoAtivada, { email: '\u0000' }).split('\u0000');
  const jaAtivei = botao(T.ativacao.jaAtivei, () => void conferir(false), { classe: 'btn-principal conta-ja-ativei' });
  const reenviar = botao(T.ativacao.reenviar, () => void pedirDeNovo(), { classe: 'conta-reenviar' });
  let timer = 0;
  const contar = () => {
    let s = 60;
    reenviar.disabled = true;
    reenviar.textContent = fmtT(T.ativacao.reenviarEm, { s });
    window.clearInterval(timer);
    timer = window.setInterval(() => {
      s--;
      if (s <= 0 || !reenviar.isConnected) { window.clearInterval(timer); reenviar.disabled = false; reenviar.textContent = T.ativacao.reenviar; return; }
      reenviar.textContent = fmtT(T.ativacao.reenviarEm, { s });
    }, 1000);
  };
  const pedirDeNovo = async () => {
    try { await clienteNuvem().pedirAtivacao(d.email); p.mensagem(T.ativacao.reenviado, 'ok'); contar(); } catch (e) { p.mensagem(mensagemDoErro(e)); }
  };
  let conferindo = false;
  const conferir = async (silencioso: boolean) => {
    if (conferindo || !jaAtivei.isConnected) return;
    conferindo = true;
    try {
      const u = await ocupado(jaAtivei, () => clienteNuvem().entrar(d.email, d.senha));
      if (!u.verified) {
        clienteNuvem().sair();
        if (!silencioso) p.mensagem(T.ativacao.ainda);
        return;
      }
      document.removeEventListener('visibilitychange', aoVoltar);
      window.clearInterval(timer);
      if (d.novo) avisar(fmtT(T.ativacao.criada, { nome: u.name }), 'aviso-conta', 'ui-confirm');
      await posLogin(u, p, o);
    } catch (e) {
      if (!silencioso) p.mensagem(mensagemDoErro(e));
    } finally {
      conferindo = false;
    }
  };
  // Voltou do app de e-mail: confere sozinho.
  const aoVoltar = () => { if (document.visibilityState === 'visible') void conferir(true); };
  document.addEventListener('visibilitychange', aoVoltar);
  p.mostrar(T.ativacao.titulo,
    h('p', { class: 'conta-texto' }, texto[0], h('strong', {}, d.email), texto[1] ?? ''),
    h('div', { class: 'conta-acoes conta-acoes-coluna' }, jaAtivei, reenviar,
      botao(T.ativacao.trocar, () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', aoVoltar); d.voltar(); }, { som: 'ui-back', classe: 'conta-trocar' })));
  // Conta nova: o e-mail acabou de sair, então o reenviar espera 60 s. Vindo do Entrar, já fica liberado.
  if (d.novo) contar();
}

/* ------------------------------ entrar e senha ------------------------------ */

export function abrirEntrar(o: OpcoesFluxo = {}): void {
  formEntrar(abrirPainel({ classe: 'conta-entrar' }), o);
}

function formEntrar(p: Painel, o: OpcoesFluxo): void {
  const email = campo(T.campos.email, { type: 'email', autocomplete: 'email', inputmode: 'email', required: true, autocapitalize: 'off', spellcheck: false });
  const senha = campoSenha(T.campos.senha, 'current-password');
  if (o.email) email.input.value = o.email;
  const enviar = h('button', { type: 'submit', class: 'btn btn-principal conta-enviar' }, T.entrar.enviar);
  const f = formulario(email.el, senha.el, enviar,
    h('div', { class: 'conta-links' },
      link(T.entrar.esqueci, () => formEsqueci(p, { ...o, email: email.input.value })),
      link(T.entrar.criar, () => formCriar(p, { ...o, email: email.input.value }))));
  p.mostrar(T.entrar.titulo, f);
  aoEnviar(f, () => {
    const e = email.input.value.trim();
    email.erro(emailValido(e) ? null : T.validacao.email);
    senha.erro(senha.input.value ? null : T.validacao.senha);
    if (!emailValido(e) || !senha.input.value) return;
    void ocupado(enviar, async () => {
      let u: Usuario;
      try {
        u = await clienteNuvem().entrar(e, senha.input.value);
      } catch (erro) {
        if (tipoDaFalha(erro) !== 'nao-verificada') { p.mensagem(mensagemDoErro(erro)); return; }
        u = { id: '', name: '', email: e, verified: false, birthDate: '' };
      }
      if (!u.verified) {
        // Conta ainda não ativada: sai da sessão e oferece reenviar o e-mail de ativação.
        clienteNuvem().sair();
        telaAtivacao(p, o, { email: e, senha: senha.input.value, nome: u.name, novo: false, voltar: () => formEntrar(p, { ...o, email: e }) });
        return;
      }
      await posLogin(u, p, o);
    });
  });
}

function formEsqueci(p: Painel, o: OpcoesFluxo): void {
  const email = campo(T.campos.email, { type: 'email', autocomplete: 'email', inputmode: 'email', required: true, autocapitalize: 'off', spellcheck: false });
  if (o.email) email.input.value = o.email;
  const enviar = h('button', { type: 'submit', class: 'btn btn-principal conta-enviar' }, T.esqueci.enviar);
  const f = formulario(h('p', { class: 'conta-texto' }, T.esqueci.texto), email.el, enviar, link(T.painel.voltar, () => formEntrar(p, { ...o, email: email.input.value })));
  p.mostrar(T.esqueci.titulo, f);
  aoEnviar(f, () => {
    const e = email.input.value.trim();
    email.erro(emailValido(e) ? null : T.validacao.email);
    if (!emailValido(e)) return;
    void ocupado(enviar, async () => {
      try {
        await clienteNuvem().pedirNovaSenha(e);
      } catch (erro) {
        // A mensagem é sempre a mesma, exista o e-mail ou não; só a falta de conexão aparece.
        const t = tipoDaFalha(erro);
        if (t === 'sem-conexao' || t === 'muitas-tentativas') { p.mensagem(mensagemDoErro(erro)); return; }
      }
      p.mensagem(T.esqueci.enviado, 'ok');
    });
  });
}

/** Sessão do Google sem o cadastro completo (abriu o jogo de novo): o "Complete seu cadastro" volta. */
export function retomarCadastro(o: OpcoesFluxo = {}): void {
  const u = usuarioAtual();
  if (!u) return;
  const p = abrirPainel({ classe: 'conta-completar' });
  void posLogin(u, p, o);
}

/* ------------------------------ Google ------------------------------ */

/**
 * "Continuar com Google". A janela abre AQUI, no próprio toque, antes de qualquer espera (no Safari do
 * iPhone, uma janela aberta depois de um await é bloqueada).
 */
export function entrarComGoogle(o: OpcoesFluxo = {}): void {
  const janela = teste() ? null : window.open('', '_blank');
  const p = abrirPainel({ classe: 'conta-google' });
  p.mostrar(T.entrada.google, h('p', { class: 'conta-texto conta-esperando' }, '…'));
  void (async () => {
    try {
      const u = await clienteNuvem().entrarComGoogle(janela);
      await posLogin(u, p, o);
    } catch (e) {
      p.mostrar(T.entrada.google, h('div', { class: 'conta-acoes conta-acoes-coluna' },
        botao(T.entrada.criar, () => formCriar(p, o), { classe: 'btn-principal' }),
        botao(T.painel.fechar, () => p.fechar(), { som: 'ui-back' })));
      p.mensagem(mensagemDoErro(e));
    }
  })();
}

/** Primeira vez com o Google: data de nascimento (e o nome, se o Google não mandou) e o aceite. */
function completarCadastro(p: Painel, u: Usuario): Promise<boolean> {
  return new Promise((resolver) => {
    let terminou = false;
    const nome = !u.name || u.name.length < 2 ? campo(T.campos.nome, { type: 'text', autocomplete: 'name', maxlength: '40', required: true }, null, T.campos.nomeAjuda) : null;
    const nasc = campoNascimento();
    const aceite = campoAceite();
    const enviar = h('button', { type: 'submit', class: 'btn btn-principal conta-enviar' }, T.completar.enviar);
    const f = formulario(h('p', { class: 'conta-texto' }, T.completar.texto), nome?.el ?? null, nasc.el, aceite.el, enviar);
    p.mostrar(T.completar.titulo, f);
    p.caixa.classList.add('conta-completar');
    // Fechar sem completar: a sessão do Google sai (os saves não liberam sem o cadastro completo).
    const fecharOriginal = p.fechar;
    p.fechar = () => {
      if (!terminou) { terminou = true; sairDaConta(); resolver(false); }
      fecharOriginal();
    };
    aoEnviar(f, () => {
      const n = nome?.input.value.trim();
      nome?.erro(nome && (!n || n.length < 2 || n.length > 40) ? (n ? T.validacao.nomeTamanho : T.validacao.nome) : null);
      nasc.erro(!nasc.input.value ? T.validacao.nascimento : nasc.idade() === null ? T.validacao.nascimentoInvalida : null);
      aceite.erro(aceite.input.checked ? null : T.validacao.aceite);
      if ((nome && (!n || n.length < 2 || n.length > 40)) || nasc.idade() === null || !aceite.input.checked) return;
      void ocupado(enviar, async () => {
        if (!podeCriarConta(nasc.idade())) {
          // Abaixo da idade mínima: a conta é excluída na hora.
          try { await excluirConta(); } catch { sairDaConta(); }
          terminou = true;
          resolver(false);
          fecharOriginal();
          void irPara('entrada', { mensagem: T.completar.excluida });
          return;
        }
        try {
          const novo = await clienteNuvem().atualizar({ birthDate: nasc.input.value, ...(n ? { name: n } : {}) });
          terminou = true;
          abrirConta(novo);
          resolver(true);
        } catch (e) {
          p.mensagem(mensagemDoErro(e));
        }
      });
    });
  });
}

/* ------------------------------ convidado ------------------------------ */

/** Aviso antes de jogar como convidado. */
export function abrirAvisoConvidado(aoConcluir: () => void = () => void irPara('menu')): void {
  const p = abrirPainel({ classe: 'conta-convidado' });
  p.mostrar(T.convidado.titulo,
    h('p', { class: 'conta-texto' }, ...comNegrito(T.convidado.aviso)),
    h('div', { class: 'conta-acoes conta-acoes-coluna' },
      botao(T.convidado.assimMesmo, () => { p.fechar(); entrarComoConvidado(aoConcluir); }, { classe: 'btn-principal conta-assim-mesmo', som: 'ui-confirm' }),
      temNuvem() ? botao(T.convidado.criar, () => formCriar(p, { aoConcluir: () => void irPara('menu') }), { classe: 'conta-criar-convidado' }) : null));
}

function entrarComoConvidado(aoConcluir: () => void = () => void irPara('menu')): void {
  virarConvidado();
  recarregarDoArmazem();
  aoConcluir();
}

/** MENU → Salvar, como convidado: oferece criar conta (o jogo atual vai para o automático). */
export function oferecerContaAoSalvar(): void {
  const p = abrirPainel({ classe: 'conta-salvar-convidado' });
  const o: OpcoesFluxo = { emJogo: true };
  p.mostrar(textos.saves.salvar,
    h('p', { class: 'conta-texto' }, ...comNegrito(T.convidado.salvar)),
    h('div', { class: 'conta-acoes conta-acoes-coluna' },
      temNuvem() ? botao(T.convidado.salvarSim, () => formCriar(p, o), { classe: 'btn-principal' }) : null,
      temNuvem() ? botao(T.convidado.salvarEntrar, () => formEntrar(p, o)) : null,
      botao(T.convidado.salvarNao, () => p.fechar(), { som: 'ui-back' })));
}

/* ------------------------------ conflito ------------------------------ */

function infoDeJson(slot: IdSlot, json: string): InfoSlot {
  try {
    const r: unknown = JSON.parse(json);
    return validarRegistro(r) ? { slot, estado: 'ok', meta: metaAtual(r), registro: r } : { slot, estado: 'danificado' };
  } catch {
    return { slot, estado: 'danificado' };
  }
}

/** Saves diferentes no aparelho e na nuvem: escolhe por slot (ou o mais recente em todos). */
export function telaConflito(conflitos: Conflito[]): Promise<void> {
  return new Promise((resolver) => {
    const s = sincronia();
    if (!s) return resolver();
    const faltam = new Set(conflitos.map((c) => c.slot));
    const p = abrirPainel({ classe: 'conta-conflito', semFechar: true, aoFechar: () => resolver() });
    const escolher = (c: Conflito, fica: 'aparelho' | 'nuvem') => {
      s.resolver(c, fica);
      faltam.delete(c.slot);
      linhas.get(c.slot)?.remove();
      if (!faltam.size) p.fechar();
    };
    const linhas = new Map<IdSlotNuvem, HTMLElement>();
    const blocos = conflitos.map((c) => {
      const lado = (qual: 'aparelho' | 'nuvem') => {
        const card = cardSave(infoDeJson(c.slot, qual === 'aparelho' ? c.local : c.nuvem), [
          botao(T.conflito.usarEste, () => escolher(c, qual), { classe: c.maisRecente === qual ? 'btn-principal' : '' }),
        ], undefined, false);
        return h('div', { class: `conflito-lado ${qual}`, 'data-lado': qual },
          h('p', { class: 'conflito-rotulo' }, qual === 'aparelho' ? T.conflito.aparelho : T.conflito.nuvem,
            c.maisRecente === qual ? h('span', { class: 'conflito-recente' }, T.conflito.recente) : null),
          card);
      };
      const el = h('div', { class: 'conflito-slot', 'data-slot': c.slot }, lado('aparelho'), lado('nuvem'));
      linhas.set(c.slot, el);
      return el;
    });
    p.mostrar(T.conflito.titulo,
      h('p', { class: 'conta-texto' }, T.conflito.texto),
      botao(T.conflito.todosRecentes, () => { s.resolverTodosPeloMaisRecente(conflitos.filter((c) => faltam.has(c.slot))); faltam.clear(); p.fechar(); }, { classe: 'btn-principal conflito-todos' }),
      h('div', { class: 'conflito-lista' }, ...blocos));
  });
}

/* ------------------------------ painel da Conta (MENU → Conta) ------------------------------ */

function textoSincronia(): string {
  const s = sincronia();
  if (!s) return '';
  if (s.estaEnviando()) return T.sinc.sincronizando;
  if (s.temPendentes()) return s.semConexao || !navigator.onLine ? T.sinc.pendente : T.sinc.pendenteEnvio;
  const em = s.sincronizadoEm();
  return em ? fmtT(T.sinc.sincronizadoHa, { quando: tempoRelativo(new Date(em).toISOString()) }) : T.sinc.sincronizado;
}

export function abrirPainelConta(): void {
  const p = abrirPainel({ classe: 'conta-painel' });
  const emJogo = !!getEstado().personagem && modoConta() === 'convidado';
  let parar = () => {};
  const fecharOriginal = p.fechar;
  p.fechar = () => { parar(); fecharOriginal(); };

  const desenhar = () => {
    const u = usuarioAtual();
    if (modoConta() !== 'conta' || !u) {
      p.mostrar(T.painel.titulo,
        h('p', { class: 'conta-texto' }, T.painel.convidadoTexto),
        temNuvem() ? h('div', { class: 'conta-acoes conta-acoes-coluna' },
          botao(T.entrada.criar, () => formCriar(p, { emJogo, aoConcluir: emJogo ? undefined : () => void irPara('menu') }), { classe: 'btn-principal' }),
          botao(T.entrada.entrar, () => formEntrar(p, { emJogo, aoConcluir: emJogo ? undefined : () => void irPara('menu') }))) : null);
      return;
    }
    const status = h('p', { class: 'conta-sinc', 'aria-live': 'polite' }, textoSincronia());
    parar();
    parar = aoMudarConta(() => { status.textContent = textoSincronia(); });
    const sincronizar = botao(T.sinc.agora, () => void ocupado(sincronizar, async () => {
      const s = sincronia();
      if (!s) return;
      try {
        const r = await s.reconciliar();
        if (r.autoResolvido) avisar(r.autoResolvido === 'aparelho' ? T.conflito.autoAparelho : T.conflito.autoNuvem);
        if (r.conflitos.length) await telaConflito(r.conflitos);
      } catch (e) {
        p.mensagem(mensagemDoErro(e));
      }
      status.textContent = textoSincronia();
    }), { classe: 'conta-sincronizar' });

    // Editar nome.
    const nome = campo(T.campos.nome, { type: 'text', autocomplete: 'name', maxlength: '40', value: u.name });
    nome.input.value = u.name;
    const salvarNome = h('button', { type: 'submit', class: 'btn conta-salvar-nome' }, T.painel.salvarNome);
    const fNome = formulario(nome.el, salvarNome);
    aoEnviar(fNome, () => {
      const n = nome.input.value.trim();
      nome.erro(!n ? T.validacao.nome : n.length < 2 || n.length > 40 ? T.validacao.nomeTamanho : null);
      if (!n || n.length < 2 || n.length > 40) return;
      void ocupado(salvarNome, async () => {
        try { atualizarUsuario(await clienteNuvem().atualizar({ name: n })); p.mensagem(T.painel.nomeSalvo, 'ok'); }
        catch (e) { p.mensagem(mensagemDoErro(e)); }
      });
    });

    // Trocar senha (só para quem entrou com senha).
    let fSenha: HTMLElement | null = null;
    if (formaLogin() !== 'google') {
      const atual = campoSenha(T.campos.senhaAtual, 'current-password');
      const nova = campoSenha(T.campos.senhaNova, 'new-password');
      const conf = campoSenha(T.campos.confirmar, 'new-password');
      const trocar = h('button', { type: 'submit', class: 'btn conta-trocar-senha' }, T.painel.trocarSenha);
      const f = formulario(atual.el, nova.el, conf.el, trocar);
      aoEnviar(f, () => {
        atual.erro(atual.input.value ? null : T.validacao.senha);
        nova.erro(nova.input.value.length >= 8 ? null : T.validacao.senha);
        conf.erro(conf.input.value === nova.input.value ? null : T.validacao.confirmar);
        if (!atual.input.value || nova.input.value.length < 8 || conf.input.value !== nova.input.value) return;
        void ocupado(trocar, async () => {
          try {
            await clienteNuvem().trocarSenha(atual.input.value, nova.input.value, conf.input.value);
            for (const c of [atual, nova, conf]) c.input.value = '';
            p.mensagem(T.painel.senhaTrocada, 'ok');
          } catch (e) {
            if (tipoDaFalha(e) === 'credenciais') atual.erro(T.erros.senhaAtual);
            else p.mensagem(mensagemDoErro(e));
          }
        });
      });
      fSenha = h('details', { class: 'conta-secao' }, h('summary', {}, T.painel.trocarSenha), f);
    }

    // Backups de 7 dias, com "Desfazer".
    const backups = sincronia()?.backups() ?? [];
    const nomeSlot = (s: IdSlotNuvem) => (s === 'auto' ? 'Automático' : s === 'manual1' ? 'Manual 1' : 'Manual 2');
    const listaBackups = backups.length ? h('div', { class: 'conta-backups' },
      h('h3', {}, T.painel.backups),
      ...backups.map((b) => h('div', { class: 'conta-backup', 'data-slot': b.slot },
        h('p', {}, fmtT(T.painel.backupDe, { slot: nomeSlot(b.slot), origem: b.origem === 'aparelho' ? T.painel.origemAparelho : T.painel.origemNuvem, quando: tempoRelativo(new Date(b.guardadoEm).toISOString()) })),
        botao(T.painel.desfazer, () => { if (sincronia()?.desfazer(b.slot)) { avisar(T.painel.desfeito); desenhar(); } }, { classe: 'conta-desfazer' })))) : null;

    p.mostrar(T.painel.titulo,
      h('p', { class: 'conta-conectado' }, ...comNegrito(fmtT(T.painel.conectado, { nome: `**${u.name}**`, email: u.email }))),
      h('p', { class: 'conta-forma' }, formaLogin() === 'google' ? T.painel.formaGoogle : T.painel.formaSenha),
      h('div', { class: 'conta-secao conta-secao-sinc' }, status, sincronizar),
      h('details', { class: 'conta-secao' }, h('summary', {}, T.painel.editarNome), fNome),
      fSenha,
      listaBackups,
      h('div', { class: 'conta-acoes conta-acoes-coluna conta-fim' },
        botao(T.painel.sair, () => { p.fechar(); sairDaConta(); void irPara('entrada'); }, { classe: 'conta-sair', som: 'ui-back' }),
        botao(T.painel.excluir, () => confirmarExclusao(p), { classe: 'btn-perigo conta-excluir' })));
  };
  desenhar();
}

function confirmarExclusao(p: Painel): void {
  const palavra = campo(T.painel.excluirPalavra, { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false });
  const ok = h('button', { type: 'submit', class: 'btn btn-perigo conta-excluir-ok', disabled: true }, T.painel.excluirOk);
  palavra.input.addEventListener('input', () => { ok.disabled = palavra.input.value.trim() !== T.painel.excluirPalavra; });
  const f = formulario(h('p', { class: 'conta-texto' }, T.painel.excluirTexto), palavra.el, ok, link(T.painel.cancelar, () => abrirPainelDeNovo(p)));
  p.mostrar(T.painel.excluir, f);
  aoEnviar(f, () => {
    if (palavra.input.value.trim() !== T.painel.excluirPalavra) return;
    void ocupado(ok, async () => {
      try {
        await excluirConta();
      } catch (e) {
        p.mensagem(mensagemDoErro(e));
        return;
      }
      p.fechar();
      void irPara('entrada', { mensagem: T.painel.excluida });
    });
  });
}
function abrirPainelDeNovo(p: Painel) { p.fechar(); abrirPainelConta(); }

/* ------------------------------ ícones de nuvem nos cards ------------------------------ */

const svgNuvem = (estado: string) => {
  const base = '<path fill="currentColor" d="M19 18H6.5a4.5 4.5 0 0 1-.8-8.93A6 6 0 0 1 17.2 8.1 5 5 0 0 1 19 18z" opacity=".9"/>';
  const extra = estado === 'sincronizado'
    ? '<path d="M8.5 13.2l2.2 2.2 4.6-4.6" stroke="#1d1a14" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
    : estado === 'enviando'
      ? '<path d="M12 16.5v-6m-2.7 2.6L12 10.4l2.7 2.7" stroke="#1d1a14" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
      : '<path d="M4 4l16 16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M4 4l16 16" stroke="#1d1a14" stroke-width="0.8" stroke-linecap="round"/>';
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = base + extra;
  return el;
};

/** O ícone de nuvem de um slot (só com conta). */
export function iconeNuvem(slot: IdSlot): HTMLElement | null {
  const s = sincronia();
  if (!s) return null;
  const estado = s.estadoSlot(slot as IdSlotNuvem);
  const rotulo = (T.sinc.icone as Record<string, string>)[estado];
  return h('span', { class: `save-nuvem ${estado}`, 'data-nuvem': estado, title: rotulo, role: 'img', 'aria-label': rotulo }, svgNuvem(estado));
}

/** Mantém os ícones dos cards abertos em dia. */
aoMudarConta(() => {
  for (const el of document.querySelectorAll<HTMLElement>('.save-card[data-slot]')) {
    const novo = iconeNuvem(el.dataset.slot as IdSlot);
    const velho = el.querySelector('.save-nuvem');
    if (novo && velho) velho.replaceWith(novo);
  }
});

/* ------------------------------ outro aparelho ------------------------------ */

/** Toast com botão (o "Ver" de um manual novo vindo de outro aparelho). */
function avisoComBotao(texto: string, rotulo: string, fn: () => void): void {
  document.querySelector('.aviso-nuvem')?.remove();
  const btn = botao(rotulo, () => { el.remove(); fn(); }, { classe: 'aviso-nuvem-ver' });
  const el = h('div', { class: 'aviso-nuvem', role: 'status' }, h('span', {}, texto), btn);
  document.body.append(el);
  window.setTimeout(() => el.remove(), 10_000);
}

aoChegarDaNuvem((slots) => {
  if (slots.some((s) => s !== 'auto')) avisoComBotao(T.sinc.novoManual, T.sinc.ver, () => abrirCarregarDaConta());
});

/* ------------------------------ ao abrir o jogo ------------------------------ */

let conflitosDoInicio: Conflito[] | null = null;

/**
 * Abriu o jogo já conectado: renova a sessão (se falhar, sai em silêncio e volta à entrada) e compara
 * os saves com a nuvem. Os conflitos esperam o menu inicial para aparecer.
 */
export async function verificarSessaoAoAbrir(): Promise<void> {
  if (!temNuvem() || modoConta() === 'indefinido' || modoConta() === 'convidado') return;
  try {
    atualizarUsuario(await clienteNuvem().renovar());
  } catch (e) {
    if (tipoDaFalha(e) === 'sessao-invalida') {
      sairDaConta();
      recarregarDoArmazem();
      if (document.querySelector('.tela-menu')) void irPara('entrada');
      return;
    }
  }
  const s = sincronia();
  if (!s) return;
  try {
    const r = await s.reconciliar();
    if (r.autoResolvido) avisar(r.autoResolvido === 'aparelho' ? T.conflito.autoAparelho : T.conflito.autoNuvem);
    if (r.baixados.length && !getEstado().personagem) recarregarDoArmazem();
    if (r.conflitos.length) conflitosDoInicio = r.conflitos;
  } catch { /* sem conexão: tenta depois */ }
}

/** O menu inicial chama ao aparecer: conflitos pendentes da abertura. Devolve true se mostrou algo. */
export async function mostrarPendenciasDoInicio(): Promise<boolean> {
  const c = conflitosDoInicio;
  conflitosDoInicio = null;
  if (!c?.length) return false;
  await telaConflito(c);
  recarregarDoArmazem();
  return true;
}

/** Depois do vídeo: a tela de entrada, ou direto ao menu se a sessão já estiver ativa. */
export function irParaInicio(): void {
  const m = modoConta();
  void irPara(m === 'conta' || m === 'convidado' ? 'menu' : 'entrada', undefined, { som: false, duracao: 600 });
}

/** Ganchos de teste. */
if (teste()) {
  Object.assign(window, {
    __fdgConta: () => ({
      modo: modoConta(),
      usuario: usuarioAtual(),
      forma: formaLogin(),
      slots: Object.fromEntries(SLOTS.map((s) => [s, sincronia()?.estadoSlot(s as IdSlotNuvem) ?? null])),
      pendentes: sincronia()?.pendentes() ?? {},
      backups: sincronia()?.backups().map((b) => ({ slot: b.slot, origem: b.origem })) ?? [],
    }),
    /** Põe o jogo em andamento no modo convidado (o atalho dos testes para "convidado no meio do jogo"). */
    __fdgVirarConvidado: () => { clienteNuvem().sair(); virarConvidado(); },
  });
}
