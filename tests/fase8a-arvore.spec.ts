import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { continuar, f, semear, st } from './fase6-ajuda';

/*
 * Fase 8A, item 3: a árvore ao lado da padaria do Tobias e a volta da Aylin para casa.
 * O caminho mais curto do pé da subida do templo (onde o herói volta depois do Mirtilo) até a porta da
 * Aylin passa atrás da copa do carvalho (1580, 536) e do telhado da padaria. A colisão da árvore é só o
 * tronco; copas e telhados ficam a 45% com o herói ou a Aylin atrás; a Aylin contorna obstáculos e, se
 * ficar presa ou longe demais, reaparece atrás do herói.
 */

/** Logo depois de "Levar a Aylin para casa": o herói no pé da subida, a Aylin seguindo. */
const MISSAO = {
  ato: 0, parte: 'fullmun', cena: 'c01-soleira', modo: 'escolhas',
  flags: ['evento_mirtilo', 'evento_mirtilo_fim', 'salvou_aylin', 'aylin_seguindo'],
  local: { tela: 'mapa', mapa: 'fullmun', x: 1262, y: 300, direcao: 'baixo', versaoMapa: 2 },
};
const ARVORE = { x: 1580, y: 536 };
const PORTA = { x: 1731, y: 320 };
const foto = (page: Page, info: TestInfo, nome: string) => page.screenshot({ path: `tests/screenshots/${info.project.name}-fase8a-${nome}.png` });

type Seg = { id: string; x: number; y: number; alfa: number; parado: number; reaparicoes: number; contornando: boolean; coberto: number };
type Copa = { id: string; x: number; y: number; alfa: number; translucido: boolean };
const aylin = async (page: Page): Promise<Seg | undefined> => ((await st(page)).seguidores as Seg[] | undefined)?.find((s) => s.id === 'aylin');
const copaDaArvore = (copas: Copa[]) => copas.find((c) => c.id === 'carvalho' && c.x === ARVORE.x && c.y === ARVORE.y);

async function naMissao(page: Page) {
  await semear(page, MISSAO);
  await continuar(page);
  await expect.poll(async () => { const s = await st(page); return s.tela === 'mapa' && s.mapa === 'fullmun' && !!s.pronto && !s.palco; }, { timeout: 90_000 }).toBe(true);
  await expect.poll(async () => (await aylin(page))?.id, { timeout: 10_000 }).toBe('aylin');
  expect((await st(page)).dica).toBe('Leve a Aylin para casa');
}

/**
 * Anda (por script, pela malha) até (x, y) e vigia a Aylin a cada ~100 ms: nunca presa por mais de
 * 1,5 s, nunca longe do herói. Devolve as amostras (para conferir copas e telhados).
 */
async function andarVigiando(page: Page, x: number, y: number, ate?: () => Promise<boolean>) {
  const amostras: { heroi: { x: number; y: number }; aylin?: Seg; copas: Copa[]; cena: string | null }[] = [];
  const andando = f(page, 'walkTo', x, y);
  let fim = false;
  void andando.then(() => { fim = true; });
  const t0 = Date.now();
  while (Date.now() - t0 < 30_000) {
    const s = await st(page);
    const a = (s.seguidores as Seg[]).find((g) => g.id === 'aylin');
    amostras.push({ heroi: s.heroi, aylin: a, copas: s.copas, cena: s.cena });
    if (a) {
      expect(a.parado, 'a Aylin não fica presa').toBeLessThan(1500);
      expect(Math.hypot(a.x - s.heroi.x, a.y - s.heroi.y), 'a Aylin acompanha o herói').toBeLessThan(220);
    }
    if (ate ? await ate() : fim) break;
    await page.waitForTimeout(100);
  }
  await andando;
  return amostras;
}

test('Aylin: pelo caminho mais curto, passa atrás da copa e do telhado da padaria e chega em casa sem travar', { tag: ['@cap01'] }, async ({ page }) => {
  test.setTimeout(240_000);
  await naMissao(page);
  // A árvore só colide no tronco: o corredor entre a subida e a padaria passa sob a copa.
  const amostras = await andarVigiando(page, PORTA.x, PORTA.y, async () => (await st(page)).cena === 'c01-aylin-casa');
  await expect.poll(async () => (await st(page)).cena, { timeout: 15_000 }).toBe('c01-aylin-casa');
  // No caminho, o herói ou a Aylin ficaram atrás da copa e do telhado: os dois ficaram a 45%.
  const vistas = amostras.flatMap((a) => a.copas);
  expect(vistas.some((c) => c.id === 'carvalho' && c.translucido), 'a copa do carvalho ficou translúcida').toBe(true);
  expect(vistas.some((c) => c.id === 'padaria' && c.translucido), 'o telhado da padaria ficou translúcido').toBe(true);
  expect(Math.min(...vistas.filter((c) => c.translucido).map((c) => c.alfa))).toBeCloseTo(0.45, 2);
  expect(amostras.every((a) => (a.aylin?.reaparicoes ?? 0) === 0), 'sem precisar reaparecer').toBe(true);
  // A conversa fecha e a missão termina.
  await expect.poll(async () => {
    const s = await st(page);
    if (!s.palco) return true;
    if (!(s.escolhas ?? []).length) await f(page, 'avancar');
    else await page.locator('.cena-escolha').first().click().catch(() => {});
    return false;
  }, { timeout: 45_000, intervals: [220] }).toBe(true);
  const s = await st(page);
  expect(s.flags).toContain('aylin_em_casa');
  expect(s.seguidores).toEqual([]);
  // O herói volta na frente da porta, ainda atrás do telhado da padaria; longe dele, tudo volta ao normal.
  await f(page, 'teleport', 1140, 880);
  await expect.poll(async () => ((await st(page)).copas as Copa[]).filter((c) => c.translucido).length, { timeout: 5000 }).toBe(0);
});

