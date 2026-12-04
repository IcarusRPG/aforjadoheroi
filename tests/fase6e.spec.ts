import { existsSync, readFileSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import sharp from 'sharp';
import RETRATOS from '../src/data/retratos.json' with { type: 'json' };
import PONTOS from '../src/data/dev/pontos.json' with { type: 'json' };
import { irAteMenu } from './ajudantes';
import { f, falaCompleta, fecharFala, livre, passarNivel3, proximo, salvoAuto, semear, st, tocarReliquia } from './fase6-ajuda';

/* Fase 6E: heróis de classe (bustos, sprites, a transformação na Forja) e o MODO DEV. */

const RACAS = ['arake', 'ayoran', 'azakar', 'nyashi'];
const GENEROS = ['m', 'f'];
const CLASSES = ['guerreiro', 'paladino', 'ladino', 'monge', 'arcanista'];
const ROUPAS = ['comum', ...CLASSES];
const EXPRESSOES = ['choque', 'determinado', 'dor', 'raiva'];
const DEV = './?test=1&devEmails=teste@exemplo.com';
const foto = (page: Page, info: TestInfo, nome: string) => page.screenshot({ path: `tests/screenshots/${info.project.name}-fase6e-${nome}.png` });
const fotoGrande = (nome: string) => nome === 'pixel-7' || nome === 'paisagem-844x390';

/* ---------- ajudantes ---------- */

/** Abre o jogo salvo (Continuar) num caminho qualquer. */
async function continuarEm(page: Page, caminho: string) {
  await irAteMenu(page, caminho);
  await page.getByRole('button', { name: 'Continuar' }).click();
}
/** Avança as falas da cena até o busto do herói aparecer. */
async function bustoDoHeroi(page: Page) {
  const busto = page.locator('.cena-busto-heroi');
  // Espera a cena começar (o cartão do capítulo vem antes e pode pedir um toque).
  await expect.poll(async () => (await st(page)).tela, { timeout: 90_000 }).toBe('capitulo');
  for (let i = 0; i < 40 && !(await st(page)).cena; i++) { await page.waitForTimeout(1000); if (!(await st(page)).cena) await f(page, 'avancar'); }
  expect((await st(page)).cena).toBeTruthy();
  for (let i = 0; i < 25 && !(await busto.isVisible()); i++) {
    await falaCompleta(page);
    // O busto pode chegar um pouco depois do texto (a checagem do arquivo da expressão).
    if (await busto.waitFor({ state: 'visible', timeout: 4000 }).then(() => true, () => false)) break;
    await proximo(page);
  }
  await expect(busto).toBeVisible();
  return busto;
}
/** Do menu (conta de dev) até a tela do MODO DEV. */
async function abrirModoDev(page: Page) {
  await irAteMenu(page, DEV);
  const botao = page.locator('.btn-modo-dev');
  await expect(botao).toBeVisible();
  await botao.click();
  await expect(page.locator('.tela-dev')).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => (await st(page)).devAtivo).toBe(true);
}
/** Na tela do MODO DEV: herói e ponto, e "Começar aqui". */
async function comecarDev(page: Page, o: { combo?: string; classe?: string; roupa?: string; ponto: string }) {
  if (o.combo) await page.locator(`.dev-combo[data-combo="${o.combo}"]`).click();
  if (o.classe) await page.locator('[data-dev="classe"]').selectOption(o.classe);
  if (o.roupa) await page.locator('[data-dev="roupa"]').selectOption(o.roupa);
  await page.locator(`.dev-ponto[data-ponto="${o.ponto}"]`).click();
  await expect(page.locator(`.dev-ponto[data-ponto="${o.ponto}"]`)).toHaveAttribute('aria-pressed', 'true');
}

/* ---------- 1. os assets ---------- */

