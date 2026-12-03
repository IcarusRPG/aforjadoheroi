// Fase 6E: folha de conferência das folhas de caminhada por roupa, lado a lado na mesma escala (4×):
// uma linha por raça × gênero, com a roupa comum e as 5 classes, de frente e de lado.
//   node scripts/conferir-sprites-classe.mjs → tests/screenshots/sprites-classes.png
import sharp from 'sharp';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';

const Q = 48, E = 4, ROUPAS = ['', 'guerreiro', 'paladino', 'ladino', 'monge', 'arcanista'];
const RACAS = ['arake', 'ayoran', 'azakar', 'nyashi'];
const comps = [];
let linha = 0;
for (const r of RACAS) for (const g of ['m', 'f']) {
  for (const [i, c] of ROUPAS.entries()) for (const [k, quadroLinha] of [0, 2].entries()) {
    const arq = path.join('public', 'assets', 'sprites', `chibi-${r}-${g}${c ? `-${c}` : ''}.png`);
    const img = await sharp(arq).extract({ left: 0, top: quadroLinha * Q, width: Q, height: Q }).resize(Q * E, Q * E, { kernel: 'nearest' }).png().toBuffer();
    comps.push({ input: img, left: (i * 2 + k) * Q * E, top: linha * Q * E });
  }
  linha++;
}
// Uma porta de referência não existe aqui: a linha guia marca 46 px (a altura de todas as folhas).
await mkdir(path.join('tests', 'screenshots'), { recursive: true });
await sharp({ create: { width: 12 * Q * E, height: linha * Q * E, channels: 3, background: '#4a5c6e' } }).composite(comps).png().toFile(path.join('tests', 'screenshots', 'sprites-classes.png'));
console.log('tests/screenshots/sprites-classes.png');
