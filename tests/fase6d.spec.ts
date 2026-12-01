import { expect, test, type Page, type TestInfo } from '@playwright/test';
import LATERAL from '../src/data/lateral/ato1.json' with { type: 'json' };
import { avancar, irAteMenu, novoJogo } from './ajudantes';
import { ateFala, cenaLateral, continuar, f, fecharFala, irA, livre, naLateral, semear, st } from './fase6-ajuda';

/*
 * Fase 6D: as Bênçãos de Alétris. Os 12 gatilhos (com gestos de verdade quando dá: mouse, teclado,
 * toques; com ganchos para o relógio, o sensor e a paciência), a cena, as recompensas, o Compêndio,
 * a Pena, o Dado arco-íris, os bônus depois da Forja e nenhum disparo no jogo normal.
 */

const P = (LATERAL as unknown as { partes: Record<string, { parede: number; avisoVoltar: number; inicio: { x: number } }> }).partes;
const foto = (page: Page, info: TestInfo, nome: string) => page.screenshot({ path: `tests/screenshots/fase6d/${info.project.name}-${nome}.png` });
/** Fotos só no pixel-7 e no celular deitado (as outras viewports conferem o layout sem foto). */
const fotografa = (info: TestInfo) => info.project.name === 'pixel-7' || info.project.name === 'paisagem-844x390';

const sg = (page: Page, metodo: string, ...args: unknown[]) =>
  page.evaluate(([m, a]) => (window as any).__fdg?.segredos?.[m as string]?.(...(a as unknown[])), [metodo, args] as const);
const segredos = async (page: Page) => (await sg(page, 'estado')) as {
  descobertas: string[]; bencaos: { id: string; local: string; recompensa: string; frase: string }[];
  bonus: Record<string, any> | null; cena: string | null; ficha: { atributos: Record<string, number>; pvMax: number; pmMax: number; defesa: number } | null;
};

const FULLMUN = { ato: 0, parte: 'fullmun', cena: 'c01-soleira', modo: 'escolhas', flags: [], local: { tela: 'mapa', mapa: 'fullmun' } };

async function noMapa(page: Page, extra: Record<string, unknown> = {}, heroi: Record<string, unknown> = {}) {
  await semear(page, { ...FULLMUN, ...extra }, { heroi });
  await continuar(page);
  await expect.poll(async () => { const s = await st(page); return s.tela === 'mapa' && !!s.pronto; }, { timeout: 90_000 }).toBe(true);
}

/** A cena de Alétris abre (com a frase e o cartão) para o gatilho pedido. */
async function cenaAbre(page: Page, id: string, timeout = 15_000) {
  const cena = page.locator(`.bencao-fundo[data-bencao="${id}"]`);
  await expect(cena).toBeVisible({ timeout });
  await expect(cena.locator('.bencao-aletris')).toBeVisible();
  await expect(cena.locator('.bencao-frase')).not.toBeEmpty();
  await expect(cena.locator('.bencao-cartao')).toBeVisible();
  // Tudo dentro da tela, sem rolagem lateral, e o botão com 44 px.
  const caixa = await cena.locator('.bencao-receber').boundingBox();
  expect(caixa!.height).toBeGreaterThanOrEqual(44);
  const vp = page.viewportSize()!;
  expect(caixa!.y + caixa!.height).toBeLessThanOrEqual(vp.height + 1);
  const conteudo = (await cena.locator('.bencao-conteudo').boundingBox())!;
  expect(conteudo.x).toBeGreaterThanOrEqual(-1);
  expect(conteudo.x + conteudo.width).toBeLessThanOrEqual(vp.width + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  return cena;
}

/** Recebe a bênção (escolhendo o atributo, se for o caso) e espera a cena fechar. */
async function receber(page: Page, atributo?: string) {
  const cena = page.locator('.bencao-fundo:not(.saindo)');
  if (atributo) {
    await expect(cena.locator('.bencao-receber')).toBeDisabled();
    await cena.locator(`.bencao-atributo[data-atributo="${atributo}"]`).click();
  }
  await cena.locator('.bencao-receber').click();
  await expect(page.locator('.bencao-fundo')).toHaveCount(0, { timeout: 5000 });
}

/** A bênção aparece na página do Compêndio (e a contagem "N de 12"). */
async function noCompendio(page: Page, id: string, n: number) {
  await sg(page, 'compendio', 'bencaos');
  const pagina = page.locator('.compendio-fundo');
  await expect(pagina.locator(`.compendio-bencao[data-bencao="${id}"]`)).toBeVisible();
  await expect(pagina.locator('.compendio-bencaos-contador')).toHaveText(`${n} de 12`);
  await expect(pagina.locator('.compendio-bencao.bloqueada')).toHaveCount(12 - n);
  await pagina.locator('.compendio-fechar').click();
  await expect(pagina).toHaveCount(0);
}

/** Desenha uma estrela de 5 pontas com o mouse pressionado (num traço só). */
async function desenharEstrela(page: Page) {
  const vp = page.viewportSize()!;
  const cx = vp.width / 2, cy = vp.height * 0.45, r = Math.min(vp.width, vp.height) * 0.3;
  const ponta = (k: number) => { const a = ((-90 + 72 * ((k * 2) % 5)) * Math.PI) / 180; return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }; };
  await page.mouse.move(ponta(0).x, ponta(0).y);
  await page.mouse.down();
  for (let k = 1; k <= 5; k++) await page.mouse.move(ponta(k).x, ponta(k).y, { steps: 12 });
  await page.mouse.up();
}

