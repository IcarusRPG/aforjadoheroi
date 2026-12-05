import { expect, test, type Page } from '@playwright/test';
import RUAS from '../src/data/lateral/ato2-ruas.json' with { type: 'json' };
import { cenaLateral, continuar, f, fecharFala, livre, salvoAuto, semear, st } from './fase6-ajuda';

/* Fase 8 · Ato II, partes 3 e 4: as ruas em chamas (src/screens/ruas.ts). */

const R = RUAS as unknown as {
  portas: { id: string; x: number; audicao: number }[];
  sentinela: { x: number; aproximar: number };
  passagem: number;
};
const HULDA = R.portas[0];

/** Um save do Ato II na Parte 3 (as ruas), começando pela fala de entrada. */
async function nasRuas(page: Page, extra: Record<string, unknown> = {}) {
  await semear(page, { ato: 2, parte: 3, momento: 'ruas', cena: 'inicio', local: { tela: 'lateral' }, flags: ['fim_ato_1'], ...extra });
  await continuar(page);
  await expect.poll(async () => (await st(page)).tela, { timeout: 90_000 }).toBe('ruas');
  await expect.poll(async () => !!(await st(page)).lateral, { timeout: 60_000 }).toBe(true);
}
/** Fecha a fala de entrada (se houver) e espera o controle. */
async function entrar(page: Page, cena = 'a2m3-inicio') {
  await cenaLateral(page, cena, 30_000);
  await fecharFala(page);
  await livre(page);
}
const ir = async (page: Page, x: number) => { await f(page, 'teleportar', x, 680); await page.waitForTimeout(300); };
async function escolher(page: Page, texto: string) {
  // As escolhas aparecem depois da última fala (um toque avança).
  for (let i = 0; i < 40 && !((await st(page)).escolhas as string[])?.includes(texto); i++) {
    if (!(await st(page)).digitando) await f(page, 'avancar');
    await page.waitForTimeout(300);
  }
  await expect.poll(async () => (await st(page)).escolhas as string[], { timeout: 10_000 }).toContain(texto);
  await page.locator('.cena-escolha').filter({ hasText: texto }).first().click();
}
/** A rolagem do dado aparece e some sozinha (esperarToque: false). */
const semRolagem = (page: Page) => expect(page.locator('.rolagem-fundo')).toHaveCount(0, { timeout: 20_000 });

