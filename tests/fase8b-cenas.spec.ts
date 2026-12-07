import { expect, test, type Page } from '@playwright/test';
import { irAteMenu } from './ajudantes';
import { f, falaCompleta, fecharBencao, naCena, proximo, semear, st, textoFala } from './fase6-ajuda';

/*
 * Fase 8B · 1: nenhuma imagem de cena mostra o mundo por cima ou por baixo.
 * - No palco do capítulo, os figurantes (sprites da praça) só aparecem sobre o painel da cena; sobre uma
 *   ilustração (a cura de Artho, o juramento na chuva) somem.
 * - Por cima de um mapa, enquanto uma imagem de cena está na tela, o canvas e o HUD somem (`mundo-oculto`)
 *   e o palco é opaco (celular deitado: o lado do diálogo fica escuro, nunca com o mapa).
 */

const GUERREIRO = {
  classe: 'guerreiro', nivel: 3, viuVideoForja: true,
  atributosFinais: { FOR: 3, DES: 1, CON: 2, INT: 0, SAB: 1, CAR: 0 },
  nivel3: { pericias: ['atletismo', 'iniciativa', 'intimidacao', 'vontade'], poderes: ['golpe-pesado', 'golpe-devastador'], atributo: null, presenca: null, voto: null },
  equipado: { corpo: 'couraca-vigilia', maoPrincipal: 'reliquia-montante', maoSecundaria: 'ocupada' },
};
const BASE = ['fim_capitulo_02', 'par_caiu', 'forjado', 'fim_ato_1'];
const MOM = ['invasao', 'templo', 'ruas', 'passagem', 'praca', 'arqueiros', 'bashmu', 'luz', 'interrogatorio', 'chuva', 'enterro', 'cancao'];

export function noAto2(page: Page, parte: number, cena: string, flags: string[] = [], heroi: Record<string, unknown> = GUERREIRO, extra: Record<string, unknown> = {}) {
  return semear(page, {
    ato: 2, parte, momento: MOM[parte - 1], cena, modo: 'falas', local: { tela: 'capitulo' }, divindade: 'mentis',
    flags: [...BASE, ...flags], pvAtual: 30, pmAtual: 9, ...extra,
  }, { heroi });
}
export async function entrar(page: Page, url = './?test=1') {
  await irAteMenu(page, url);
  await page.getByRole('button', { name: 'Continuar' }).click();
}
/** Bênção, rolagem ou ação de tela por cima: espera ou fecha (sem tocar, que pularia falas). */
export async function desimpedir(page: Page): Promise<boolean> {
  await fecharBencao(page);
  const rol = page.locator('.rolagem-seguir');
  if (await rol.count()) { await rol.click().catch(() => undefined); await page.waitForTimeout(300); return true; }
  if ((await st(page)).acao) { await page.waitForTimeout(250); return true; }
  return false;
}
export async function ateFala(page: Page, trecho: string, passos = 120) {
  for (let i = 0; i < passos; i++) {
    if (await desimpedir(page)) continue;
    await falaCompleta(page);
    if (await desimpedir(page)) continue;
    if ((await textoFala(page)).includes(trecho)) return;
    await proximo(page);
  }
  throw new Error(`fala não apareceu: ${trecho}`);
}
/** Nenhum sprite à vista: nenhum figurante visível (os que existem estão escondidos). */
export async function semSprites(page: Page) {
  await expect.poll(async () => (await st(page)).figurantesVisiveis, { timeout: 10_000 }).toEqual([]);
}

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
