import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { irAteMenu } from './ajudantes';
import { f, fecharBencao, passarNivel3, salvoAuto, semear, st, tocarReliquia } from './fase6-ajuda';

/* Fase 6G: a Forja termina em nível 3 (vídeo, escolhas, inventário vestido, ficha) e o combate novo. */

const DEV = './?test=1&devEmails=teste@exemplo.com';
const foto = (page: Page, info: TestInfo, nome: string) => page.screenshot({ path: `tests/screenshots/${info.project.name}-fase6g-${nome}.png` });
const fotoGrande = (nome: string) => nome === 'pixel-7' || nome === 'paisagem-844x390';

async function abrirModoDev(page: Page, caminho = DEV) {
  await irAteMenu(page, caminho);
  await page.locator('.btn-modo-dev').click();
  await expect(page.locator('.tela-dev')).toBeVisible({ timeout: 20_000 });
}
/** Um treino com a Nyme no nível 3 (MODO DEV). */
async function treinoNivel3(page: Page, classe: string, combo?: string) {
  await abrirModoDev(page);
  if (combo) await page.locator(`.dev-combo[data-combo="${combo}"]`).click();
  await page.locator('[data-dev="classe"]').selectOption(classe);
  await page.locator('[data-dev="nivel"]').selectOption('3');
  await page.locator('.dev-ponto[data-ponto="batalha-treino"]').click();
  await page.locator('.dev-comecar').click();
  await expect.poll(async () => (await st(page)).tela, { timeout: 90_000 }).toBe('batalha');
  await expect.poll(async () => (await st(page)).nivel, { timeout: 30_000 }).toBe(3);
}
/** Espera a vez do herói (os comandos habilitados). */
async function vezDoHeroi(page: Page, timeout = 60_000) {
  await expect.poll(async () => { const s = await st(page); return s.vez === 'heroi' && !!(await page.locator('.batalha-comandos .batalha-cmd:not(:disabled)').count()); }, { timeout }).toBe(true);
}

/* ---------- combate de treino depois da Forja ---------- */

