import { expect, test, type Page } from '@playwright/test';
import { irAteMenu } from './ajudantes';
import { ateEscolhas, f, falaCompleta, fecharBencao, naCena, proximo, semear, st, textoFala } from './fase6-ajuda';

/*
 * Fase 8 · o Ato II (as cenas do palco): a abertura com PULAR, o gesto no templo, a cura e a reação
 * "Defender!" (os dois caminhos), o interrogatório, os prisioneiros, a mãe de Aylin, o enterro, a canção e
 * o fim do ato ("O Ato III está sendo forjado."). As ruas e as batalhas têm os testes delas
 * (fase8-ruas.spec.ts e fase8-combate.spec.ts).
 */

const GUERREIRO = {
  classe: 'guerreiro', nivel: 3, viuVideoForja: true,
  atributosFinais: { FOR: 3, DES: 1, CON: 2, INT: 0, SAB: 1, CAR: 0 },
  nivel3: { pericias: ['atletismo', 'iniciativa', 'intimidacao', 'vontade'], poderes: ['golpe-pesado', 'golpe-devastador'], atributo: null, presenca: null, voto: null },
  equipado: { corpo: 'couraca-vigilia', maoPrincipal: 'reliquia-montante', maoSecundaria: 'ocupada' },
};
const HEROINA = { ...GUERREIRO, nome: 'Aelis', genero: 'f' };
const BASE = ['fim_capitulo_02', 'par_caiu', 'forjado', 'fim_ato_1'];
const MOM = ['invasao', 'templo', 'ruas', 'passagem', 'praca', 'arqueiros', 'bashmu', 'luz', 'interrogatorio', 'chuva', 'enterro', 'cancao'];

function noAto2(page: Page, parte: number, cena: string, flags: string[] = [], heroi: Record<string, unknown> = GUERREIRO, extra: Record<string, unknown> = {}) {
  return semear(page, {
    ato: 2, parte, momento: MOM[parte - 1], cena, modo: 'falas', local: { tela: 'capitulo' }, divindade: 'mentis',
    flags: [...BASE, ...flags], pvAtual: 30, pmAtual: 9, ...extra,
  }, { heroi });
}
async function entrar(page: Page, url = './?test=1') {
  await irAteMenu(page, url);
  await page.getByRole('button', { name: 'Continuar' }).click();
}
/** O que pode estar por cima da fala: uma bênção de Alétris, a rolagem do d20 ou uma ação de tela. */
async function desimpedir(page: Page): Promise<boolean> {
  await fecharBencao(page);
  const rol = page.locator('.rolagem-seguir');
  if (await rol.count()) { await rol.click().catch(() => undefined); await page.waitForTimeout(300); return true; }
  if ((await st(page)).acao) { await page.waitForTimeout(250); return true; }
  return false;
}
/** Avança as falas até aparecer o trecho (sem tocar durante as ações, que pularia falas). */
async function ateFala(page: Page, trecho: string, passos = 120) {
  for (let i = 0; i < passos; i++) {
    if (await desimpedir(page)) continue;
    await falaCompleta(page);
    if ((await desimpedir(page))) continue;
    if ((await textoFala(page)).includes(trecho)) return;
    await proximo(page);
  }
  throw new Error(`fala não apareceu: ${trecho}`);
}
/** Avança (falas, ações e o Continuar do fim de cena) até chegar à cena pedida. */
async function ateCena(page: Page, id: string, passos = 120) {
  for (let i = 0; i < passos; i++) {
    const s = await st(page);
    if (s.cena === id) return;
    await fecharBencao(page);
    if (await desimpedir(page)) continue;
    await proximo(page);
  }
  throw new Error(`não chegou à cena ${id} (está em ${(await st(page)).cena})`);
}
/** A rolagem do d20 espera o toque em "Seguir" (como o jogador). */
async function seguirRolagem(page: Page) {
  const b = page.locator('.rolagem-seguir');
  await expect(b).toBeVisible({ timeout: 30_000 });
  await b.click();
}
const temFlag = (page: Page, flag: string) => expect.poll(async () => ((await st(page)).flags as string[]).includes(flag), { timeout: 30_000 }).toBe(true);
async function escolher(page: Page, re: RegExp) {
  await ateEscolhas(page);
  await page.locator('.cena-escolhas button').filter({ hasText: re }).first().click();
}

test.beforeEach(({}, info) => { test.skip(info.project.name !== 'pixel-7' && !info.tags.includes('@layout'), 'Ato II: só no pixel-7'); });

