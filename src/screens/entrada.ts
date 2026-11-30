import { ASSETS, src } from '../core/assets';
import { audio } from '../core/audio';
import { urlDaRota } from '../core/rotas';
import { irPara, type Tela } from '../core/telas';
import { botao, h } from '../core/ui';
import { IDADE_MINIMA_CONTA } from '../nuvem/idade';
import { clienteNuvem, modoConta, temNuvem } from '../nuvem/conta';
import { tipoDaFalha } from '../nuvem/tipos';
import { T, abrirAvisoConvidado, abrirCriarConta, abrirEntrar, entrarComGoogle, retomarCadastro } from './conta';

const CHAVE_ABRIR_ENTRAR = 'fdg.conta.abrirEntrar';

/**
 * Fase 4C: a tela de entrada (depois do vídeo de abertura), a página de privacidade e a tela dos links
 * do e-mail (#/confirmar-email/TOKEN e #/redefinir-senha/TOKEN).
 */

const ehToque = () => matchMedia('(pointer: coarse)').matches;
const irMenu = () => void irPara('menu', undefined, { duracao: 400 });

/** Fundo de pergaminho sobre o wallpaper do menu, igual para as três telas. */
function moldura(classe: string, ...filhos: (Node | null)[]): HTMLElement {
  return h('div', { class: `tela-entrada ${classe}` },
    h('img', { class: 'menu-wallpaper', src: src(ASSETS.wallpaperMenu), alt: '', draggable: 'false' }),
    h('div', { class: 'menu-sombra' }),
    h('div', { class: 'entrada-conteudo' }, ...filhos));
}

/* ------------------------------ entrada ------------------------------ */

export function telaEntrada(params?: unknown): Tela {
  const mensagem = (params as { mensagem?: string } | undefined)?.mensagem;
  const nuvem = temNuvem();
  const botoes = h('nav', { class: 'entrada-botoes', 'aria-label': T.entrada.titulo },
    nuvem ? botao(T.entrada.criar, () => abrirCriarConta({ aoConcluir: irMenu }), { classe: 'btn-principal entrada-criar', som: 'ui-confirm' }) : null,
    nuvem ? botao(T.entrada.entrar, () => abrirEntrar({ aoConcluir: irMenu }), { classe: 'entrada-entrar' }) : null,
    nuvem ? botao(T.entrada.google, () => entrarComGoogle({ aoConcluir: irMenu }), { classe: 'entrada-google' }) : null,
    botao(T.entrada.convidado, () => abrirAvisoConvidado(irMenu), { classe: `entrada-convidado ${nuvem ? 'btn-discreto' : 'btn-principal'}` }),
  );
  const el = moldura('tela-entrada-inicio',
    h('img', { class: 'entrada-logo', src: src(ASSETS.logoForja), alt: 'A Forja do Herói', draggable: 'false' }),
    h('section', { class: 'entrada-cartao' },
      h('h1', { class: 'entrada-titulo' }, T.entrada.titulo),
      h('p', { class: 'entrada-texto' }, nuvem ? T.entrada.texto : T.entrada.semServidor),
      mensagem ? h('p', { class: 'entrada-mensagem', role: 'alert' }, mensagem) : null,
      botoes,
      h('a', { class: 'entrada-privacidade', href: urlDaRota('privacidade') }, T.entrada.privacidade)));
  return {
    el,
    aoEntrar() {
      audio.tocarMusica(ASSETS.musicaMenu, 2000);
      requestAnimationFrame(() => el.classList.add('entrou'));
      // Entrou pelo Google e não completou o cadastro: o "Complete seu cadastro" volta.
      if (modoConta() === 'incompleto') retomarCadastro({ aoConcluir: irMenu });
      // Acabou de criar a senha nova pelo link do e-mail: abre o "Entrar".
      let pedido: string | null = null;
      try { pedido = sessionStorage.getItem(CHAVE_ABRIR_ENTRAR); sessionStorage.removeItem(CHAVE_ABRIR_ENTRAR); } catch { /* */ }
      if (pedido && temNuvem()) abrirEntrar({ aoConcluir: irMenu, email: pedido.startsWith('email:') ? pedido.slice(6) : undefined });
      if (!ehToque()) setTimeout(() => (botoes.querySelector('button') as HTMLButtonElement | null)?.focus({ preventScroll: true }), 600);
    },
  };
}

/* ------------------------------ privacidade ------------------------------ */

/** Volta ao jogo a partir de uma rota (#/privacidade e os links do e-mail): limpa o hash e recarrega. */
function voltarAoJogo(): void {
  history.replaceState(null, '', `${location.pathname}${location.search}`);
  void irPara('loading', undefined, { som: false, duracao: 300 });
}