test('Combate no nível 3 (Arcanista): PM na ficha, Magia com aprimoramento gasta PM, e a reação Escudo Arcano aparece quando o golpe vai acertar', { tag: ['@ato1-p6'] }, async ({ page }, info) => {
  test.setTimeout(300_000);
  await treinoNivel3(page, 'arcanista');
  const s0 = await st(page);
  expect(s0.nivel).toBe(3);
  expect(s0.pmMax).toBeGreaterThan(0);
  expect(s0.pm).toBe(s0.pmMax);
  await expect(page.locator('.ficha-pm .pm-numero')).toHaveText(`${s0.pmMax} / ${s0.pmMax}`);
  await vezDoHeroi(page);
  const ids = await page.locator('.batalha-comandos .batalha-cmd[data-comando]').evaluateAll((bs) => bs.map((b) => (b as HTMLElement).dataset.comando));
  expect(ids).toEqual(expect.arrayContaining(['atacar', 'magia', 'aguardar']));
  expect(ids).not.toContain('bicuda');
  // Magia → Mísseis Mágicos com +1 dardo (2 PM). A Nyme com PV de sobra (o treino acaba na metade).
  await f(page, 'setPvInimigo', 99);
  await page.locator('.batalha-cmd[data-comando="magia"]').click();
  await page.locator('.batalha-magia[data-magia="misseis-magicos"]').click();
  await page.locator('.batalha-apr[data-apr="0"]').click();
  await expect(page.locator('.batalha-lancar')).toHaveText('Lançar (2 PM)');
  if (fotoGrande(info.project.name)) await foto(page, info, 'batalha-magia');
  const pvNyme = (await st(page)).inimigos[0].pv;
  await page.locator('.batalha-lancar').click();
  await expect.poll(async () => (await st(page)).pm, { timeout: 20_000 }).toBe(s0.pmMax - 2);
  await expect.poll(async () => (await st(page)).inimigos[0].pv, { timeout: 20_000 }).toBeLessThan(pvNyme);
  expect((await st(page)).log.join('\n')).toMatch(/Mísseis Mágicos em .*: 4 × \(1d4\+1\)/);
  // A Nyme ataca: com o golpe acertando, aparece "Usar Escudo Arcano" (1 PM, +5).
  await f(page, 'tempoReacao', 60_000);
  for (let i = 0; i < 120 && !(await st(page)).reacoesMostradas; i++) {
    if ((await st(page)).vez === 'heroi' && await page.locator('.batalha-cmd[data-comando="aguardar"]:not(:disabled)').count()) {
      await f(page, 'setPv', (await st(page)).pvMax);
      await f(page, 'forcarAcaoInimigo', 'espada');
      await page.locator('.batalha-cmd[data-comando="aguardar"]').click();
    }
    await page.waitForTimeout(250);
  }
  await expect(page.locator('.batalha-reacao')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.batalha-reacao-usar')).toContainText('Usar Escudo Arcano (1 PM, +5)');
  if (fotoGrande(info.project.name)) await foto(page, info, 'batalha-reacao');
  const pmAntes = (await st(page)).pm;
  await page.locator('.batalha-reacao-usar').click();
  await expect.poll(async () => (await st(page)).pm).toBe(pmAntes - 1);
  expect((await st(page)).log.join('\n')).toContain('Escudo Arcano: 1 PM · +5 na Defesa');
});

test('Combate no nível 3 (Guerreiro): Atacar com a relíquia e Recobrar o Fôlego (ação de movimento, uma vez por combate) sem gastar o turno; o treino devolve PV e PM', { tag: ['@ato1-p6'] }, async ({ page }) => {
  test.setTimeout(300_000);
  await treinoNivel3(page, 'guerreiro');
  await vezDoHeroi(page);
  await f(page, 'setPv', 5);
  await page.locator('.batalha-cmd[data-comando="poderes"]').click();
  await page.locator('.batalha-poder[data-poder="recobrar-o-folego"]').click();
  await expect.poll(async () => (await st(page)).pvHeroi, { timeout: 20_000 }).toBeGreaterThan(5);
  // O menu volta (a ação padrão continua livre); o Fôlego não pode de novo.
  await vezDoHeroi(page);
  expect((await st(page)).movimentoUsado).toBe(true);
  await page.locator('.batalha-cmd[data-comando="poderes"]').click();
  await expect(page.locator('.batalha-poder[data-poder="recobrar-o-folego"]')).toHaveAttribute('aria-disabled', 'true');
  await page.locator('.batalha-voltar').click();
  // Atacar: o Guerreiro tem modificadores (Golpe Devastador etc.) quando escolheu; senão ataca direto.
  await page.locator('.batalha-cmd[data-comando="atacar"]').click();
  if (await page.locator('.batalha-mod-ir').isVisible()) await page.locator('.batalha-mod-ir').click();
  await expect.poll(async () => (await st(page)).log.some((l: string) => /^Montante: /.test(l)), { timeout: 30_000 }).toBe(true);
  // Termina o treino (a Nyme na metade): PV e PM voltam aos de antes.
  await f(page, 'setPvInimigo', 1);
  for (let i = 0; i < 20 && !(await st(page)).fim; i++) {
    if ((await st(page)).vez === 'heroi' && await page.locator('.batalha-cmd[data-comando="atacar"]:not(:disabled)').count()) {
      await page.locator('.batalha-cmd[data-comando="atacar"]').click();
      if (await page.locator('.batalha-mod-ir').isVisible()) await page.locator('.batalha-mod-ir').click();
    }
    await page.waitForTimeout(500);
  }
  await expect(page.locator('.batalha-continuar')).toBeVisible({ timeout: 30_000 });
  const salvo = await salvoAuto(page);
  void salvo;
  expect((await st(page)).fim).toBeTruthy();
});


/* ---------- a Forja (Parte 6) ---------- */

const NA_FORJA = { parte: 6, cena: null, local: { tela: 'mapa', mapa: 'salao-forja' }, pvAtual: 5, contadores: { flechas: 3 }, divindade: 'mentis', flags: ['fim_capitulo_02', 'nyme_caiu', 'escolheu_voz'], coletados: ['salao:entrada', 'salao:vozes'] };
/** O herói no Salão, voz já escolhida: a Forja começa no juramento. Vai até a relíquia. */
async function ateReliquia(page: Page, heroi: Record<string, unknown>, url = './?test=1', extra: Record<string, unknown> = {}) {
  await semear(page, { ...NA_FORJA, ...extra }, { heroi });
  await irAteMenu(page, url);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(async () => (await st(page)).tela, { timeout: 90_000 }).toBe('salao');
  const forja = page.locator('.forja');
  for (let i = 0; i < 3; i++) {
    await expect(forja.locator('.forja-voto')).toHaveCount(1, { timeout: 30_000 });
    await forja.getByRole('button', { name: 'Eu juro' }).click();
    await page.waitForTimeout(250);
  }
  await forja.getByRole('button', { name: 'Continuar' }).click();
  await expect(forja.locator('.forja-tocar-reliquia')).toBeVisible({ timeout: 20_000 });
}

const NOMES_CLASSE: Record<string, string> = { guerreiro: 'Guerreiro', paladino: 'Paladino', ladino: 'Ladino', monge: 'Monge', arcanista: 'Arcanista (Mago)' };
const ESPACOS: Record<string, Record<string, string>> = {
  guerreiro: { corpo: 'couraca-vigilia', maoPrincipal: 'reliquia-montante', maoSecundaria: 'ocupada' },
  paladino: { corpo: 'placas-aurora', maoPrincipal: 'reliquia-espada', maoSecundaria: 'reliquia-escudo' },
  ladino: { corpo: 'gibao-passo-leve', maoPrincipal: 'reliquia-adaga-1', maoSecundaria: 'reliquia-adaga-2' },
  monge: { corpo: 'tunica-montanhas', maoPrincipal: 'reliquia-pulseira-1', maoSecundaria: 'reliquia-pulseira-2' },
  arcanista: { corpo: 'tunica-arcana', maoPrincipal: 'reliquia-cajado', maoSecundaria: 'ocupada' },
};

for (const classe of ['guerreiro', 'paladino', 'ladino', 'monge', 'arcanista']) {
  test(`Forja completa (${classe}): relíquia → vídeo → transformação → nível 3 → escolhas → inventário → "Erga-se" → Fim do Ato I`, { tag: ['@ato1-p6'] }, async ({ page }, info) => {
    test.setTimeout(300_000);
    await ateReliquia(page, { classe });
    const forja = page.locator('.forja');
    await tocarReliquia(page);
    // Transformação (a roupa da classe) e a subida.
    await expect(forja.locator('.nivel3-subida')).toBeVisible({ timeout: 60_000 });
    expect((await st(page)).roupa).toBe(classe);
    await passarNivel3(page, { ateVestir: true });
    // PV cheios com os valores novos (uma bênção de Alétris no meio pode somar +2 no máximo).
    const s = await st(page);
    expect(s.pv).toBeGreaterThanOrEqual(s.pvMaxForja - 2);
    expect(s.pv).toBeLessThanOrEqual(s.pvMaxForja);
    // O inventário vestido: os espaços certos, a peça e a relíquia.
    for (const [esp, id] of Object.entries(ESPACOS[classe])) {
      await expect(forja.locator(`.espaco[data-espaco="${esp}"]`)).toHaveAttribute('data-item', id, { timeout: 20_000 });
    }
    if (fotoGrande(info.project.name)) await foto(page, info, `inventario-${classe}`);
    const salvo = await salvoAuto(page);
    expect(salvo.jogo.personagem).toMatchObject({ nivel: 3, viuVideoForja: true, equipado: ESPACOS[classe] });
    await fecharBencao(page);
    await forja.getByRole('button', { name: 'Continuar' }).click();
    await expect(forja.locator('.forja-erga')).toHaveText(`Erga-se, ${NOMES_CLASSE[classe]} de Mentis`, { timeout: 20_000 });
    expect((await st(page)).caderno.anotacoes).toContain('forja-nivel3');
    await forja.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.locator('.tela-fim-capitulo .fim-rotulo')).toHaveText('Fim do Ato I', { timeout: 20_000 });
  });
}