test('abertura (PULAR) e o templo: o gesto para Nyme vira flag e leva às ruas', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(300_000);
  await noAto2(page, 1, 'a2m1-abertura');
  await entrar(page);
  await expect.poll(async () => (await st(page)).acao?.tipo, { timeout: 90_000 }).toBe('abertura');
  // No modo de teste a abertura é rápida: o PULAR logo na primeira imagem.
  await page.locator('.a2-pular').click();
  await expect.poll(async () => (await st(page)).acao, { timeout: 10_000 }).toBeNull();
  await ateFala(page, 'Onde está o fugitivo?');
  expect((await st(page)).fundo).toContain('praca-fulmun');
  await ateFala(page, 'Não! Ela é só uma criança!');
  await ateCena(page, 'a2m2-templo');
  expect((await st(page)).momento).toBe('templo');
  expect((await st(page)).parte).toBe(2);
  await ateEscolhas(page);
  const opcoes = await page.locator('.cena-escolhas button').allInnerTexts();
  expect(opcoes.join(' ')).toContain('Cobri-la com a sua capa.');
  await escolher(page, /Cobri-/);
  await temFlag(page, 'gesto_par:capa');
  await ateFala(page, 'Você aperta a sua relíquia');
  for (let i = 0; i < 40 && (await st(page)).tela !== 'ruas'; i++) { if (!(await desimpedir(page))) await proximo(page); await page.waitForTimeout(300); }
  await expect.poll(async () => (await st(page)).tela, { timeout: 60_000 }).toBe('ruas');
  expect((await st(page)).parte).toBe(3);
});

test('a luz nas mãos e o "Defender!" apertado: Reflexos +5, sucesso, Kusarikku desarmado', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(240_000);
  await noAto2(page, 8, 'a2m8-artho', ['gesto_par:olhos', 'venceu_bashmu'], HEROINA);
  await entrar(page);
  await naCena(page, 'a2m8-artho');
  await ateFala(page, 'Uma luz quente brota das suas mãos');
  await ateFala(page, 'Esta luz… eu já a vi antes.');
  await temFlag(page, 'centelha_artho');
  await f(page, 'forceRoll', [8]);
  // "Atrás de você!" e o aviso de reação.
  for (let i = 0; i < 40 && !(await page.locator('.batalha-reacao').count()); i++) if (!(await desimpedir(page))) await proximo(page);
  await expect(page.locator('.batalha-reacao-usar')).toHaveText('Defender!');
  await page.locator('.batalha-reacao-usar').click();
  await seguirRolagem(page);
  await temFlag(page, 'reacao_kusarikku:sucesso');
  await ateFala(page, 'intercepta o golpe');
});

test('o "Defender!" sem resposta: Reflexos sem bônus, falha, dano sem passar de 1 PV', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(240_000);
  await noAto2(page, 8, 'a2m8-artho', ['gesto_par:prece', 'venceu_bashmu'], GUERREIRO, { pvAtual: 2 });
  await entrar(page);
  await naCena(page, 'a2m8-artho');
  await ateFala(page, 'Esta luz… eu já a vi antes.');
  await f(page, 'forceRoll', [2]);
  for (let i = 0; i < 40 && !(await page.locator('.batalha-reacao').count()); i++) if (!(await desimpedir(page))) await proximo(page);
  await expect(page.locator('.batalha-reacao')).toBeVisible();
  // Sem resposta: o aviso some sozinho e a rolagem sai sem o +5.
  await seguirRolagem(page);
  await temFlag(page, 'reacao_kusarikku:falha');
  expect((await st(page)).pv).toBe(1);
  await ateFala(page, 'O golpe te acerta de raspão');
});

test('interrogatório, prisioneiros, a mãe, o enterro, a canção e o fim do Ato II (heroína e Lino)', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(360_000);
  await noAto2(page, 9, 'a2m9-interrogatorio', ['gesto_par:capa', 'salvou_hulda', 'emboscada', 'venceu_bashmu', 'centelha_artho', 'reacao_kusarikku:sucesso'], HEROINA,
    { contadores: { aldeoes_salvos: 1 } });
  await entrar(page, './?test=1&cancaoSeg=4');
  await naCena(page, 'a2m9-interrogatorio');
  await f(page, 'forceRoll', [20]);
  await escolher(page, /Encostar a lâmina/);
  await seguirRolagem(page);
  await temFlag(page, 'tom_interrogatorio:intimidou');
  await ateFala(page, 'Girtab.');
  await ateFala(page, 'Juro pelas escamas.');
  await temFlag(page, 'interrogou_kusarikku');
  await ateCena(page, 'a2m10-chuva');
  expect((await st(page)).figurantes).toEqual(expect.arrayContaining(['kusarikku', 'lahmu', 'lahamu']));
  await escolher(page, /Amarrem os três/);
  await temFlag(page, 'prisioneiros:julgados');
  await ateFala(page, 'onde está Lino?');
  await ateFala(page, 'Você o cobriu… obrigada.');
  await ateFala(page, 'Nunca mais.');
  await ateCena(page, 'a2m11-enterro');
  await ateFala(page, 'Se não fosse você, eu estaria debaixo daquelas cinzas.');
  await ateFala(page, 'Depois do enterro, a aldeia decide');
  await ateFala(page, 'Você não precisa ficar aí sozinha.');
  await ateCena(page, 'a2m12-noite');
  await ateFala(page, 'começa a cantar');
  await proximo(page);
  await expect.poll(async () => (await st(page)).acao?.tipo, { timeout: 20_000 }).toBe('cancao');
  await expect(page.locator('.a2-cancao')).toHaveAttribute('data-voz', 'cancao-heroi-f');
  await expect.poll(async () => (await st(page)).acao?.verso ?? '', { timeout: 20_000 }).not.toBe('');
  await ateFala(page, 'Eu prometo.');
  await temFlag(page, 'fim_ato2');
  // Nenhum texto com o nome antigo nem com a grafia antiga.
  const textos = (await f(page, 'textosDoJogo')) as string[];
  expect(textos.filter((t) => /Zagin|Füllmun/.test(t))).toEqual([]);
  for (let i = 0; i < 40 && !(await page.locator('.tela-fim-capitulo').count()); i++) {
    if (!(await desimpedir(page))) await proximo(page);
    await page.waitForTimeout(300);
  }
  await expect(page.locator('.tela-fim-capitulo .fim-rotulo')).toHaveText('Fim do Ato II', { timeout: 30_000 });
  const resumo = await page.locator('.tela-fim-capitulo .fim-resumo li').allInnerTexts();
  expect(resumo.join(' | ')).toMatch(/Você emboscou a sentinela./);
  await page.locator('.tela-fim-capitulo').getByRole('button').last().click();
  await expect(page.locator('.embreve-breve')).toHaveText('O Ato III está sendo forjado.', { timeout: 30_000 });
  const salvo = await page.evaluate(() => JSON.parse(localStorage.getItem('fdg.save.teste1.auto') ?? 'null'));
  expect(salvo.jogo.campanha.momento).toBe('fim');
});

