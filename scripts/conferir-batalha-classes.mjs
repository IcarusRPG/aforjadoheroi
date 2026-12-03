// Fase 6F · folha de conferência das folhas de batalha de classe.
// Grade 8 linhas (raça e gênero) × 5 colunas (classe), com as poses "parado" e "ataque" de cada folha
// processada e o nome embaixo. Com --todas, as 6 poses (para conferir a ordem e o lado de cada uma).
//
// Uso: node scripts/conferir-batalha-classes.mjs [--todas]
// Saída: tests/screenshots/batalha-classes.png (ou batalha-classes-todas.png)

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'public', 'assets', 'img', 'batalha', 'herois');
const todas = process.argv.includes('--todas');
const RACAS = ['arake', 'ayoran', 'azakar', 'nyashi'];
const GENEROS = ['m', 'f'];
const CLASSES = ['guerreiro', 'paladino', 'ladino', 'monge', 'arcanista'];
const POSES = todas ? ['parado', 'ataque', 'atingido', 'ferido', 'caido', 'vitoria'] : ['parado', 'ataque'];
const E = 3; // ampliação
const QW = 100, QH = 92; // quadro máximo esperado (px da folha)
const ROTULO = 22;
const CW = POSES.length * QW * E + 16, CH = QH * E + ROTULO + 10;

const composicao = [];
let linha = 0;
for (const r of RACAS) for (const g of GENEROS) {
  for (const [col, c] of CLASSES.entries()) {
    const nome = `${r}-${g}-${c}`;
    const meta = JSON.parse(await readFile(path.join(DIR, `${nome}.json`), 'utf8'));
    const { largura, altura } = meta.quadro;
    const x0 = col * CW + 8, y0 = linha * CH + 6;
    for (const [i, pose] of POSES.entries()) {
      const k = meta.poses[pose];
      const quadro = await sharp(path.join(DIR, `${nome}.png`))
        .extract({ left: k * largura, top: 0, width: largura, height: altura })
        .resize(largura * E, altura * E, { kernel: 'nearest' }).png().toBuffer();
      // Apoia na base comum do quadro máximo.
      composicao.push({ input: quadro, left: x0 + i * QW * E + Math.floor((QW - largura) * E / 2), top: y0 + (QH - altura) * E });
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CW}" height="${ROTULO}"><text x="${CW / 2}" y="16" text-anchor="middle" font-size="16" font-family="sans-serif" fill="#ffd25a">${nome}</text></svg>`;
    composicao.push({ input: Buffer.from(svg), left: col * CW, top: y0 + QH * E + 2 });
  }
  linha++;
}
const saida = path.join(ROOT, 'tests', 'screenshots', todas ? 'batalha-classes-todas.png' : 'batalha-classes.png');
await sharp({ create: { width: CW * CLASSES.length, height: CH * linha, channels: 4, background: '#2a3140' } })
  .composite(composicao).png().toFile(saida);
console.log(`Conferência: ${path.relative(ROOT, saida)}`);