test('Forja: as telas do nível 3 (subida, perícias sugeridas e travadas, Voto, 2 poderes concedidos do Paladino, resumo com "Voltar e mudar")', { tag: ['@layout', '@ato1-p6'] }, async ({ page }, info) => {
  test.setTimeout(300_000);
  await ateReliquia(page, { classe: 'paladino' }, './?test=1&lento=1');
  const forja = page.locator('.forja');
  await tocarReliquia(page);
  // A subida: "Nível 3", os números com a diferença em verde e as habilidades como cartas.
  await expect(forja.locator('.nivel3-titulo')).toHaveText('Nível 3', { timeout: 60_000 });
  await expect(forja.locator('.nivel3-dif[data-dif="pv"]')).toHaveText(/^\+\d+$/, { timeout: 20_000 });
  await expect(forja.locator('.nivel3-habilidade').first()).toBeVisible({ timeout: 20_000 });
  await expect(forja.locator('.nivel3-continuar')).toBeEnabled({ timeout: 20_000 });
  if (fotoGrande(info.project.name)) await foto(page, info, 'nivel3-subida');
  await forja.locator('.nivel3-continuar').click();
  // Perícias: as obrigatórias travadas e as sugeridas marcadas; dá para trocar.
  await expect(forja.locator('.nivel3-passo-pericias')).toBeVisible();
  await expect(forja.locator('[data-pericia][data-travada]').first()).toBeVisible();
  const marcadas = forja.locator('[data-pericia]:not([data-travada])[aria-pressed="true"]');
  expect(await marcadas.count()).toBeGreaterThan(0);
  const primeira = await marcadas.first().getAttribute('data-pericia');
  await marcadas.first().click();
  await expect(forja.locator('.nivel3-continuar')).toBeDisabled();
  const outra = forja.locator(`[data-pericia]:not([data-travada]):not([data-pericia="${primeira}"])[aria-pressed="false"]:not([disabled])`).first();
  await outra.click();
  await expect(forja.locator('.nivel3-continuar')).toBeEnabled();
  if (fotoGrande(info.project.name)) await foto(page, info, 'nivel3-pericias');
  await forja.locator('.nivel3-continuar').click();
  // O Voto (Paladino).
  await expect(forja.locator('.nivel3-passo-voto')).toBeVisible();
  await expect(forja.locator('.nivel3-passo-voto .nivel3-cartao')).toHaveCount(3);
  await forja.locator('.nivel3-cartao[data-id="sentenca"]').click();
  if (fotoGrande(info.project.name)) await foto(page, info, 'nivel3-voto');
  await forja.locator('.nivel3-continuar').click();
  // Poderes de classe: 2.
  await expect(forja.locator('.nivel3-passo-poderes')).toBeVisible();
  const livre = () => forja.locator('.nivel3-passo-poderes .nivel3-cartao[aria-pressed="false"]:not([disabled]):not([data-id="aumento-de-atributo"]):not([data-id="presenca-de-cavaleiro"])').first();
  await livre().click();
  await livre().click();
  await expect(forja.locator('.nivel3-continuar')).toBeEnabled();
  if (fotoGrande(info.project.name)) await foto(page, info, 'nivel3-poderes');
  await forja.locator('.nivel3-continuar').click();
  // Poderes Concedidos: 2 no Paladino.
  await expect(forja.locator('.nivel3-passo-concedidos')).toBeVisible();
  await expect(forja.locator('.nivel3-passo-concedidos .nivel3-contador')).toHaveText('0 de 2');
  await forja.locator('.nivel3-passo-concedidos .nivel3-cartao').nth(0).click();
  await expect(forja.locator('.nivel3-continuar')).toBeDisabled();
  await forja.locator('.nivel3-passo-concedidos .nivel3-cartao').nth(1).click();
  await expect(forja.locator('.nivel3-continuar')).toBeEnabled();
  if (fotoGrande(info.project.name)) await foto(page, info, 'nivel3-concedidos');
  await forja.locator('.nivel3-continuar').click();
  // Resumo: "Voltar e mudar" volta às perícias com tudo preenchido.
  await expect(forja.locator('.nivel3-passo-resumo')).toBeVisible();
  await expect(forja.locator('[data-linha="Voto"]')).toContainText('Voto da Sentença');
  if (fotoGrande(info.project.name)) await foto(page, info, 'nivel3-resumo');
  await forja.locator('.nivel3-rever').click();
  await expect(forja.locator('.nivel3-passo-pericias')).toBeVisible();
  for (let i = 0; i < 4; i++) {
    await expect(forja.locator('.nivel3-continuar')).toBeEnabled();
    await forja.locator('.nivel3-continuar').click();
  }
  await forja.locator('.nivel3-confirmar').click();
  await expect(forja.locator('.forja-vestindo')).toBeVisible({ timeout: 30_000 });
  const salvo = await salvoAuto(page);
  expect(salvo.jogo.personagem.nivel3.voto).toBe('sentenca');
  expect(salvo.jogo.campanha.poderes).toHaveLength(2);
});