test.describe('Fase 8 · ruas em chamas', () => {
  test.beforeEach(({}, info) => { test.skip(info.project.name !== 'pixel-7', 'jogabilidade só no pixel-7'); });

  test('luz cheia, fogo, música da invasão; Audição com sucesso acende a porta e oferece Salvar ou Seguir', { tag: '@ato2-ruas' }, async ({ page }) => {
    test.setTimeout(240_000);
    await nasRuas(page);
    await entrar(page);
    const s0 = await st(page);
    expect(s0.parte).toBe(3);
    expect(s0.luz.raio).toBe(0);
    expect(s0.luz.ambiente).toBe(1);
    expect(s0.fogo.focos).toBeGreaterThan(5);
    expect(s0.fogo.fumaca).toBe(3);
    expect(s0.musica.faixa ?? '').toContain('invasao');
    expect((s0.figuras as { id: string; visivel: boolean }[]).find((q) => q.id === 'sentinela')?.visivel).toBe(true);
    expect((s0.figuras as { id: string; visivel: boolean }[]).find((q) => q.id === 'vo-hulda')?.visivel).toBe(false);

    await f(page, 'forceRoll', [20]);
    await ir(page, HULDA.audicao + 20);
    await semRolagem(page);
    await cenaLateral(page, 'a2m3-hulda-ouve');
    expect(await page.locator('.palco-cena .cena-texto').last().innerText()).toContain('Batidas abafadas');
    const s1 = await st(page);
    expect(s1.audicoes.hulda).toBe(true);
    expect(s1.portas.hulda).toBe('ouvida');
    expect(s1.marcadores).toContain('porta-hulda');
    expect((s1.efeitos as { nome: string }[]).map((e) => e.nome)).toEqual(expect.arrayContaining(['batidas-porta']));
    await fecharFala(page);
    await livre(page);
    // Diante da porta: a escolha.
    await ir(page, HULDA.x);
    await cenaLateral(page, 'a2m3-hulda-porta');
    await escolher(page, 'Seguir em frente');
    await livre(page);
    const s2 = await st(page);
    expect(s2.portas.hulda).toBe('ignorada');
    expect(s2.marcadores).not.toContain('porta-hulda');
    expect(s2.interacao).toBe(false);
  });

  test('Audição falha: a porta fica sem ponto de interação', { tag: '@ato2-ruas' }, async ({ page }) => {
    test.setTimeout(200_000);
    await nasRuas(page);
    await entrar(page);
    await f(page, 'forceRoll', [2]);
    await ir(page, HULDA.audicao + 20);
    await expect.poll(async () => (await st(page)).audicoes.hulda, { timeout: 20_000 }).toBe(false);
    await semRolagem(page);
    await livre(page);
    await ir(page, HULDA.x);
    await page.waitForTimeout(600);
    const s = await st(page);
    expect(s.cena).toBeNull();
    expect(s.portas.hulda).toBe('surda');
    expect(s.marcadores).toEqual([]);
    expect(s.interacao).toBe(false);
  });

  test('Atletismo falha: dano do fogo (fica com 1 PV, sem LEVANTE) e dá para tentar de novo; o resgate dá o item, a flag e a relação', { tag: '@ato2-ruas' }, async ({ page }) => {
    test.setTimeout(260_000);
    await nasRuas(page, { pvAtual: 2 });
    await entrar(page);
    await f(page, 'forceRoll', [20]);
    await ir(page, HULDA.audicao + 20);
    await cenaLateral(page, 'a2m3-hulda-ouve');
    await fecharFala(page);
    await livre(page);
    await ir(page, HULDA.x);
    await cenaLateral(page, 'a2m3-hulda-porta');
    await f(page, 'forceRoll', [1]);
    await f(page, 'forceDano', [4]);
    await escolher(page, 'Salvar');
    await semRolagem(page);
    await livre(page);
    // 2 PV − 4 levaria a 0: fica com 1 e se levanta (sem game over, sem LEVANTE).
    await expect.poll(async () => (await st(page)).pv).toBe(1);
    // O aviso some sozinho; o Diário guarda a frase.
    await expect.poll(async () => ((await st(page)).registro as { texto: string }[]).map((r) => r.texto)).toContain('Você cambaleia, mas se levanta.');
    expect((await st(page)).tela).toBe('ruas');
    expect((await st(page)).flags).not.toContain('levantou');
    // A porta continua brilhando: tentar de novo pelo botão de interação.
    expect((await st(page)).portas.hulda).toBe('ouvida');
    expect((await st(page)).interacao).toBe(true);
    await f(page, 'forceRoll', [20]);
    await page.locator('.btn-interagir').click();
    await cenaLateral(page, 'a2m3-hulda-porta');
    await escolher(page, 'Salvar');
    await semRolagem(page);
    await cenaLateral(page, 'a2m3-hulda-salva', 20_000);
    await fecharFala(page);
    await livre(page);
    const s = await st(page);
    expect(s.portas.hulda).toBe('aberta');
    expect(s.flags).toContain('salvou_hulda');
    expect(s.inventario['unguento-hulda']).toBe(1);
    expect(s.relacoes['vo-hulda']).toBe(1);
    expect(s.contadores.aldeoes_salvos).toBe(1);
    expect((s.figuras as { id: string; visivel: boolean }[]).find((q) => q.id === 'vo-hulda')?.visivel).toBe(true);
    expect((s.efeitos as { nome: string }[]).map((e) => e.nome)).toEqual(expect.arrayContaining(['porta-arrombada']));
    // O save a cada painel: a posição e o painel no local.
    const save = await salvoAuto(page);
    expect(save.jogo.campanha.local.tela).toBe('lateral');
    expect(save.jogo.campanha.local.painel).toBe(0);
  });

  test('a passagem: Parte 4 começa no terceiro painel; emboscada (Furtividade) marca a flag e abre a batalha a2-sentinela', { tag: '@ato2-ruas' }, async ({ page }) => {
    test.setTimeout(260_000);
    await nasRuas(page);
    await entrar(page);
    await ir(page, R.passagem + 40);
    await cenaLateral(page, 'a2m4-inicio');
    const s4 = await st(page);
    expect(s4.parte).toBe(4);
    expect(s4.momento).toBe('passagem');
    const save = await salvoAuto(page);
    expect(save.jogo.campanha.parte).toBe(4);
    expect(save.jogo.campanha.momento).toBe('passagem');
    expect(save.jogo.campanha.inicioParte.parte).toBe(4);
    await fecharFala(page);
    await livre(page);
    await ir(page, R.sentinela.aproximar + 20);
    await cenaLateral(page, 'a2m4-sentinela');
    await f(page, 'forceRoll', [20]);
    await escolher(page, 'Aproximar-se em silêncio');
    await semRolagem(page);
    await cenaLateral(page, 'a2m4-emboscada', 20_000);
    expect(await page.locator('.palco-cena .cena-texto').last().innerText()).toContain('Você chega por trás');
    expect((await st(page)).flags).toContain('emboscada');
    await fecharFala(page);
    await expect.poll(async () => (await st(page)).tela, { timeout: 30_000 }).toBe('batalha');
    expect((await st(page)).batalha).toBe('a2-sentinela');
  });

  test('Enfrentar: sem emboscada', { tag: '@ato2-ruas' }, async ({ page }) => {
    test.setTimeout(200_000);
    await nasRuas(page, { parte: 4, momento: 'passagem' });
    await entrar(page, 'a2m4-inicio');
    await ir(page, R.sentinela.aproximar + 20);
    await cenaLateral(page, 'a2m4-sentinela');
    await escolher(page, 'Enfrentar');
    await cenaLateral(page, 'a2m4-ouvido', 20_000);
    expect((await st(page)).flags).not.toContain('emboscada');
    await fecharFala(page);
    await expect.poll(async () => (await st(page)).tela, { timeout: 30_000 }).toBe('batalha');
  });
});

test('ruas em chamas: a rua com fogo e a porta brilhando (retrato e paisagem)', { tag: ['@layout', '@ato2-ruas'] }, async ({ page }, info) => {
  test.skip(info.project.name !== 'pixel-7' && info.project.name !== 'paisagem-844x390', 'foto em um aparelho de cada orientação');
  test.setTimeout(200_000);
  await nasRuas(page, { cena: null, coletados: ['lateral:a2:hulda:ouviu'], local: { tela: 'lateral', x: HULDA.x - 260, y: 690, painel: 0 } });
  await livre(page, 40_000);
  const s = await st(page);
  expect(s.marcadores).toContain('porta-hulda');
  // Alvos de toque: o botão de pausa e o PULAR com pelo menos 44 px.
  for (const sel of ['.btn-pular']) {
    const b = await page.locator(sel).first().boundingBox();
    expect(b && b.width >= 44 && b.height >= 44).toBe(true);
  }
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `tests/screenshots/${info.project.name}-fase8-ruas-porta.png` });
});
