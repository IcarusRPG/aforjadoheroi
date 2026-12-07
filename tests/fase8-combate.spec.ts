import { expect, test, type Page } from '@playwright/test';
import { f, semear, st } from './fase6-ajuda';

/*
 * Fase 8 · as batalhas do Ato II: emboscada e Escudo (Sentinela), Golpe Esmagador (Kusarikku), Sopro de Fogo,
 * "Fingir desequilíbrio" e Fúria (Bashmu), e o checkpoint (derrota → game over → Continuar recomeça a batalha).
 *
 * Entrada: um save no Ato II com `campanha.checkpoint` e a tela solta ?tela=gameover; o Continuar de lá abre a
 * batalha do checkpoint (o mesmo caminho do jogo depois de uma derrota).
 */

const GUERREIRO = {
  classe: 'guerreiro', nivel: 3, viuVideoForja: true,
  atributosFinais: { FOR: 3, DES: 1, CON: 2, INT: 0, SAB: 1, CAR: 0 },
  nivel3: { pericias: ['atletismo', 'iniciativa', 'intimidacao', 'vontade'], poderes: ['golpe-pesado', 'golpe-devastador'], atributo: null, presenca: null, voto: null },
  equipado: { corpo: 'couraca-vigilia', maoPrincipal: 'reliquia-montante', maoSecundaria: 'ocupada' },
};
const FLAGS = ['fim_capitulo_02', 'par_caiu', 'forjado', 'fim_ato_1'];

async function abrirBatalha(page: Page, batalha: string, o: { pv?: number | null; pm?: number | null; flags?: string[] } = {}) {
  const flags = [...FLAGS, ...(o.flags ?? [])];
  await semear(page, {
    ato: 2, parte: 5, cena: null, modo: 'falas', local: { tela: 'capitulo' }, divindade: 'mentis', flags, pvAtual: 30, pmAtual: 9,
    checkpoint: { batalha, vitoria: 'a2-teste-vitoria', derrota: 'a2-teste-derrota', retorno: 'capitulo', pv: o.pv ?? null, pm: o.pm ?? null, flags },
  }, { heroi: GUERREIRO });
  await page.goto('./?test=1&tela=gameover');
  await page.locator('.loading-comecar').click({ timeout: 90_000 });
  await expect.poll(async () => (await st(page)).tela, { timeout: 30_000 }).toBe('gameOver');
  const continuar = page.locator('.go-botoes .btn-principal');
  await expect(continuar).toHaveText('Continuar');
  await continuar.click();
  await expect.poll(async () => (await st(page)).tela, { timeout: 60_000 }).toBe('batalha');
  await expect.poll(async () => (await st(page)).batalha, { timeout: 30_000 }).toBe(batalha);
}
async function vezDoHeroi(page: Page, timeout = 60_000) {
  await expect.poll(async () => { const s = await st(page); return s.vez === 'heroi' && !!(await page.locator('.batalha-comandos .batalha-cmd[data-comando="atacar"]:not(:disabled)').count()); }, { timeout }).toBe(true);
}
/** Atacar sem somar poderes (o Golpe Devastador abre o submenu). */
async function atacar(page: Page) {
  await page.locator('.batalha-cmd[data-comando="atacar"]').click();
  const ir = page.locator('.batalha-mod-ir');
  if (await ir.isVisible().catch(() => false)) await ir.click();
}
const temLog = (page: Page, re: RegExp, timeout = 40_000) =>
  expect.poll(async () => ((await st(page)).log as string[]).some((l) => re.test(l)), { timeout }).toBe(true);

test.beforeEach(({}, info) => { test.skip(info.project.name !== 'pixel-7', 'combate: só no pixel-7'); });

test('Sentinela com emboscada: o herói age primeiro, ela começa surpresa (−2 na Defesa) e o Escudo bloqueia o 1º golpe', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(240_000);
  await abrirBatalha(page, 'a2-sentinela', { flags: ['emboscada'] });
  await vezDoHeroi(page);
  const s = await st(page);
  expect(s.emboscada).toBe(true);
  expect(s.ordem[0]).toBe('heroi');
  expect(s.condicoes[0].surpreso).toBe(true);
  expect(s.inimigos[0].defesa).toBe(11);
  expect(s.poseInimigo).toBe('surpreso');
  expect(s.log).toContain('Emboscada: você age primeiro.');
  // O 1º golpe que acertaria: bloqueado pelo escudo.
  await f(page, 'setPv', 999);
  await f(page, 'forceRoll', [15]);
  await atacar(page);
  await temLog(page, /bloqueado pelo escudo/);
  expect((await st(page)).inimigos[0].pv).toBe(18);
  // Depois do turno dela, a surpresa acaba.
  await vezDoHeroi(page);
  const s2 = await st(page);
  expect(s2.condicoes[0].surpreso).toBe(false);
  expect(s2.inimigos[0].defesa).toBe(13);
  expect(s2.inimigos[0].escudoUsado).toBe(true);
});

test('Kusarikku: o Golpe Esmagador (2º turno dele) deixa ele desequilibrado (−4 na Defesa) e mostra a dica', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(240_000);
  await abrirBatalha(page, 'a2-kusarikku');
  await vezDoHeroi(page);
  await f(page, 'setPv', 999);
  await f(page, 'setTurnosInimigo', 1);
  await f(page, 'forceRoll', [1, 1]);
  await atacar(page);
  await temLog(page, /^Golpe Esmagador: 1 /);
  await temLog(page, /perdeu o equilíbrio/);
  await expect(page.locator('.batalha-dica-especial')).toContainText('Depois de cada golpe pesado, ele precisa de um instante para se recuperar.');
  await vezDoHeroi(page);
  const s = await st(page);
  expect(s.condicoes[0].desequilibrado).toBe(true);
  expect(s.inimigos[0].defesa).toBe(10);
  expect(s.poseInimigo).toBe('desequilibrado');
});