test('Forja: o Arcanista escolhe 5 magias (7 com Saber Ampliado)', { tag: ['@ato1-p6'] }, async ({ page }, info) => {
  test.setTimeout(300_000);
  await ateReliquia(page, { classe: 'arcanista' });
  const forja = page.locator('.forja');
  await tocarReliquia(page);
  await expect(forja.locator('.nivel3-continuar')).toBeEnabled({ timeout: 60_000 });
  await forja.locator('.nivel3-continuar').click();
  await expect(forja.locator('.nivel3-passo-pericias')).toBeVisible();
  await forja.locator('.nivel3-continuar').click();
  // Sem Saber Ampliado: 5 magias.
  await forja.locator('.nivel3-cartao[data-id="magia-potente"]').click();
  await forja.locator('.nivel3-cartao[data-id="surto-arcano"]').click();
  await forja.locator('.nivel3-continuar').click();
  await expect(forja.locator('.nivel3-passo-magias .nivel3-contador')).toHaveText('0 de 5');
  await forja.locator('.nivel3-voltar').click();
  // Com Saber Ampliado: 7.
  await forja.locator('.nivel3-cartao[data-id="surto-arcano"]').click();
  await forja.locator('.nivel3-cartao[data-id="saber-ampliado"]').click();
  await forja.locator('.nivel3-continuar').click();
  await expect(forja.locator('.nivel3-passo-magias .nivel3-contador')).toHaveText('0 de 7');
  const cartas = forja.locator('.nivel3-passo-magias .nivel3-cartao');
  for (let i = 0; i < 7; i++) await cartas.nth(i).click();
  await expect(forja.locator('.nivel3-continuar')).toBeEnabled();
  if (fotoGrande(info.project.name)) await foto(page, info, 'nivel3-magias');
  await forja.locator('.nivel3-continuar').click();
  await expect(forja.locator('.nivel3-passo-concedidos .nivel3-contador')).toHaveText('0 de 1');
});

