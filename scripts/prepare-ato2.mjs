// Fase 8 · prepara as mídias do Ato II ("A Invasão de Fülmun") a partir da pasta FdG (copia, nunca move).
//
//   node scripts/prepare-ato2.mjs                 (usa C:\Users\...\Documents\FdG)
//   node scripts/prepare-ato2.mjs "D:\outra\FdG"
//
// Mesmo tratamento dos equivalentes que já existem:
// - Bustos (img/portraits): WebP q85, 768 px de largura, em img/retratos/npc-<id>.webp (como o Artho).
// - Cenas (img/cenas): WebP q82 em img/cenas/ (as do Ato I). "cena-invasao-bashm" vira "-bashmu".
// - Ruas em chamas (img/mapas navegaveis): painéis laterais na altura 887, emendados com crossfade de 24 px
//   (como o túnel, scripts/prepare-ato1.mjs), tira de conferência em tests/screenshots/ato2-tira-ruas.png.
// - Praça, praça na chuva e cemitério: fundos de cena (WebP q85, 1920 px) em img/cenas/.
// - Fundos de batalha: assets-fonte/batalha-fundos/*.png (o comprimir-imagens.mjs faz o WebP) e o WebP já aqui.
// - Folhas de batalha → assets-src/batalha/inimigos/<id>.png (o build-battle-sprites recorta).
// - Sprites de mapa (2 × 2) → assets-src/sprites/<id>.png (o build-sprites gera chibi-<id>.png).
//   A mãe de Aylin ainda não tem folha: fallback = a Vó Hulda com outro tom (avisado no relatório).
//   O "Artho-chibi-move.png" é o Artho deitado (imagem única): vira public/assets/sprites/artho-caido.png;
//   a caminhada do Artho (assets-src/sprites/artho.png) não é tocada.
// - Ícone da Centelha da Forja: icone-centelha-forja.png ou, sem ele, o emblema da Forja dourado em círculo.
// - Músicas: copiadas para public/assets/music/<id>.mp3.
import { copyFile, mkdir, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// `--so <seção>` roda só uma seção (bustos, cenas, ruas, batalha, sprites, icone, musicas, praca8b).
const ARGS = process.argv.slice(2);
const iSo = ARGS.indexOf('--so');
const SO = iSo >= 0 ? ARGS.splice(iSo, 2)[1] : null;
const SRC = ARGS[0] || process.env.FDG_DIR || 'C:\\Users\\AdamPauloCarrijoNeve\\Documents\\FdG';
const OUT = path.join(ROOT, 'public', 'assets');
const ALTURA = 887;
const XF = 24;
const faltando = [];
const kb = async (p) => `${Math.round((await stat(p)).size / 1024)} KB`;
const garantir = (p) => mkdir(p, { recursive: true });
const img = (...p) => path.join(SRC, 'img', ...p);
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');

async function webp(orig, dest, { largura, qualidade = 85 } = {}) {
  if (!existsSync(orig)) { faltando.push(rel(orig).replace(/^\.\.\/+/, '')); console.warn(`  FALTA: ${orig}`); return false; }
  await garantir(path.dirname(dest));
  let s = sharp(orig);
  if (largura) s = s.resize({ width: largura, withoutEnlargement: true });
  await s.webp({ quality: qualidade, alphaQuality: 90 }).toFile(dest);
  console.log(`  ${path.basename(orig)} → ${rel(dest)} (${await kb(dest)})`);
  return true;
}

/* ---------- bustos ---------- */
const BUSTOS = {
  'npc-bashmu': 'bashmu', 'npc-bashmu-raiva': 'bashmu-raiva', 'npc-bashmu-riso': 'bashmu-riso', 'npc-bashmu-dor': 'bashmu-dor',
  'npc-kusarikku': 'kusarikku', 'npc-kusarikku-raiva': 'kusarikku-raiva', 'npc-kusarikku-riso': 'kusarikku-riso', 'npc-kusarikku-medo': 'kusarikku-medo',
  'npc-lahmu': 'lahmu', 'npc-lahamu': 'lahamu',
  'Artho-portrait-ferido': 'artho-ferido',
  'Aylin-medo': 'aylin-medo', 'Aylin-espanto': 'aylin-espanto',
  'npc-mae-aylin': 'mae-aylin', 'npc-mae-aylin-luto': 'mae-aylin-luto',
};
async function bustos() {
  for (const [orig, id] of Object.entries(BUSTOS))
    await webp(img('portraits', `${orig}.png`), path.join(OUT, 'img', 'retratos', `npc-${id}.webp`), { largura: 768 });
}

/* ---------- cenas ---------- */
const CENAS = [
  ['cena-invasao-chegada'], ['cena-invasao-fogo'], ['cena-invasao-praca'], ['cena-invasao-bashm', 'cena-invasao-bashmu'],
  ['cena-invasao-artho'], ['cena-invasao-sombra'], ['cena-invasao-aylin'],
  ['cena-nyme-caida'], ['cena-lino-caido'], ['cena-bashmu-queda'], ['cena-cura-artho'], ['cena-juramento-chuva'],
  ['cena-enterro'], ['cena-cancao-1'], ['cena-cancao-2'], ['cena-cancao-3'],
];
async function cenas() {
  for (const [orig, dest = orig] of CENAS) await webp(img('cenas', `${orig}.png`), path.join(OUT, 'img', 'cenas', `${dest}.webp`), { qualidade: 82 });
  // Fundos das cenas da praça e do cemitério (painéis inteiros, 16:9 largo).
  for (const f of ['praca-fulmun', 'praca-fulmun-chuva', 'cemiterio-dia', 'cemiterio-noite'])
    await webp(img('mapas navegaveis', `${f}.png`), path.join(OUT, 'img', 'cenas', `${f}.webp`), { largura: 1920 });
}

/* ---------- ruas em chamas (painéis laterais) ---------- */
async function ruas() {
  const out = path.join(OUT, 'img', 'lateral');
  await garantir(out);
  const nomes = ['ruas-chamas-1', 'ruas-chamas-2', 'ruas-chamas-3'];
  const crus = [];
  for (const n of nomes) {
    const { data, info } = await sharp(img('mapas navegaveis', `${n}.png`)).resize({ height: ALTURA }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    crus.push({ data, w: info.width });
  }
  const pedacos = [];
  for (let i = 0; i < crus.length; i++) {
    const p = crus[i], prox = crus[i + 1];
    const ini = i === 0 ? 0 : XF;
    const larg = p.w - ini;
    const buf = Buffer.alloc(larg * ALTURA * 3);
    for (let y = 0; y < ALTURA; y++) for (let x = 0; x < larg; x++) {
      const xs = x + ini;
      const o = (y * p.w + xs) * 3, d = (y * larg + x) * 3;
      const k = prox ? xs - (p.w - XF) : -1;
      for (let c = 0; c < 3; c++) {
        if (k >= 0) { const t = (k + 0.5) / XF; buf[d + c] = Math.round(p.data[o + c] * (1 - t) + prox.data[(y * prox.w + k) * 3 + c] * t); }
        else buf[d + c] = p.data[o + c];
      }
    }
    const dest = path.join(out, `${nomes[i]}.webp`);
    await sharp(buf, { raw: { width: larg, height: ALTURA, channels: 3 } }).webp({ quality: 90 }).toFile(dest);
    pedacos.push({ buf, larg });
    console.log(`  painel ${nomes[i]} → ${rel(dest)} (${larg} × ${ALTURA}, ${await kb(dest)})`);
  }
  const esc = 0.25;
  let x = 0;
  const comps = [];
  for (const p of pedacos) {
    const im = await sharp(p.buf, { raw: { width: p.larg, height: ALTURA, channels: 3 } }).resize({ width: Math.round(p.larg * esc), height: Math.round(ALTURA * esc), fit: 'fill' }).png().toBuffer();
    comps.push({ input: im, left: Math.round(x * esc), top: 0 });
    x += p.larg;
  }
  const tira = path.join(ROOT, 'tests', 'screenshots', 'ato2-tira-ruas.png');
  await garantir(path.dirname(tira));
  await sharp({ create: { width: Math.round(x * esc) + 2, height: Math.round(ALTURA * esc), channels: 3, background: '#000' } }).composite(comps).png().toFile(tira);
  console.log(`  tira emendada: ${rel(tira)} (${x} px de nível; painéis com ${pedacos.map((p) => p.larg).join(', ')} px)`);
}

/* ---------- batalha ---------- */
async function batalha() {
  const fonte = path.join(ROOT, 'assets-fonte', 'batalha-fundos');
  await garantir(fonte);
  for (const f of ['fundo-ruas-chamas', 'fundo-praca-chamas']) {
    const orig = img('batalha', `${f}.png`);
    if (!existsSync(orig)) { faltando.push(`img/batalha/${f}.png`); continue; }
    const id = f.replace(/^fundo-/, '');
    await sharp(orig).png({ compressionLevel: 9 }).toFile(path.join(fonte, `${id}.png`));
    await garantir(path.join(OUT, 'img', 'batalha', 'fundos'));
    const dest = path.join(OUT, 'img', 'batalha', 'fundos', `${id}.webp`);
    await sharp(orig).resize({ width: 1920, withoutEnlargement: true }).webp({ quality: 85, effort: 6 }).toFile(dest);
    console.log(`  ${f}.png → ${rel(dest)} (${await kb(dest)})`);
  }
  const FOLHAS = { 'inimigo-sentinela-karuun-batalha': 'sentinela-karuun', 'inimigo-kusarikku-batalha': 'kusarikku', 'inimigo-lahmu-batalha': 'lahmu', 'inimigo-lahamu-batalha': 'lahamu', 'inimigo-bashmu-batalha': 'bashmu' };
  const dest = path.join(ROOT, 'assets-src', 'batalha', 'inimigos');
  await garantir(dest);
  for (const [orig, id] of Object.entries(FOLHAS)) {
    const o = img('batalha', `${orig}.png`);
    if (!existsSync(o)) { faltando.push(`img/batalha/${orig}.png`); continue; }
    await copyFile(o, path.join(dest, `${id}.png`));
    console.log(`  ${orig}.png → assets-src/batalha/inimigos/${id}.png`);
  }
}

/* ---------- sprites de mapa ---------- */
async function sprites() {
  const dest = path.join(ROOT, 'assets-src', 'sprites');
  for (const [orig, id] of [['Bashmu-move', 'bashmu'], ['Kusarikku-move', 'kusarikku'], ['SentinelaKaruun-move', 'sentinela-karuun']]) {
    const o = img('sprites', `${orig}.png`);
    if (!existsSync(o)) { faltando.push(`img/sprites/${orig}.png`); continue; }
    await copyFile(o, path.join(dest, `${id}.png`));
    console.log(`  ${orig}.png → assets-src/sprites/${id}.png`);
  }
  // A mãe de Aylin: a folha dela ou, sem ela, a da Vó Hulda com outro tom (cabelo e roupa mais escuros, mais quentes).
  const mae = img('sprites', 'MaeAylin-move.png');
  if (existsSync(mae)) await copyFile(mae, path.join(dest, 'mae-aylin.png'));
  else {
    faltando.push('img/sprites/MaeAylin-move.png (fallback: a Vó Hulda com outro tom)');
    await sharp(path.join(dest, 'vo-hulda.png')).modulate({ hue: 35, saturation: 1.25, brightness: 0.82 }).png().toFile(path.join(dest, 'mae-aylin.png'));
    console.log('  MaeAylin-move.png não existe: mae-aylin.png = Vó Hulda com outro tom');
  }
  // Artho caído: imagem única (não é grade 2 × 2). Recorta a transparência e reduz para a escala dos chibis.
  const caido = img('sprites', 'Artho-chibi-move.png');
  if (existsSync(caido)) {
    const meta = await sharp(caido).metadata();
    const destino = path.join(OUT, 'sprites', 'artho-caido.png');
    await sharp(caido).trim({ threshold: 2 }).resize({ width: 72, kernel: 'lanczos3' }).png({ compressionLevel: 9 }).toFile(destino);
    console.log(`  Artho-chibi-move.png (${meta.width}×${meta.height}, o Artho deitado) → ${rel(destino)} (${await kb(destino)})`);
  } else faltando.push('img/sprites/Artho-chibi-move.png (Artho caído)');
}

/* ---------- ícone da Centelha ---------- */
async function icone() {
  const out = path.join(OUT, 'img', 'itens');
  await garantir(out);
  const proprio = img('icones', 'icone-centelha-forja.png');
  let base;
  if (existsSync(proprio)) base = sharp(proprio).resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } });
  else {
    faltando.push('img/icones/icone-centelha-forja.png (fallback: o emblema da Forja dourado em círculo)');
    const circulo = Buffer.from('<svg width="256" height="256"><circle cx="128" cy="128" r="126" fill="#fff"/></svg>');
    const dourado = await sharp(img('ref', 'emblema-forja.png')).resize(256, 256, { fit: 'cover' }).grayscale().tint({ r: 232, g: 178, b: 60 }).modulate({ brightness: 1.15 }).ensureAlpha().png().toBuffer();
    base = sharp(dourado).composite([{ input: circulo, blend: 'dest-in' }]);
  }
  const png = await base.png().toBuffer();
  for (const [tam, suf] of [[256, ''], [96, '-96']]) {
    const dest = path.join(out, `centelha-forja${suf}.webp`);
    await sharp(png).resize(tam, tam).webp({ quality: 90, alphaQuality: 95 }).toFile(dest);
    console.log(`  centelha-forja → ${rel(dest)} (${await kb(dest)})`);
  }
}

