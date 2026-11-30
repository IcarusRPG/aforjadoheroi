import { expect, type Page, type TestInfo } from '@playwright/test';
import { test } from '@playwright/test';
import { irAteMenu } from './ajudantes';
import { semear, st } from './fase6-ajuda';

/*
 * Fase 4C: contas, convidado e saves na nuvem, com o PocketBase falso (src/nuvem/falso.ts) que o jogo
 * usa com ?test=1. A conta de teste já existe: "Teste", teste@exemplo.com, senha "senha1234".
 * `&conta=nenhuma` abre o jogo sem sessão (na tela de entrada); `&semnuvem=1` simula o build sem
 * VITE_PB_URL.
 */

const SEM_CONTA = './?test=1&conta=nenhuma';

/* ------------------------------ ajudantes ------------------------------ */

/** Do carregamento até a tela de entrada (pula o vídeo de abertura). */
async function irAteEntrada(page: Page, caminho = SEM_CONTA): Promise<void> {
  await page.goto(caminho);
  const comecar = page.locator('.loading-comecar');
  await expect(comecar).toBeVisible({ timeout: 90_000 });
  await comecar.click();
  const entrada = page.locator('.tela-entrada-inicio');
  for (let i = 0; i < 80 && !(await entrada.isVisible()); i++) {
    if (await page.locator('.dica-pular.visivel').isVisible()) await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
  }
  await expect(entrada).toBeVisible();
}

const pb = (page: Page, m: string, ...args: unknown[]) =>
  page.evaluate(([mm, aa]) => (window as unknown as { __pbFalso: Record<string, (...x: unknown[]) => unknown> }).__pbFalso[mm as string](...(aa as unknown[])), [m, args] as const);
const conta = (page: Page) => page.evaluate(() => (window as unknown as { __fdgConta(): Record<string, any> }).__fdgConta());
const painel = (page: Page) => page.locator('.conta-caixa');
const msg = (page: Page) => page.locator('.conta-msg');
const campo = (page: Page, rotulo: string) => painel(page).getByLabel(rotulo, { exact: true });

async function preencherCadastro(page: Page, d: { nome?: string; email?: string; nasc?: string; senha?: string; conf?: string; aceite?: boolean }) {
  if (d.nome !== undefined) await campo(page, 'Nome').fill(d.nome);
  if (d.email !== undefined) await campo(page, 'E-mail').fill(d.email);
  if (d.nasc !== undefined) await campo(page, 'Data de nascimento').fill(d.nasc);
  if (d.senha !== undefined) await campo(page, 'Senha').fill(d.senha);
  if (d.conf !== undefined) await campo(page, 'Confirmar senha').fill(d.conf);
  if (d.aceite) await painel(page).locator('.conta-aceite-caixa').check();
}

async function entrar(page: Page, email: string, senha: string) {
  await page.locator('.entrada-entrar').click();
  await campo(page, 'E-mail').fill(email);
  await campo(page, 'Senha').fill(senha);
  await painel(page).locator('.conta-enviar').click();
}

/** Save mínimo (válido para os cards) no formato atual. */
const registro = (nome: string, salvoEm: string, tipo: 'auto' | 'manual' = 'manual') => ({
  formato: 'forja-do-heroi-save', versaoSave: 7,
  meta: { nomeHeroi: nome, raca: 'ayoran', variante: null, genero: 'm', classe: 'arcanista', ato: 0, local: 'Füllmun', tempoDeJogo: 600, salvoEm, tipo, versaoSave: 7 },
  jogo: { personagem: { nome, raca: 'ayoran', genero: 'm', classe: 'arcanista' }, sonho: { concluido: true }, campanha: { ato: 0 }, tempoDeJogo: 600 },
});

/** Chaves de save no localStorage (para conferir que o convidado não grava nada). */
const chavesDeSave = (page: Page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('fdg.save.')).sort());

const dir = (info: TestInfo) => `tests/screenshots/fase4c/${info.project.name}`;
const foto = (page: Page, info: TestInfo, nome: string) => page.screenshot({ path: `${dir(info)}-${nome}.png` });

/** Nada vaza para os lados e todos os botões e campos visíveis têm pelo menos 44 px de altura. */
async function cabeNaTela(page: Page) {
  const r = await page.evaluate(() => {
    const largura = document.documentElement.clientWidth;
    const fora = [...document.querySelectorAll<HTMLElement>('.conta-caixa *, .entrada-cartao *')]
      .filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > largura + 1 || b.left < -1); })
      .map((e) => e.className);
    const pequenos = [...document.querySelectorAll<HTMLElement>('.conta-caixa button, .conta-caixa input:not([type=checkbox]), .entrada-cartao button, .entrada-cartao a')]
      .filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.height < 43.5; })
      .map((e) => `${e.className || e.tagName}:${Math.round(e.getBoundingClientRect().height)}`);
    const fontes = [...document.querySelectorAll<HTMLInputElement>('.conta-caixa input:not([type=checkbox])')]
      .filter((e) => e.getBoundingClientRect().width > 0 && parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.id);
    return { rola: document.documentElement.scrollWidth > largura + 1, fora, pequenos, fontes };
  });
  expect(r).toEqual({ rola: false, fora: [], pequenos: [], fontes: [] });
}

