import { expect, test, type Page } from '@playwright/test';
import { irAteMenu } from './ajudantes';

/**
 * Fase 8A · 1: o sonho começa direto no mapa (sem a tela "Você adormece…"), com os quatro
 * pensamentos do herói e os controles bloqueados até o fim deles.
 * Nos testes, os pensamentos só aparecem com &pensamentos (os testes antigos entram no sonho e já andam).
 */

const PENSAMENTOS = [
  'De novo este lugar',
  'As estátuas. Sempre as mesmas sete.',
  'Eu sei que estou sonhando.',
  'Então que seja.',
];

function semearHeroi(page: Page) {
  return page.addInitScript(() => {
    if (sessionStorage.getItem('semeado')) return;
    sessionStorage.setItem('semeado', '1');
    localStorage.setItem('a-forja-do-heroi:estado', JSON.stringify({
      versao: 1,
      config: { musica: 0.7, efeitos: 0.8, mudo: false, ajudaFullmunVista: true },
      personagem: {
        nome: 'Thaelion', genero: 'm', raca: 'ayoran', variante: null, origem: 'estudioso',
        atributosComprados: { FOR: 0, DES: 2, CON: 2, INT: 3, SAB: 1, CAR: 1 }, bonusArake: [],
        atributosFinais: { FOR: 0, DES: 3, CON: 2, INT: 4, SAB: 1, CAR: 2 },
        classe: 'arcanista', pvMax: 14, pmMax: 10, criadoEm: '2026-11-17T12:00:00.000Z',
      },
      sonho: { concluido: false, ouvidas: [] },
    }));
  });
}

type Estado = { pronto: boolean; pensando: boolean; heroi: { x: number; y: number } | null };
const estado = (page: Page) => page.evaluate(() =>
  (window as unknown as { __fdg?: { state(): Estado } }).__fdg?.state() ?? ({ pronto: false, pensando: false, heroi: null } as Estado));

test('o sonho começa direto no mapa: sem "Você adormece…", quatro pensamentos com o busto e controles bloqueados até o fim', { tag: ['@layout'] }, async ({ page }, info) => {
  test.setTimeout(120_000);
  await semearHeroi(page);
  await irAteMenu(page, './?test=1&pensamentos=1');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('.tela-sonho')).toBeVisible({ timeout: 30_000 });
  // Nunca a tela preta com "Você adormece…".
  await expect(page.locator('.sonho-carregando')).toHaveCount(0);
  await expect(page.getByText('Você adormece')).toHaveCount(0);
  await expect(page.locator('.tela-sonho.pronto canvas')).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await estado(page)).pensando, { timeout: 20_000 }).toBe(true);
  // O branco se desfaz no mapa.
  await expect.poll(() => page.locator('.sonho-branco').evaluate((e) => getComputedStyle(e).opacity), { timeout: 5_000 }).toBe('0');

  const caixa = page.locator('.sonho-falas .cena-caixa.pensamento');
  await expect(caixa).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.sonho-falas .cena-busto-heroi')).toBeVisible();
  await expect.poll(async () => (await caixa.locator('.cena-texto').innerText()).includes(PENSAMENTOS[0]), { timeout: 10_000 }).toBe(true);
  expect(await caixa.locator('.cena-texto').evaluate((e) => getComputedStyle(e).fontStyle)).toBe('italic');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `tests/screenshots/${info.project.name}-fase8a-sonho.png` });

  // Controles bloqueados: as setas não movem o herói enquanto ele pensa.
  const antes = (await estado(page)).heroi!;
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(500);
  await page.keyboard.up('ArrowRight');
  const parado = (await estado(page)).heroi!;
  expect(Math.round(parado.x)).toBe(Math.round(antes.x));

  // Uma fala por caixa, avançando com toque/clique (o primeiro completa a frase, o segundo avança).
  const vistas = new Set<number>();
  for (let i = 0; i < 30 && (await estado(page)).pensando; i++) {
    const t = await caixa.locator('.cena-texto').innerText().catch(() => '');
    PENSAMENTOS.forEach((p, k) => { if (t.includes(p)) vistas.add(k); });
    const fechar = page.locator('.dica-balao button').first();
    if (await fechar.isVisible().catch(() => false)) { await fechar.click().catch(() => undefined); continue; }
    // Depois da 4ª fala, o Continuar (como na voz interior da Fase 6B).
    const seguir = page.locator('.sonho-falas .cena-escolhas button');
    if (await seguir.isVisible().catch(() => false)) { await seguir.click().catch(() => undefined); await page.waitForTimeout(250); continue; }
    await caixa.click().catch(() => undefined);
    await page.waitForTimeout(250);
  }
  expect([...vistas].sort()).toEqual([0, 1, 2, 3]);
  await expect.poll(async () => (await estado(page)).pensando, { timeout: 10_000 }).toBe(false);

  // Depois da última fala, o herói anda.
  const inicio = (await estado(page)).heroi!;
  await expect.poll(async () => {
    // As dicas de sempre (andar, menu) podem abrir agora: fecha e tenta andar de novo.
    const dica = page.locator('.dica-balao button').first();
    if (await dica.isVisible().catch(() => false)) await dica.click().catch(() => undefined);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(500);
    await page.keyboard.up('ArrowRight');
    return Math.abs((await estado(page)).heroi!.x - inicio.x);
  }, { timeout: 15_000 }).toBeGreaterThan(5);
});
