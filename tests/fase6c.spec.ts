import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { irAteMenu } from './ajudantes';
import { HEROI, ateFala, semear as semear6 } from './fase6-ajuda';

/* Fase 6C: concordância de gênero, números de dano/cura e a escolha do dado. */

const f = (page: Page, m: string, ...args: unknown[]) =>
  page.evaluate(([mm, aa]) => (window as any).__fdg?.[mm as string]?.(...(aa as unknown[])), [m, args] as const);
const st = (page: Page) => page.evaluate(() => (window as any).__fdg?.state() ?? {});
const foto = (page: Page, info: TestInfo, nome: string) => page.screenshot({ path: `tests/screenshots/fase6c/${info.project.name}-${nome}.png` });
const umAparelho = (info: TestInfo) => info.project.name === 'pixel-7';

/* ------------------------------ 1. gênero ------------------------------ */

for (const [genero, nome, esperado] of [['f', 'Liraen', 'Boa menina.'], ['m', 'Thaelion', 'Bom menino.']] as const) {
  test(`Parte 1: com ${genero === 'f' ? 'heroína' : 'herói'}, o Artho diz "${esperado}"`, { tag: ['@ato1-p1'] }, async ({ page }, info) => {
    test.setTimeout(180_000);
    await semear6(page, { ato: 1, parte: 1, cena: 'c1-02-silencio', modo: 'falas' }, { heroi: { ...HEROI, nome, genero } });
    await irAteMenu(page, './?test=1');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await ateFala(page, esperado.split(' ')[0]);
    await expect(page.locator('.palco-cena .cena-texto').last()).toHaveText(esperado);
    if (umAparelho(info)) { await page.waitForTimeout(300); await foto(page, info, `genero-${genero}`); }
  });
}

/* ------------------------------ 2. números na batalha ------------------------------ */

/** Treino com a Nyme (save antigo, formato da Fase 4). Grava cada número que aparece, com as medidas. */
async function noTreino(page: Page, config: Record<string, unknown> = {}) {
  await page.addInitScript((cfg) => {
    if (!sessionStorage.getItem('semeado')) {
      sessionStorage.setItem('semeado', '1');
      localStorage.setItem('a-forja-do-heroi:estado', JSON.stringify({ versao: 1, versaoSave: 4,
        config: { musica: 0.7, efeitos: 0.8, mudo: false, ajudaFullmunVista: true, tutorial: false, ...cfg },
        personagem: { nome: 'Thaelion', genero: 'm', raca: 'ayoran', variante: null, origem: 'campones', atributosComprados: { FOR: 1, DES: 1, CON: 2, INT: 2, SAB: 1, CAR: 1 }, bonusArake: [], atributosFinais: { FOR: 1, DES: 2, CON: 2, INT: 3, SAB: 1, CAR: 2 }, classe: 'arcanista', pvMax: 14, pmMax: 9, criadoEm: '2026-11-17T12:00:00.000Z' },
        sonho: { concluido: true, ouvidas: ['solem', 'justar', 'irae'] },
        campanha: { capitulo: 2, cena: 'c02-nyme', modo: 'falas', flags: [], caminho: [], usadas: [], pvAtual: 9, bonusProximoTeste: 0, cenaAntesDaBatalha: null, local: { tela: 'capitulo' } } }));
    }
    // Cada número: tipo, texto, cor, se está na frente (elementFromPoint), o topo no início e 600 ms depois.
    const w = window as any;
    w.__numeros = [];
    new MutationObserver((ms) => {
      for (const m of ms) for (const n of m.addedNodes) {
        if (!(n instanceof HTMLElement) || !n.classList.contains('numero-flutuante')) continue;
        const reg: any = { tipo: n.dataset.tipo, texto: n.textContent, cor: getComputedStyle(n).color, parado: n.classList.contains('parado') };
        w.__numeros.push(reg);
        const medir = () => {
          const r = n.getBoundingClientRect();
          const camada = n.parentElement!.getBoundingClientRect();
          // elementFromPoint ignora pointer-events: none (os números): liga só para medir.
          n.style.pointerEvents = 'auto';
          const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          n.style.pointerEvents = '';
          return { top: Math.round(r.top), base: Math.round(r.bottom - camada.top), frente: !!el && n.contains(el), cobre: el ? `${el.tagName}.${el.className}` : null, conectado: n.isConnected };
        };
        setTimeout(() => { Object.assign(reg, { inicio: medir(), cabeca: Number(n.dataset.cabeca) }); }, 60);
        setTimeout(() => { reg.depois = medir(); }, 600);
        setTimeout(() => { reg.sumiu = !n.isConnected; }, 1700);
      }
    }).observe(document, { childList: true, subtree: true });
  }, config);
  await irAteMenu(page, './?test=1');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(async () => {
    const s = await st(page);
    if ((s.escolhas ?? []).some((e: string) => e.includes('Vamos lá'))) return true;
    if (!(s.escolhas ?? []).length) await f(page, 'avancar');
    return false;
  }, { timeout: 45_000, intervals: [200] }).toBe(true);
  await page.locator('.cena-escolha', { hasText: 'Vamos lá' }).first().click();
  await expect.poll(async () => (await st(page)).tela, { timeout: 30_000 }).toBe('batalha');
}
const vezDoHeroi = (page: Page) => expect.poll(async () => { const s = await st(page); return !!s.fim || (s.vez === 'heroi' && !(await page.locator('[data-comando="bicuda"]').isDisabled().catch(() => true))); }, { timeout: 40_000, intervals: [200] }).toBe(true);
const numeros = (page: Page) => page.evaluate(() => (window as any).__numeros as any[]);

