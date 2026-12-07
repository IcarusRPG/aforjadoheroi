import { expect, type Page } from '@playwright/test';
import { irAteMenu } from './ajudantes';
import { fecharBencao, falaCompleta, proximo, semear, st, textoFala } from './fase6-ajuda';

/* Ajudantes dos testes da Fase 8B (o Ato II no palco do capítulo). */

export const GUERREIRO = {
  classe: 'guerreiro', nivel: 3, viuVideoForja: true,
  atributosFinais: { FOR: 3, DES: 1, CON: 2, INT: 0, SAB: 1, CAR: 0 },
  nivel3: { pericias: ['atletismo', 'iniciativa', 'intimidacao', 'vontade'], poderes: ['golpe-pesado', 'golpe-devastador'], atributo: null, presenca: null, voto: null },
  equipado: { corpo: 'couraca-vigilia', maoPrincipal: 'reliquia-montante', maoSecundaria: 'ocupada' },
};
const BASE = ['fim_capitulo_02', 'par_caiu', 'forjado', 'fim_ato_1'];
const MOM = ['invasao', 'templo', 'ruas', 'passagem', 'praca', 'arqueiros', 'bashmu', 'luz', 'interrogatorio', 'chuva', 'enterro', 'cancao'];

export function noAto2(page: Page, parte: number, cena: string, flags: string[] = [], heroi: Record<string, unknown> = GUERREIRO, extra: Record<string, unknown> = {}) {
  return semear(page, {
    ato: 2, parte, momento: MOM[parte - 1], cena, modo: 'falas', local: { tela: 'capitulo' }, divindade: 'mentis',
    flags: [...BASE, ...flags], pvAtual: 30, pmAtual: 9, ...extra,
  }, { heroi });
}
export async function entrar(page: Page, url = './?test=1') {
  await irAteMenu(page, url);
  await page.getByRole('button', { name: 'Continuar' }).click();
}
/** Bênção, rolagem ou ação de tela por cima: espera ou fecha (sem tocar, que pularia falas). */
export async function desimpedir(page: Page): Promise<boolean> {
  await fecharBencao(page);
  const rol = page.locator('.rolagem-seguir');
  if (await rol.count()) { await rol.click().catch(() => undefined); await page.waitForTimeout(300); return true; }
  if ((await st(page)).acao) { await page.waitForTimeout(250); return true; }
  return false;
}
export async function ateFala(page: Page, trecho: string, passos = 120) {
  for (let i = 0; i < passos; i++) {
    if (await desimpedir(page)) continue;
    await falaCompleta(page);
    if (await desimpedir(page)) continue;
    if ((await textoFala(page)).includes(trecho)) return;
    await proximo(page);
  }
  throw new Error(`fala não apareceu: ${trecho}`);
}
/** Nenhum sprite à vista: nenhum figurante visível (os que existem estão escondidos). */
export async function semSprites(page: Page) {
  await expect.poll(async () => (await st(page)).figurantesVisiveis, { timeout: 10_000 }).toEqual([]);
}