test('Bashmu: aviso das brasas no turno antes do Sopro de Fogo, e o Sopro pede Reflexos', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(300_000);
  await abrirBatalha(page, 'a2-bashmu');
  await expect.poll(async () => JSON.stringify((await st(page)).musica), { timeout: 20_000 }).toContain('chefe-bashmu');
  await vezDoHeroi(page);
  await f(page, 'setPv', 999);
  await f(page, 'setTurnosInimigo', 1);
  await f(page, 'forceRoll', [1]);
  await atacar(page);
  await temLog(page, /^Brasas brilham entre os dentes de Bashmu…$/);
  await vezDoHeroi(page);
  await f(page, 'forceRoll', [1]);
  await atacar(page);
  await temLog(page, /^Sopro de Fogo: Reflexos .* CD 14 · (metade|cheio) · 3d6/, 60_000);
  expect((await st(page)).inimigos[0].proximoSopro).toBe(6);
});

test('Bashmu: "Fingir desequilíbrio" (sucesso) → ele ataca com −5, fica desequilibrado e o próximo ataque tem +5 e crítico 17–20', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(300_000);
  await abrirBatalha(page, 'a2-bashmu');
  await vezDoHeroi(page);
  await f(page, 'setPv', 999);
  const cmd = page.locator('.batalha-cmd[data-comando="fingir"]');
  await expect(cmd).toHaveText('Fingir desequilíbrio');
  await expect(cmd).toHaveAttribute('aria-description', /Enganação contra CD 13/);
  await f(page, 'forceRoll', [20, 10]);
  await cmd.click();
  await temLog(page, /^Fingir desequilíbrio: Enganação .* CD 13 · ele morde a isca$/);
  expect((await st(page)).flags).toContain('finta_bashmu');
  await temLog(page, /^Falcione: 10 \+3 −5 \(isca\) = 8 /);
  await vezDoHeroi(page);
  expect((await st(page)).inimigos[0].exposto).toBe(true);
  expect((await st(page)).poseInimigo).toBe('desequilibrado');
  await f(page, 'forceRoll', [17]);
  await atacar(page);
  await temLog(page, /^Montante: 17 \+ Luta \(FOR .*\) \+ Finta 5 = 28 .* · crítico 17–20 · crítico!/);
  await expect.poll(async () => (await st(page)).inimigos[0].exposto, { timeout: 20_000 }).toBe(false);
});

test('Bashmu: "Fingir desequilíbrio" (falha) → "Ele não acredita." e +2 no próximo ataque dele', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(240_000);
  await abrirBatalha(page, 'a2-bashmu');
  await vezDoHeroi(page);
  await f(page, 'setPv', 999);
  await f(page, 'forceRoll', [1, 10]);
  await page.locator('.batalha-cmd[data-comando="fingir"]').click();
  await temLog(page, /ele não acredita$/);
  await temLog(page, /^Falcione: 10 \+3 \+2 \(não acreditou\) = 15 /);
});

test('Bashmu: a Fúria abaixo da metade dos PV (+2 no dano até o fim)', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(240_000);
  await abrirBatalha(page, 'a2-bashmu');
  await vezDoHeroi(page);
  await f(page, 'setPv', 999);
  await f(page, 'setPvInimigo', 19);
  await f(page, 'forceRoll', [15, 19]);
  await atacar(page);
  await temLog(page, /Bashmu ruge, furioso! \(Fúria: \+2 no dano até o fim\)/);
  expect((await st(page)).inimigos[0].furioso).toBe(true);
  await expect(page.locator('.sprite-batalha.furioso')).toHaveCount(1);
  // O próximo golpe dele soma a Fúria.
  await temLog(page, /^Falcione: 19 .*\+2 Fúria/, 60_000);
});

test('Checkpoint: derrota → game over → Continuar recomeça a batalha com os PV e PM do começo', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(300_000);
  await abrirBatalha(page, 'a2-kusarikku', { pv: 22, pm: 5 });
  let s = await st(page);
  expect(s.pvHeroi).toBe(22);
  expect(s.pm).toBe(5);
  expect(s.checkpoint).toBe(true);
  const salvo = await page.evaluate(() => JSON.parse(localStorage.getItem('fdg.save.teste1.auto') ?? 'null'));
  expect(salvo).not.toBeNull();
  await vezDoHeroi(page);
  await f(page, 'setPv', 1);
  await f(page, 'setPm', 0);
  await f(page, 'forceRoll', [1, 20]);
  await atacar(page);
  await expect.poll(async () => (await st(page)).tela, { timeout: 60_000 }).toBe('gameOver');
  expect((await st(page)).checkpoint).toMatchObject({ batalha: 'a2-kusarikku', pv: 22, pm: 5 });
  await page.locator('.go-botoes .btn-principal').click();
  // Logo ao entrar (antes da iniciativa: o Kusarikku pode agir primeiro).
  await expect.poll(async () => (await st(page)).batalha, { timeout: 60_000 }).toBe('a2-kusarikku');
  s = await st(page);
  expect(s.pvHeroi).toBe(22);
  expect(s.pm).toBe(5);
  expect(s.inimigos[0].pv).toBe(21);
});