// TODO(Adam): revisar texto de privacidade (antes de publicar).
const PRIVACIDADE: [string, string[]][] = [
  ['Quem somos', [
    'A Forja do Herói é um jogo de Icarus RPG. Esta política explica quais dados guardamos quando você cria uma conta, e por quê.',
  ]],
  ['Quais dados', [
    'Nome da conta, e-mail, data de nascimento e os saves do jogo.',
    'Quem entra pelo Google: o nome e o e-mail da conta Google.',
    'Não coletamos foto, contatos, localização nem dados de pagamento.',
  ]],
  ['Por que pedimos a data de nascimento', [
    `Para proteger crianças: só é possível criar conta a partir de ${IDADE_MINIMA_CONTA} anos. Abaixo disso, dá para jogar como convidado, sem conta e sem guardar dados.`,
  ]],
  ['Para que usamos', [
    'Para criar a sua conta, enviar o e-mail de ativação e o de nova senha, e guardar e sincronizar os seus saves entre aparelhos.',
    'Não usamos seus dados para publicidade e não compartilhamos com terceiros.',
  ]],
  ['Onde ficam', [
    'Num servidor próprio do responsável pelo jogo.',
  ]],
  ['Por quanto tempo', [
    'Até você excluir a conta (MENU → Conta → Excluir minha conta). A exclusão apaga a conta e todos os saves.',
  ]],
  ['Seus direitos (LGPD)', [
    'Você pode pedir acesso, correção e exclusão dos seus dados.',
    'Contato: adam@icarusrpg.com.br',
  ]],
];

export function telaPrivacidade(): Tela {
  const el = moldura('tela-privacidade',
    h('article', { class: 'entrada-cartao privacidade' },
      h('h1', { class: 'entrada-titulo' }, T.privacidade.titulo),
      ...PRIVACIDADE.flatMap(([titulo, pars]) => [h('h2', {}, titulo), ...pars.map((p) => h('p', {}, p))]),
      botao(T.privacidade.voltar, voltarAoJogo, { classe: 'btn-principal privacidade-voltar' })));
  return { el, aoEntrar() { requestAnimationFrame(() => el.classList.add('entrou')); } };
}

/* ------------------------------ links do e-mail ------------------------------ */

/** Depois do vídeo, a tela de entrada abre o "Entrar" (e dali o "Esqueci minha senha"). */
const pedirEntrar = (email?: string | null) => {
  try { sessionStorage.setItem(CHAVE_ABRIR_ENTRAR, email ? `email:${email}` : '1'); } catch { /* */ }
};

/** O e-mail que vem dentro do token de verificação (JWT do PocketBase), para reenviar o link. */
function emailDoToken(token: string): string | null {
  try {
    const parte = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const dados = JSON.parse(decodeURIComponent(escape(atob(parte.padEnd(parte.length + ((4 - (parte.length % 4)) % 4), '='))))) as { email?: unknown };
    return typeof dados.email === 'string' && dados.email.includes('@') ? dados.email : null;
  } catch {
    return null;
  }
}

/**
 * #/confirmar-email/TOKEN (ativação da conta) e #/redefinir-senha/TOKEN (nova senha). Abrem direto do
 * e-mail, sem o carregamento do jogo.
 */