/* ------------------------------ 1. sem servidor de contas ------------------------------ */

test('sem VITE_PB_URL: a entrada mostra só "Jogar como convidado", sem erro', { tag: ['@conta'] }, async ({ page }) => {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await irAteEntrada(page, './?test=1&semnuvem=1');
  await expect(page.locator('.entrada-botoes .btn')).toHaveText(['Jogar como convidado']);
  await expect(page.locator('.entrada-texto')).toHaveText('As contas estão indisponíveis nesta versão do jogo.');
  expect(erros).toEqual([]);
});

/* ------------------------------ 2. criar conta ------------------------------ */

test('criar conta: validações, menor de 12 bloqueado, ativação pelo link, reenviar depois de 60 s, conta ativada', { tag: ['@conta'] }, async ({ page, context }, info) => {
  test.setTimeout(240_000);
  await page.clock.install();
  await irAteEntrada(page);
  await expect(page.locator('.entrada-botoes .btn')).toHaveText(['Criar conta', 'Entrar', 'Continuar com Google', 'Jogar como convidado']);
  await expect(page.locator('.entrada-privacidade')).toHaveAttribute('href', /#\/privacidade$/);
  await page.locator('.entrada-criar').click();
  await expect(campo(page, 'Nome')).toHaveAttribute('autocomplete', 'name');
  await expect(campo(page, 'E-mail')).toHaveAttribute('type', 'email');
  await expect(campo(page, 'Senha')).toHaveAttribute('autocomplete', 'new-password');
  // Tudo vazio: uma mensagem por campo.
  await painel(page).locator('.conta-enviar').click();
  await expect(painel(page).locator('.conta-erro:visible')).toHaveText([
    'Informe seu nome.', 'E-mail inválido.', 'Informe sua data de nascimento.', 'A senha precisa ter pelo menos 8 caracteres.', 'Para criar a conta, aceite a Política de privacidade.',
  ]);
  // Senhas diferentes; mostrar/ocultar.
  await preencherCadastro(page, { nome: 'Adam', email: 'adam@exemplo.com', nasc: '2015-06-01', senha: 'segredo123', conf: 'outra1234', aceite: true });
  await painel(page).locator('.conta-mostrar').first().click();
  await expect(campo(page, 'Senha')).toHaveAttribute('type', 'text');
  await painel(page).locator('.conta-enviar').click();
  await expect(painel(page).locator('.conta-erro:visible')).toHaveText(['As senhas não são iguais.']);
  if (info.project.name === 'pixel-7') await foto(page, info, 'criar-erro');
  // Menor de 12: bloqueado, com o convite para jogar como convidado.
  await preencherCadastro(page, { conf: 'segredo123' });
  await expect(painel(page).locator('.conta-idade')).toHaveText(/\d+ anos/);
  await painel(page).locator('.conta-enviar').click();
  await expect(msg(page)).toContainText('Para criar uma conta, peça ajuda a um responsável. Você pode jogar agora como convidado.');
  await expect(msg(page).getByRole('button', { name: 'Jogar como convidado' })).toBeVisible();
  expect((await pb(page, 'estado') as { usuarios: { email: string }[] }).usuarios.map((u) => u.email)).not.toContain('adam@exemplo.com');
  // Adulto: a conta é criada e o link de ativação vai para o e-mail.
  await preencherCadastro(page, { nasc: '1990-04-12' });
  await painel(page).locator('.conta-enviar').click();
  await expect(page.locator('.conta-titulo')).toHaveText('Ative sua conta');
  await expect(painel(page).locator('.conta-texto')).toHaveText('Enviamos um link de ativação para adam@exemplo.com. Abra o e-mail e toque no link. Não chegou? Veja o spam.');
  const reenviar = painel(page).locator('.conta-reenviar');
  await expect(reenviar).toBeDisabled();
  await expect(reenviar).toHaveText('Reenviar em 60 s');
  if (info.project.name === 'pixel-7') await foto(page, info, 'ativacao');
  await page.clock.runFor(61_000);
  await expect(reenviar).toBeEnabled();
  await expect(reenviar).toHaveText('Reenviar e-mail de ativação');
  await reenviar.click();
  await expect(msg(page)).toHaveText('Enviamos um novo link de ativação. Veja também o spam.');
  await expect(reenviar).toBeDisabled();
  expect((await pb(page, 'emails') as unknown[]).length).toBe(2);
  // "Já ativei" antes de ativar.
  await painel(page).locator('.conta-ja-ativei').click();
  await expect(msg(page)).toHaveText('Sua conta ainda não foi ativada. Toque no link do e-mail e volte aqui.');
  // O link do e-mail, aberto noutra aba: um token vencido e depois o certo.
  const token = await pb(page, 'ultimoToken', 'ativacao') as string;
  const aba = await context.newPage();
  await aba.goto(`./?test=1#/confirmar-email/tokenvencido`);
  await expect(aba.locator('.entrada-mensagem')).toHaveText('Este link expirou ou já foi usado.');
  // Token ilegível (sem o e-mail dentro): a pessoa digita o e-mail para reenviar.
  await aba.locator('#reenviar-email').fill('adam@exemplo.com');
  await aba.locator('.conta-reenviar-ativacao').click();
  await expect(aba.locator('.entrada-mensagem')).toHaveText('Enviamos um novo link de ativação para adam@exemplo.com. Veja também o spam.');
  expect((await pb(page, 'emails') as unknown[]).length).toBe(3);
  await aba.goto(`./?test=1&r=2#/confirmar-email/${token}`);
  await expect(aba.locator('.entrada-mensagem')).toHaveText('Conta ativada! Agora entre com seu e-mail e senha.');
  await expect(aba.locator('.conta-ir-entrar')).toHaveText('Entrar');
  await aba.close();
  // De volta ao jogo: "Já ativei" entra, com o toast e o "Olá".
  await painel(page).locator('.conta-ja-ativei').click();
  await expect(page.locator('.tela-menu')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.toast').filter({ hasText: 'Conta criada! Boas-vindas, Adam!' })).toBeAttached();
  await expect(page.locator('.menu-conta')).toHaveText('Olá, Adam');
  expect((await conta(page)).modo).toBe('conta');
});

test('link de ativação: vencido reenvia para o e-mail do próprio link; o certo leva ao Entrar com o e-mail preenchido', { tag: ['@conta'] }, async ({ page }, info) => {
  test.setTimeout(240_000);
  await irAteEntrada(page);
  await pb(page, 'criarUsuario', { email: 'link@exemplo.com', senha: 'segredo123', name: 'Link', verified: false });
  await entrar(page, 'link@exemplo.com', 'segredo123');
  await painel(page).locator('.conta-reenviar').click();
  await expect(msg(page)).toHaveText('Enviamos um novo link de ativação. Veja também o spam.');
  const token = await pb(page, 'ultimoToken', 'ativacao') as string;
  // Vencido: o e-mail vem de dentro do link; um toque reenvia.
  await pb(page, 'vencerToken', token);
  await page.goto(`./?test=1&conta=nenhuma&r=1#/confirmar-email/${token}`);
  await expect(page.locator('.entrada-mensagem')).toHaveText('Este link expirou ou já foi usado.');
  await expect(page.locator('#reenviar-email')).toHaveCount(0);
  if (info.project.name === 'pixel-7') await foto(page, info, 'link-vencido');
  await page.locator('.conta-reenviar-ativacao').click();
  await expect(page.locator('.entrada-mensagem')).toHaveText('Enviamos um novo link de ativação para link@exemplo.com. Veja também o spam.');
  // O link novo ativa e leva ao Entrar, já com o e-mail.
  const novo = await pb(page, 'ultimoToken', 'ativacao') as string;
  expect(novo).not.toBe(token);
  await page.goto(`./?test=1&conta=nenhuma&r=2#/confirmar-email/${novo}`);
  await expect(page.locator('.entrada-mensagem')).toHaveText('Conta ativada! Agora entre com seu e-mail e senha.');
  if (info.project.name === 'pixel-7') await foto(page, info, 'link-ativada');
  await page.locator('.conta-ir-entrar').click();
  await page.locator('.loading-comecar').click({ timeout: 90_000 });
  for (let i = 0; i < 80 && !(await page.locator('.tela-entrada-inicio').isVisible()); i++) {
    if (await page.locator('.dica-pular.visivel').isVisible()) await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
  }
  await expect(page.locator('.conta-titulo')).toHaveText('Entrar', { timeout: 30_000 });
  await expect(campo(page, 'E-mail')).toHaveValue('link@exemplo.com');
  await campo(page, 'Senha').fill('segredo123');
  await painel(page).locator('.conta-enviar').click();
  await expect(page.locator('.menu-conta')).toHaveText('Olá, Link', { timeout: 20_000 });
});

test('criar conta com e-mail já cadastrado: "Já existe uma conta com este e-mail." e o botão Entrar', { tag: ['@conta'] }, async ({ page }) => {
  await irAteEntrada(page);
  await page.locator('.entrada-criar').click();
  await preencherCadastro(page, { nome: 'Outra', email: 'teste@exemplo.com', nasc: '1990-01-01', senha: 'segredo123', conf: 'segredo123', aceite: true });
  await painel(page).locator('.conta-enviar').click();
  await expect(msg(page)).toContainText('Já existe uma conta com este e-mail.');
  await msg(page).getByRole('button', { name: 'Entrar' }).click();
  await expect(page.locator('.conta-titulo')).toHaveText('Entrar');
  await expect(campo(page, 'E-mail')).toHaveValue('teste@exemplo.com');
});

/* ------------------------------ 3. entrar ------------------------------ */

test('entrar: senha errada, conta não ativada leva à ativação, senha certa vai ao menu', { tag: ['@conta'] }, async ({ page }, info) => {
  await irAteEntrada(page);
  await pb(page, 'criarUsuario', { email: 'pendente@exemplo.com', senha: 'segredo123', name: 'Pendente', verified: false });
  await page.locator('.entrada-entrar').click();
  await expect(campo(page, 'Senha')).toHaveAttribute('autocomplete', 'current-password');
  if (info.project.name === 'pixel-7') await foto(page, info, 'entrar');
  await campo(page, 'E-mail').fill('teste@exemplo.com');
  await campo(page, 'Senha').fill('errada123');
  await painel(page).locator('.conta-enviar').click();
  await expect(msg(page)).toHaveText('E-mail ou senha incorretos.');
  // Conta ainda não ativada: sai da sessão e manda o link de novo.
  await campo(page, 'E-mail').fill('pendente@exemplo.com');
  await campo(page, 'Senha').fill('segredo123');
  await painel(page).locator('.conta-enviar').click();
  await expect(page.locator('.conta-titulo')).toHaveText('Ative sua conta');
  await expect(painel(page).locator('.conta-texto')).toHaveText('Sua conta ainda não foi ativada. Toque no link que enviamos para pendente@exemplo.com ou peça um novo.');
  expect((await pb(page, 'estado') as { sessao: string | null }).sessao).toBeNull();
  // O reenvio é oferecido (não sai sozinho) e já vem liberado.
  expect(await pb(page, 'emails')).toEqual([]);
  const reenviar = painel(page).locator('.conta-reenviar');
  await expect(reenviar).toHaveText('Reenviar e-mail de ativação');
  await expect(reenviar).toBeEnabled();
  await reenviar.click();
  await expect(msg(page)).toHaveText('Enviamos um novo link de ativação. Veja também o spam.');
  expect((await pb(page, 'emails') as { para: string }[]).map((e) => e.para)).toEqual(['pendente@exemplo.com']);
  await expect(reenviar).toBeDisabled();
  // Trocar e-mail volta; a conta de teste entra.
  await painel(page).locator('.conta-trocar').click();
  await campo(page, 'E-mail').fill('teste@exemplo.com');
  await campo(page, 'Senha').fill('senha1234');
  await painel(page).locator('.conta-enviar').click();
  await expect(page.locator('.tela-menu')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.menu-conta')).toHaveText('Olá, Teste');
});

/* ------------------------------ 4. senha ------------------------------ */

test('esqueci minha senha: mensagem neutra; a rota com token bom troca a senha, com token vencido pede outro', { tag: ['@conta'] }, async ({ page }, info) => {
  test.setTimeout(240_000);
  await irAteEntrada(page);
  await page.locator('.entrada-entrar').click();
  await painel(page).getByRole('button', { name: 'Esqueci minha senha' }).click();
  await campo(page, 'E-mail').fill('ninguem@exemplo.com');
  await painel(page).locator('.conta-enviar').click();
  await expect(msg(page)).toHaveText('Se existir uma conta com este e-mail, enviamos um link para criar uma nova senha.');
  await campo(page, 'E-mail').fill('teste@exemplo.com');
  await painel(page).locator('.conta-enviar').click();
  await expect(msg(page)).toHaveText('Se existir uma conta com este e-mail, enviamos um link para criar uma nova senha.');
  const token = await pb(page, 'ultimoToken', 'senha') as string;
  // Token vencido.
  await pb(page, 'vencerToken', token);
  await page.goto(`./?test=1#/redefinir-senha/${token}`);
  await page.locator('#redefinir-senha').fill('novasenha1');
  await page.locator('#redefinir-conf').fill('novasenha1');
  await page.locator('.conta-enviar').click();
  await expect(page.locator('.entrada-mensagem')).toHaveText('Este link expirou. Peça um novo.');
  await expect(page.locator('.conta-pedir-novo')).toBeVisible();
  // Token bom (abre direto do e-mail, sem o carregamento do jogo).
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('fdg.pbfalso')!);
    s.tokens.tokenNovo = { uid: 'teste1', tipo: 'senha' };
    localStorage.setItem('fdg.pbfalso', JSON.stringify(s));
  });
  await page.goto('./?test=1&r=2#/redefinir-senha/tokenNovo');
  await expect(page.locator('.loading-comecar')).toBeHidden();
  await page.locator('#redefinir-senha').fill('curta');
  await page.locator('#redefinir-conf').fill('curta');
  await page.locator('.conta-enviar').click();
  await expect(page.locator('.conta-erro')).toHaveText('A senha precisa ter pelo menos 8 caracteres.');
  await page.locator('#redefinir-senha').fill('novasenha1');
  await page.locator('#redefinir-conf').fill('novasenha2');
  await page.locator('.conta-enviar').click();
  await expect(page.locator('.conta-erro')).toHaveText('As senhas não são iguais.');
  await page.locator('#redefinir-conf').fill('novasenha1');
  if (info.project.name === 'pixel-7') await foto(page, info, 'redefinir');
  await page.locator('.conta-enviar').click();
  await expect(page.locator('.entrada-mensagem')).toHaveText('Senha alterada! Entre com a nova senha.');
  // "Entrar": depois do vídeo, a entrada já abre o Entrar.
  await page.locator('.conta-ir-entrar').click();
  await page.locator('.loading-comecar').click({ timeout: 90_000 });
  for (let i = 0; i < 80 && !(await page.locator('.tela-entrada-inicio').isVisible()); i++) {
    if (await page.locator('.dica-pular.visivel').isVisible()) await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
  }
  await expect(page.locator('.conta-titulo')).toHaveText('Entrar', { timeout: 30_000 });
  await campo(page, 'E-mail').fill('teste@exemplo.com');
  await campo(page, 'Senha').fill('novasenha1');
  await painel(page).locator('.conta-enviar').click();
  await expect(page.locator('.tela-menu')).toBeVisible({ timeout: 20_000 });
});

