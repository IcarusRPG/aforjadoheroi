// Fase 6G · vídeos do renascimento (um por raça e gênero) para public/assets/video/forja-<raca>-<m|f>.mp4.
// H.264 High, yuv420p, até 1280×720, CRF 27 (sobe de 2 em 2 até caber em 8 MB), veryfast, faststart,
// AAC 128 kbps; pôster WebP de um quadro do primeiro segundo (forja-<raca>-<m|f>.webp).
// Lê de FDG_DIR/video (padrão: Documents/FdG); copia, nunca move. Pula o que já está atualizado
// (FORCAR_VIDEO=1 refaz). O Intro-Game.mp4 não é tocado.
//
// Uso: node scripts/prepare-videos-forja.mjs

import { existsSync, readdirSync, statSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FDG = process.env.FDG_DIR ?? path.join(os.homedir(), 'Documents', 'FdG');
const ORIGEM = path.join(FDG, 'video');
const DESTINO = path.join(ROOT, 'public', 'assets', 'video');
const LIMITE = 8 * 1024 * 1024;
const MB = (b) => `${(b / 1024 / 1024).toFixed(1)} MB`;
const semAcento = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

function duracao(arq) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', arq], { encoding: 'utf8' });
  return Number.parseFloat(r.stdout) || 0;
}

function codificar(orig, out, crf) {
  const r = spawnSync('ffmpeg', [
    '-y', '-v', 'error', '-i', orig,
    '-vf', "scale='min(1280,iw)':-2", '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-crf', String(crf), '-preset', 'veryfast',
    '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out,
  ], { stdio: ['ignore', 'ignore', 'inherit'] });
  if (r.status !== 0) throw new Error(`ffmpeg falhou em ${path.basename(orig)}`);
}

await mkdir(DESTINO, { recursive: true });
const arquivos = readdirSync(ORIGEM).filter((f) => /^a-forja-.+-(male|female)_epico\.mp4$/i.test(f));
if (arquivos.length !== 8) console.warn(`AVISO: esperava 8 vídeos do renascimento e achei ${arquivos.length}.`);
const linhas = [];
for (const f of arquivos.sort()) {
  const [, raca, g] = semAcento(f).match(/^a-forja-([a-z]+)-(male|female)_epico\.mp4$/i);
  const nome = `forja-${raca.toLowerCase()}-${g.toLowerCase() === 'male' ? 'm' : 'f'}`;
  const orig = path.join(ORIGEM, f);
  const out = path.join(DESTINO, `${nome}.mp4`);
  const poster = path.join(DESTINO, `${nome}.webp`);
  const antes = { dur: duracao(orig), tam: statSync(orig).size };
  let crf = 27;
  if (!process.env.FORCAR_VIDEO && existsSync(out) && existsSync(poster) && statSync(out).mtimeMs >= statSync(orig).mtimeMs) {
    console.log(`  ${nome}: já atualizado`);
  } else {
    for (;;) {
      codificar(orig, out, crf);
      if (statSync(out).size <= LIMITE || crf >= 40) break;
      crf += 2;
    }
    // Pôster: um quadro de 0,5 s (dentro do primeiro segundo), em WebP.
    const png = path.join(os.tmpdir(), `${nome}-poster.png`);
    spawnSync('ffmpeg', ['-y', '-v', 'error', '-ss', '0.5', '-i', out, '-frames:v', '1', png], { stdio: 'inherit' });
    await sharp(png).webp({ quality: 80 }).toFile(poster);
    await rm(png, { force: true });
  }
  const depois = { dur: duracao(out), tam: statSync(out).size };
  if (depois.tam > LIMITE) console.warn(`  AVISO: ${nome} passou de 8 MB (${MB(depois.tam)})`);
  linhas.push(`| ${f} | ${nome}.mp4 | ${antes.dur.toFixed(1)} s | ${MB(antes.tam)} | ${depois.dur.toFixed(1)} s | ${MB(depois.tam)} | ${crf} |`);
  console.log(`  ${nome}: ${MB(antes.tam)} → ${MB(depois.tam)} (${depois.dur.toFixed(1)} s, CRF ${crf})`);
}
console.log('\n| Origem | Destino | Duração antes | Tamanho antes | Duração depois | Tamanho depois | CRF |');
console.log('| --- | --- | --- | --- | --- | --- | --- |');
for (const l of linhas) console.log(l);