export function telaContaLink(params?: unknown): Tela {
  const { tipo, token } = (params ?? {}) as { tipo: 'ativacao' | 'senha'; token: string };
  const cartao = h('section', { class: 'entrada-cartao conta-link-cartao' });
  const el = moldura('tela-conta-link', cartao);
  const msg = (texto: string, classe = '') => h('p', { class: `entrada-mensagem ${classe}`.trim(), role: 'alert' }, texto);
  const irJogo = () => botao(T.confirmarEmail.irJogo, voltarAoJogo, { classe: 'btn-principal conta-ir-jogo' });

  if (tipo === 'ativacao') {
    const email = emailDoToken(token);
    const titulo = () => h('h1', { class: 'entrada-titulo' }, T.confirmarEmail.titulo);
    cartao.append(titulo(), h('p', { class: 'entrada-texto' }, T.confirmarEmail.ativando));
    /** Link vencido ou já usado: reenviar o e-mail de ativação (requestVerification). */
    const vencido = () => {
      const campoEmail = h('input', { type: 'email', class: 'conta-input', id: 'reenviar-email', autocomplete: 'email', inputmode: 'email', value: email ?? '' }) as HTMLInputElement;
      campoEmail.value = email ?? '';
      const aviso = h('p', { class: 'conta-erro', role: 'alert', hidden: true });
      const reenviar = botao(T.confirmarEmail.reenviar, () => {
        const e = campoEmail.value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { aviso.textContent = T.validacao.email; aviso.hidden = false; return; }
        reenviar.disabled = true;
        void clienteNuvem().pedirAtivacao(e).then(
          () => cartao.replaceChildren(titulo(), msg(T.confirmarEmail.reenviado.replace('{email}', e), 'ok'), irJogo()),
          (falhou) => { reenviar.disabled = false; aviso.textContent = tipoDaFalha(falhou) === 'sem-conexao' ? T.erros['sem-conexao'] : T.erros.desconhecido; aviso.hidden = false; });
      }, { classe: 'btn-principal conta-reenviar-ativacao' });
      cartao.replaceChildren(...([titulo(), msg(T.confirmarEmail.expirou),
        // Sem o e-mail no link (token ilegível), a pessoa digita.
        email ? null : h('div', { class: 'conta-campo' }, h('label', { for: 'reenviar-email' }, T.campos.email), campoEmail),
        aviso, reenviar, irJogo()] as (HTMLElement | null)[]).filter((x): x is HTMLElement => !!x));
    };
    const ativar = async () => {
      if (!temNuvem()) { cartao.replaceChildren(titulo(), msg(T.erros.desconhecido), irJogo()); return; }
      try {
        await clienteNuvem().confirmarAtivacao(token);
      } catch (e) {
        if (tipoDaFalha(e) === 'sem-conexao') { cartao.replaceChildren(titulo(), msg(T.erros['sem-conexao']), irJogo()); return; }
        vencido();
        return;
      }
      // Ativada: leva para o Entrar (depois do carregamento), com o e-mail já preenchido.
      cartao.replaceChildren(titulo(), msg(T.confirmarEmail.ok, 'ok'),
        botao(T.confirmarEmail.entrar, () => { pedirEntrar(email); voltarAoJogo(); }, { classe: 'btn-principal conta-ir-entrar' }));
    };
    return { el, aoEntrar() { requestAnimationFrame(() => el.classList.add('entrou')); void ativar(); } };
  }

  // Nova senha.
  const senha = h('input', { type: 'password', class: 'conta-input', id: 'redefinir-senha', autocomplete: 'new-password', minlength: '8' }) as HTMLInputElement;
  const conf = h('input', { type: 'password', class: 'conta-input', id: 'redefinir-conf', autocomplete: 'new-password', minlength: '8' }) as HTMLInputElement;
  const erro = h('p', { class: 'conta-erro', role: 'alert', hidden: true });
  const enviar = h('button', { type: 'submit', class: 'btn btn-principal conta-enviar' }, T.redefinir.enviar);
  const form = h('form', { class: 'conta-form', novalidate: true },
    h('div', { class: 'conta-campo' }, h('label', { for: 'redefinir-senha' }, T.campos.senhaNova), senha),
    h('div', { class: 'conta-campo' }, h('label', { for: 'redefinir-conf' }, T.campos.confirmar), conf),
    erro, enviar);
  cartao.append(h('h1', { class: 'entrada-titulo' }, T.redefinir.titulo), form);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const m = senha.value.length < 8 ? T.validacao.senha : conf.value !== senha.value ? T.validacao.confirmar : null;
    erro.textContent = m ?? '';
    erro.hidden = !m;
    if (m || !temNuvem()) return;
    enviar.disabled = true;
    void clienteNuvem().confirmarNovaSenha(token, senha.value, conf.value).then(() => {
      cartao.replaceChildren(h('h1', { class: 'entrada-titulo' }, T.redefinir.titulo), msg(T.redefinir.ok, 'ok'),
        botao(T.entrada.entrar, () => { pedirEntrar(); voltarAoJogo(); }, { classe: 'btn-principal conta-ir-entrar' }));
    }, (falhou) => {
      enviar.disabled = false;
      if (tipoDaFalha(falhou) === 'token-invalido') {
        cartao.replaceChildren(h('h1', { class: 'entrada-titulo' }, T.redefinir.titulo), msg(T.erros['token-invalido']),
          botao(T.redefinir.pedirNovo, () => { pedirEntrar(); voltarAoJogo(); }, { classe: 'btn-principal conta-pedir-novo' }));
      } else {
        erro.textContent = tipoDaFalha(falhou) === 'sem-conexao' ? T.erros['sem-conexao'] : T.erros.desconhecido;
        erro.hidden = false;
      }
    });
  });
  return { el, aoEntrar() { requestAnimationFrame(() => el.classList.add('entrou')); } };
}

/** A rota do endereço, com o token no caso original (o rotaAtual() deixa tudo minúsculo). */
export function rotaDeConta(): { nome: 'privacidade' } | { nome: 'contaLink'; tipo: 'ativacao' | 'senha'; token: string } | null {
  const partes = location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean);
  const nome = (partes[0] ?? '').toLowerCase();
  if (nome === 'privacidade') return { nome: 'privacidade' };
  if ((nome === 'confirmar-email' || nome === 'redefinir-senha') && partes[1]) {
    return { nome: 'contaLink', tipo: nome === 'confirmar-email' ? 'ativacao' : 'senha', token: decodeURIComponent(partes[1]) };
  }
  return null;
}