/* ------------------------------ 5. Google ------------------------------ */

test('Google: popup bloqueado; primeira vez pede o cadastro; menor de 12 tem a conta excluída; adulto entra', { tag: ['@conta'] }, async ({ page }, info) => {
  test.setTimeout(240_000);
  await irAteEntrada(page);
  await pb(page, 'google', 'bloqueado');
  await page.locator('.entrada-google').click();
  await expect(msg(page)).toHaveText('Seu navegador bloqueou a janela do Google. Permita popups ou crie uma conta com e-mail.');
  await painel(page).getByRole('button', { name: 'Fechar' }).last().click();
  // Primeira vez: "Complete seu cadastro"; menor de 12: a conta some na hora.
  await pb(page, 'google', { email: 'crianca@gmail.com', name: 'Crianca' });
  await page.locator('.entrada-google').click();
  await expect(page.locator('.conta-titulo')).toHaveText('Complete seu cadastro');
  await campo(page, 'Data de nascimento').fill('2018-05-05');
  await painel(page).locator('.conta-aceite-caixa').check();
  await painel(page).locator('.conta-enviar').click();
  await expect(page.locator('.entrada-mensagem')).toHaveText('Para criar uma conta, peça ajuda a um responsável. Você pode jogar agora como convidado.');
  expect((await pb(page, 'estado') as { usuarios: { email: string }[] }).usuarios.map((u) => u.email)).not.toContain('crianca@gmail.com');
  expect((await conta(page)).modo).toBe('indefinido');
  // Adulto: completa e entra.
  await pb(page, 'google', { email: 'gabi@gmail.com', name: 'Gabi' });
  await page.locator('.entrada-google').click();
  await expect(page.locator('.conta-titulo')).toHaveText('Complete seu cadastro');
  if (info.project.name === 'pixel-7') await foto(page, info, 'completar');
  await campo(page, 'Data de nascimento').fill('1995-08-20');
  await painel(page).locator('.conta-aceite-caixa').check();
  await painel(page).locator('.conta-enviar').click();
  await expect(page.locator('.tela-menu')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.menu-conta')).toHaveText('Olá, Gabi');
  const c = await conta(page);
  expect([c.modo, c.forma, c.usuario.birthDate]).toEqual(['conta', 'google', '1995-08-20']);
  // Conta do Google não tem "Trocar senha".
  await page.locator('.menu-conta').click();
  await expect(painel(page).getByText('Entrou com o Google')).toBeVisible();
  await expect(painel(page).locator('summary', { hasText: 'Trocar senha' })).toHaveCount(0);
});

/* ------------------------------ 6. convidado ------------------------------ */

test('convidado: o aviso antes de jogar; menu sem Continuar/Carregar e com o selo; nada vai para o localStorage', { tag: ['@conta'] }, async ({ page }, info) => {
  await irAteEntrada(page);
  await page.locator('.entrada-convidado').click();
  await expect(painel(page).locator('.conta-texto')).toHaveText('Como convidado, seu progresso não será salvo. Se fechar o jogo, a aventura recomeça. Você pode criar uma conta a qualquer momento pelo MENU.');
  await expect(painel(page).locator('.conta-texto strong')).toHaveText('não será salvo');
  await expect(painel(page).locator('.conta-acoes .btn')).toHaveText(['Jogar assim mesmo', 'Criar conta']);
  if (info.project.name === 'pixel-7') await foto(page, info, 'aviso-convidado');
  await painel(page).locator('.conta-assim-mesmo').click();
  await expect(page.locator('.tela-menu')).toBeVisible();
  await expect(page.locator('.menu-conta')).toHaveText('Convidado');
  await expect(page.getByRole('button', { name: 'Continuar' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Carregar' })).toHaveCount(0);
  await expect(page.locator('.menu-importar')).toHaveCount(0);
  expect(await chavesDeSave(page)).toEqual([]);
  // O MENU → Conta do convidado oferece criar conta ou entrar.
  await page.locator('.menu-conta').click();
  await expect(painel(page).locator('.conta-acoes .btn')).toHaveText(['Criar conta', 'Entrar']);
});

test('convidado no meio do jogo: autosave não grava; Salvar oferece criar conta; criar conta grava o jogo no automático', { tag: ['@conta'] }, async ({ page }, info) => {
  test.setTimeout(240_000);
  await semear(page, { ato: 0, cena: 'c01-aylin', modo: 'falas', local: { tela: 'capitulo' } });
  await irAteMenu(page, './?test=1');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(async () => (await st(page)).cena, { timeout: 30_000 }).toBe('c01-aylin');
  // Vira convidado com o jogo aberto (como quem entrou como convidado e já está jogando).
  await page.evaluate(() => (window as unknown as { __fdgVirarConvidado(): void }).__fdgVirarConvidado());
  const antes = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith('fdg.save.')).map((k) => [k, localStorage.getItem(k)])));
  // Esconder a aba dispara o autosave: com convidado, nada muda.
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); });
  const depois = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith('fdg.save.')).map((k) => [k, localStorage.getItem(k)])));
  expect(depois).toEqual(antes);
  // MENU: o selo "Convidado"; Salvar oferece criar conta.
  await page.locator('.cena-btn-pausa').click();
  await expect(page.locator('.selo-convidado')).toHaveText('Convidado');
  await page.locator('.btn-salvar').click();
  await expect(painel(page).locator('.conta-texto')).toHaveText('Convidados não salvam o jogo. Criar conta e salvar agora?');
  if (info.project.name === 'pixel-7') await foto(page, info, 'salvar-convidado');
  await painel(page).getByRole('button', { name: 'Criar conta' }).click();
  await preencherCadastro(page, { nome: 'Nova', email: 'nova@exemplo.com', nasc: '1999-09-09', senha: 'segredo123', conf: 'segredo123', aceite: true });
  await painel(page).locator('.conta-enviar').click();
  await expect(page.locator('.conta-titulo')).toHaveText('Ative sua conta');
  const token = await pb(page, 'ultimoToken', 'ativacao') as string;
  await page.evaluate((t) => {
    const s = JSON.parse(localStorage.getItem('fdg.pbfalso')!);
    const u = s.usuarios.find((x: { id: string }) => x.id === s.tokens[t].uid);
    u.verified = true;
    localStorage.setItem('fdg.pbfalso', JSON.stringify(s));
  }, token);
  await painel(page).locator('.conta-ja-ativei').click();
  await expect(page.locator('.toast').filter({ hasText: 'Pronto! Sua jornada agora está salva.' })).toBeAttached({ timeout: 20_000 });
  // O jogo continua na mesma cena, e o automático da conta nova tem o herói (e foi para a nuvem).
  expect((await st(page)).cena).toBe('c01-aylin');
  const c = await conta(page);
  expect(c.modo).toBe('conta');
  await expect.poll(async () => Object.keys(await pb(page, 'saves', c.usuario.id) as object)).toEqual(['auto']);
  const auto = await page.evaluate((id) => JSON.parse(localStorage.getItem(`fdg.save.${id}.auto`) ?? 'null'), c.usuario.id);
  expect(auto.meta.nomeHeroi).toBe('Thaelion');
});

