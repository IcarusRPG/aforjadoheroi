import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test';
import { cenaLateral, continuar, f, fecharFala, livre, semear, st } from './fase6-ajuda';

/*
 * Fase 8A · item 5: andar para a direita (ou a esquerda) mostra o herói DE LADO, nunca de frente ou de
 * costas, nos mapas (Fülmun) e na fase lateral (as ruas em chamas do Ato II), no celular com o joystick
 * (ângulos de 0°, 15°, 30° e 45° para cima e para baixo) e no PC com as setas (0° e 45°: o teclado só faz
 * esses). Regra (src/exploracao/direcao.ts): de lado sempre que |x| ≥ 0,6·|y|; histerese de 120 ms.
 * O herói é um Araké guerreiro: a folha dele vinha com a vista "direita" olhando para a esquerda.
 */

const HEROI = { raca: 'arake', genero: 'm', classe: 'guerreiro', roupa: 'guerreiro' };
const FULLMUN = { ato: 0, parte: 'fullmun', cena: 'c01-soleira', modo: 'escolhas', flags: [], local: { tela: 'mapa', mapa: 'fullmun' } };
const ANGULOS = [0, 15, 30, 45];
/** Um ponto aberto de Fülmun (anda em todas as direções sem bater). */
const LIVRE_MAPA = { x: 1140, y: 880 };

type Cenario = 'mapa' | 'ruas';
const direcao = async (page: Page, c: Cenario): Promise<string> => {
  const s = await st(page);
  return c === 'mapa' ? s.heroi?.direcao : s.lateral?.direcao;
};
const posX = async (page: Page, c: Cenario): Promise<number> => {
  const s = await st(page);
  return c === 'mapa' ? s.heroi.x : s.lateral.x;
};
/** Leva o herói a um ponto de partida parado (à esquerda do trecho para ir à direita, e vice-versa). */
async function largar(page: Page, c: Cenario, lado: 1 | -1) {
  if (c === 'mapa') await f(page, 'teleport', LIVRE_MAPA.x - lado * 60, LIVRE_MAPA.y);
  // Ruas: entre a porta da Hulda (1145) e a Audição da porta do Tobias (1980), longe de qualquer gatilho.
  else await f(page, 'teleportar', lado > 0 ? 1450 : 1750, 680);
  await page.waitForTimeout(200);
}

async function noMapa(page: Page) {
  await semear(page, FULLMUN, { heroi: HEROI });
  await continuar(page);
  await expect.poll(async () => { const s = await st(page); return s.tela === 'mapa' && !!s.pronto && !!s.controle; }, { timeout: 120_000 }).toBe(true);
}
async function nasRuas(page: Page) {
  await semear(page, { ato: 2, parte: 3, momento: 'ruas', cena: 'inicio', local: { tela: 'lateral' }, flags: ['fim_ato_1'] }, { heroi: HEROI });
  await continuar(page);
  await expect.poll(async () => (await st(page)).tela, { timeout: 120_000 }).toBe('ruas');
  await expect.poll(async () => !!(await st(page)).lateral, { timeout: 60_000 }).toBe(true);
  await cenaLateral(page, 'a2m3-inicio', 30_000);
  await fecharFala(page);
  await livre(page);
}
const chegar = (page: Page, c: Cenario) => (c === 'mapa' ? noMapa(page) : nasRuas(page));

/* ---------- joystick (celular) ---------- */
async function joystick(page: Page, tipo: 'pointerdown' | 'pointermove' | 'pointerup', graus = 0, lado: 1 | -1 = 1, sobe = true) {
  const j = (await page.locator('.joystick').boundingBox())!;
  const r = j.width / 2;
  const a = (graus * Math.PI) / 180;
  const clientX = tipo === 'pointerup' ? j.x + r : j.x + r + lado * Math.cos(a) * r * 0.8;
  const clientY = tipo === 'pointerup' ? j.y + j.height / 2 : j.y + j.height / 2 + (sobe ? -1 : 1) * Math.sin(a) * r * 0.8;
  await page.locator('.joystick').dispatchEvent(tipo, { pointerId: 7, isPrimary: true, pointerType: 'touch', clientX, clientY });
}

async function conferirJoystick(page: Page, c: Cenario) {
  for (const lado of [1, -1] as const) for (const sobe of [true, false]) for (const graus of ANGULOS) {
    const nome = `${c} · joystick ${graus}° ${sobe ? 'para cima' : 'para baixo'}, ${lado > 0 ? 'direita' : 'esquerda'}`;
    await largar(page, c, lado);
    const x0 = await posX(page, c);
    await joystick(page, 'pointerdown', graus, lado, sobe);
    // Bem mais que os 120 ms da histerese: se fosse trocar, já teria trocado.
    await page.waitForTimeout(350);
    expect(await direcao(page, c), nome).toBe(lado > 0 ? 'direita' : 'esquerda');
    expect(Math.sign((await posX(page, c)) - x0), `${nome}: andou para o lado certo`).toBe(lado);
    await joystick(page, 'pointerup');
    await page.waitForTimeout(120);
  }
}