test('batalha: dano em vermelho, "Errou" em cinza, cura em verde; na frente dos sprites, acima da cabeça, sobe e some', { tag: ['@layout', '@interface'] }, async ({ page }, info) => {
  test.setTimeout(240_000);
  await noTreino(page);
  // Todos erram (1 natural): "Errou" sobre os dois. As rolagens são forçadas só na vez do herói (a
  // iniciativa também usa d20) e a fila é esvaziada antes (ela acumula).
  await vezDoHeroi(page);
  await f(page, 'clearRoll');
  await f(page, 'forceRoll', [1, 1]);
  await page.locator('[data-comando="bicuda"]').click();
  await expect.poll(async () => (await numeros(page)).filter((n) => n.tipo === 'errou').length, { timeout: 20_000 }).toBeGreaterThanOrEqual(1);
  // Todos acertam (15): dano nos dois.
  await vezDoHeroi(page);
  await f(page, 'clearRoll');
  await f(page, 'forceRoll', [15, 15]);
  await page.locator('[data-comando="bicuda"]').click();
  await expect.poll(async () => (await numeros(page)).filter((n) => n.tipo === 'dano').length, { timeout: 20_000 }).toBeGreaterThanOrEqual(1);
  // Cura: o pão de mel pelo comando Item.
  await f(page, 'giveItem', 'pao-de-mel', 1);
  await vezDoHeroi(page);
  if (!(await st(page)).fim) {
    await page.locator('[data-comando="item"]').click();
    await page.locator('[data-item="pao-de-mel"]').click();
    await expect.poll(async () => (await numeros(page)).filter((n) => n.tipo === 'cura').length, { timeout: 20_000 }).toBeGreaterThanOrEqual(1);
  }
  // Espera cada número terminar (as medidas saem aos 60 ms, 600 ms e 1,7 s depois de ele aparecer).
  await expect.poll(async () => (await numeros(page)).every((n) => n.sumiu !== undefined), { timeout: 15_000 }).toBe(true);
  const lista = await numeros(page);
  const cores: Record<string, string> = { dano: 'rgb(229, 72, 77)', errou: 'rgb(184, 184, 184)', cura: 'rgb(70, 196, 110)', critico: 'rgb(229, 72, 77)' };
  for (const n of lista) {
    expect(n.cor, `${n.tipo} ${n.texto}`).toBe(cores[n.tipo]);
    expect(n.inicio.frente, `${n.tipo} na frente (coberto por ${n.inicio.cobre})`).toBe(true);
    // Acima da cabeça: a base do número fica no topo da cabeça ou acima dele.
    expect(n.inicio.base, `${n.tipo} acima da cabeça`).toBeLessThanOrEqual(n.cabeca + 2);
    expect(n.depois.top, `${n.tipo} sobe`).toBeLessThan(n.inicio.top - 15);
    expect(n.sumiu, `${n.tipo} some`).toBe(true);
  }
  expect(lista.find((n) => n.tipo === 'dano').texto).toMatch(/^−\d+$/);
  expect(lista.find((n) => n.tipo === 'errou').texto).toBe('Errou');
  // A camada dos números fica acima de qualquer sprite.
  const z = await page.evaluate(() => ({ camada: Number(getComputedStyle(document.querySelector('.camada-numeros')!).zIndex), sprites: [...document.querySelectorAll('.sprite-batalha')].map((e) => Number(getComputedStyle(e).zIndex) || 0) }));
  for (const s of z.sprites) expect(z.camada).toBeGreaterThan(s);
});