/* ------------------------------ 7. saves antigos ------------------------------ */

test('saves antigos do aparelho: "Levar para a sua conta?" aparece uma vez e leva os saves', { tag: ['@conta'] }, async ({ page }) => {
  test.setTimeout(240_000);
  await page.addInitScript((r) => {
    if (sessionStorage.getItem('antigos')) return;
    sessionStorage.setItem('antigos', '1');
    localStorage.setItem('fdg.save.manual1', JSON.stringify(r));
  }, registro('Antigo', '2026-10-01T10:00:00.000Z'));
  await irAteEntrada(page);
  // Convidado não vê os saves antigos.
  await page.locator('.entrada-convidado').click();
  await painel(page).locator('.conta-assim-mesmo').click();
  await expect(page.getByRole('button', { name: 'Carregar' })).toHaveCount(0);
  // Entrando na conta: a oferta.
  await page.locator('.menu-conta').click();
  await painel(page).getByRole('button', { name: 'Entrar' }).click();
  await campo(page, 'E-mail').fill('teste@exemplo.com');
  await campo(page, 'Senha').fill('senha1234');
  await painel(page).locator('.conta-enviar').click();
  await expect(page.locator('.conta-antigos .conta-texto')).toHaveText('Encontramos saves deste aparelho de antes das contas. Levar para a sua conta?');
  await page.locator('.conta-antigos').getByRole('button', { name: 'Levar' }).click();
  await expect.poll(async () => Object.keys(await pb(page, 'saves') as object)).toContain('manual1');
  expect(await page.evaluate(() => localStorage.getItem('fdg.save.manual1'))).toBeNull();
  // Sair e entrar de novo: não pergunta outra vez.
  await page.evaluate(() => localStorage.setItem('fdg.save.manual2', localStorage.getItem('fdg.save.teste1.manual1')!));
  await page.goto(SEM_CONTA);
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('fdg.pbfalso')!); s.sessao = null; localStorage.setItem('fdg.pbfalso', JSON.stringify(s)); });
  await irAteEntrada(page);
  await entrar(page, 'teste@exemplo.com', 'senha1234');
  await expect(page.locator('.tela-menu')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.conta-antigos')).toHaveCount(0);
});