test('assets: os 240 bustos e as 48 folhas (chibi e lateral) existem; retratos.json tem o lado de cada busto; o relatório existe', async ({ page }) => {
  test.setTimeout(180_000);
  const bustos = (RETRATOS as any).bustos as Record<string, { arquivo: string; olhaPara: string }>;
  const pedidos: string[] = [];
  for (const r of RACAS) for (const g of GENEROS) for (const roupa of ROUPAS) {
    for (const x of [null, ...EXPRESSOES]) {
      const nome = `${r}-${g}-${roupa}${x ? `-${x}` : ''}`;
      const b = bustos[`heroi-${nome}`];
      expect(b, nome).toBeTruthy();
      expect(b.arquivo).toBe(`img/retratos/herois/${nome}.webp`);
      expect(['direita', 'esquerda', 'frente']).toContain(b.olhaPara);
      pedidos.push(`assets/${b.arquivo}`);
    }
    const sufixo = roupa === 'comum' ? '' : `-${roupa}`;
    pedidos.push(`assets/sprites/chibi-${r}-${g}${sufixo}.png`, `assets/sprites/lateral-${r}-${g}${sufixo}.png`, `assets/img/herois/${r}-${g}-${roupa}.webp`);
  }
  expect(pedidos.length).toBe(240 + 48 * 3);
  for (const u of pedidos) expect(existsSync(`public/${u}`), u).toBe(true);
  // E o servidor entrega (uma amostra de cada tipo).
  for (const u of [pedidos[0], pedidos[5], pedidos[6], pedidos[7], pedidos[pedidos.length - 1]]) expect((await page.request.head(u)).ok(), u).toBe(true);
  expect(existsSync('relatorios/assets-herois.md')).toBe(true);
  expect(readFileSync('relatorios/assets-herois.md', 'utf8')).toContain('240');
});

/* ---------- 2. roupa comum antes da Forja ---------- */

test('antes da Forja: o herói usa a roupa comum (busto nas falas, chibi no Salão e o menu)', { tag: ['@layout'] }, async ({ page }) => {
  test.setTimeout(150_000);
  await semear(page, { ato: 1, parte: 1, cena: 'inicio', local: { tela: 'capitulo' } });
  await continuarEm(page, './?test=1');
  const busto = await bustoDoHeroi(page);
  await expect(busto).toHaveAttribute('data-retrato', /img\/retratos\/herois\/ayoran-m-comum(-[a-z]+)?\.webp$/);
  expect((await st(page)).roupa).toBe('comum');
  // O busto está virado para a NPC (o herói fica à direita: a arte olha para a direita, então espelha).
  await expect(busto).toHaveClass(/espelhado/);
});

/* ---------- 3 e 4. a transformação, "Erga-se" e o Fim do Ato I (paladina) ---------- */