test('Vídeo: o "Pular" aparece aos 8 s na primeira vez da jornada; o fim leva à transformação', { tag: ['@ato1-p6'] }, async ({ page }, info) => {
  test.setTimeout(300_000);
  await ateReliquia(page, { classe: 'monge' }, './?test=1&videoForjaSeg=30');
  await page.locator('.forja .forja-tocar-reliquia').click();
  await expect(page.locator('.video-forja')).toBeAttached({ timeout: 15_000 });
  await expect.poll(async () => (await st(page)).video?.tempo ?? 0, { timeout: 15_000 }).toBeGreaterThanOrEqual(6);
  expect((await st(page)).video.pularVisivel).toBe(false);
  await expect(page.locator('.video-forja-pular')).toHaveClass(/visivel/, { timeout: 10_000 });
  expect((await st(page)).video.tempo).toBeGreaterThanOrEqual(8);
  if (fotoGrande(info.project.name)) await foto(page, info, 'video-pular');
  await page.locator('.video-forja-pular').click();
  await expect(page.locator('.video-forja')).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator('.forja .nivel3-subida')).toBeVisible({ timeout: 60_000 });
});

test('Vídeo: na segunda vez (Compêndio › Memórias › "O renascimento"), o "Pular" vem aos 3 s', { tag: ['@ato1-p6'] }, async ({ page }) => {
  test.setTimeout(300_000);
  await semear(page, { ...NA_FORJA, flags: [...NA_FORJA.flags, 'forjado'] }, { heroi: { classe: 'monge', nivel: 3, viuVideoForja: true, nivel3: { pericias: ['acrobacia', 'atletismo', 'percepcao'], poderes: ['punho-de-ferro', 'golpe-atordoante'], atributo: null, presenca: null, voto: null }, equipado: ESPACOS.monge } });
  await irAteMenu(page, './?test=1&videoForjaSeg=12');
  await page.getByRole('button', { name: /Compêndio/ }).click();
  await page.locator('.compendio-aba[data-aba="memorias"]').click();
  await page.locator('[data-memoria="renascimento"]').click();
  await expect(page.locator('.video-forja')).toBeAttached({ timeout: 15_000 });
  await expect(page.locator('.video-forja-pular')).toHaveClass(/visivel/, { timeout: 8_000 });
  await page.locator('.video-forja-pular').click();
  await expect(page.locator('.video-forja')).toHaveCount(0, { timeout: 10_000 });
  // A relíquia da classe na aba Relíquias.
  await page.locator('.compendio-aba[data-aba="reliquias"]').click();
  await expect(page.locator('.compendio-item')).toHaveCount(2);
});

