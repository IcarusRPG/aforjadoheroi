import { expect, test, type Page } from '@playwright/test';
import { ateEscolhas, f, falaCompleta, naCena, proximo, st, textoFala } from './fase6-ajuda';
import { ateFala, desimpedir, entrar, noAto2, semSprites } from './fase8b-ajuda';

/*
 * Fase 8B · 2: os momentos 5 a 10 do Ato II com as imagens ilustradas no lugar do painel com sprites, na
 * ordem da tabela (crossfade de 0,6 s, zoom lento, brasas na praça em chamas e a chuva de sempre). O
 * momento 11 (cemitério) continua igual. Sem a imagem (cena-praca-prisioneiros), o trecho fica no painel.
 */

const FLAGS = ['gesto_par:olhos', 'salvou_hulda', 'emboscada', 'venceu_bashmu', 'centelha_artho'];
const ilustracao = (page: Page) => st(page).then((s) => s.ilustracao as string | null);
async function mostra(page: Page, id: string | null) {
  await expect.poll(() => ilustracao(page), { timeout: 15_000 }).toBe(id);
}
/** A ilustração na tela: sem sprites, com o crossfade de 0,6 s e o zoom lento. */
async function ilustrada(page: Page, id: string, efeito: string | null = 'brasas') {
  await mostra(page, id);
  await semSprites(page);
  const img = page.locator(`.tela-capitulo .cena-fundo.visivel[data-cena="${id}"]`);
  await expect(img).toHaveClass(/ilustracao/);
  expect(await img.evaluate((e) => getComputedStyle(e).transitionDuration)).toBe('0.6s');
  expect(await img.evaluate((e) => getComputedStyle(e).animationName)).toBe('zoom-lento');
  expect((await st(page)).efeito).toBe(efeito);
  if (efeito === 'brasas') expect(await page.locator('.tela-capitulo .cena-efeito .a2-brasa').count()).toBeGreaterThan(5);
}
async function escolher(page: Page, re: RegExp) {
  await ateEscolhas(page);
  await page.locator('.cena-escolhas button').filter({ hasText: re }).first().click();
}
async function seguirRolagem(page: Page) {
  const b = page.locator('.rolagem-seguir');
  await expect(b).toBeVisible({ timeout: 30_000 });
  await b.click();
  // A rolagem sai com um fade: só depois disso a fala seguinte vale.
  await expect(page.locator('.rolagem-fundo')).toHaveCount(0, { timeout: 15_000 });
}

test.beforeEach(({}, info) => { test.skip(info.project.name !== 'pixel-7' && !info.tags.includes('@layout'), 'Ato II: só no pixel-7'); });

test('momentos 5 a 9: as ilustrações na ordem da tabela, com brasas e sem sprites', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(300_000);
  await noAto2(page, 5, 'a2m5-praca', ['gesto_par:olhos', 'salvou_hulda', 'emboscada']);
  await entrar(page);
  await naCena(page, 'a2m5-praca');
  // Momento 5: a chegada e, nas falas de Kusarikku e Bashmu, o Kusarikku.
  await ateFala(page, 'Você vê Artho caído');
  await ilustrada(page, 'cena-praca-chegada');
  await ateFala(page, 'Olha só. Um filhote');
  await ilustrada(page, 'cena-praca-kusarikku');
  await ateFala(page, 'Kusarikku. Resolva.');
  await mostra(page, 'cena-praca-kusarikku');
  // As batalhas não mudam: o botão de lutar leva à batalha de sempre.
  await falaCompleta(page);
  await proximo(page);
  await expect(page.locator('.cena-escolhas button')).toHaveText(/Lutar/, { timeout: 15_000 });

  // Momento 6 e 7.
  await f(page, 'goto', 'a2m6-arqueiros');
  await ateFala(page, 'Derruba');
  await ilustrada(page, 'cena-praca-arqueiros');
  await f(page, 'goto', 'a2m7-bashmu');
  await ateFala(page, 'Bashmu empurra Aylin');
  await ilustrada(page, 'cena-praca-bashmu');

  // Momento 8: a cura (com a Centelha), o alerta, a reação sobre a mesma imagem e o resultado.
  await f(page, 'goto', 'a2m8-artho');
  await ateFala(page, 'Uma luz quente brota');
  await expect.poll(async () => (await st(page)).fundo).toBe('cena-cura-artho');
  await semSprites(page);
  await ateFala(page, 'Atrás de você!');
  await ilustrada(page, 'cena-praca-alerta');
  await f(page, 'forceRoll', [8]);
  for (let i = 0; i < 40 && !(await page.locator('.batalha-reacao').count()); i++) if (!(await desimpedir(page))) await proximo(page);
  await expect(page.locator('.batalha-reacao-usar')).toBeVisible();
  // O botão da reação aparece sobre a mesma imagem.
  await mostra(page, 'cena-praca-alerta');
  await semSprites(page);
  await page.locator('.batalha-reacao-usar').click();
  await seguirRolagem(page);
  await expect.poll(async () => ((await st(page)).flags as string[]).includes('reacao_kusarikku:sucesso'), { timeout: 30_000 }).toBe(true);
  await ateFala(page, 'intercepta o golpe');
  await ilustrada(page, 'cena-praca-desarme');

  // Momento 9: o interrogatório inteiro.
  await f(page, 'goto', 'a2m9-interrogatorio');
  await ateFala(page, 'Quem mais veio com vocês?');
  await ilustrada(page, 'cena-praca-interrogatorio');
  await f(page, 'forceRoll', [20]);
  await escolher(page, /Encostar a lâmina/);
  await seguirRolagem(page);
  await ateFala(page, 'Girtab.');
  await ilustrada(page, 'cena-praca-interrogatorio');
});