test('Forja: a paladina se transforma (início, meio e fim), o save grava a roupa, "Erga-se" troca o busto e o Fim do Ato I mostra o busto da classe', { tag: ['@ato1-p6'] }, async ({ page }, info) => {
  test.setTimeout(300_000);
  await semear(page, {
    parte: 6, cena: null, local: { tela: 'mapa', mapa: 'salao-forja' }, pvAtual: 5, contadores: { flechas: 3 },
    divindade: 'solem', flags: ['fim_capitulo_02', 'nyme_caiu', 'escolheu_voz'], coletados: ['salao:entrada', 'salao:vozes'],
  }, { heroi: { classe: 'paladino', genero: 'f', nome: 'Lira' } });
  await continuarEm(page, './?test=1&transfPassos=1');
  await expect.poll(async () => (await st(page)).tela, { timeout: 90_000 }).toBe('salao');
  expect((await st(page)).roupa).toBe('comum');
  const forja = page.locator('.forja');
  for (let i = 0; i < 3; i++) {
    await expect(forja.locator('.forja-voto')).toHaveCount(1, { timeout: 30_000 });
    await forja.getByRole('button', { name: 'Eu juro' }).click();
    await page.waitForTimeout(250);
  }
  await forja.getByRole('button', { name: 'Continuar' }).click();
  await expect(forja.locator('.forja-reliquia-img')).toHaveAttribute('data-classe', 'paladino');
  await tocarReliquia(page);

  // A transformação, parando em cada etapa (?transfPassos=1).
  const etapa = async (e: string, progresso: number) => {
    await expect.poll(async () => { const t = (await st(page)).transformacao; return t ? `${t.etapa}:${t.progresso}` : null; }, { timeout: 20_000 }).toBe(`${e}:${progresso}`);
  };
  const seguir = () => f(page, 'continuarTransformacao');
  await etapa('branco', 0);
  expect((await st(page)).forja).toBe('transformacao');
  await expect(forja).toBeHidden();
  await seguir();
  await etapa('branco', 1);
  await page.waitForTimeout(150);
  if (fotoGrande(info.project.name)) await foto(page, info, 'transformacao-inicio');
  expect((await st(page)).roupa).toBe('comum');
  await seguir();
  await etapa('formando', 0);
  await seguir();
  await etapa('formando', 0.5);
  await page.waitForTimeout(150);
  if (fotoGrande(info.project.name)) await foto(page, info, 'transformacao-meio');
  await seguir();
  await etapa('clarao', 0);
  // A folha nova vale a partir daqui: a roupa da classe vai para o save.
  expect((await st(page)).roupa).toBe('paladino');
  await expect.poll(async () => (await salvoAuto(page))?.jogo?.personagem?.roupa, { timeout: 10_000 }).toBe('paladino');
  await seguir();
  await etapa('fim', 1);
  await page.waitForTimeout(150);
  if (fotoGrande(info.project.name)) await foto(page, info, 'transformacao-fim');
  await seguir();

  // Fase 6G: o nível 3 e o inventário vestido; depois o "Erga-se": o busto comum (determinado) → clarão → o da classe.
  await passarNivel3(page);
  await expect(forja.locator('.forja-erga')).toHaveText('Erga-se, Paladina de Sólem');
  await expect(forja.locator('.forja-busto-antes')).toHaveAttribute('data-retrato', 'img/retratos/herois/ayoran-f-comum-determinado.webp');
  const novo = forja.locator('.forja-busto-novo');
  await expect(novo).toHaveAttribute('data-retrato', 'img/retratos/herois/ayoran-f-paladino-determinado.webp');
  await expect(novo).toHaveAttribute('data-roupa', 'paladino');
  await expect.poll(async () => (await st(page)).bustoRevelacao, { timeout: 10_000 }).toBe('depois');
  await page.waitForTimeout(400);
  if (fotoGrande(info.project.name)) await foto(page, info, 'erga-se');
  await forja.getByRole('button', { name: 'Continuar' }).click();

  // Fim do Ato I: o busto da classe ao lado do resumo.
  const fim = page.locator('.tela-fim-capitulo');
  await expect(fim).toBeVisible({ timeout: 20_000 });
  await expect(fim.locator('.fim-rotulo')).toHaveText('Fim do Ato I');
  await expect(fim.locator('.fim-heroi-busto')).toHaveAttribute('data-retrato', 'img/retratos/herois/ayoran-f-paladino.webp');
  await expect(fim.locator('.fim-heroi-nome')).toHaveText('Lira');
  await expect(fim.locator('.fim-heroi-classe')).toHaveText('Paladina de Sólem');
  await page.waitForTimeout(1200);
  if (fotoGrande(info.project.name)) await foto(page, info, 'fim-ato1');
  // Depois: o "Em breve" mostra a arte da classe.
  await fim.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('.embreve-heroi img')).toHaveAttribute('data-retrato', 'img/herois/ayoran-f-paladino.webp', { timeout: 20_000 });
});

test('depois da Forja: as falas usam o busto da classe; gênero certo (paladina e paladino)', { tag: ['@layout'] }, async ({ page }) => {
  test.setTimeout(150_000);
  await semear(page, { ato: 1, parte: 1, cena: 'inicio', local: { tela: 'capitulo' } }, { heroi: { classe: 'paladino', genero: 'f', roupa: 'paladino' } });
  await continuarEm(page, './?test=1');
  const busto = await bustoDoHeroi(page);
  await expect(busto).toHaveAttribute('data-retrato', /img\/retratos\/herois\/ayoran-f-paladino(-[a-z]+)?\.webp$/);
  await expect(busto).toHaveClass(/espelhado/);
  expect((await st(page)).roupa).toBe('paladino');
});

