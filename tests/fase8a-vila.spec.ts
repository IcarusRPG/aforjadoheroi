import { expect, test } from '@playwright/test';
import { irAteMenu } from './ajudantes';
import { semear, st } from './fase6-ajuda';

/**
 * Fase 8A · 2: o herói começa visível, na frente da escada da casa (no caminho de terra), virado para baixo;
 * na primeira vez com o controle na vila, a dica do ! aparece (uma vez por jornada, flag dica_missoes),
 * com um ! pequeno pulsando sobre o morador com missão mais próximo. Nos testes, só com &dicamissoes.
 */

const VILA = { ato: 0, parte: 'fullmun', cena: 'c01-soleira', modo: 'escolhas', flags: [], local: { tela: 'mapa', mapa: 'fullmun' } };

async function naVila(page: import('@playwright/test').Page) {
  await irAteMenu(page, './?test=1&dicamissoes=1');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(async () => (await st(page)).tela, { timeout: 60_000 }).toBe('mapa');
  await expect.poll(async () => (await st(page)).pronto, { timeout: 30_000 }).toBe(true);
}

test('vila: o herói começa visível na frente da escada e a dica do ! aparece uma vez só', { tag: ['@layout'] }, async ({ page }, info) => {
  test.setTimeout(150_000);
  await semear(page, VILA);
  await naVila(page);
  const s = await st(page);
  expect(Math.abs(s.heroi.x - 482)).toBeLessThan(6);
  expect(Math.abs(s.heroi.y - 1255)).toBeLessThan(6);
  expect(s.heroi.direcao).toBe('baixo');

  const dica = page.locator('.dica-tutorial[data-dica="missoes-opcionais"]');
  await expect(dica).toBeVisible({ timeout: 20_000 });
  await expect(dica).toContainText('Moradores com ! sobre a cabeça têm um pedido para você.');
  await expect(dica).toContainText('São missões opcionais');
  // O ! pequeno pulsa sobre o morador com missão mais próximo.
  await expect.poll(async () => (await st(page)).pulsoMissao, { timeout: 5_000 }).not.toBeNull();
  expect(['vo-hulda', 'osric', 'kobanu', 'tobias']).toContain((await st(page)).pulsoMissao);
  expect((await st(page)).flags).toContain('dica_missoes');
  await page.waitForTimeout(600);
  await page.screenshot({ path: `tests/screenshots/${info.project.name}-fase8a-vila.png` });

  await dica.getByRole('button', { name: /Entendi/i }).click();
  await expect(dica).toHaveCount(0);
  await expect.poll(async () => (await st(page)).pulsoMissao).toBeNull();

  // Voltando à vila (recarga do save), a dica não aparece de novo.
  await page.reload();
  await naVila(page);
  await page.waitForTimeout(2500);
  await expect(page.locator('.dica-tutorial[data-dica="missoes-opcionais"]')).toHaveCount(0);
});