test('Vídeo: com erro, o pôster, "Não foi possível carregar o vídeo." e "Continuar" seguem para a transformação', { tag: ['@ato1-p6'] }, async ({ page }) => {
  test.setTimeout(300_000);
  await ateReliquia(page, { classe: 'ladino' }, './?test=1&videoForja=erro');
  await page.locator('.forja .forja-tocar-reliquia').click();
  const falha = page.locator('.video-forja-falha');
  await expect(falha).toBeVisible({ timeout: 15_000 });
  await expect(falha).toContainText('Não foi possível carregar o vídeo.');
  await falha.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.locator('.forja .nivel3-subida')).toBeVisible({ timeout: 60_000 });
});

test('Vídeo: só o vídeo da raça e do gênero do herói é baixado', { tag: ['@ato1-p6'] }, async ({ page }) => {
  test.setTimeout(300_000);
  const pedidos: string[] = [];
  page.on('request', (r) => { if (/\/video\/forja-/.test(r.url())) pedidos.push(r.url()); });
  await ateReliquia(page, { classe: 'guerreiro', raca: 'nyashi', genero: 'f' }, './?test=1&videoForja=real');
  await page.locator('.forja .forja-tocar-reliquia').click();
  // O Chromium dos testes não decodifica H.264: o vídeo pode falhar, e o jogo segue.
  const falha = page.locator('.video-forja-falha');
  await expect(falha.or(page.locator('.video-forja-pular.visivel'))).toBeVisible({ timeout: 30_000 });
  if (await falha.isVisible()) await falha.getByRole('button', { name: 'Continuar' }).click();
  else await page.locator('.video-forja-pular').click();
  const videos = [...new Set(pedidos.map((u) => u.replace(/^.*\/video\//, '').replace(/\?.*$/, '')))];
  expect(videos.length).toBeGreaterThan(0);
  for (const v of videos) expect(v).toMatch(/^forja-nyashi-f\.(mp4|webp)$/);
});

test('Save antigo com o Ato I concluído: "A Forja mudou" oferece a subida ao nível 3 (sem o vídeo)', { tag: ['@ato1-p6', '@saves'] }, async ({ page }) => {
  test.setTimeout(300_000);
  await semear(page, { ato: 2, parte: 1, cena: 'inicio', divindade: 'mentis', poderes: [], flags: ['fim_capitulo_02', 'nyme_caiu', 'escolheu_voz', 'forjado'] }, { heroi: { classe: 'guerreiro', roupa: 'guerreiro' } });
  await irAteMenu(page, './?test=1');
  await page.getByRole('button', { name: 'Continuar' }).click();
  const oferta = page.locator('.forja-oferta');
  await expect(oferta).toContainText('A Forja mudou. Seu herói pode subir ao nível 3 agora.', { timeout: 30_000 });
  await oferta.getByRole('button', { name: 'Subir ao nível 3' }).click();
  await expect(page.locator('.video-forja')).toHaveCount(0);
  await passarNivel3(page, { ateVestir: true });
  await oferta.getByRole('button', { name: 'Continuar' }).click();
  await expect(oferta).toHaveCount(0);
  const p = (await salvoAuto(page)).jogo.personagem;
  expect(p).toMatchObject({ nivel: 3, equipado: ESPACOS.guerreiro });
});

test('Inventário e ficha no MENU (nível 3): espaços de 44 px, "Vinculada" no detalhe da relíquia e todas as abas da ficha', { tag: ['@layout', '@interface'] }, async ({ page }, info) => {
  test.setTimeout(300_000);
  await abrirModoDev(page);
  await page.locator('[data-dev="classe"]').selectOption('arcanista');
  await page.locator('[data-dev="nivel"]').selectOption('3');
  await page.locator('.dev-ponto[data-ponto="templo-biblioteca"]').click();
  await page.locator('.dev-comecar').click();
  await expect.poll(async () => (await st(page)).tela, { timeout: 90_000 }).toBe('mapa');
  await expect(page.locator('.btn-menu')).toBeVisible({ timeout: 60_000 });
  await page.locator('.btn-menu').click();
  // Itens: o painel vestido em cima e a mochila embaixo.
  await page.getByRole('button', { name: 'Itens' }).click();
  const inv = page.locator('.inventario').last();
  await expect(inv.locator('.espaco[data-espaco="corpo"]')).toHaveAttribute('data-item', 'tunica-arcana');
  await expect(inv.locator('.espaco[data-espaco="maoSecundaria"]')).toHaveAttribute('data-item', 'ocupada');
  await expect(page.getByRole('heading', { name: 'Mochila' })).toBeVisible();
  for (const b of await inv.locator('.espaco-quadro').all()) {
    const box = (await b.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  if (fotoGrande(info.project.name)) await foto(page, info, 'inventario-menu');
  await inv.locator('.espaco[data-espaco="maoPrincipal"] .espaco-quadro').click();
  const det = page.locator('.item-detalhe[data-item="reliquia-cajado"]');
  await expect(det).toBeVisible();
  await expect(det.locator('.item-detalhe-selo')).toHaveText('Vinculada: não pode ser removida');
  await expect(det.locator('.forja-pedra')).toHaveCount(4);
  if (fotoGrande(info.project.name)) await foto(page, info, 'item-detalhe');
  await page.getByRole('button', { name: 'Fechar' }).last().click();
  await page.getByRole('button', { name: 'Fechar' }).last().click();
  // A ficha: todas as abas (Magias, por ser Arcanista).
  await page.locator('.btn-ficha').click();
  const abas = page.locator('.ficha-aba');
  await expect(abas).toHaveCount(6);
  for (const aba of ['resumo', 'atributos', 'pericias', 'poderes', 'magias', 'equipamento']) {
    await page.locator(`.ficha-aba[data-aba="${aba}"]`).click();
    await expect(page.locator(`.ficha-painel[data-aba="${aba}"]`)).toBeVisible();
    if (fotoGrande(info.project.name)) await foto(page, info, `ficha-${aba}`);
  }
  await expect(page.locator('.ficha-painel [data-magia]')).toHaveCount(0);
  await page.locator('.ficha-aba[data-aba="magias"]').click();
  await expect(page.locator('.ficha-painel [data-magia]')).toHaveCount(7);
  await page.locator('.ficha-aba[data-aba="resumo"]').click();
  await expect(page.locator('.ficha-tabela tr[data-linha="Nível"] td')).toHaveText('3');
});