test('depois da Forja: o paladino (masculino) usa o busto e o chibi dele', async ({ page }) => {
  test.setTimeout(150_000);
  await semear(page, { ato: 1, parte: 1, cena: 'inicio', local: { tela: 'capitulo' } }, { heroi: { classe: 'paladino', genero: 'm', roupa: 'paladino' } });
  await continuarEm(page, './?test=1');
  const busto = await bustoDoHeroi(page);
  await expect(busto).toHaveAttribute('data-retrato', /img\/retratos\/herois\/ayoran-m-paladino(-[a-z]+)?\.webp$/);
});

/* ---------- 5. saves antigos ---------- */

test('saves antigos (sem a roupa): do Ato II em diante vestem a classe; antes da Forja, a comum; com a flag forjado, a da classe', async ({ page }) => {
  test.setTimeout(150_000);
  await semear(page, { ato: 2, parte: 1, cena: 'inicio', local: { tela: 'capitulo' } });
  await continuarEm(page, './?test=1');
  await expect(page.locator('.embreve-heroi img')).toHaveAttribute('data-retrato', 'img/herois/ayoran-m-arcanista.webp', { timeout: 30_000 });
  expect((await st(page)).roupa).toBe('arcanista');
});

test('saves antigos: o card do save e o Salão (antes da Forja: comum; já forjado: a da classe)', async ({ page }) => {
  test.setTimeout(150_000);
  await semear(page, { parte: 6, cena: null, local: { tela: 'mapa', mapa: 'salao-forja' }, flags: ['fim_capitulo_02', 'nyme_caiu', 'forjado'], coletados: ['salao:entrada'] });
  await irAteMenu(page, './?test=1');
  await page.getByRole('button', { name: 'Carregar' }).click();
  await expect(page.locator('.save-busto').first()).toHaveAttribute('data-retrato', /ayoran-m-comum\.webp$/);
  await page.keyboard.press('Escape');
  await page.goto('./?test=1');
  await continuarEm(page, './?test=1');
  // Fase 6G: save forjado de antes do nível 3 recebe a oferta "A Forja mudou"; sobe e segue para o Salão.
  await page.locator('.forja-oferta-subir').click({ timeout: 60_000 });
  await passarNivel3(page, { ateVestir: true });
  await page.locator('.forja-oferta').getByRole('button', { name: 'Continuar' }).click({ timeout: 20_000 });
  await expect.poll(async () => (await st(page)).tela, { timeout: 90_000 }).toBe('salao');
  expect((await st(page)).roupa).toBe('arcanista');
});

/* ---------- 6. arquivo faltando ---------- */

test('arquivo faltando: sem a expressão, o busto normal da roupa; sem a roupa, o comum', async ({ page }) => {
  test.setTimeout(150_000);
  // Só as expressões do arcanista somem.
  await page.route(/retratos\/herois\/ayoran-m-arcanista-[a-z]+\.webp/, (r) => r.fulfill({ status: 404, body: '' }));
  await semear(page, { ato: 1, parte: 1, cena: 'inicio', local: { tela: 'capitulo' } }, { heroi: { roupa: 'arcanista' } });
  await continuarEm(page, './?test=1');
  let busto = await bustoDoHeroi(page);
  await expect(busto).toHaveAttribute('data-retrato', 'img/retratos/herois/ayoran-m-arcanista.webp');
  // Agora a roupa inteira some: volta para a comum.
  await page.unroute(/retratos\/herois\/ayoran-m-arcanista-[a-z]+\.webp/);
  await page.route(/retratos\/herois\/ayoran-m-arcanista/, (r) => r.fulfill({ status: 404, body: '' }));
  await page.route(/sprites\/chibi-ayoran-m-arcanista/, (r) => r.fulfill({ status: 404, body: '' }));
  await page.evaluate(() => sessionStorage.removeItem('semeado'));
  await page.goto('./?test=1&r=2');
  await continuarEm(page, './?test=1&r=2');
  busto = await bustoDoHeroi(page);
  await expect(busto).toHaveAttribute('data-retrato', /img\/retratos\/herois\/ayoran-m-comum(-[a-z]+)?\.webp$/);
});

