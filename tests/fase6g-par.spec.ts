import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { irAteMenu } from './ajudantes';

/* Fase 6G: o par do herói. Herói → Nyme; heroína → Lino, no jogo inteiro (o outro nunca aparece). */

type Estado = Record<string, any>;
const HEROI = {
  nome: 'Thaelion', genero: 'm', raca: 'ayoran', variante: null, origem: 'campones',
  atributosComprados: { FOR: 1, DES: 1, CON: 2, INT: 2, SAB: 1, CAR: 1 }, bonusArake: [],
  atributosFinais: { FOR: 1, DES: 2, CON: 2, INT: 3, SAB: 1, CAR: 2 },
  classe: 'arcanista', pvMax: 14, pmMax: 9, criadoEm: '2026-11-17T12:00:00.000Z',
};
const HEROINA = { ...HEROI, nome: 'Mirena', genero: 'f' };
const CONFIG = { musica: 0.7, efeitos: 0.8, mudo: false, tutorial: false, ajudaFullmunVista: true };
const DEV = './?test=1&devEmails=teste@exemplo.com';
const AVISO = 'Uma pessoa importante da sua história foi atualizada.';

/**
 * Save no slot automático. versaoSave 6 (Prólogo em "capitulo/parte") passa pelas migrações até a 8;
 * `heroi` sem `par` = save antigo (a heroína ganha o aviso).
 */
function semear(page: Page, heroi: Record<string, unknown>, campanha: Record<string, unknown>, versaoSave = 6) {
  return page.addInitScript(([h, c, cf, v]) => {
    if (sessionStorage.getItem('semeado')) return;
    sessionStorage.setItem('semeado', '1');
    localStorage.setItem('fdg.opcoes', JSON.stringify(cf));
    const campanha = { capitulo: 1, parte: 'templo', cena: null, modo: 'falas', flags: [], caminho: [], usadas: [], pvAtual: null, bonusProximoTeste: 0, cenaAntesDaBatalha: null, local: { tela: 'capitulo' }, ...c };
    localStorage.setItem('fdg.save.teste1.auto', JSON.stringify({
      formato: 'forja-do-heroi-save', versaoSave: v,
      meta: { nomeHeroi: h.nome, raca: h.raca, variante: null, genero: h.genero, classe: h.classe, capitulo: 1, ato: campanha.ato, parte: campanha.parte, local: '', tempoDeJogo: 60, salvoEm: new Date().toISOString(), tipo: 'auto', versaoSave: v },
      jogo: { personagem: h, sonho: { concluido: true, ouvidas: ['solem', 'justar', 'irae'] }, campanha, tempoDeJogo: 60 },
    }));
  }, [heroi, campanha, CONFIG, versaoSave] as const);
}

const st = (page: Page): Promise<Estado> => page.evaluate(() => (window as unknown as { __fdg?: { state(): Estado } }).__fdg?.state() ?? {});
const f = (page: Page, m: string, ...args: unknown[]) =>
  page.evaluate(([mm, aa]) => (window as unknown as { __fdg?: Record<string, (...x: unknown[]) => unknown> }).__fdg?.[mm as string]?.(...(aa as unknown[])), [m, args] as const);
const foto = (page: Page, info: TestInfo, nome: string) => page.screenshot({ path: `tests/screenshots/${info.project.name}-fase6g-${nome}.png` });
const textoFala = (page: Page) => page.locator('.palco-cena .cena-texto').last().innerText();
const salvoAuto = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('fdg.save.teste1.auto') ?? 'null'));