test('herói e Nyme: a mãe fala do gesto e a canção usa a voz do herói', { tag: ['@ato2'] }, async ({ page }) => {
  test.setTimeout(240_000);
  await noAto2(page, 10, 'a2m10-chuva', ['gesto_par:olhos', 'venceu_bashmu'], GUERREIRO);
  await entrar(page, './?test=1&cancaoSeg=3');
  await escolher(page, /Vão embora/);
  await temFlag(page, 'prisioneiros:libertados');
  await ateFala(page, 'onde está Nyme?');
  await ateFala(page, 'Você fechou os olhos dela…');
  await ateCena(page, 'a2m11-enterro');
  await ateFala(page, 'Espero que você saiba o que fez');
  await ateFala(page, 'Você não precisa ficar aí sozinho.');
  await ateCena(page, 'a2m12-noite');
  await ateFala(page, 'começa a cantar');
  await proximo(page);
  await expect(page.locator('.a2-cancao')).toHaveAttribute('data-voz', 'cancao-heroi-m', { timeout: 20_000 });
  await ateFala(page, 'Eu prometo.');
  expect(await textoFala(page)).toContain('Eu prometo.');
  await falaCompleta(page);
});

test('layout: a praça com os figurantes, a abertura com PULAR de 44 px e a canção (fotos)', { tag: ['@ato2', '@layout'] }, async ({ page }, info) => {
  test.setTimeout(240_000);
  await noAto2(page, 5, 'a2m5-praca', ['gesto_par:capa', 'salvou_hulda', 'salvou_tobias', 'emboscada'], GUERREIRO, { contadores: { aldeoes_salvos: 2 } });
  await entrar(page, './?test=1&cancaoSeg=30');
  await naCena(page, 'a2m5-praca');
  await falaCompleta(page);
  await expect.poll(async () => (await st(page)).figurantes?.length ?? 0).toBeGreaterThanOrEqual(10);
  // Os figurantes ficam dentro da tela.
  const vp = page.viewportSize()!;
  for (const b of await page.locator('.figurante').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
    expect(b.left).toBeGreaterThanOrEqual(-b.width);
    expect(b.right).toBeLessThanOrEqual(vp.width + b.width);
  }
  await page.screenshot({ path: `tests/screenshots/${info.project.name}-fase8-praca.png` });
  await f(page, 'goto', 'a2m1-abertura');
  const pular = page.locator('.a2-pular');
  await expect(pular).toBeVisible({ timeout: 20_000 });
  const caixa = (await pular.boundingBox())!;
  expect(caixa.width).toBeGreaterThanOrEqual(44);
  expect(caixa.height).toBeGreaterThanOrEqual(44);
  expect(caixa.y + caixa.height).toBeLessThanOrEqual(vp.height);
  await page.screenshot({ path: `tests/screenshots/${info.project.name}-fase8-abertura.png` });
  // A abertura é curta no modo de teste: o PULAR pode já ter saído.
  await pular.click({ timeout: 3000 }).catch(() => undefined);
  await f(page, 'goto', 'a2m12-noite');
  await ateFala(page, 'começa a cantar');
  await proximo(page);
  await expect.poll(async () => (await st(page)).acao?.verso ?? '', { timeout: 20_000 }).not.toBe('');
  await page.screenshot({ path: `tests/screenshots/${info.project.name}-fase8-cancao.png` });
});