/* ---------- músicas ---------- */
async function musicas() {
  const dir = path.join(SRC, (await readdir(SRC)).find((n) => n.normalize('NFC').toLowerCase() === 'músicas'));
  for (const f of ['invasao', 'batalha-karuun', 'chefe-bashmu', 'lamento', 'cancao-heroi-m', 'cancao-heroi-f']) {
    const o = path.join(dir, `${f}.mp3`);
    if (!existsSync(o)) { faltando.push(`músicas/${f}.mp3`); continue; }
    const dest = path.join(OUT, 'music', `${f}.mp3`);
    await copyFile(o, dest);
    console.log(`  ${f}.mp3 → ${rel(dest)} (${await kb(dest)})`);
  }
}

/* ---------- Fase 8B: as cenas ilustradas da praça e o busto da Éliz com medo ---------- */
// Mesmo tratamento das cenas do Ato II (WebP q82) e dos bustos (WebP q85, 768 px). A que faltar fica no
// fallback do jogo: aquele trecho continua com o painel da praça e os sprites.
const CENAS_PRACA = [
  'cena-praca-chegada', 'cena-praca-kusarikku', 'cena-praca-arqueiros', 'cena-praca-bashmu', 'cena-praca-alerta',
  'cena-praca-desarme', 'cena-praca-interrogatorio', 'cena-praca-prisioneiros', 'cena-praca-julgados',
  'cena-praca-libertados', 'cena-chuva-eliz',
];
async function praca8b() {
  for (const c of CENAS_PRACA) await webp(img('cenas', `${c}.png`), path.join(OUT, 'img', 'cenas', `${c}.webp`), { qualidade: 82 });
  await webp(img('portraits', 'npc-mae-aylin-medo.png'), path.join(OUT, 'img', 'retratos', 'npc-mae-aylin-medo.webp'), { largura: 768 });
}

const SECOES = {
  bustos: ['Bustos', bustos], cenas: ['Cenas e fundos', cenas], ruas: ['Ruas em chamas', ruas], batalha: ['Batalha', batalha],
  sprites: ['Sprites', sprites], icone: ['Ícone', icone], musicas: ['Músicas', musicas], praca8b: ['Praça ilustrada (Fase 8B)', praca8b],
};
for (const [id, [titulo, fn]] of Object.entries(SECOES)) {
  if (SO && SO !== id) continue;
  console.log(titulo);
  await fn();
}
console.log(faltando.length ? `\nFaltaram (com fallback):\n  ${faltando.join('\n  ')}` : '\nNada faltou.');