async function continuar(page: Page) {
  await irAteMenu(page, './?test=1');
  await page.getByRole('button', { name: 'Continuar' }).click();
}
async function naCena(page: Page, id: string, timeout = 90_000) {
  await expect.poll(async () => (await st(page)).cena, { timeout }).toBe(id);
}
async function falaCompleta(page: Page) {
  await expect.poll(async () => (await st(page)).digitando, { timeout: 20_000, intervals: [150] }).toBe(false);
}
async function ateTexto(page: Page, trecho: string) {
  await expect.poll(async () => {
    const s = await st(page);
    if (s.digitando) return false;
    if ((await textoFala(page).catch(() => '')).includes(trecho)) return true;
    if (!(s.escolhas ?? []).length) await f(page, 'avancar');
    return false;
  }, { timeout: 45_000, intervals: [250] }).toBe(true);
}
async function escolher(page: Page, texto: string) {
  await expect.poll(async () => {
    const s = await st(page);
    if ((s.escolhas ?? []).some((e: string) => e.includes(texto))) return true;
    if (!s.digitando && !(s.escolhas ?? []).length) await f(page, 'avancar');
    return false;
  }, { timeout: 45_000, intervals: [200] }).toBe(true);
  await page.locator('.cena-escolha', { hasText: texto }).first().click();
}
async function vezDoHeroi(page: Page, cmd = 'bicuda') {
  await expect.poll(async () => {
    const s = await st(page);
    return s.tela === 'batalha' && s.vez === 'heroi' && !(await page.locator(`[data-comando="${cmd}"]`).isDisabled().catch(() => true));
  }, { timeout: 30_000, intervals: [250] }).toBe(true);
}

