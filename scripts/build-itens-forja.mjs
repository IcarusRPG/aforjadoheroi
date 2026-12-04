// Fase 6G · ícones das peças abençoadas e das relíquias (13).
// Origem: FdG/img/icones/icone-*.png (copiados para assets-src/itens/, nunca movidos), quadrados com fundo branco.
// Fundo: o branco ligado às bordas some (flood fill com tolerância) e a borda ganha 1 px suave.
// Saída: public/assets/img/itens/<nome>.webp (256×256, detalhe) e <nome>-96.webp (96×96, espaço do inventário).
// Conferência: tests/screenshots/itens-forja.png (os 13 sobre fundo escuro e sobre fundo claro).
//
// Uso: npm run sprites (roda junto) ou node scripts/build-itens-forja.mjs

import { copyFile, mkdir, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FDG = process.env.FDG_DIR ?? path.join(os.homedir(), 'Documents', 'FdG');
const ORIGEM = path.join(FDG, 'img', 'icones');
const FONTE = path.join(ROOT, 'assets-src', 'itens');
const SAIDA = path.join(ROOT, 'public', 'assets', 'img', 'itens');
export const ICONES = [
  'icone-couraca-vigilia', 'icone-placas-aurora', 'icone-gibao-passo-leve', 'icone-tunica-montanhas', 'icone-tunica-arcana',
  'icone-reliquia-montante', 'icone-reliquia-espada', 'icone-reliquia-escudo', 'icone-reliquia-adaga-1', 'icone-reliquia-adaga-2',
  'icone-reliquia-pulseira-1', 'icone-reliquia-pulseira-2', 'icone-reliquia-cajado',
];
const TOLERANCIA = 40; // distância máxima do branco (soma dos 3 canais abaixo de 255)

/** Copia da pasta do FdG os que mudaram (o mais recente vence quando há nomes repetidos). */
async function importar() {
  await mkdir(FONTE, { recursive: true });
  if (!existsSync(ORIGEM)) return;
  const todos = await readdir(ORIGEM);
  for (const nome of ICONES) {
    const candidatos = todos.filter((f) => f.toLowerCase().startsWith(`${nome}.`) && /\.(png|jpe?g|webp)(\.png)?$/i.test(f));
    if (!candidatos.length) continue;
    if (candidatos.length > 1) console.warn(`  AVISO: ${nome} tem ${candidatos.length} arquivos (${candidatos.join(', ')}); uso o mais recente.`);
    const datas = await Promise.all(candidatos.map(async (f) => ({ f, t: (await stat(path.join(ORIGEM, f))).mtimeMs })));
    const { f, t } = datas.sort((a, b) => b.t - a.t)[0];
    const destino = path.join(FONTE, `${nome}.png`);
    if (existsSync(destino) && (await stat(destino)).mtimeMs >= t) continue;
    if (/\.png$/i.test(f) && !/\.png\.png$/i.test(f)) await copyFile(path.join(ORIGEM, f), destino);
    else await sharp(path.join(ORIGEM, f)).png().toFile(destino);
    console.log(`  importado ${f}`);
  }
}

/** Fundo branco ligado às bordas → transparente; a borda do desenho fica com 1 px de alpha suave. */
function limpar({ w, h, d }) {
  const dist = (i) => 765 - d[i] - d[i + 1] - d[i + 2];
  const fundo = new Uint8Array(w * h);
  const pilha = [];
  const tentar = (x, y) => {
    const k = y * w + x;
    if (fundo[k] || (d[k * 4 + 3] > 0 && dist(k * 4) > TOLERANCIA)) return;
    fundo[k] = 1;
    pilha.push(k);
  };
  for (let x = 0; x < w; x++) { tentar(x, 0); tentar(x, h - 1); }
  for (let y = 0; y < h; y++) { tentar(0, y); tentar(w - 1, y); }
  while (pilha.length) {
    const k = pilha.pop();
    const x = k % w, y = (k - x) / w;
    if (x > 0) tentar(x - 1, y);
    if (x < w - 1) tentar(x + 1, y);
    if (y > 0) tentar(x, y - 1);
    if (y < h - 1) tentar(x, y + 1);
  }
  for (let k = 0; k < w * h; k++) if (fundo[k]) d[k * 4 + 3] = 0;
  // Borda suave: o pixel do desenho que encosta no fundo fica com metade do alpha, se for claro.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x;
    if (fundo[k]) continue;
    const vizinho = (x > 0 && fundo[k - 1]) || (x < w - 1 && fundo[k + 1]) || (y > 0 && fundo[k - w]) || (y < h - 1 && fundo[k + w]);
    if (vizinho) d[k * 4 + 3] = Math.round(d[k * 4 + 3] * Math.min(1, 0.35 + dist(k * 4) / 255));
  }
}

async function processar(nome) {
  const { data, info } = await sharp(path.join(FONTE, `${nome}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const img = { w: info.width, h: info.height, d: new Uint8ClampedArray(data) };
  limpar(img);
  const limpo = await sharp(Buffer.from(img.d.buffer), { raw: { width: img.w, height: img.h, channels: 4 } })
    .trim({ threshold: 1 }).png().toBuffer();
  // Quadrado com 6% de margem, centralizado.
  const meta = await sharp(limpo).metadata();
  const lado = Math.round(Math.max(meta.width, meta.height) / 0.88);
  const quadrado = await sharp({ create: { width: lado, height: lado, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: limpo, gravity: 'center' }]).png().toBuffer();
  for (const [tam, suf] of [[256, ''], [96, '-96']]) {
    await sharp(quadrado).resize(tam, tam, { kernel: 'lanczos3' }).webp({ quality: 90, alphaQuality: 100 })
      .toFile(path.join(SAIDA, `${nome.replace(/^icone-/, '')}${suf}.webp`));
  }
}

async function conferencia() {
  const T = 128, M = 12, N = ICONES.length;
  const larg = N * (T + M) + M, alt = 2 * (T + M) + M;
  const comp = [];
  for (const [i, nome] of ICONES.entries()) {
    const buf = await sharp(path.join(SAIDA, `${nome.replace(/^icone-/, '')}.webp`)).resize(T, T).png().toBuffer();
    comp.push({ input: buf, left: M + i * (T + M), top: M }, { input: buf, left: M + i * (T + M), top: 2 * M + T });
  }
  const fundo = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${larg}" height="${alt}"><rect width="100%" height="${T + M * 1.5}" fill="#1b1712"/><rect y="${T + M * 1.5}" width="100%" height="${alt}" fill="#f3ead8"/></svg>`);
  await mkdir(path.join(ROOT, 'tests', 'screenshots'), { recursive: true });
  await sharp(fundo).composite(comp).png().toFile(path.join(ROOT, 'tests', 'screenshots', 'itens-forja.png'));
}

await importar();
await mkdir(SAIDA, { recursive: true });
const faltando = ICONES.filter((n) => !existsSync(path.join(FONTE, `${n}.png`)));
if (faltando.length) throw new Error(`faltam ícones em assets-src/itens: ${faltando.join(', ')}`);
for (const nome of ICONES) await processar(nome);
await conferencia();
console.log(`  ${ICONES.length} ícones de itens → public/assets/img/itens/ (256 e 96 px)`);
