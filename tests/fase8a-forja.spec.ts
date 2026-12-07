import { expect, test, type Page, type TestInfo } from '@playwright/test';
import MAPA from '../src/data/mapas/salao-forja.json' with { type: 'json' };
import TEXTOS from '../src/data/textos.json' with { type: 'json' };
import CADERNO from '../src/data/caderno.json' with { type: 'json' };
import { cenaLateral, continuar, f, fecharFala, semear, st } from './fase6-ajuda';

/* Fase 8A, item 4: as sete vozes do Salão da Forja, um deus por vez, com as imagens do panteão. */

const ORDEM = ['solem', 'justar', 'ardor', 'expiria', 'eternus', 'mentis', 'irae'];
const VOZES = (TEXTOS as any).sonho.vozes as Record<string, { mensagem: string }>;
const DEUS = Object.fromEntries((CADERNO as any).paginas.filter((p: any) => p.deus).map((p: any) => [p.id, p.deus])) as Record<string, { nome: string; dominio: string }>;
/** Screenshots: o celular em pé e o celular deitado maior. */
const fotoVozes = (info: TestInfo) => info.project.name === 'pixel-7' || info.project.name === 'paisagem-915x412';

async function noSalao(page: Page, extra: Record<string, unknown> = {}, config: Record<string, unknown> = {}) {
  await semear(page, { parte: 6, cena: 'inicio', local: { tela: 'mapa', mapa: 'salao-forja' }, pvAtual: 5, contadores: { flechas: 3 }, ...extra }, { config });
  await continuar(page);
  await expect.poll(async () => (await st(page)).tela, { timeout: 90_000 }).toBe('salao');
}
async function semFala(page: Page) {
  await expect.poll(async () => { const s = await st(page); return !!s.pronto && !s.cena; }, { timeout: 30_000 }).toBe(true);
}
async function irAoPedestal(page: Page) {
  await cenaLateral(page, 'f-entrada', 60_000);
  await fecharFala(page);
  await semFala(page);
  const fp = (MAPA as any).pontos.frentePedestal;
  await f(page, 'andarAte', fp.x, fp.y);
}
const sobrepoe = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test('Fase 8A: as sete vozes, um deus por vez (imagem, nome, domínio e frase), avançando com Espaço; depois as sete juntas e a caixa final', { tag: ['@layout', '@ato1-p6'] }, async ({ page }, info) => {
  test.setTimeout(300_000);
  await noSalao(page);
  await irAoPedestal(page);
  // No tempo de verdade (sem o turbo), para ver cada deus e tirar a foto.
  // A espera antes de avançar sozinha fica longa: aqui só o Espaço avança (o avanço sozinho está no teste do PULAR).
  await page.evaluate(() => { Object.assign(window, { __fdgLento: true, __fdgVozesEspera: 60_000 }); });
  const vp = page.viewportSize()!;
  for (const [i, id] of ORDEM.entries()) {
    await expect.poll(async () => { const v = (await st(page)).vozes; return v?.deus === id && v?.completa; }, { timeout: 30_000 }).toBe(true);
    const s = await st(page);
    // Um deus por vez, com a imagem do panteão, o nome e o domínio do Compêndio e a frase do sonho.
    expect(s.vozes.naTela).toBe(1);
    expect(s.vozes.indice).toBe(i);
    const card = page.locator('.voz-deus:not(.saindo)');
    await expect(card).toHaveCount(1);
    await expect(card).toHaveAttribute('data-deus', id);
    const img = card.locator('.voz-img');
    await expect(img).toHaveAttribute('data-imagem', `img/panteao/${id}.webp`);
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    await expect(card.locator('.voz-nome')).toHaveText(DEUS[id].nome);
    await expect(card.locator('.voz-dominio')).toHaveText(DEUS[id].dominio);
    await expect(card.locator('.voz-frase')).toHaveText(VOZES[id].mensagem);
    // A estátua dele acesa (só ela).
    expect(s.coluna.acesas).toEqual([id]);
    // O véu preto a 55% sobre o Salão (por baixo das estátuas acesas).
    await expect.poll(async () => (await st(page)).coluna.veu).toBeGreaterThanOrEqual(0.5);
    // Cabe na tela; o PULAR (44 px) não tapa o MENU nem o deus.
    await page.waitForTimeout(800);
    const caixa = (await card.boundingBox())!;
    expect(caixa.y).toBeGreaterThanOrEqual(0);
    expect(caixa.y + caixa.height).toBeLessThanOrEqual(vp.height + 1);
    expect(caixa.x).toBeGreaterThanOrEqual(-1);
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(vp.width + 1);
    const pular = (await page.locator('.voz-pular').boundingBox())!;
    expect(pular.width).toBeGreaterThanOrEqual(44);
    expect(pular.height).toBeGreaterThanOrEqual(44);
    const menu = await page.locator('.btn-menu').first().boundingBox();
    if (menu) expect(sobrepoe(pular, menu)).toBe(false);
    expect(sobrepoe(pular, (await card.locator('.voz-frase').boundingBox())!)).toBe(false);
    // Celular em pé: ao centro; senão, do lado da estátua.
    const lado = s.vozes.lado as string;
    const meio = caixa.x + caixa.width / 2;
    if (vp.height > vp.width || lado === 'centro') expect(Math.abs(meio - vp.width / 2)).toBeLessThan(vp.width * 0.08);
    else if (lado === 'esquerda') expect(meio).toBeLessThan(vp.width / 2);
    else expect(meio).toBeGreaterThan(vp.width / 2);
    if (fotoVozes(info)) await page.screenshot({ path: `tests/screenshots/${info.project.name}-fase8a-voz-${id}.png` });
    await page.keyboard.press('Space');
    if (i < ORDEM.length - 1) await expect.poll(async () => (await st(page)).vozes.indice, { timeout: 10_000 }).toBe(i + 1);
  }
  // Depois do sétimo: as sete juntas (os sete feixes no pedestal) e a caixa de sempre.
  await expect.poll(async () => (await st(page)).vozes.juntas, { timeout: 15_000 }).toBe(true);
  expect(((await st(page)).coluna.acesas as string[]).sort()).toEqual([...ORDEM].sort());
  await cenaLateral(page, 'f-vozes', 20_000);
  await expect(page.locator('.cena-caixa.estilo-vozes')).toContainText('Todos os seres são importantes', { timeout: 20_000 });
  const s = await st(page);
  expect(s.vozes.vistos.map((v: { deus: string }) => v.deus)).toEqual(ORDEM);
  expect(s.vozes.pulou).toBe(false);
  await expect(page.locator('.voz-camada')).toHaveCount(0);
  await fecharFala(page);
});

