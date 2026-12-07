// Fase 8A: folha de conferência das DIREÇÕES de todas as folhas de herói (comum e de classe, todas as
// raças e gêneros) e do par (Nyme / Lino): cada folha recortada nas 4 linhas (quadro parado), com o
// nome da direção que o JOGO usa embaixo (linhas: baixo, esquerda, direita, cima).
//   node scripts/conferir-direcoes.mjs → tests/screenshots/direcoes-herois.png
import sharp from 'sharp';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';

const Q = 48, E = 2, CEL = Q * E, ROT = 14, TIT = 14;
const DIRECOES = ['baixo', 'esquerda', 'direita', 'cima'];
const ROUPAS = ['', 'guerreiro', 'paladino', 'ladino', 'monge', 'arcanista'];
const RACAS = ['arake', 'ayoran', 'azakar', 'nyashi'];
const folhas = [];
for (const r of RACAS) for (const g of ['m', 'f']) for (const c of ROUPAS) folhas.push(`${r}-${g}${c ? `-${c}` : ''}`);
folhas.push('nyme', 'lino');

const COLS = 6; // folhas por linha da imagem
const larguraBloco = 4 * CEL + 8;
const alturaBloco = TIT + CEL + ROT + 6;
const linhas = Math.ceil(folhas.length / COLS);
const W = COLS * larguraBloco, H = linhas * alturaBloco;
const comps = [];
let svg = '';
for (const [i, nome] of folhas.entries()) {
  const bx = (i % COLS) * larguraBloco, by = Math.floor(i / COLS) * alturaBloco;
  svg += `<text x="${bx + 4}" y="${by + 11}" font-size="11" font-family="sans-serif" fill="#fff" font-weight="bold">chibi-${nome}</text>`;
  for (const [k, dir] of DIRECOES.entries()) {
    const arq = path.join('public', 'assets', 'sprites', `chibi-${nome}.png`);
    const img = await sharp(arq).extract({ left: 0, top: k * Q, width: Q, height: Q }).resize(CEL, CEL, { kernel: 'nearest' }).png().toBuffer();
    comps.push({ input: img, left: bx + k * CEL, top: by + TIT });
    svg += `<text x="${bx + k * CEL + CEL / 2}" y="${by + TIT + CEL + 11}" font-size="11" text-anchor="middle" font-family="sans-serif" fill="#ffe9a8">${dir}</text>`;
  }
}
comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${svg}</svg>`), left: 0, top: 0 });
await mkdir(path.join('tests', 'screenshots'), { recursive: true });
await sharp({ create: { width: W, height: H, channels: 3, background: '#3c4c5c' } }).composite(comps).png().toFile(path.join('tests', 'screenshots', 'direcoes-herois.png'));
console.log(`tests/screenshots/direcoes-herois.png (${folhas.length} folhas)`);

// Conferência automática: a linha "direita" tem de parecer o ESPELHO da "esquerda" (e não ela mesma).
// Na Fase 6E, 15 tiras de classe vieram com a direita olhando para a esquerda (o herói andava de costas).
const linha = async (n, k, espelho) => {
  let s = sharp(path.join('public', 'assets', 'sprites', `chibi-${n}.png`)).extract({ left: 0, top: k * Q, width: Q, height: Q });
  if (espelho) s = s.flop();
  return s.raw().toBuffer();
};
const dif = (a, b) => {
  let d = 0;
  for (let i = 0; i < a.length; i += 4) {
    const va = a[i + 3] > 0, vb = b[i + 3] > 0;
    if (va !== vb) d += 255;
    else if (va) d += (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3;
  }
  return d;
};
const erradas = [];
for (const n of folhas) {
  const [esq, dir, esqEspelho] = await Promise.all([linha(n, 1), linha(n, 2), linha(n, 1, true)]);
  if (dif(esq, dir) < dif(esqEspelho, dir)) erradas.push(n);
}
if (erradas.length) {
  console.error(`A linha "direita" olha para a esquerda em: ${erradas.join(', ')}`);
  process.exitCode = 1;
} else console.log('Direções conferidas: em todas as folhas a "direita" é o espelho da "esquerda".');