/* ------------------------------ 8. sincronização ------------------------------ */

test('sincronização: baixa da nuvem ao abrir, conflito com "o mais recente em todos", offline pendente e envio ao voltar', { tag: ['@conta'] }, async ({ page }, info) => {
  test.setTimeout(300_000);
  // Aparelho: manual1 antigo e manual2 novo; nuvem: manual1 novo, manual2 antigo e um automático (os dois
  // lados mudaram sem nunca terem sincronizado: é o caso de conflito).
  const nuvem = (r: ReturnType<typeof registro>) => ({ slot: '', salvoEm: r.meta.salvoEm, meta: r.meta, data: r });
  await page.addInitScript(([a, b, n1, n2, na]) => {
    if (sessionStorage.getItem('sinc')) return;
    sessionStorage.setItem('sinc', '1');
    localStorage.setItem('fdg.save.teste1.manual1', JSON.stringify(a));
    localStorage.setItem('fdg.save.teste1.manual2', JSON.stringify(b));
    localStorage.setItem('fdg.pbfalso', JSON.stringify({
      usuarios: [{ id: 'teste1', name: 'Teste', email: 'teste@exemplo.com', senha: 'senha1234', verified: true, birthDate: '2000-01-01' }],
      sessao: 'teste1', forma: 'senha', emails: [], tokens: {}, google: null, offline: false, limitar: false, envios: 0,
      saves: { teste1: { manual1: { ...n1, slot: 'manual1' }, manual2: { ...n2, slot: 'manual2' }, auto: { ...na, slot: 'auto' } } },
    }));
  }, [registro('Aparelho Um', '2026-11-01T10:00:00.000Z'), registro('Aparelho Dois', '2026-11-20T10:00:00.000Z'),
    nuvem(registro('Nuvem Um', '2026-11-25T10:00:00.000Z')), nuvem(registro('Nuvem Dois', '2026-11-02T10:00:00.000Z')),
    nuvem(registro('Nuvem Auto', '2026-11-26T10:00:00.000Z', 'auto'))] as const);
  // Abre o jogo: o automático baixa; os manuais entram em conflito.
  await irAteMenu(page, './?test=1');
  const tela = page.locator('.conta-conflito');
  await expect(tela).toBeVisible({ timeout: 20_000 });
  await expect(tela.locator('.conflito-slot')).toHaveCount(2);
  await expect(tela.locator('.conflito-slot[data-slot=manual1] .conflito-lado.nuvem .conflito-recente')).toHaveText('Mais recente');
  await expect(tela.locator('.conflito-slot[data-slot=manual2] .conflito-lado.aparelho .conflito-recente')).toHaveText('Mais recente');
  await expect(tela.locator('.conflito-lado.aparelho .conflito-rotulo').first()).toContainText('Neste aparelho');
  if (info.project.name === 'pixel-7') await foto(page, info, 'conflito');
  await tela.locator('.conflito-todos').click();
  await expect(tela).toBeHidden();
  const c = await conta(page);
  expect(c.backups.map((b: { slot: string }) => b.slot).sort()).toEqual(['manual1', 'manual2']);
  await expect.poll(async () => ((await pb(page, 'saves')) as Record<string, { meta: { nomeHeroi: string } }>).manual2?.meta.nomeHeroi).toBe('Aparelho Dois');
  // Carregar: os três cards com a nuvem ✓.
  await page.getByRole('button', { name: 'Carregar' }).click();
  await expect(page.locator('.save-card .save-nuvem')).toHaveCount(3);
  await expect(page.locator('.save-card[data-slot=auto] .save-nome')).toHaveText('Nuvem Auto');
  await expect(page.locator('.save-card[data-slot=manual1] .save-nome')).toHaveText('Nuvem Um');
  for (const s of ['auto', 'manual1', 'manual2']) await expect(page.locator(`.save-card[data-slot=${s}] .save-nuvem`)).toHaveAttribute('data-nuvem', 'sincronizado');
  // Offline: apagar o manual 2 fica pendente (nuvem riscada não aparece num slot vazio, então confere a fila).
  await pb(page, 'offline', true);
  await page.locator('.save-card[data-slot=manual2] .save-btn-apagar').click();
  await page.locator('.confirmar-apagar .btn-perigo').click();
  await expect.poll(async () => (await conta(page)).pendentes).toEqual({ manual2: 'apagar' });
  if (info.project.name === 'pixel-7') await foto(page, info, 'cards-nuvem');
  // Volta a conexão: envia.
  await pb(page, 'offline', false);
  await expect.poll(async () => (await conta(page)).pendentes).toEqual({});
  expect(Object.keys(await pb(page, 'saves') as object).sort()).toEqual(['auto', 'manual1']);
});