/* ---------- 7. MODO DEV ---------- */

test('MODO DEV: escondido para o convidado', { tag: ['@layout'] }, async ({ page }) => {
  test.setTimeout(150_000);
  // Convidado (mesmo com o e-mail na lista).
  await page.goto('./?test=1&conta=nenhuma&devEmails=teste@exemplo.com');
  await page.locator('.loading-comecar').click({ timeout: 90_000 });
  const entrada = page.locator('.tela-entrada-inicio');
  for (let i = 0; i < 80 && !(await entrada.isVisible()); i++) {
    if (await page.locator('.dica-pular.visivel').isVisible()) await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
  }
  await expect(entrada).toBeVisible();
  await page.locator('.entrada-convidado').click();
  await page.locator('.conta-assim-mesmo').click();
  await expect(page.locator('.tela-menu')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.btn-modo-dev')).toHaveCount(0);
  await page.evaluate(() => { location.hash = '#/modoDev'; });
  await page.waitForTimeout(800);
  await expect(page.locator('.dev-comecar')).toHaveCount(0);
});

test('MODO DEV: escondido para as contas fora da lista', { tag: ['@layout'] }, async ({ page }) => {
  test.setTimeout(150_000);
  await irAteMenu(page, './?test=1');
  await expect(page.locator('.tela-menu .btn').first()).toBeVisible();
  await expect(page.locator('.btn-modo-dev')).toHaveCount(0);
  await irAteMenu(page, './?test=1&devEmails=outro@exemplo.com');
  await expect(page.locator('.btn-modo-dev')).toHaveCount(0);
});

test('MODO DEV: visível para a conta de dev, o último botão do menu; a tela cabe e os controles têm 44 px', { tag: ['@layout'] }, async ({ page }, info) => {
  test.setTimeout(150_000);
  await irAteMenu(page, DEV);
  const botoes = page.locator('.tela-menu .btn');
  await expect(botoes.last()).toHaveClass(/btn-modo-dev/);
  await abrirModoDev(page);
  await expect(page.locator('.selo-dev')).toBeVisible();
  // Os grupos e todos os pontos do JSON.
  const pontos = (PONTOS as any).pontos as { id: string }[];
  await expect(page.locator('.dev-ponto')).toHaveCount(pontos.length);
  await expect(page.locator('.dev-grupo h3')).toHaveText(['Prólogo', 'Ato I', 'Batalhas avulsas']);
  // Raça e gênero trocam o busto da prévia; Aleatório sorteia.
  await page.locator('.dev-combo[data-combo="azakar-f"]').click();
  await expect(page.locator('.dev-busto')).toHaveAttribute('data-retrato', /azakar-f-comum\.webp$/);
  await page.locator('[data-dev="nivel"]').selectOption('3');
  await page.locator('[data-dev="classe"]').selectOption('monge');
  await expect(page.locator('.dev-busto')).toHaveAttribute('data-retrato', /azakar-f-monge\.webp$/);
  await page.locator('.dev-aleatorio').click();
  await expect(page.locator('.dev-busto')).toHaveAttribute('data-retrato', /img\/retratos\/herois\//);
  // Sem rolagem lateral; alvos de 44 px.
  const larguras = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  expect(larguras[0]).toBeLessThanOrEqual(larguras[1] + 1);
  for (const sel of ['.dev-combo', '.dev-ponto', '.dev-comecar', '.dev-select']) {
    const c = await page.locator(sel).first().boundingBox();
    expect(c!.height, sel).toBeGreaterThanOrEqual(44);
  }
  if (fotoGrande(info.project.name)) {
    await page.locator('.dev-heroi').screenshot({ path: `tests/screenshots/${info.project.name}-fase6e-dev-criacao.png` });
    await page.locator('.dev-inicio').screenshot({ path: `tests/screenshots/${info.project.name}-fase6e-dev-pontos.png` });
  }
  // Sair do MODO DEV: volta ao menu, sem o selo.
  await page.locator('.dev-sair').click();
  await expect(page.locator('.tela-menu')).toBeVisible();
  await expect(page.locator('.selo-dev')).toHaveCount(0);
});

test('MODO DEV: começa no Tabuleiro 2 com as flags escolhidas; as ferramentas funcionam; grava só no slot DEV', async ({ page }, info) => {
  test.setTimeout(200_000);
  await abrirModoDev(page);
  await comecarDev(page, { combo: 'nyashi-f', classe: 'ladino', ponto: 'tabuleiro-2' });
  await expect(page.locator('[data-dev="flag-salvou_aylin"]')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('[data-dev="flag-salvou_aylin"]').click();
  await page.locator('[data-dev="flag-caminho_tolerancia"]').click();
  const reais = page.locator('[data-dev="reais"]');
  await reais.fill('77');
  await reais.press('Tab');
  await page.locator('.dev-comecar').click();
  await expect.poll(async () => (await st(page)).tela, { timeout: 90_000 }).toBe('lateral');
  let s = await st(page);
  expect(s).toMatchObject({ ato: 1, parte: 4, reais: 77, roupa: 'comum' });
  expect(s.flags).toContain('salvou_aylin');
  expect(s.flags).not.toContain('caminho_tolerancia');
  await expect(page.locator('.selo-dev')).toBeVisible();
  await page.waitForTimeout(1500);
  if (fotoGrande(info.project.name)) await foto(page, info, 'dev-selo-no-jogo');

  // Só o slot DEV: nada no automático nem nos manuais da conta.
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('fdg.save.dev') ?? 'null')?.jogo?.campanha?.parte)).toBe(4);
  expect(await salvoAuto(page)).toBeNull();
  expect(await page.evaluate(() => [localStorage.getItem('fdg.save.teste1.1'), localStorage.getItem('fdg.save.teste1.2')])).toEqual([null, null]);

  // Ferramentas DEV no MENU (depois da fala de abertura da parte).
  if ((await st(page)).cena) await fecharFala(page);
  await livre(page, 60_000);
  await page.locator('.btn-pausa').first().click();
  await expect(page.getByRole('button', { name: 'Sair do MODO DEV' })).toBeVisible();
  await page.getByRole('button', { name: 'Ferramentas DEV' }).click();
  await page.locator('[data-dev="reais"]').click();
  await expect.poll(async () => (await st(page)).reais).toBe(177);
  await page.locator('[data-dev="curar"]').click();
  await page.locator('[data-dev="flag-salvou_aylin"]').click();
  await expect.poll(async () => (await st(page)).flags).not.toContain('salvou_aylin');
  // Pular a cena: vai para a parte seguinte.
  await page.locator('[data-dev="pular"]').click();
  await expect.poll(async () => (await st(page)).parte, { timeout: 30_000 }).toBe(5);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('fdg.save.dev') ?? 'null')?.jogo?.campanha?.parte), { timeout: 15_000 }).toBe(5);
  expect(await salvoAuto(page)).toBeNull();
  s = await st(page);
  expect(s.reais).toBe(177);
});