test('Aylin: passando de propósito atrás da árvore e rodeando o tronco, ela contorna e chega em casa', { tag: ['@cap01', '@layout'] }, async ({ page }, info) => {
  test.skip(!['pixel-7', 'paisagem-844x390'].includes(info.project.name), 'um aparelho em pé e um deitado');
  test.setTimeout(240_000);
  await naMissao(page);
  // Atrás da copa, do lado esquerdo do tronco; depois um passo para a direita (a Aylin vem atrás).
  await andarVigiando(page, 1500, 470);
  await andarVigiando(page, 1556, 466);
  await expect.poll(async () => {
    const a = await aylin(page);
    return !!a && Math.abs(a.x - 1515) < 40 && Math.abs(a.y - 468) < 30;
  }, { timeout: 8000 }).toBe(true);
  // A copa fica a 45% (transição de 0,2 s) com os dois atrás dela.
  await expect.poll(async () => copaDaArvore((await st(page)).copas)?.alfa, { timeout: 3000 }).toBe(0.45);
  const s = await st(page);
  const copa = copaDaArvore(s.copas)!;
  expect(copa.translucido).toBe(true);
  const a = (await aylin(page))!;
  expect(a.y, 'a Aylin está atrás da árvore').toBeLessThan(ARVORE.y);
  expect(Math.abs(a.x - ARVORE.x), 'a Aylin está atrás da copa').toBeLessThan(111);
  await foto(page, info, 'arvore');

  // Rodeia o tronco por baixo e volta por cima: a reta da Aylin até o rastro cruza o tronco.
  await andarVigiando(page, 1560, 560);
  await andarVigiando(page, 1620, 560);
  await andarVigiando(page, 1620, 470);
  await andarVigiando(page, 1540, 470);
  // E segue para a porta: a missão termina sem travar.
  await andarVigiando(page, PORTA.x, PORTA.y, async () => (await st(page)).cena === 'c01-aylin-casa');
  await expect.poll(async () => (await st(page)).cena, { timeout: 15_000 }).toBe('c01-aylin-casa');
});

test('seguidor: contorna a padaria pela malha e reaparece atrás do herói (com fade) quando fica longe', { tag: ['@cap01'] }, async ({ page }) => {
  test.setTimeout(180_000);
  await naMissao(page);
  // O herói na frente da padaria; a Aylin do outro lado dela (a reta passa pela casa).
  // (O teleporte já leva a Aylin para trás do herói: espera o fade terminar.)
  await f(page, 'teleport', 1765, 760);
  await expect.poll(async () => (await aylin(page))!.alfa === 1 && Math.hypot((await aylin(page))!.x - 1765, (await aylin(page))!.y - 760) < 70, { timeout: 5000 }).toBe(true);
  const antes = (await aylin(page))!.reaparicoes;
  await expect.poll(async () => f(page, 'moverSeguidor', 'aylin', 1765, 520)).toBe(true);
  let contornou = false;
  let maxParado = 0;
  await expect.poll(async () => {
    const a = (await aylin(page))!;
    contornou ||= a.contornando;
    maxParado = Math.max(maxParado, a.parado);
    const h = (await st(page)).heroi;
    return Math.hypot(a.x - h.x, a.y - h.y) < 70;
  }, { timeout: 20_000, intervals: [100] }).toBe(true);
  expect(contornou, 'contornou pela malha andável').toBe(true);
  expect(maxParado, 'não ficou presa').toBeLessThan(1500);
  expect((await aylin(page))!.reaparicoes, 'contornou sem reaparecer').toBe(antes);

  // Herói teleportado para longe: ela some e reaparece um passo atrás dele, sem travar.
  await f(page, 'teleport', 1140, 880);
  const alfas: number[] = [];
  await expect.poll(async () => {
    const a = (await aylin(page))!;
    alfas.push(a.alfa);
    return a.reaparicoes;
  }, { timeout: 3000, intervals: [50] }).toBe(antes + 1);
  await expect.poll(async () => {
    const a = (await aylin(page))!;
    alfas.push(a.alfa);
    return a.alfa === 1 && Math.hypot(a.x - 1140, a.y - 880) < 70;
  }, { timeout: 3000, intervals: [50] }).toBe(true);
  expect(Math.min(...alfas), 'fade curto').toBeLessThan(1);
});
