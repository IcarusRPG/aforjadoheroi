// Fase 6E: bustos (com expressões) e folhas de caminhada do herói em todas as raças × gêneros × roupas.
//
//   node scripts/prepare-herois.mjs                (usa C:\Users\...\Documents\FdG)
//
// - Bustos: FdG\img\herois\portraits\<Raça>-<male|female>-<roupa>-busto[-<expressão>].png →
//   public/assets/img/retratos/herois/<raca>-<m|f>-<classe>[-<expressão>].webp (WebP 90). A roupa vem com
//   o nome do gênero (paladina, monja…); o arquivo do jogo usa o id interno da classe (paladino, monge…).
//   A roupa de antes da Forja ("comun" nos originais) vira "comum".
// - Folhas de caminhada: FdG\img\sprites\<Raça>-<male|female>-<roupa>-move.png → assets-src/sprites/
//   <raca>-<m|f>[-<classe>].png (a comum fica sem sufixo, como já era), e o `npm run sprites` faz o resto.
//   Os NPCs (<Nome>-move.png) só são copiados se mudaram.
// - Gera relatorios/assets-herois.md: a tabela 8 × 6 × 5, os nomes fora do padrão e o formato de cada
//   folha (grade 2 × 2 de vistas ou tira 1 × 4).
// Copia, nunca move.
import sharp from 'sharp';
import { mkdir, readdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const SRC = process.argv[2] || process.env.FDG_DIR || 'C:\\Users\\AdamPauloCarrijoNeve\\Documents\\FdG';
const OUT_BUSTOS = path.join('public', 'assets', 'img', 'retratos', 'herois');
const OUT_SPRITES = path.join('assets-src', 'sprites');
const RACAS = { 'araké': 'arake', ayoran: 'ayoran', azakar: 'azakar', nyashi: 'nyashi' };
const NOME_RACA = { arake: 'Araké', ayoran: 'Ayoran', azakar: 'Azakar', nyashi: 'Nyashi' };
const GENEROS = { male: 'm', female: 'f' };
/** Roupa no nome do arquivo (pelo gênero) → id interno. */
const ROUPAS = {
  m: { comun: 'comum', guerreiro: 'guerreiro', paladino: 'paladino', ladino: 'ladino', monge: 'monge', arcanista: 'arcanista' },
  f: { comun: 'comum', guerreira: 'guerreiro', paladina: 'paladino', ladina: 'ladino', monja: 'monge', arcanista: 'arcanista' },
};
const ROUPAS_JOGO = ['comum', 'guerreiro', 'paladino', 'ladino', 'monge', 'arcanista'];
const EXPRESSOES = ['normal', 'choque', 'determinado', 'dor', 'raiva'];
const NPCS = { artho: 'artho', aylin: 'aylin', dagna: 'dagna', gerulf: 'gerulf', kobanu: 'kobanu', lino: 'lino', nyme: 'nyme', osric: 'osric', selene: 'selene', tobias: 'tobias', vohulda: 'vo-hulda' };
const chave = (s) => s.normalize('NFC').toLowerCase();

const foraDoPadrao = [];

/** Lê "<Raça>-<male|female>-<roupa>…" → { raca, g, roupa } (ou null, anotando o motivo). */
function partes(nome, resto) {
  const m = chave(nome).match(new RegExp(`^([a-zé]+)-(male|female)-([a-z]+)${resto}$`));
  if (!m) return null;
  const raca = RACAS[m[1]];
  const g = GENEROS[m[2]];
  const roupa = raca && ROUPAS[g][m[3]];
  if (!raca || !roupa) return { erro: !raca ? 'raça desconhecida' : `roupa "${m[3]}" não é do gênero ${m[2]}` };
  return { raca, g, roupa, m };
}

async function bustos() {
  const dir = path.join(SRC, 'img', 'herois', 'portraits');
  await mkdir(OUT_BUSTOS, { recursive: true });
  const achados = new Set();
  const arquivos = (await readdir(dir)).filter((n) => /\.png$/i.test(n)).sort();
  await Promise.all(arquivos.map(async (f) => {
    const nome = path.parse(f).name;
    const r = partes(nome, '-busto(?:-(choque|determinado|dor|raiva))?');
    if (!r || r.erro) { foraDoPadrao.push(`bustos/${f}${r?.erro ? ` (${r.erro})` : ''}`); return; }
    const expr = r.m[4] ?? 'normal';
    const destino = `${r.raca}-${r.g}-${r.roupa}${expr === 'normal' ? '' : `-${expr}`}`;
    await sharp(path.join(dir, f)).resize({ width: 768, withoutEnlargement: true }).webp({ quality: 90, alphaQuality: 90 }).toFile(path.join(OUT_BUSTOS, `${destino}.webp`));
    achados.add(`${r.raca}-${r.g}-${r.roupa}-${expr}`);
  }));
  console.log(`Bustos: ${achados.size} de 240.`);
  return achados;
}

/** Formato da folha: grade 2 × 2 (quadrada) ou tira 1 × 4 (larga). */
const formato = (w, h) => (Math.abs(w - h) < 0.05 * w ? 'grade 2 × 2' : w > h * 1.6 ? 'tira 1 × 4' : `desconhecido (${w}×${h})`);

async function sprites() {
  const dir = path.join(SRC, 'img', 'sprites');
  await mkdir(OUT_SPRITES, { recursive: true });
  const folhas = [];
  const npcsAtualizados = [];
  for (const f of (await readdir(dir)).filter((n) => /-move\.png$/i.test(n)).sort()) {
    const nome = path.parse(f).name.replace(/-move$/i, '');
    const meta = await sharp(path.join(dir, f)).metadata();
    const npc = NPCS[chave(nome)];
    if (npc) {
      const destino = path.join(OUT_SPRITES, `${npc}.png`);
      const igual = existsSync(destino) && Buffer.compare(await readFile(destino), await readFile(path.join(dir, f))) === 0;
      if (!igual) { await copyFile(path.join(dir, f), destino); npcsAtualizados.push(nome); }
      continue;
    }
    const r = partes(nome, '');
    if (!r || r.erro) { foraDoPadrao.push(`sprites/${f}${r?.erro ? ` (${r.erro})` : ''}`); continue; }
    const destino = `${r.raca}-${r.g}${r.roupa === 'comum' ? '' : `-${r.roupa}`}`;
    await copyFile(path.join(dir, f), path.join(OUT_SPRITES, `${destino}.png`));
    folhas.push({ original: f, destino: `${destino}.png`, raca: r.raca, g: r.g, roupa: r.roupa, tamanho: `${meta.width}×${meta.height}`, formato: formato(meta.width, meta.height) });
  }
  console.log(`Folhas de herói: ${folhas.length} de 48. NPCs atualizados: ${npcsAtualizados.length ? npcsAtualizados.join(', ') : 'nenhum'}.`);
  return { folhas, npcsAtualizados };
}

const achados = await bustos();
const { folhas, npcsAtualizados } = await sprites();

/* ---------- relatório ---------- */
const L = [];
L.push('# Assets do herói (Fase 6E)', '', 'Gerado por `node scripts/prepare-herois.mjs`. Originais em `Documents\\FdG\\img` (copiados, nunca movidos).', '');
L.push('## Bustos', '', 'Cada célula: normal · choque · determinado · dor · raiva. ✓ = os 5 estados existem.', '');
L.push(`| Herói | ${ROUPAS_JOGO.join(' | ')} |`, `| --- | ${ROUPAS_JOGO.map(() => '---').join(' | ')} |`);
let faltam = 0;
for (const r of Object.keys(NOME_RACA)) for (const g of ['m', 'f']) {
  const celulas = ROUPAS_JOGO.map((c) => {
    const sem = EXPRESSOES.filter((e) => !achados.has(`${r}-${g}-${c}-${e}`));
    faltam += sem.length;
    return sem.length ? `**faltando:** ${sem.join(', ')}` : '✓ ✓ ✓ ✓ ✓';
  });
  L.push(`| ${NOME_RACA[r]} ${g === 'm' ? 'masculino' : 'feminino'} | ${celulas.join(' | ')} |`);
}
L.push('', faltam ? `**Faltam ${faltam} bustos.** No jogo, sem o arquivo, vale o busto normal da mesma roupa e, depois, o comum.` : 'Nada falta: 8 combinações × 6 roupas × 5 estados = 240 bustos.', '');
L.push('## Folhas de caminhada (`-move`)', '');
L.push(`| Herói | ${ROUPAS_JOGO.join(' | ')} |`, `| --- | ${ROUPAS_JOGO.map(() => '---').join(' | ')} |`);
for (const r of Object.keys(NOME_RACA)) for (const g of ['m', 'f']) {
  L.push(`| ${NOME_RACA[r]} ${g === 'm' ? 'masculino' : 'feminino'} | ${ROUPAS_JOGO.map((c) => {
    const f = folhas.find((x) => x.raca === r && x.g === g && x.roupa === c);
    return f ? `✓ ${f.formato}` : '**faltando**';
  }).join(' | ')} |`);
}
L.push('', 'Formatos: **grade 2 × 2** (1254×1254: de frente, esquerda / direita, de costas) e **tira 1 × 4** (2172×724 ou 1774×887: de frente, esquerda, direita, de costas). Nenhuma veio pronta em 4 × 4 quadros de 48 px; todas passam pelo `npm run sprites`, que gera a caminhada e a folha lateral.', '');
L.push('| Original | No projeto | Tamanho | Formato |', '| --- | --- | --- | --- |');
for (const f of folhas) L.push(`| ${f.original} | assets-src/sprites/${f.destino} | ${f.tamanho} | ${f.formato} |`);
L.push('', '## NPCs', '', npcsAtualizados.length ? `Atualizados: ${npcsAtualizados.join(', ')}.` : 'Os 10 NPCs (Artho, Aylin, Dagna, Gerulf, Kobanu, Nyme, Osric, Selene, Tobias, Vó Hulda) são iguais aos que já estavam no jogo, byte a byte: nenhum foi atualizado.', '');
L.push('## Nomes fora do padrão', '', foraDoPadrao.length ? foraDoPadrao.map((x) => `- ${x}`).join('\n') : 'Nenhum.', '');
await mkdir('relatorios', { recursive: true });
await writeFile(path.join('relatorios', 'assets-herois.md'), L.join('\n'));
console.log('Relatório: relatorios/assets-herois.md');