/** Anota todo texto da página que contém o nome proibido (desde o carregamento, em qualquer tela). */
const vigiarNome = (page: Page, nome: string) => page.addInitScript((n) => {
  const w = window as unknown as { __proibido: string[] };
  w.__proibido = [];
  const re = new RegExp(`(?<![\\p{L}-])${n}(?![\\p{L}-])`, 'u');
  const olhar = () => {
    const t = document.body?.innerText ?? '';
    if (re.test(t)) { const i = t.search(re); w.__proibido.push(t.slice(Math.max(0, i - 40), i + 40)); }
  };
  new MutationObserver(olhar).observe(document, { childList: true, subtree: true, characterData: true });
}, nome);
const vistosProibidos = (page: Page) => page.evaluate(() => (window as unknown as { __proibido?: string[] }).__proibido ?? []);
/** Os arquivos de imagem pedidos à rede (para conferir busto, chibi, batalha e cenas). */
function pedidos(page: Page): string[] {
  const l: string[] = [];
  page.on('request', (r) => { if (/\/assets\//.test(r.url())) l.push(r.url()); });
  return l;
}
const textosDoJogo = async (page: Page) => (await f(page, 'textosDoJogo')) as string[];

/* ======================================================================
   1. Heroína: Lino na apresentação, no busto e no treino
   ====================================================================== */

test('heroína: Lino se apresenta (nome, busto e texto) e treina com ela; "Nyme" nunca aparece', { tag: ['@layout', '@cap01'] }, async ({ page }, info) => {
  test.setTimeout(240_000);
  await vigiarNome(page, 'Nyme');
  const rede = pedidos(page);
  await semear(page, { ...HEROINA, par: 'lino' }, { cena: 'c02-par', modo: 'falas', pvAtual: 1, flags: ['machucado'] });
  await continuar(page);
  await naCena(page, 'c02-par');
  await falaCompleta(page);
  await expect(page.locator('.cena-nome')).toHaveText('Lino');
  await expect(page.locator('.cena-busto')).toHaveAttribute('data-retrato', 'img/retratos/npc-lino.webp');
  expect((await st(page)).par).toBe('lino');
  await page.waitForTimeout(900);
  await foto(page, info, 'lino-fala');
  await ateTexto(page, 'Lino. Seu amigo de longa data, um pouco mais alto que você');
  expect(await textoFala(page)).toContain('Ele aprendeu a lutar ao seu lado');
  // Nenhum texto do jogo (renderizado para esta heroína) cita a Nyme.
  const textos = await textosDoJogo(page);
  expect(textos.length).toBeGreaterThan(500);
  expect(textos.filter((t) => /(?<![\p{L}-])Nyme(?![\p{L}-])/u.test(t))).toEqual([]);
  expect(textos.filter((t) => /\{par/.test(t))).toEqual([]);
  // O treino: Lino na batalha (folha própria) e a Rasteira o derruba.
  await escolher(page, 'Vamos lá');
  await expect.poll(async () => (await st(page)).tela, { timeout: 30_000 }).toBe('batalha');
  expect((await st(page)).inimigos.map((i: { nome: string }) => i.nome)).toEqual(['Lino']);
  expect(rede.some((u) => u.includes('img/batalha/inimigos/lino.png'))).toBe(true);
  expect(rede.some((u) => /inimigos\/nyme\.png|npc-nyme|chibi-nyme|cena-nyme/.test(u))).toBe(false);
  await f(page, 'forceRoll', [15, 1, 18, 2]);
  await vezDoHeroi(page, 'rasteira');
  await page.waitForTimeout(600);
  await foto(page, info, 'lino-treino');
  await page.locator('[data-comando="rasteira"]').click();
  await expect(page.locator('.rolagem-oposta')).toContainText('ELE CAI!', { timeout: 10_000 });
  await expect.poll(async () => (await st(page)).fim, { timeout: 15_000 }).toBe('rasteira');
  expect((await st(page)).log.join('\n')).toContain('Fortitude de Lino');
  expect(await vistosProibidos(page)).toEqual([]);
});

/* ======================================================================
   2. Heroína: Lino segue no mapa do templo
   ====================================================================== */

test('heroína: Lino segue no mapa da biblioteca (chibi do Lino, nunca o da Nyme)', { tag: ['@layout', '@cap01'] }, async ({ page }, info) => {
  test.setTimeout(180_000);
  await vigiarNome(page, 'Nyme');
  const rede = pedidos(page);
  await semear(page, { ...HEROINA, par: 'lino' }, {
    cena: 'c02-artho', modo: 'escolhas', atraso: 1, flags: ['par_seguindo', 'chegou_templo'], local: { tela: 'mapa', mapa: 'templo-biblioteca' },
  });
  await continuar(page);
  await expect.poll(async () => { const s = await st(page); return s.tela === 'mapa' && s.mapa === 'templo-biblioteca' && s.pronto; }, { timeout: 90_000 }).toBe(true);
  expect((await st(page)).seguidores.map((x: { id: string }) => x.id)).toEqual(['par']);
  expect(rede.some((u) => u.includes('sprites/chibi-lino.png'))).toBe(true);
  expect(rede.some((u) => u.includes('chibi-nyme'))).toBe(false);
  await page.waitForTimeout(800);
  await foto(page, info, 'lino-mapa');
  expect(await vistosProibidos(page)).toEqual([]);
});

/* ======================================================================
   3. Heroína: a tragédia com as quatro cenas do Lino
   ====================================================================== */

test('heroína: a tragédia usa as quatro cenas do Lino (porta, flecha 1, flecha 2, espada) e o texto no masculino', { tag: ['@layout', '@cap01'] }, async ({ page }, info) => {
  test.setTimeout(300_000);
  await vigiarNome(page, 'Nyme');
  const rede = pedidos(page);
  await semear(page, { ...HEROINA, par: 'lino' }, {
    cena: 'c02-artho', modo: 'escolhas', atraso: 2, local: { tela: 'mapa', mapa: 'templo-biblioteca', x: 800, y: 540 },
    flags: ['par_seguindo', 'alcapao_liberado', 'perguntou_alcapao', 'carinho_par', 'chegou_templo'],
  });
  await continuar(page);
  await expect.poll(async () => { const s = await st(page); return s.tela === 'mapa' && s.mapa === 'templo-biblioteca' && s.pronto; }, { timeout: 120_000 }).toBe(true);
  await f(page, 'goto', 't-alcapao-artho');
  await naCena(page, 't-alcapao-artho');
  await expect.poll(async () => {
    if (((await st(page)).escolhas ?? []).length) return true;
    await f(page, 'avancar');
    return false;
  }, { timeout: 60_000, intervals: [300] }).toBe(true);
  await page.locator('.cena-escolha').first().click();
  await naCena(page, 'c02-gritos');
  // Cada imagem nova do fundo (o arquivo real) e as falas da tragédia.
  const imagens: string[] = [];
  const falas: string[] = [];
  for (let i = 0; i < 60; i++) {
    await falaCompleta(page);
    const s = await st(page);
    if (s.cena === 'c02-tragedia') {
      const fundo = String(s.fundo ?? '');
      if (fundo.startsWith('cena-par-') && imagens[imagens.length - 1] !== fundo) {
        imagens.push(fundo);
        await page.waitForTimeout(900);
        await foto(page, info, `lino-tragedia-${String(imagens.length).padStart(2, '0')}-${fundo.replace('cena-par-', '')}`);
      }
      const t = await textoFala(page).catch(() => '');
      if (t && falas[falas.length - 1] !== t) falas.push(t);
    }
    if (await page.locator('.cena-seguir').isVisible()) {
      if (s.cena === 'c02-tragedia') break;
      await page.locator('.cena-seguir').click();
      continue;
    }
    await f(page, 'avancar');
    await page.waitForTimeout(150);
  }
  expect(imagens).toEqual(['cena-par-porta', 'cena-par-flecha1', 'cena-par-flecha2', 'cena-par-espada', 'cena-par-flecha2']);
  // Os arquivos reais: os quatro do Lino (pré-carregados antes da sequência), nenhum da Nyme.
  for (const x of ['porta', 'flecha1', 'flecha2', 'espada']) expect(rede.some((u) => u.includes(`img/cenas/cena-lino-${x}.webp`)), x).toBe(true);
  expect(rede.some((u) => u.includes('cena-nyme-'))).toBe(false);
  // E é o arquivo do Lino que está na tela.
  expect(await page.locator('.palco-cena .cena-fundo.visivel').evaluate((e) => (e as HTMLImageElement).currentSrc || (e as HTMLImageElement).src)).not.toContain('nyme');
  expect(falas.some((t) => t.includes('E então ele tomba.'))).toBe(true);
  expect(await vistosProibidos(page)).toEqual([]);
});

/* ======================================================================
   4. Herói: continua a Nyme, e o Lino nunca aparece
   ====================================================================== */

test('herói: a Nyme continua igual (nome e busto) e "Lino" nunca aparece', { tag: ['@cap01'] }, async ({ page }) => {
  test.setTimeout(180_000);
  await vigiarNome(page, 'Lino');
  await semear(page, HEROI, { cena: 'c02-par', modo: 'falas' });
  await continuar(page);
  await naCena(page, 'c02-par');
  await falaCompleta(page);
  await expect(page.locator('.cena-nome')).toHaveText('Nyme');
  await expect(page.locator('.cena-busto')).toHaveAttribute('data-retrato', 'img/retratos/npc-nyme.webp');
  const s = await st(page);
  expect(s.par).toBe('nyme');
  // Save antigo de herói: ganha a Nyme sem aviso.
  expect(s.toasts.filter((t: string) => t.includes('foi atualizada'))).toEqual([]);
  await ateTexto(page, 'Nyme. Sua amiga de longa data, um pouco mais alta que você');
  const textos = await textosDoJogo(page);
  expect(textos.filter((t) => /(?<![\p{L}-])Lino(?![\p{L}-])/u.test(t))).toEqual([]);
  expect(await vistosProibidos(page)).toEqual([]);
});

/* ======================================================================
   5. Save antigo de heroína: vira Lino, com o aviso uma vez só
   ====================================================================== */

test('save antigo de heroína (depois da tragédia): a Nyme vira o Lino, flags e relação migram e o aviso aparece uma vez', { tag: ['@ato1'] }, async ({ page }) => {
  test.setTimeout(180_000);
  await semear(page, HEROINA, {
    capitulo: undefined, ato: 1, parte: 1, cena: 'inicio', flags: ['fim_capitulo_02', 'nyme_caiu', 'carinho_nyme', 'nyme_seguindo'], relacoes: { nyme: 4, artho: 3 },
    compendio: { conhecidos: ['nyme', 'artho'], vistos: { nyme: 1 } },
  }, 7);
  await continuar(page);
  await expect.poll(async () => (await st(page)).tela, { timeout: 90_000 }).toBe('capitulo');
  await expect.poll(async () => (await st(page)).toasts as string[], { timeout: 15_000 }).toContain(AVISO);
  const s = await st(page);
  expect(s.par).toBe('lino');
  expect(s.flags).toEqual(expect.arrayContaining(['par_caiu', 'carinho_par', 'par_seguindo']));
  expect(s.flags.filter((x: string) => x.includes('nyme') || x === 'aviso_par')).toEqual([]);
  expect(s.relacoes.par).toBe(4);
  expect(s.relacoes.nyme).toBeUndefined();
  const salvo = await salvoAuto(page);
  expect(salvo.versaoSave).toBe(9);
  expect(salvo.jogo.personagem.par).toBe('lino');
  expect(salvo.jogo.campanha.flags).not.toContain('aviso_par');
  expect(salvo.jogo.campanha.compendio.conhecidos).toContain('par');
  // De novo (o mesmo save, agora já migrado): sem aviso.
  await continuar(page);
  await expect.poll(async () => (await st(page)).tela, { timeout: 90_000 }).toBe('capitulo');
  await page.waitForTimeout(2500);
  expect(((await st(page)).toasts as string[]).filter((t) => t === AVISO)).toEqual([]);
  expect((await st(page)).par).toBe('lino');
});

/* ======================================================================
   6. MODO DEV: o par segue o gênero, ou é forçado
   ====================================================================== */

async function abrirModoDev(page: Page) {
  await irAteMenu(page, DEV);
  await page.locator('.btn-modo-dev').click();
  await expect(page.locator('.tela-dev')).toBeVisible({ timeout: 20_000 });
}

test('MODO DEV: o par vem pelo gênero (heroína → Lino) e "Forçar par" troca', { tag: ['@dev'] }, async ({ page }) => {
  test.setTimeout(180_000);
  await abrirModoDev(page);
  await page.locator('.dev-combo[data-combo="arake-f"]').click();
  const par = page.locator('[data-dev="par"]');
  await expect(par).toHaveValue('auto');
  await expect(par.locator('option[value="auto"]')).toHaveText('pelo gênero (Lino)');
  await page.locator('.dev-ponto[data-ponto="batalha-treino"]').click();
  await page.locator('.dev-comecar').click();
  await expect.poll(async () => (await st(page)).tela, { timeout: 30_000 }).toBe('batalha');
  let s = await st(page);
  expect(s.par).toBe('lino');
  await expect.poll(async () => ((await st(page)).inimigos ?? []).map((i: { nome: string }) => i.nome), { timeout: 20_000 }).toEqual(['Lino']);
  // Forçado: heroína com a Nyme.
  await abrirModoDev(page);
  await page.locator('.dev-combo[data-combo="arake-f"]').click();
  await page.locator('[data-dev="par"]').selectOption('nyme');
  await page.locator('.dev-ponto[data-ponto="batalha-treino"]').click();
  await page.locator('.dev-comecar').click();
  await expect.poll(async () => (await st(page)).tela, { timeout: 30_000 }).toBe('batalha');
  s = await st(page);
  expect(s.par).toBe('nyme');
  await expect.poll(async () => ((await st(page)).inimigos ?? []).map((i: { nome: string }) => i.nome), { timeout: 20_000 }).toEqual(['Nyme']);
});