test('Fase 8A: o PULAR vai direto para a caixa final; nunca há dois deuses na tela', { tag: ['@ato1-p6'] }, async ({ page }) => {
  test.setTimeout(240_000);
  await noSalao(page);
  await irAoPedestal(page);
  const naTela = new Set<number>();
  await expect.poll(async () => { const v = (await st(page)).vozes; if (v) naTela.add(v.naTela); return v?.indice ?? -1; }, { timeout: 30_000, intervals: [50] }).toBeGreaterThanOrEqual(1);
  for (let k = 0; k < 15; k++) { naTela.add((await st(page)).vozes.naTela); await page.waitForTimeout(40); }
  expect(Math.max(...naTela)).toBeLessThanOrEqual(1);
  await page.locator('.voz-pular').click();
  await cenaLateral(page, 'f-vozes', 20_000);
  await expect(page.locator('.cena-caixa.estilo-vozes')).toContainText('Todos os seres são importantes', { timeout: 20_000 });
  const s = await st(page);
  expect(s.vozes.pulou).toBe(true);
  expect(s.vozes.vistos.length).toBeLessThan(7);
  await expect(page.locator('.voz-camada')).toHaveCount(0);
  await fecharFala(page);
  await semFala(page);
});

test('Fase 8A: animações reduzidas: sem subida e sem tremor, só os fades', { tag: ['@ato1-p6'] }, async ({ page }) => {
  test.setTimeout(240_000);
  await noSalao(page, {}, { animacoesReduzidas: true });
  await irAoPedestal(page);
  await expect.poll(async () => (await st(page)).vozes?.deus ?? null, { timeout: 30_000 }).toBe('solem');
  const card = page.locator('.voz-deus').first();
  expect(await card.evaluate((el) => getComputedStyle(el).transform)).toBe('none');
  expect(await card.locator('.voz-frase-texto').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  await page.locator('.voz-pular').click();
  await cenaLateral(page, 'f-vozes', 20_000);
});

test('Fase 8A: Compêndio → Memórias → "As sete vozes" revê a sequência', { tag: ['@ato1-p6'] }, async ({ page }) => {
  test.setTimeout(240_000);
  await noSalao(page, { cena: null, coletados: ['salao:entrada', 'salao:vozes'] });
  await semFala(page);
  // A aba "Memórias" aparece depois da Forja.
  await f(page, 'setFlag', 'forjado');
  await page.locator('.btn-menu').first().click();
  await page.locator('.btn-compendio').click();
  await page.locator('.compendio-aba[data-aba="memorias"]').click();
  const item = page.locator('.compendio-item[data-memoria="vozes"]');
  await expect(item).toContainText('As sete vozes');
  await item.click();
  await expect(page.locator('.voz-camada.sozinha')).toBeVisible();
  await expect.poll(async () => (await st(page)).vozes?.deus ?? null, { timeout: 15_000 }).toBe('solem');
  await expect(page.locator('.voz-deus[data-deus="solem"] .voz-img')).toHaveAttribute('data-imagem', 'img/panteao/solem.webp');
  // Avança com um toque (completa a frase e depois passa ao próximo).
  await expect.poll(async () => (await st(page)).vozes.completa, { timeout: 15_000 }).toBe(true);
  await page.locator('.voz-camada').click({ position: { x: 20, y: 200 } });
  await expect.poll(async () => (await st(page)).vozes.deus, { timeout: 10_000 }).toBe('justar');
  await page.locator('.voz-pular').click();
  await expect(page.locator('.voz-camada')).toHaveCount(0, { timeout: 10_000 });
  // O Compêndio continua aberto.
  await expect(page.locator('.compendio')).toBeVisible();
});
