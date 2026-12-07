import { expect, test, type Page } from '@playwright/test';
import { irAteMenu } from './ajudantes';
import { f, st } from './fase6-ajuda';

/*
 * Fase 8B · 3: o Ladino ataca (Luta) e causa dano com a Destreza, antes e depois da Forja. O registro da
 * batalha e a ficha do MENU mostram "DES". O Guerreiro continua com a Força.
 */

const DEV = './?test=1&devEmails=teste@exemplo.com';

/** Um treino com a Nyme (MODO DEV) com a classe, o nível e os atributos pedidos. */
async function treino(page: Page, classe: string, nivel: '1' | '3', atributos: Record<string, number>) {
  await irAteMenu(page, DEV);
  await page.locator('.btn-modo-dev').click();
  await expect(page.locator('.tela-dev')).toBeVisible({ timeout: 20_000 });
  await page.locator('[data-dev="classe"]').selectOption(classe);
  await page.locator('[data-dev="nivel"]').selectOption(nivel);
  await page.locator('[data-dev="atributos-padrao"]').click();
  for (const [a, v] of Object.entries(atributos)) await page.locator(`[data-dev="atributo-${a}"]`).fill(String(v));
  await page.locator('.dev-ponto[data-ponto="batalha-treino"]').click();
  await page.locator('.dev-comecar').click();
  await expect.poll(async () => (await st(page)).tela, { timeout: 90_000 }).toBe('batalha');
}
async function vezDoHeroi(page: Page, timeout = 60_000) {
  await expect.poll(async () => { const s = await st(page); return s.vez === 'heroi' && !!(await page.locator('.batalha-comandos .batalha-cmd:not(:disabled)').count()); }, { timeout }).toBe(true);
}
const log = async (page: Page) => ((await st(page)).log as string[]).join('\n');

test.beforeEach(({}, info) => { test.skip(info.project.name !== 'pixel-7' && !info.tags.includes('@layout'), 'só no pixel-7'); });

test('Ladino no nível 3: as duas adagas atacam com Luta (DES) e somam a DES no dano; a ficha mostra "Luta (DES)" e "1d4 + DES"', { tag: ['@layout'] }, async ({ page }, info) => {
  test.setTimeout(240_000);
  await treino(page, 'ladino', '3', { FOR: 0, DES: 3, CON: 2, INT: 1, SAB: 1, CAR: 1 });
  expect((await st(page)).nivel).toBe(3);
  await vezDoHeroi(page);
  await f(page, 'setPvInimigo', 99);
  // Dois acertos (sem crítico): 15 nas duas adagas.
  await f(page, 'forceRoll', [15, 15]);
  await page.locator('.batalha-cmd[data-comando="atacar"]').click();
  if (await page.locator('.batalha-mod-ir').isVisible().catch(() => false)) await page.locator('.batalha-mod-ir').click();
  await expect.poll(async () => /Adaga \(2ª\): /.test(await log(page)), { timeout: 30_000 }).toBe(true);
  const texto = await log(page);
  const um = texto.match(/^Adaga: 15 \+ Luta \(DES (\d+)[^)]*\) = (\d+) .*· 1d4 \[\d\] \+ DES (\d+)/m);
  const dois = texto.match(/^Adaga \(2ª\): 15 \+ Luta \(DES (\d+)[^)]*\) = (\d+) .*· 1d4 \[\d\] \+ DES (\d+)/m);
  expect(um, texto).not.toBeNull();
  expect(dois, texto).not.toBeNull();
  // A DES do ataque é a mesma do dano, nas duas adagas.
  expect(um![3]).toBe(um![1]);
  expect(dois![3]).toBe(um![1]);
  expect(texto).not.toMatch(/Adaga.*Luta \(FOR/);

  // A ficha do MENU: o ataque e o dano com DES; na aba Perícias, a Luta com DES.
  await page.locator('.btn-pausa').click();
  await page.locator('.btn-ficha').click();
  const resumo = page.locator('.ficha-painel');
  await expect(resumo.locator('tr[data-linha="Ataque"] td')).toContainText('Luta (DES)');
  await expect(resumo.locator('tr[data-linha="Dano"] td')).toContainText(`1d4 + DES (+${um![1]})`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `tests/screenshots/${info.project.name}-fase8b-ficha-ladino.png` });
  await page.locator('.ficha-aba[data-aba="pericias"]').click();
  await expect(page.locator('.ficha-painel tr[data-pericia="luta"] td').nth(1)).toHaveText('DES');
});

test('Ladino antes da Forja (treino com a Nyme): a Bicuda usa Luta (DES) e soma a DES no dano', async ({ page }) => {
  test.setTimeout(180_000);
  await treino(page, 'ladino', '1', { FOR: 0, DES: 3, CON: 2, INT: 1, SAB: 1, CAR: 1 });
  await vezDoHeroi(page);
  await f(page, 'setPvInimigo', 99);
  await f(page, 'forceRoll', [15]);
  await page.locator('.batalha-cmd[data-comando="bicuda"]').click();
  await expect.poll(async () => /^Bicuda: /m.test(await log(page)), { timeout: 30_000 }).toBe(true);
  // (A raça pode somar na DES: o valor do ataque é o mesmo do dano.)
  const m = (await log(page)).match(/^Bicuda: 15 \+ Luta \(DES (\d+)[^)]*\) = \d+ .*· 1d4 \[\d\] \+ DES (\d+) = \d+/m);
  expect(m).not.toBeNull();
  expect(m![2]).toBe(m![1]);
  expect(Number(m![1])).toBeGreaterThanOrEqual(3);
});

test('Guerreiro continua com a Força no ataque e no dano', async ({ page }) => {
  test.setTimeout(180_000);
  await treino(page, 'guerreiro', '1', { FOR: 2, DES: 3, CON: 2, INT: 0, SAB: 1, CAR: 0 });
  await vezDoHeroi(page);
  await f(page, 'setPvInimigo', 99);
  await f(page, 'forceRoll', [15]);
  await page.locator('.batalha-cmd[data-comando="bicuda"]').click();
  await expect.poll(async () => /^Bicuda: /m.test(await log(page)), { timeout: 30_000 }).toBe(true);
  const m = (await log(page)).match(/^Bicuda: 15 \+ Luta \(FOR (\d+)[^)]*\) = \d+ .*· 1d4 \[\d\] \+ FOR (\d+) = \d+/m);
  expect(m).not.toBeNull();
  expect(m![2]).toBe(m![1]);
});