test('momento 10: os prisioneiros (fallback no painel), julgados, a Éliz na chuva e o cemitério igual', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(300_000);
  await noAto2(page, 10, 'a2m10-chuva', FLAGS);
  await entrar(page, './?test=1&cancaoSeg=3');
  await naCena(page, 'a2m10-chuva');
  await falaCompleta(page);
  // cena-praca-prisioneiros não existe: o trecho fica no painel da chuva, com os sprites, como antes.
  await expect.poll(async () => (await st(page)).ilustracoesFaltando, { timeout: 15_000 }).toContain('cena-praca-prisioneiros');
  await mostra(page, null);
  expect((await st(page)).fundo).toBe('praca-fulmun-chuva');
  await expect.poll(async () => ((await st(page)).figurantesVisiveis as string[]).length).toBeGreaterThan(3);
  await escolher(page, /Amarrem os três/);
  await ateFala(page, 'Kobanu e Gerulf amarram');
  await ilustrada(page, 'cena-praca-julgados', null);
  // A chuva que já existe continua por cima.
  await expect(page.locator('.tela-capitulo .palco-cena')).toHaveClass(/visual-chuva/);
  await ateFala(page, 'onde está');
  await ilustrada(page, 'cena-chuva-eliz', null);
  await ateFala(page, 'A água escorre');
  await expect.poll(async () => (await st(page)).fundo).toBe('cena-juramento-chuva');
  await semSprites(page);

  // Momento 11: o cemitério continua como hoje (painel com os figurantes, sem ilustração).
  await f(page, 'goto', 'a2m11-enterro');
  await ateFala(page, 'Hoje nos despedimos');
  await mostra(page, null);
  expect((await st(page)).fundo).toBe('cemiterio-dia');
  await expect.poll(async () => ((await st(page)).figurantesVisiveis as string[]).length).toBeGreaterThan(3);
});

test('momento 10: libertados mostra a imagem; executados continua com o corte para preto', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(240_000);
  await noAto2(page, 10, 'a2m10-chuva', FLAGS);
  await entrar(page);
  await naCena(page, 'a2m10-chuva');
  await escolher(page, /Vão embora/);
  await ateFala(page, 'Os três fogem');
  await ilustrada(page, 'cena-praca-libertados', null);

  await f(page, 'goto', 'a2m10-executados');
  await ateFala(page, 'Não! Espere');
  await proximo(page);
  await expect.poll(async () => (await st(page)).acao?.tipo, { timeout: 15_000 }).toBe('preto');
  await ateFala(page, 'Quando tudo termina');
  expect((await st(page)).fundo).toBe('praca-fulmun-chuva');
});

test('fotos: a praça com brasas e a Éliz na chuva', { tag: ['@ato2', '@layout'] }, async ({ page }, info) => {
  test.setTimeout(180_000);
  await noAto2(page, 6, 'a2m6-arqueiros', FLAGS);
  await entrar(page);
  await naCena(page, 'a2m6-arqueiros');
  // Sem avançar falas (a cena termina no botão de lutar): a ilustração entra junto com a cena.
  await falaCompleta(page);
  await ilustrada(page, 'cena-praca-arqueiros');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `tests/screenshots/${info.project.name}-fase8b-praca-brasas.png` });
  await f(page, 'goto', 'a2m10-mae');
  await naCena(page, 'a2m10-mae');
  await expect.poll(() => textoFala(page), { timeout: 15_000 }).toContain('onde está');
  await falaCompleta(page);
  await ilustrada(page, 'cena-chuva-eliz', null);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `tests/screenshots/${info.project.name}-fase8b-chuva-eliz.png` });
});