/** Espera a vez do herói na batalha (comando liberado). */
async function vezDoHeroi(page: Page, cmd = 'bicuda') {
  await expect.poll(async () => {
    if (await page.locator('.dica-tutorial:not(.saindo) .dica-ok').isVisible()) await page.locator('.dica-tutorial:not(.saindo) .dica-ok').click({ timeout: 2000 }).catch(() => {});
    const s = await st(page);
    if (s.fim) return true;
    return s.tela === 'batalha' && s.vez === 'heroi' && !(await page.locator(`[data-comando="${cmd}"]`).isDisabled().catch(() => true));
  }, { timeout: 40_000, intervals: [200] }).toBe(true);
}

/** Abre uma batalha direto do mapa, com as rolagens forçadas (herói primeiro). */
async function batalha(page: Page, id: string, rolagens: number[]) {
  await f(page, 'clearRoll');
  await f(page, 'forceRoll', rolagens);
  await sg(page, 'abrirTela', 'batalha', { batalha: id, vitoria: 'c01-soleira', derrota: 'c01-soleira', retorno: 'mapa' });
  await expect.poll(async () => (await st(page)).tela, { timeout: 30_000 }).toBe('batalha');
}

/* ====================================================================== 1. os gatilhos */

test('konami: o código na tela de título abre a cena, a escolha do atributo recalcula a ficha; repetir não faz nada', { tag: ['@layout', '@segredos'] }, async ({ page }, info) => {
  await semear(page, FULLMUN);
  await irAteMenu(page, './?test=1');
  expect((await segredos(page)).descobertas).toEqual([]);
  const antes = (await segredos(page)).ficha!;
  // O código em pedaços lentos (mais de 2 s entre passos) não vale.
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(2200);
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.bencao-fundo')).toHaveCount(0);
  for (const k of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a']) await page.keyboard.press(k);
  const cena = await cenaAbre(page, 'konami');
  if (fotografa(info)) { await page.waitForTimeout(900); await foto(page, info, 'cena-aletris'); }
  // Não fecha sem escolher: Esc e toque fora não fazem nada.
  await page.keyboard.press('Escape');
  await page.mouse.click(4, 4);
  await expect(cena).toBeVisible();
  // A escolha mostra o valor atual e o novo.
  await expect(cena.locator('.bencao-atributo[data-atributo="CON"] .bencao-valores')).toHaveText(`+${antes.atributos.CON} → +${antes.atributos.CON + 1}`);
  await cena.locator('.bencao-atributo[data-atributo="CON"]').click();
  await expect(cena.locator('.bencao-efeito')).toContainText('PV');
  if (fotografa(info)) await foto(page, info, 'escolha-atributo');
  await receber(page);
  const depois = await segredos(page);
  expect(depois.descobertas).toEqual(['konami']);
  expect(depois.ficha!.atributos.CON).toBe(antes.atributos.CON + 1);
  expect(depois.ficha!.pvMax).toBe(antes.pvMax + 1);
  expect(depois.bencaos[0]).toMatchObject({ id: 'konami', local: 'Tela de título', recompensa: '+1 CON' });
  expect((await st(page)).toasts).toContain('Nova página no Compêndio');
  // Ficou gravado no save automático (o jogo em memória veio dele).
  const auto = await page.evaluate(() => JSON.parse(localStorage.getItem('fdg.save.teste1.auto')!).jogo.personagem);
  expect(auto.bonusPermanentes.atributos.CON).toBe(1);
  expect(auto.atributosFinais.CON).toBe(2);
  // A segunda vez do mesmo gatilho não faz nada.
  for (const k of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a']) await page.keyboard.press(k);
  await page.waitForTimeout(800);
  await expect(page.locator('.bencao-fundo')).toHaveCount(0);
  expect((await segredos(page)).descobertas).toEqual(['konami']);
  await noCompendio(page, 'konami', 1);
});

test('estrela: desenhar uma estrela no mapa (mouse pressionado) dá +1 atributo; um círculo não', { tag: ['@layout', '@segredos'] }, async ({ page }) => {
  await noMapa(page);
  // Um círculo grande não é estrela.
  const vp = page.viewportSize()!;
  const cx = vp.width / 2, cy = vp.height * 0.45, r = Math.min(vp.width, vp.height) * 0.3;
  await page.mouse.move(cx + r, cy);
  await page.mouse.down();
  for (let i = 1; i <= 40; i++) await page.mouse.move(cx + r * Math.cos((i / 40) * 2 * Math.PI), cy + r * Math.sin((i / 40) * 2 * Math.PI));
  await page.mouse.up();
  await page.waitForTimeout(500);
  await expect(page.locator('.bencao-fundo')).toHaveCount(0);
  await desenharEstrela(page);
  await cenaAbre(page, 'estrela');
  await receber(page, 'DES');
  const s = await segredos(page);
  expect(s.descobertas).toEqual(['estrela']);
  expect(s.bonus!.atributos.DES).toBe(1);
  expect(s.bencaos[0].local).toContain('Füllmun');
  await noCompendio(page, 'estrela', 1);
});

test('círculos: 5 voltas pequenas no mapa, andando pelo teclado, dão +1 em Acrobacia', { tag: ['@layout', '@segredos'] }, async ({ page }) => {
  await noMapa(page);
  // Num trecho livre da vila (o início do save fica cercado pela forja e pelos arbustos): um quadrado de
  // ~50 px, cada lado com a seta segurada pelo mesmo tempo.
  await f(page, 'teleport', 900, 520);
  for (let volta = 0; volta < 9 && !(await page.locator('.bencao-fundo').count()); volta++) {
    for (const tecla of ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft']) {
      await page.keyboard.down(tecla);
      await page.waitForTimeout(330);
      await page.keyboard.up(tecla);
    }
  }
  await cenaAbre(page, 'circulos');
  await expect(page.locator('.bencao-premio')).toHaveText('+1 em Acrobacia');
  await receber(page);
  expect((await segredos(page)).bonus!.pericias).toEqual({ acrobacia: 1 });
  await noCompendio(page, 'circulos', 1);
});

test('círculos: andar ida e volta pelo teclado não conta', { tag: ['@segredos'] }, async ({ page }) => {
  await noMapa(page);
  await f(page, 'teleport', 900, 520);
  for (let i = 0; i < 10; i++) {
    for (const tecla of ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown']) { await page.keyboard.down(tecla); await page.waitForTimeout(250); await page.keyboard.up(tecla); }
  }
  await page.waitForTimeout(500);
  await expect(page.locator('.bencao-fundo')).toHaveCount(0);
  expect((await segredos(page)).descobertas).toEqual([]);
});

test('paciência: 3 minutos sem tocar em nada no mapa dão +2 PV máximos (com o MENU aberto não conta)', { tag: ['@layout', '@segredos'] }, async ({ page }) => {
  await noMapa(page);
  const antes = (await segredos(page)).ficha!.pvMax;
  // MENU aberto: o relógio não anda.
  await page.locator('.btn-pausa').first().click();
  await expect(page.locator('.modal-fundo')).toBeVisible();
  await sg(page, 'ocioso', 200);
  await expect(page.locator('.bencao-fundo')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.modal-fundo')).toHaveCount(0);
  // Uma tecla zera o relógio (o tempo real de carregar o mapa também contou).
  await page.keyboard.press('Shift');
  await sg(page, 'ocioso', 170);
  await expect(page.locator('.bencao-fundo')).toHaveCount(0);
  await sg(page, 'ocioso', 10);
  await cenaAbre(page, 'paciencia');
  await receber(page);
  expect((await segredos(page)).ficha!.pvMax).toBe(antes + 2);
  await noCompendio(page, 'paciencia', 1);
});

test('meia-noite: jogando entre 00:00 e 00:05 dá +1 PM máximo; às 00:06, não', { tag: ['@layout', '@segredos'] }, async ({ page }) => {
  await noMapa(page);
  await f(page, 'setRelogio', '2026-12-02T00:06:00');
  await sg(page, 'meiaNoite');
  await page.waitForTimeout(300);
  await expect(page.locator('.bencao-fundo')).toHaveCount(0);
  await f(page, 'setRelogio', '2026-12-02T00:02:00');
  await sg(page, 'meiaNoite');
  await cenaAbre(page, 'meia-noite');
  await receber(page);
  expect((await segredos(page)).bonus!.pm).toBe(1);
  await noCompendio(page, 'meia-noite', 1);
});

test('artho: 7 toques no busto do Artho durante a fala dele não avançam o diálogo e dão a Pena de Arco-íris', { tag: ['@layout', '@segredos'] }, async ({ page }) => {
  await semear(page, { ato: 1, parte: 1, cena: 'c1-02-silencio', modo: 'falas' });
  await continuar(page);
  await ateFala(page, 'Bom');
  const texto = await page.locator('.palco-cena .cena-texto').last().innerText();
  const busto = page.locator('.cena-busto[data-npc="artho"]');
  await expect(busto).toBeVisible();
  await page.waitForTimeout(500);
  const c = (await busto.boundingBox())!;
  for (let i = 0; i < 7; i++) await page.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
  await cenaAbre(page, 'artho');
  await expect(page.locator('.palco-cena .cena-texto').last()).toHaveText(texto);
  await receber(page);
  expect((await st(page)).inventario['pena-arco-iris']).toBe(1);
  await noCompendio(page, 'artho', 1);
});

test('dado: 7 trocas de cor nas Opções liberam o Dado arco-íris (selecionado, com o selo)', { tag: ['@layout', '@segredos'] }, async ({ page }, info) => {
  await semear(page, FULLMUN);
  await irAteMenu(page, './?test=1');
  await page.getByRole('button', { name: 'Opções' }).click();
  const opcoes = page.locator('.escolha-dado-opcao');
  await expect(opcoes).toHaveCount(2);
  for (let i = 0; i < 7; i++) await page.locator(`.escolha-dado-opcao[data-dado="${i % 2 ? 'azul' : 'vermelho'}"]`).click();
  await cenaAbre(page, 'dado');
  await receber(page);
  await expect(opcoes).toHaveCount(3);
  const arco = page.locator('.escolha-dado-opcao[data-dado="arco-iris"]');
  await expect(arco).toHaveAttribute('aria-checked', 'true');
  await expect(arco.locator('.escolha-dado-selo')).toHaveText('Bênção de Alétris');
  await expect(arco.locator('.dado-destaque')).toBeHidden();
  const caixa = await arco.boundingBox();
  expect(caixa!.height).toBeGreaterThanOrEqual(44);
  await arco.scrollIntoViewIfNeeded();
  if (fotografa(info)) await foto(page, info, 'dado-arco-iris');
  expect((await segredos(page)).bencaos[0].local).toBe('Opções');
});

test('nome: herói chamado " Alétris " ganha o título e 20 Reais (a cena vem logo depois da confirmação)', { tag: ['@layout', '@segredos'] }, async ({ page }) => {
  await irAteMenu(page);
  await novoJogo(page);
  await page.locator('.card-genero', { hasText: 'Mulher' }).click();
  await avancar(page).click();
  await page.locator('.card-raca', { hasText: 'Ayoran' }).click();
  await avancar(page).click();
  await page.locator('.card-origem', { hasText: 'Estudioso' }).click();
  await avancar(page).click();
  await page.locator('.card-classe').filter({ has: page.locator('.card-titulo').getByText('Arcanista (Maga)', { exact: true }) }).click();
  await avancar(page).click();
  await page.locator('.campo-nome').fill(' Alétris ');
  await avancar(page).click();
  for (const [a, n] of Object.entries({ Inteligência: 3, Constituição: 2, Destreza: 2, Sabedoria: 1, Carisma: 1 }))
    for (let i = 0; i < n; i++) await page.getByRole('button', { name: `Aumentar ${a}` }).click();
  await avancar(page).click();
  await avancar(page).click();
  await cenaAbre(page, 'nome', 10_000);
  await expect(page.locator('.bencao-frase')).toHaveText('Alétris achou graça de ver o próprio nome num herói. E retribuiu.');
  await expect(page.locator('.bencao-premio')).toHaveText('Título “Escolhida de Alétris” e 20 Reais');
  // O prólogo espera a cena fechar.
  await page.waitForTimeout(3500);
  await expect(page.locator('.tela-prologo')).toHaveCount(0);
  await receber(page);
  await expect(page.locator('.tela-prologo')).toBeVisible({ timeout: 10_000 });
  // O save tem os 20 Reais, a bênção e o título no card.
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('fdg.save.teste1.auto')!));
  expect(save.jogo.campanha.reais).toBe(20);
  expect(save.jogo.personagem.bencaosAletris.map((b: { id: string }) => b.id)).toEqual(['nome']);
  expect(save.meta.escolhidoAletris).toBe(true);
});

test('alcapão: bater 10 vezes na parede invisível da Parte 5 (afastando entre as batidas) dá +1 em Vontade', { tag: ['@layout', '@segredos', '@ato1-p5'] }, async ({ page }) => {
  test.setTimeout(300_000);
  await naLateral(page, 5);
  await cenaLateral(page, 'e-apaga', 40_000);
  await fecharFala(page);
  await livre(page);
  await irA(page, P['5'].avisoVoltar - 20, 700);
  await cenaLateral(page, 'e-voltar');
  await fecharFala(page);
  await livre(page);
  for (let i = 0; i < 12 && !(await page.locator('.bencao-fundo').count()); i++) {
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(700); await page.keyboard.up('ArrowLeft');
    await irA(page, P['5'].parede + 70, 700);
  }
  await cenaAbre(page, 'alcapao');
  await receber(page);
  expect((await segredos(page)).bonus!.pericias).toEqual({ vontade: 1 });
  await noCompendio(page, 'alcapao', 1);
});

test('tempestade (rabisco): +1 de dano até o fim do combate, com o ícone de arco-íris; um arrastar normal não dispara', { tag: ['@layout', '@segredos'] }, async ({ page }) => {
  await noMapa(page);
  await batalha(page, 'mirtilo', [20, 1]);
  await vezDoHeroi(page);
  const arena = (await page.locator('.batalha-arena').boundingBox())!;
  const y = arena.y + arena.height * 0.42;
  const x0 = arena.x + arena.width * 0.2, x1 = arena.x + arena.width * 0.8;
  // Arrastar comum (devagar, reto): nada.
  await page.mouse.move(x0, y);
  await page.mouse.down();
  await page.mouse.move(x1, y, { steps: 30 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  await expect(page.locator('.bencao-fundo')).toHaveCount(0);
  // Rabisco: vai e volta rápido.
  await page.mouse.move(x0, y);
  await page.mouse.down();
  for (let i = 0; i < 16 && !(await page.locator('.bencao-fundo').count()); i++) await page.mouse.move(i % 2 ? x0 : x1, y + (i % 3) * 6, { steps: 2 });
  await page.mouse.up();
  await cenaAbre(page, 'tempestade');
  await receber(page);
  await expect(page.locator('.batalha-tempestade')).toBeVisible();
  expect((await st(page)).tempestade).toBe(true);
  // A Bicuda acerta (d20 15) e o dano ganha + 1.
  await f(page, 'forceRoll', [15]);
  await page.locator('[data-comando="bicuda"]').click();
  await expect.poll(async () => ((await st(page)).log as string[]).some((l) => /^Bicuda: .* \+ 1 = \d+/.test(l)), { timeout: 20_000 }).toBe(true);
  await noCompendio(page, 'tempestade', 1);
});

test('tempestade (sacudir): 3 sacudidas fortes do celular em 1,5 s, sem pedir permissão', { tag: ['@segredos'] }, async ({ page }) => {
  await noMapa(page);
  await batalha(page, 'mirtilo', [20, 1]);
  await vezDoHeroi(page);
  await page.evaluate(async () => {
    for (let i = 0; i < 3; i++) {
      for (const forte of [true, false]) {
        window.dispatchEvent(new DeviceMotionEvent('devicemotion', { acceleration: { x: forte ? 22 : 1, y: 0, z: 0 }, accelerationIncludingGravity: { x: 0, y: 9.8, z: 0 }, interval: 16 }));
        await new Promise((r) => setTimeout(r, 120));
      }
    }
  });
  await cenaAbre(page, 'tempestade');
  await receber(page);
  expect((await st(page)).tempestade).toBe(true);
});

test('defesa: na luta dos ratos, só Aguardar nos 3 primeiros turnos dá +1 de Defesa', { tag: ['@layout', '@segredos'] }, async ({ page }) => {
  await noMapa(page);
  const antes = (await segredos(page)).ficha!.defesa;
  // Herói primeiro; os ratos sempre erram (1) e a revida do herói também erra (1).
  await batalha(page, 'ratazanas', [20, 1, 1, 1, ...Array(40).fill(1)]);
  for (let t = 0; t < 3; t++) {
    await vezDoHeroi(page, 'aguardar');
    if (await page.locator('.bencao-fundo').count()) break;
    await page.locator('[data-comando="aguardar"]').click();
  }
  await cenaAbre(page, 'defesa', 30_000);
  await receber(page);
  expect((await segredos(page)).ficha!.defesa).toBe(antes + 1);
  await noCompendio(page, 'defesa', 1);
});

test('1pv: vencer um combate com exatamente 1 PV dá +1 atributo à escolha', { tag: ['@layout', '@segredos'] }, async ({ page }) => {
  await noMapa(page);
  await batalha(page, 'mirtilo', [20, 1]);
  await vezDoHeroi(page);
  await f(page, 'setPv', 1);
  await f(page, 'setPvInimigo', 1);
  await f(page, 'forceRoll', [20]);
  await page.locator('[data-comando="bicuda"]').click();
  await cenaAbre(page, '1pv', 30_000);
  await receber(page, 'SAB');
  await expect(page.locator('.batalha-continuar')).toBeVisible({ timeout: 10_000 });
  expect((await segredos(page)).bonus!.atributos.SAB).toBe(1);
  await noCompendio(page, '1pv', 1);
});

/* ====================================================================== 2. Pena, Forja e jogo normal */

test('Pena de Arco-íris: depois da rolagem do ataque, "Usar a Pena" refaz a rolagem e a pena some', { tag: ['@layout', '@segredos'] }, async ({ page }, info) => {
  await semear(page, FULLMUN);
  await irAteMenu(page, './?test=1&pena=8000');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(async () => { const s = await st(page); return s.tela === 'mapa' && !!s.pronto; }, { timeout: 90_000 }).toBe(true);
  await f(page, 'giveItem', 'pena-arco-iris', 1);
  await batalha(page, 'mirtilo', [20, 1]);
  await vezDoHeroi(page);
  // Primeira rolagem: 1 (erra); com a Pena, 20 (crítico).
  await f(page, 'forceRoll', [1, 20]);
  await page.locator('[data-comando="bicuda"]').click();
  const pena = page.locator('.pena-oferta');
  await expect(pena).toBeVisible({ timeout: 10_000 });
  expect((await pena.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  if (fotografa(info)) await foto(page, info, 'pena-rolagem');
  await pena.click();
  await expect.poll(async () => ((await st(page)).log as string[]).some((l) => l.startsWith('Bicuda: 20 ')), { timeout: 20_000 }).toBe(true);
  expect((await st(page)).inventario['pena-arco-iris'] ?? 0).toBe(0);
  expect((await st(page)).toasts).toContain('A Pena de Arco-íris muda o destino.');
});

test('Compêndio: 3 de 12, com as descobertas (frase, o que fez, onde, recompensa) e o resto em "???" sem dica', { tag: ['@layout', '@segredos'] }, async ({ page }, info) => {
  await noMapa(page);
  // Sem nenhuma bênção, a página não existe.
  await sg(page, 'compendio', 'bencaos');
  await expect(page.locator('.compendio-aba[data-aba="bencaos"]')).toHaveCount(0);
  await page.locator('.compendio-fechar').click();
  await expect(page.locator('.compendio-fundo')).toHaveCount(0);
  await desenharEstrela(page);
  await cenaAbre(page, 'estrela');
  await receber(page, 'FOR');
  await sg(page, 'ocioso', 180);
  await cenaAbre(page, 'paciencia');
  await receber(page);
  await f(page, 'setRelogio', '2026-12-02T00:03:00');
  await sg(page, 'meiaNoite');
  await cenaAbre(page, 'meia-noite');
  await receber(page);
  await sg(page, 'compendio', 'bencaos');
  const pagina = page.locator('.compendio-fundo');
  await expect(pagina.locator('.compendio-bencaos-contador')).toHaveText('3 de 12');
  await expect(pagina.locator('.compendio-bencao[data-bencao]')).toHaveCount(3);
  await expect(pagina.locator('.compendio-bencao.bloqueada')).toHaveCount(9);
  const estrela = pagina.locator('.compendio-bencao[data-bencao="estrela"]');
  await expect(estrela).toContainText('Desenhou uma estrela no ar.');
  await expect(estrela).toContainText('+1 FOR');
  await expect(estrela).toContainText('Füllmun');
  // As que faltam: só "???", sem nenhuma pista.
  for (const t of await pagina.locator('.compendio-bencao.bloqueada').allInnerTexts()) expect(t.replace(/\s+/g, ' ').trim()).toBe('? ???');
  // A página cabe na largura da tela.
  const caixa = (await pagina.locator('.compendio').boundingBox())!;
  expect(caixa.x + caixa.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  if (fotografa(info)) await foto(page, info, 'compendio-bencaos');
  // O Diário tem uma linha por bênção.
  await pagina.locator('.compendio-fechar').click();
  await page.locator('.btn-pausa').first().click();
  await page.getByRole('button', { name: 'Diário' }).click();
  await expect(page.locator('.diario-bencaos li')).toHaveText(['Alétris te abençoou (+1 FOR)', 'Alétris te abençoou (+2 PV máximos)', 'Alétris te abençoou (+1 PM máximo)']);
});

test('Forja: duas bênçãos e a Forja somam os bônus depois da classe; carregar o save mantém tudo', { tag: ['@segredos', '@ato1-p6'] }, async ({ page }) => {
  test.setTimeout(240_000);
  await semear(page, { parte: 6, cena: 'inicio', local: { tela: 'mapa', mapa: 'salao-forja' }, pvAtual: 5, contadores: { flechas: 3 } });
  await continuar(page);
  await expect.poll(async () => (await st(page)).tela, { timeout: 90_000 }).toBe('salao');
  // Duas bênçãos no Salão: paciência (+2 PV) e meia-noite (+1 PM).
  await sg(page, 'ocioso', 180);
  await cenaAbre(page, 'paciencia');
  await receber(page);
  await f(page, 'setRelogio', '2026-12-02T00:01:00');
  await sg(page, 'meiaNoite');
  await cenaAbre(page, 'meia-noite');
  await receber(page);
  // A Forja calcula com os bônus por último: Arcanista 12 + CON 2 + 2 = 16 PV; 5 + INT 3 + 1 (Ayoran) + 1 = 10 PM.
  const s = await st(page);
  expect(s.pvMaxForja).toBe(16);
  expect(s.pmMaxForja).toBe(10);
  // Depois de forjado (o recálculo de toda carga), salvo e carregado de novo: os mesmos números.
  await f(page, 'setFlag', 'forjado');
  await expect.poll(async () => (await segredos(page)).ficha!.pvMax).toBe(16);
  await page.goto('./?test=1');
  await irAteMenu(page, './?test=1');
  const ficha = (await segredos(page)).ficha!;
  expect(ficha.pvMax).toBe(16);
  expect(ficha.pmMax).toBe(10);
  expect((await segredos(page)).descobertas).toEqual(['paciencia', 'meia-noite']);
});

test('jogo normal: andar, tocar, arrastar, ler diálogos e lutar por um tempo não dispara nenhum segredo', { tag: ['@layout', '@segredos'] }, async ({ page }) => {
  test.setTimeout(240_000);
  await noMapa(page);
  const vp = page.viewportSize()!;
  // Andar pelo teclado em linhas (ida e volta) e tocar no mapa para andar até o ponto.
  for (const [tecla, ms] of [['ArrowRight', 900], ['ArrowLeft', 700], ['ArrowDown', 500], ['ArrowUp', 600], ['ArrowRight', 400], ['ArrowDown', 300]] as const) {
    await page.keyboard.down(tecla); await page.waitForTimeout(ms); await page.keyboard.up(tecla);
  }
  for (const [x, y] of [[0.3, 0.6], [0.7, 0.4], [0.5, 0.7], [0.4, 0.3]]) { await page.mouse.click(vp.width * x, vp.height * y); await page.waitForTimeout(500); }
  // Arrastar o dedo para andar (segurando).
  await page.mouse.move(vp.width * 0.5, vp.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(vp.width * 0.8, vp.height * 0.55, { steps: 20 });
  await page.waitForTimeout(600);
  await page.mouse.move(vp.width * 0.2, vp.height * 0.6, { steps: 20 });
  await page.mouse.up();
  // MENU e Opções (trocar o dado uma vez é normal).
  await page.locator('.btn-pausa').first().click();
  await page.getByRole('button', { name: 'Opções' }).click();
  await page.locator('.escolha-dado-opcao[data-dado="vermelho"]').click();
  await page.locator('.escolha-dado-opcao[data-dado="azul"]').click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  // Uma luta comum: bicudas até o fim.
  await batalha(page, 'mirtilo', [20, 1, 15, 1, 15, 1, 15, 1, 15, 1, 15]);
  for (let i = 0; i < 6; i++) {
    await vezDoHeroi(page);
    if ((await st(page)).fim) break;
    await page.locator('[data-comando="bicuda"]').click();
  }
  await expect.poll(async () => (await st(page)).fim, { timeout: 30_000 }).toBeTruthy();
  expect((await segredos(page)).descobertas).toEqual([]);
  // De volta ao mapa, a conversa da soleira: ler tocando na caixa de texto.
  await page.locator('.batalha-continuar').click();
  await expect.poll(async () => (await st(page)).tela, { timeout: 30_000 }).toBe('mapa');
  for (let i = 0; i < 12; i++) {
    const caixa = page.locator('.palco-cena .cena-caixa');
    if (await caixa.isVisible()) await caixa.click().catch(() => undefined);
    await page.waitForTimeout(300);
  }
  expect((await segredos(page)).descobertas).toEqual([]);
  await expect(page.locator('.bencao-fundo')).toHaveCount(0);
});