test('sincronização: salvar sem conexão deixa a nuvem riscada no card; ao voltar, a nuvem ✓', { tag: ['@conta'] }, async ({ page }) => {
  test.setTimeout(240_000);
  await semear(page, { ato: 0, cena: 'c01-aylin', modo: 'falas', local: { tela: 'capitulo' } });
  await irAteMenu(page, './?test=1');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(async () => (await st(page)).cena, { timeout: 30_000 }).toBe('c01-aylin');
  await pb(page, 'offline', true);
  await page.locator('.cena-btn-pausa').click();
  await page.locator('.btn-salvar').click();
  await page.locator('.save-card[data-slot=manual1] .save-btn-salvar').click();
  await expect(page.locator('.save-card[data-slot=manual1] .save-nuvem')).toHaveAttribute('data-nuvem', 'pendente', { timeout: 10_000 });
  await pb(page, 'offline', false);
  await expect(page.locator('.save-card[data-slot=manual1] .save-nuvem')).toHaveAttribute('data-nuvem', 'sincronizado', { timeout: 10_000 });
  expect(Object.keys(await pb(page, 'saves') as object)).toContain('manual1');
});

/* ------------------------------ 9. conta ------------------------------ */

test('Conta: editar o nome, trocar a senha, sair (volta à entrada) e excluir (pede EXCLUIR)', { tag: ['@conta'] }, async ({ page }, info) => {
  test.setTimeout(240_000);
  await irAteMenu(page, './?test=1');
  await page.locator('.menu-conta').click();
  await expect(painel(page).locator('.conta-conectado')).toHaveText('Conectado como Teste (teste@exemplo.com)');
  await expect(painel(page).locator('.conta-sinc')).toContainText('Sincronizado');
  if (info.project.name === 'pixel-7') await foto(page, info, 'conta');
  // Nome.
  await painel(page).locator('summary', { hasText: 'Editar nome' }).click();
  await campo(page, 'Nome').fill('Testador');
  await painel(page).locator('.conta-salvar-nome').click();
  await expect(msg(page)).toHaveText('Nome atualizado.');
  // Senha: atual errada, depois certa.
  await painel(page).locator('summary', { hasText: 'Trocar senha' }).click();
  await campo(page, 'Senha atual').fill('errada123');
  await campo(page, 'Nova senha').fill('outrasenha');
  await campo(page, 'Confirmar senha').fill('outrasenha');
  await painel(page).locator('.conta-trocar-senha').click();
  await expect(painel(page).getByText('A senha atual está incorreta.')).toBeVisible();
  await campo(page, 'Senha atual').fill('senha1234');
  await painel(page).locator('.conta-trocar-senha').click();
  await expect(msg(page)).toHaveText('Senha alterada.');
  // Sair: volta à entrada; a cópia local da conta fica no navegador.
  await painel(page).locator('.conta-sair').click();
  await expect(page.locator('.tela-entrada-inicio')).toBeVisible();
  expect((await conta(page)).modo).toBe('indefinido');
  // Entra com a senha nova e exclui.
  await entrar(page, 'teste@exemplo.com', 'outrasenha');
  await expect(page.locator('.menu-conta')).toHaveText('Olá, Testador', { timeout: 20_000 });
  await page.locator('.menu-conta').click();
  await painel(page).locator('.conta-excluir').click();
  const ok = painel(page).locator('.conta-excluir-ok');
  await expect(ok).toBeDisabled();
  await campo(page, 'EXCLUIR').fill('excluir');
  await expect(ok).toBeDisabled();
  await campo(page, 'EXCLUIR').fill('EXCLUIR');
  await ok.click();
  await expect(page.locator('.entrada-mensagem')).toHaveText('Sua conta e seus saves foram apagados.');
  expect((await pb(page, 'estado') as { usuarios: unknown[] }).usuarios).toEqual([]);
  expect((await chavesDeSave(page)).filter((k) => k.includes('teste1'))).toEqual([]);
});