/* ---------- setas (PC) ---------- */
async function conferirSetas(page: Page, c: Cenario) {
  for (const lado of [1, -1] as const) for (const vertical of [null, 'ArrowUp', 'ArrowDown'] as const) {
    const nome = `${c} · setas ${vertical ? `45° (${vertical})` : '0°'}, ${lado > 0 ? 'direita' : 'esquerda'}`;
    await largar(page, c, lado);
    const horizontal = lado > 0 ? 'ArrowRight' : 'ArrowLeft';
    // A vertical primeiro (o pior caso: o herói já está andando para cima ou para baixo quando vira).
    if (vertical) await page.keyboard.down(vertical);
    await page.keyboard.down(horizontal);
    await page.waitForTimeout(350);
    expect(await direcao(page, c), nome).toBe(lado > 0 ? 'direita' : 'esquerda');
    await page.keyboard.up(horizontal);
    if (vertical) await page.keyboard.up(vertical);
    await page.waitForTimeout(120);
  }
}

async function contextoPC(browser: Browser, info: TestInfo) {
  return browser.newContext({ viewport: { width: 1280, height: 800 }, baseURL: info.project.use.baseURL, hasTouch: false, isMobile: false });
}

test.describe('Fase 8A · direção do herói', () => {
  test('mapa (Fülmun) no celular: o joystick a 0°, 15°, 30° e 45° para cima e para baixo anda de lado; histerese de 120 ms', { tag: ['@layout', '@fase8a'] }, async ({ page }) => {
    test.setTimeout(300_000);
    await noMapa(page);
    await expect(page.locator('.joystick')).toBeVisible();
    await conferirJoystick(page, 'mapa');
    // Histerese: andando para a direita, o dedo vai para quase-cima (80°): a direção não muda na hora,
    // só depois de 120 ms seguidos.
    await largar(page, 'mapa', 1);
    await joystick(page, 'pointerdown', 0, 1, true);
    await page.waitForTimeout(300);
    expect(await direcao(page, 'mapa')).toBe('direita');
    const j = (await page.locator('.joystick').boundingBox())!;
    const r = j.width / 2;
    const a = (80 * Math.PI) / 180;
    const [antes, depois] = await page.evaluate(async ([cx, cy]) => {
      const el = document.querySelector('.joystick')!;
      const ler = () => (window as unknown as { __fdg: { state(): { heroi: { direcao: string } } } }).__fdg.state().heroi.direcao;
      el.dispatchEvent(new PointerEvent('pointermove', { pointerId: 7, isPrimary: true, pointerType: 'touch', clientX: cx, clientY: cy, bubbles: true }));
      await new Promise((ok) => setTimeout(ok, 40));
      const antes = ler();
      await new Promise((ok) => setTimeout(ok, 400));
      return [antes, ler()];
    }, [j.x + r + Math.cos(a) * r * 0.8, j.y + j.height / 2 - Math.sin(a) * r * 0.8] as const);
    expect(antes, 'antes dos 120 ms: continua de lado').toBe('direita');
    expect(depois, 'claramente vertical, depois dos 120 ms: de costas').toBe('cima');
    await joystick(page, 'pointerup');
    // Zona morta de 15%: o dedo a 10% do centro não anda.
    await largar(page, 'mapa', 1);
    const x0 = await posX(page, 'mapa');
    const b = (await page.locator('.joystick').boundingBox())!;
    await page.locator('.joystick').dispatchEvent('pointerdown', { pointerId: 7, isPrimary: true, pointerType: 'touch', clientX: b.x + b.width / 2 + b.width / 2 * 0.1, clientY: b.y + b.height / 2 });
    await page.waitForTimeout(300);
    expect(await posX(page, 'mapa')).toBe(x0);
    await joystick(page, 'pointerup');
  });

  test('ruas em chamas (LateralScene) no celular: o joystick em todos os ângulos anda de lado; parado, de frente', { tag: ['@fase8a', '@ato2-ruas'] }, async ({ page }, info) => {
    test.skip(info.project.name !== 'pixel-7', 'jogabilidade só no pixel-7');
    test.setTimeout(300_000);
    await nasRuas(page);
    await expect(page.locator('.joystick')).toBeVisible();
    await conferirJoystick(page, 'ruas');
    // Só na vertical (90°), andando: continua de lado (nunca de frente nem de costas).
    await largar(page, 'ruas', 1);
    await joystick(page, 'pointerdown', 0, 1, true);
    await page.waitForTimeout(250);
    await joystick(page, 'pointermove', 90, 1, true);
    await page.waitForTimeout(350);
    expect(await direcao(page, 'ruas')).toBe('direita');
    await joystick(page, 'pointerup');
    await expect.poll(() => direcao(page, 'ruas'), { timeout: 2000 }).toBe('frente');
  });

  test('PC com as setas: de lado a 0° e a 45°, no mapa e nas ruas', { tag: ['@fase8a'] }, async ({ browser }, info) => {
    test.skip(info.project.name !== 'pixel-7', 'uma vez só (o contexto de PC é criado aqui)');
    test.setTimeout(400_000);
    for (const c of ['mapa', 'ruas'] as const) {
      const ctx = await contextoPC(browser, info);
      const page = await ctx.newPage();
      await chegar(page, c);
      await conferirSetas(page, c);
      await ctx.close();
    }
  });
});