test('MODO DEV: o ponto "A transformação" começa a Forja na transformação e termina no "Erga-se"', async ({ page }) => {
  test.setTimeout(200_000);
  await abrirModoDev(page);
  await comecarDev(page, { combo: 'arake-m', classe: 'guerreiro', ponto: 'transformacao' });
  await page.locator('.dev-comecar').click();
  await expect.poll(async () => (await st(page)).tela, { timeout: 90_000 }).toBe('salao');
  await expect.poll(async () => (await st(page)).roupa, { timeout: 30_000 }).toBe('guerreiro');
  await page.locator('.forja').getByRole('button', { name: 'Continuar' }).click({ timeout: 30_000 });
  // Fase 6G: depois da transformação vêm o nível 3 e o inventário vestido.
  await passarNivel3(page);
  await expect(page.locator('.forja-erga')).toContainText('Guerreiro', { timeout: 30_000 });
  expect(await page.evaluate(() => localStorage.getItem('fdg.save.dev'))).not.toBeNull();
});

test('sprites: as 5 classes de uma raça no mapa (foto composta)', async ({ page }, info) => {
  test.skip(info.project.name !== 'pixel-7', 'uma foto só');
  test.setTimeout(400_000);
  const recortes: Buffer[] = [];
  for (const classe of CLASSES) {
    await abrirModoDev(page);
    await comecarDev(page, { combo: 'azakar-m', classe, roupa: 'classe', ponto: 'salao' });
    await page.locator('.dev-comecar').click();
    await expect.poll(async () => (await st(page)).tela, { timeout: 90_000 }).toBe('salao');
    await expect.poll(async () => (await st(page)).roupa).toBe(classe);
    await expect.poll(async () => !!(await st(page)).heroi, { timeout: 60_000 }).toBe(true);
    await page.waitForTimeout(1500);
    const vp = page.viewportSize()!;
    recortes.push(await page.screenshot({ clip: { x: vp.width / 2 - 70, y: vp.height / 2 - 110, width: 140, height: 180 } }));
  }
  // As fotos vêm na escala do aparelho: cada recorte vira 280×360.
  const iguais = await Promise.all(recortes.map((r) => sharp(r).resize(280, 360, { fit: 'fill' }).png().toBuffer()));
  await sharp({ create: { width: 280 * iguais.length, height: 360, channels: 4, background: '#000' } })
    .composite(iguais.map((input, i) => ({ input, left: i * 280, top: 0 })))
    .png().toFile('tests/screenshots/fase6e-sprites-classes-no-mapa.png');
});