test('batalha: quadro com dano, cura e crítico ao mesmo tempo (empilhados, na frente)', { tag: ['@layout', '@interface'] }, async ({ page }, info) => {
  test.setTimeout(180_000);
  await noTreino(page);
  await vezDoHeroi(page);
  // Crítico na Nyme; no herói, dano e logo depois cura (o segundo começa 18 px acima, 120 ms depois).
  // Os três de uma vez, medidos no próprio navegador 330 ms depois (no meio da animação).
  const r = await page.evaluate(async () => {
    const n = (window as any).__fdg.numero;
    n(0, '−14', 'critico');
    n(-1, '−3', 'dano');
    n(-1, '+5', 'cura');
    await new Promise((ok) => setTimeout(ok, 330));
    return [...document.querySelectorAll<HTMLElement>('.numero-flutuante')].map((el) => ({ tipo: el.dataset.tipo, texto: el.textContent, top: el.getBoundingClientRect().top, base: el.getBoundingClientRect().bottom, fonte: parseFloat(getComputedStyle(el.querySelector('.numero-valor')!).fontSize) }));
  });
  await foto(page, info, 'batalha-numeros');
  const dano = r.find((n) => n.tipo === 'dano')!, cura = r.find((n) => n.tipo === 'cura')!, crit = r.find((n) => n.tipo === 'critico')!;
  expect(crit.texto).toBe('CRÍTICO−14');
  // Empilhados: o segundo (a cura) fica todo acima do primeiro, sem se sobrepor.
  expect(cura.base).toBeLessThanOrEqual(dano.top + 1);
  expect(crit.fonte).toBeGreaterThan(dano.fonte * 1.3);
  expect(dano.fonte).toBeGreaterThanOrEqual(22);
});

test('batalha com animações reduzidas: o número fica parado acima da cabeça e some em ~1 s', { tag: ['@interface'] }, async ({ page }) => {
  test.setTimeout(180_000);
  await noTreino(page, { animacoesReduzidas: true });
  await vezDoHeroi(page);
  await f(page, 'numero', 0, '−4', 'dano');
  await page.waitForTimeout(1800);
  const [n] = await numeros(page);
  expect(n.parado).toBe(true);
  expect(Math.abs(n.depois.top - n.inicio.top)).toBeLessThanOrEqual(1);
  expect(n.sumiu).toBe(true);
});

/* ------------------------------ 3. escolha do dado ------------------------------ */

test('Opções: os cards do dado mostram a face 20 sem "CRÍTICO!" e o nome embaixo da imagem; tocar gira e para no 20', { tag: ['@layout', '@interface'] }, async ({ page }, info) => {
  await irAteMenu(page, './?test=1');
  await page.getByRole('button', { name: 'Opções' }).click();
  const grupo = page.locator('.escolha-dado');
  await grupo.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await expect(grupo).not.toContainText('CRÍTICO');
  await expect(grupo).not.toContainText('FALHA');
  for (const card of await grupo.locator('.escolha-dado-opcao').all()) {
    await expect(card.locator('.dado')).toHaveAttribute('data-valor', '20');
    const d = (await card.locator('.dado').boundingBox())!;
    const nome = (await card.locator('.escolha-dado-nome').boundingBox())!;
    expect(nome.y).toBeGreaterThanOrEqual(d.y + d.height - 2);
    await expect(card.locator('.escolha-dado-nome')).toBeVisible();
  }
  await grupo.screenshot({ path: `tests/screenshots/fase6c/${info.project.name}-escolha-dado.png` });
  // Tocar: gira e para no 20, ainda sem o texto de crítico; a borda dourada vai para o escolhido.
  const vermelho = grupo.locator('.escolha-dado-opcao[data-dado="vermelho"]');
  await vermelho.click();
  await expect(vermelho).toHaveAttribute('aria-checked', 'true');
  await expect(vermelho.locator('.dado')).toHaveClass(/parado/, { timeout: 5000 });
  await expect(vermelho.locator('.dado')).toHaveAttribute('data-valor', '20');
  await expect(grupo).not.toContainText('CRÍTICO');
  await expect(vermelho.locator('.dado-destaque')).toBeHidden();
});
