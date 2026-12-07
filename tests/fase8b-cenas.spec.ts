import { expect, test } from '@playwright/test';
import { irAteMenu } from './ajudantes';
import { f, naCena, semear, st } from './fase6-ajuda';
import { ateFala, entrar, noAto2, semSprites } from './fase8b-ajuda';

/*
 * Fase 8B · 1: nenhuma imagem de cena mostra o mundo por cima ou por baixo.
 * - No palco do capítulo, os figurantes (sprites da praça) só aparecem sobre o painel da cena; sobre uma
 *   ilustração (a cura de Artho, o juramento na chuva) somem.
 * - Por cima de um mapa, enquanto uma imagem de cena está na tela, o canvas e o HUD somem (`mundo-oculto`)
 *   e o palco é opaco (celular deitado: o lado do diálogo fica escuro, nunca com o mapa).
 */

test.beforeEach(({}, info) => { test.skip(info.project.name !== 'pixel-7' && !info.tags.includes('@layout'), 'só no pixel-7'); });

test('a cura de Artho sem sprites por cima (e o juramento na chuva)', { tag: ['@layout'] }, async ({ page }, info) => {
  test.setTimeout(180_000);
  await noAto2(page, 8, 'a2m8-artho', ['gesto_par:olhos', 'venceu_bashmu']);
  await entrar(page);
  await naCena(page, 'a2m8-artho');
  await ateFala(page, 'Uma luz quente brota das suas mãos');
  await expect.poll(async () => (await st(page)).fundo).toBe('cena-cura-artho');
  // Os figurantes da praça continuam na cena, mas nenhum aparece sobre a ilustração.
  expect(((await st(page)).figurantes as string[]).length).toBeGreaterThan(0);
  await semSprites(page);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `tests/screenshots/${info.project.name}-fase8b-cura.png` });

  await f(page, 'goto', 'a2m10-mae');
  await ateFala(page, 'A água escorre pelo seu rosto');
  await expect.poll(async () => (await st(page)).fundo).toBe('cena-juramento-chuva');
  await semSprites(page);
});

test('sobre o mapa: com uma imagem de cena, o canvas e o HUD somem e o palco fica opaco', { tag: ['@layout'] }, async ({ page }, info) => {
  test.setTimeout(150_000);
  await semear(page, { ato: 0, parte: 'fullmun', cena: 'c01-soleira', modo: 'escolhas', flags: [], local: { tela: 'mapa', mapa: 'fullmun' } });
  await irAteMenu(page, './?test=1');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(async () => (await st(page)).pronto, { timeout: 60_000 }).toBe(true);
  const canvas = page.locator('.tela-mapa canvas').first();
  const visib = () => canvas.evaluate((e) => getComputedStyle(e).visibility);
  expect(await visib()).toBe('visible');
  expect(await page.evaluate(() => document.documentElement.classList.contains('mundo-oculto'))).toBe(false);

  // Uma conversa com ilustração (o chiqueiro): o mundo some inteiro.
  await f(page, 'goto', 'c01-grito');
  await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('mundo-oculto')), { timeout: 10_000 }).toBe(true);
  expect(await visib()).toBe('hidden');
  for (const sel of ['.mapa-hud', '.joystick', '.btn-interagir', '.indicador-borda']) {
    for (const v of await page.locator(sel).evaluateAll((els) => els.map((e) => getComputedStyle(e).visibility))) expect(v).toBe('hidden');
  }
  // O palco é opaco: fora da imagem (celular deitado), o fundo escuro do layout.
  expect(await page.locator('.mapa-palco .palco-cena').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(5, 4, 3)');
  // O MENU continua por cima.
  await expect(page.locator('.tela-mapa .btn-pausa')).toBeVisible();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `tests/screenshots/${info.project.name}-fase8b-mapa-cena.png` });

  // Uma conversa sem ilustração (os pensamentos do sonho, por cima do mapa): o mundo volta.
  await f(page, 'goto', 'sonho-pensamentos');
  await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('mundo-oculto')), { timeout: 10_000 }).toBe(false);
  expect(await visib()).toBe('visible');
});
