import { expect, test, type Page } from '@playwright/test';
import { f, naCena, st, textoFala } from './fase6-ajuda';
import { ateFala, entrar, noAto2 } from './fase8b-ajuda';

/*
 * Fase 8B · 4: a mãe de Aylin (e do par) se chama Éliz. O nome aparece nas falas e no Compêndio, e o busto
 * com medo (npc-mae-aylin-medo) entra em três pontos: o grito no momento 1, quando ela corre para Aylin
 * antes da Batalha 4 (momento 7) e quando pergunta pelo par no momento 10 (depois vem o luto).
 */

const FLAGS = ['gesto_par:olhos', 'salvou_hulda', 'emboscada', 'venceu_bashmu', 'centelha_artho'];
const busto = (page: Page) => page.locator('.tela-capitulo .cena-busto');
async function bustoDaEliz(page: Page, expressao: 'medo' | 'luto' | null) {
  await expect(page.locator('.tela-capitulo .cena-nome')).toHaveText('Éliz', { timeout: 15_000 });
  const alvo = expressao ? `npc-mae-aylin-${expressao}` : 'npc-mae-aylin.';
  await expect.poll(async () => (await busto(page).getAttribute('data-retrato')) ?? '', { timeout: 15_000 }).toContain(alvo);
}

test.beforeEach(({}, info) => { test.skip(info.project.name !== 'pixel-7', 'Ato II: só no pixel-7'); });

test('Éliz: o nome nas falas e o busto com medo nos três pontos (momentos 1, 7 e 10)', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(300_000);
  await noAto2(page, 1, 'a2m1-abertura', FLAGS);
  await entrar(page);
  await naCena(page, 'a2m1-abertura');
  // Momento 1: o grito.
  await ateFala(page, 'Ela é só uma criança');
  await bustoDaEliz(page, 'medo');

  // Momento 7: o nome na narração e ela correndo para Aylin, antes da Batalha 4.
  await f(page, 'goto', 'a2m7-bashmu');
  await ateFala(page, 'Éliz corre e a abraça');
  await ateFala(page, 'Vem cá, filha');
  await bustoDaEliz(page, 'medo');

  // Momento 10: a pergunta pelo par com medo; a fala seguinte dela, de luto.
  await f(page, 'goto', 'a2m10-mae');
  await naCena(page, 'a2m10-mae');
  await expect.poll(() => textoFala(page), { timeout: 15_000 }).toContain('onde está');
  await bustoDaEliz(page, 'medo');
  // Depois da narração e do choro de Aylin, a próxima fala dela (o gesto dos olhos) já é de luto.
  await ateFala(page, 'fechou os olhos', 30);
  await bustoDaEliz(page, 'luto');
  expect((await st(page)).cena).toBe('a2m10-mae');
});

test('Éliz no Compêndio: "Éliz. Mãe de Aylin e de {par}."', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(180_000);
  await noAto2(page, 10, 'a2m10-mae', FLAGS, undefined, { compendio: { conhecidos: ['mae-aylin'], vistos: { 'mae-aylin': 1 } } });
  await entrar(page);
  await naCena(page, 'a2m10-mae');
  await page.locator('.btn-pausa').first().click();
  await page.locator('.btn-compendio').click();
  const item = page.locator('.compendio-item[data-ficha="mae-aylin"]');
  await expect(item.locator('.ci-nome')).toHaveText('Éliz');
  await item.click();
  await expect(page.locator('.ficha-nome')).toHaveText('Éliz');
  // O par do Guerreiro (o Lino, com o gesto dos olhos): o nome dele, não o token.
  await expect(page.locator('.ficha-paragrafo').first()).toHaveText(/^Éliz\. Mãe de Aylin e de [A-ZÀ-Ú][\p{L}']+\.$/u);
  await expect(page.locator('.ficha-paragrafo').nth(1)).toHaveText('Na praça, se pôs entre a filha e Bashmu sem arma nenhuma.');
});