/* ------------------------------ 10. privacidade ------------------------------ */

test('privacidade: #/privacidade abre direto, sem login e sem o carregamento do jogo', { tag: ['@conta'] }, async ({ page }) => {
  await page.goto('./?test=1&conta=nenhuma#/privacidade');
  await expect(page.locator('.tela-privacidade h1')).toHaveText('Política de privacidade');
  await expect(page.locator('.loading-comecar')).toHaveCount(0);
  const texto = await page.locator('.privacidade').innerText();
  for (const t of ['data de nascimento', '12 anos', 'Não coletamos foto', 'não compartilhamos com terceiros', 'adam@icarusrpg.com.br', 'Excluir minha conta']) expect(texto).toContain(t);
});

/* ------------------------------ layout nos 5 aparelhos e no PC ------------------------------ */

async function percorrerTelas(page: Page, info: TestInfo) {
  await irAteEntrada(page);
  await cabeNaTela(page);
  await foto(page, info, 'entrada');
  await page.locator('.entrada-criar').click();
  await painel(page).locator('.conta-enviar').click();
  await cabeNaTela(page);
  await foto(page, info, 'criar');
  await painel(page).getByRole('button', { name: 'Fechar' }).click();
  await page.locator('.entrada-entrar').click();
  await cabeNaTela(page);
  await painel(page).getByRole('button', { name: 'Fechar' }).click();
  await page.locator('.entrada-convidado').click();
  await cabeNaTela(page);
  await foto(page, info, 'convidado');
  await painel(page).getByRole('button', { name: 'Fechar' }).click();
  await entrar(page, 'teste@exemplo.com', 'senha1234');
  await expect(page.locator('.tela-menu')).toBeVisible({ timeout: 20_000 });
  await page.locator('.menu-conta').click();
  await cabeNaTela(page);
  await foto(page, info, 'conta-conectada');
  await page.goto('./?test=1#/privacidade');
  await expect(page.locator('.tela-privacidade')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);
  await foto(page, info, 'privacidade');
}

test('layout: entrada, criar conta, entrar, convidado, Conta e privacidade cabem na tela (44 px, campos de 16 px)', { tag: ['@layout', '@conta'] }, async ({ page }, info) => {
  test.setTimeout(240_000);
  await percorrerTelas(page, info);
});

test.describe('PC', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  test('layout no PC: as mesmas telas', { tag: ['@conta'] }, async ({ page }, info) => {
    test.skip(info.project.name !== 'pixel-7', 'um navegador de PC basta');
    test.setTimeout(240_000);
    await percorrerTelas(page, { ...info, project: { ...info.project, name: 'desktop' } } as TestInfo);
  });
});
