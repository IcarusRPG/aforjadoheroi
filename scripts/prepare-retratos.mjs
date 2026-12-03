// Bustos do herói com expressões (Fase 6) e a folha de conferência da orientação dos bustos.
//
//   node scripts/prepare-retratos.mjs                  (usa C:\Users\...\Documents\FdG)
//   node scripts/prepare-retratos.mjs --so-folha       (só a folha de conferência)
//
// - Os bustos do herói (Fase 6E: 8 combinações × 6 roupas × 5 estados) vêm de scripts/prepare-herois.mjs,
//   em public/assets/img/retratos/herois/. Este script, sem --so-folha, roda aquele primeiro.
// - Gera tests/screenshots/retratos-orientacao.png: todos os bustos (NPCs, heróis em todas as
//   expressões e as divindades) com a orientação gravada em src/data/retratos.json, para conferir.
import sharp from 'sharp';
import { mkdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const SRC = process.argv[2] || process.env.FDG_DIR || 'C:\\Users\\AdamPauloCarrijoNeve\\Documents\\FdG';

/** Folha de conferência: cada busto como aparece no jogo (já espelhado), com a seta para onde ele olha. */
async function folha() {
  const dados = JSON.parse(await readFile(path.join('src', 'data', 'retratos.json'), 'utf8'));
  const itens = Object.entries(dados.bustos);
  const L = 180, A = 230, COLS = 15;
  const linhas = Math.ceil(itens.length / COLS);
  const comps = [];
  for (const [i, [id, info]] of itens.entries()) {
    const arq = path.join('public', 'assets', info.arquivo);
    if (!existsSync(arq)) continue;
    // Como aparece no jogo: o NPC (à esquerda) olha para a direita e o herói (à direita) para a esquerda;
    // o busto virado para o lado errado é espelhado. A seta mostra a direção DEPOIS do espelhamento.
    const lado = id.startsWith('heroi-') ? dados.lados.heroi : id.startsWith('npc-') ? dados.lados.npc : null;
    const espelha = !!lado && info.olhaPara !== 'frente' && info.olhaPara !== lado;
    const final = espelha ? lado : info.olhaPara;
    let base = sharp(arq).resize(L - 10, A - 50, { fit: 'contain', background: { r: 30, g: 26, b: 22, alpha: 1 } }).flatten({ background: '#1e1a16' });
    if (espelha) base = base.flop();
    const img = await base.png().toBuffer();
    const x = (i % COLS) * L, y = Math.floor(i / COLS) * A;
    const seta = final === 'esquerda' ? '← esquerda' : final === 'direita' ? '→ direita' : '• de frente';
    const svg = Buffer.from(`<svg width="${L}" height="44" xmlns="http://www.w3.org/2000/svg"><rect width="${L}" height="44" fill="#120f0c"/><text x="6" y="17" font-family="sans-serif" font-size="13" fill="#f2d48a">${id}</text><text x="6" y="36" font-family="sans-serif" font-size="14" font-weight="bold" fill="${final === 'esquerda' ? '#7fd1ff' : final === 'direita' ? '#ffb27f' : '#cfcfcf'}">${seta}${espelha ? ' (espelhado)' : ''}</text></svg>`);
    comps.push({ input: img, left: x + 5, top: y + 4 }, { input: svg, left: x, top: y + A - 46 });
  }
  await mkdir(path.join('tests', 'screenshots'), { recursive: true });
  const dest = path.join('tests', 'screenshots', 'retratos-orientacao.png');
  await sharp({ create: { width: COLS * L, height: linhas * A, channels: 3, background: '#2a241e' } }).composite(comps).png().toFile(dest);
  console.log(`\nFolha de conferência: ${dest} (${itens.length} bustos)`);
}

if (!process.argv.includes('--so-folha')) {
  const { execFileSync } = await import('node:child_process');
  execFileSync(process.execPath, [path.join('scripts', 'prepare-herois.mjs'), SRC], { stdio: 'inherit' });
}
if (process.argv.includes('--folha') || existsSync(path.join('src', 'data', 'retratos.json'))) await folha();