/* ---------- Fase 6F · batalha com a folha da classe ---------- */

/** O caminho da folha de batalha do herói na tela (o fundo do sprite do herói). */
const folhaDoHeroi = (page: Page) => page.evaluate(() => {
  for (const el of document.querySelectorAll<HTMLElement>('.tela-batalha *')) {
    const m = /img\/batalha\/herois\/([a-z-]+)\.png/.exec(el.style.backgroundImage);
    if (m) return m[1];
  }
  return null;
});

test('batalha (Fase 6F): depois da Forja o herói luta com a folha da classe; antes, a comum; sem a folha da classe, a comum', { tag: ['@layout'] }, async ({ page }, info) => {
  test.setTimeout(300_000);
  const lutar = async (roupa: string) => {
    await abrirModoDev(page);
    await comecarDev(page, { combo: 'nyashi-f', classe: 'ladino', roupa, ponto: 'batalha-mirtilo' });
    await page.locator('.dev-comecar').click();
    await expect.poll(async () => (await st(page)).tela, { timeout: 90_000 }).toBe('batalha');
    await expect.poll(() => folhaDoHeroi(page), { timeout: 30_000 }).not.toBeNull();
    return folhaDoHeroi(page);
  };
  expect(await lutar('classe')).toBe('nyashi-f-ladino');
  if (fotoGrande(info.project.name)) await foto(page, info, 'batalha-classe');
  expect(await lutar('comum')).toBe('nyashi-f');
  // A folha da classe faltando: a comum.
  await page.route('**/img/batalha/herois/nyashi-f-ladino.*', (r) => r.fulfill({ status: 404, body: '' }));
  await page.evaluate(() => sessionStorage.removeItem('semeado'));
  await page.reload();
  expect(await lutar('classe')).toBe('nyashi-f');
});

test('batalha (Fase 6F): as 40 folhas de classe existem, com as 6 poses', async () => {
  for (const r of RACAS) for (const g of GENEROS) for (const c of CLASSES) {
    const base = `public/assets/img/batalha/herois/${r}-${g}-${c}`;
    expect(existsSync(`${base}.png`), base).toBe(true);
    const meta = JSON.parse(readFileSync(`${base}.json`, 'utf8'));
    expect(Object.keys(meta.poses)).toEqual(['parado', 'ataque', 'atingido', 'ferido', 'caido', 'vitoria']);
  }
});
