// Fase 6C: revisão de concordância de gênero de todos os textos do jogo.
//
//   node scripts/revisar-genero.mjs        → gera relatorios/genero.md
//
// Duas listas:
//  1. Cada flexão ({a|b} e as palavras de textos.json → flexao), com a frase inteira renderizada para
//     herói e heroína, e o arquivo:linha. Se uma das versões tiver um par proibido
//     (scripts/genero-proibidos.json), a linha sai como ERRO.
//  2. Texto SEM flexão que pode estar falando do herói no masculino ("Você está cansado", "sozinho",
//     "o escolhido", "bem-vindo", "obrigado", "filho"...). Cada caso sai como REVISAR, a não ser que
//     scripts/genero-decisoes.json diga que está OK (e por quê).
import fs from 'node:fs';
import path from 'node:path';
import { flexionar } from '../src/core/genero.ts';
import { carregarProibidos, paresProibidos } from './genero-regras.mjs';

const RAIZ = process.cwd();
const TEXTOS = JSON.parse(fs.readFileSync('src/data/textos.json', 'utf8'));
const FLEXAO = TEXTOS.flexao;
const DECISOES = JSON.parse(fs.readFileSync('scripts/genero-decisoes.json', 'utf8'));
const PROIBIDOS = carregarProibidos();

/* ------------------------------ coleta ------------------------------ */

// Toda flexão entra; o resto, só se parecer frase (e não um caminho ou id).
const FLEX_QUALQUER = /\{[^{}|"]*\|[^{}|"]*\}|\{(heroi|Heroi|o|escolhido|pronto|seu|Seu|do)\}/;
const ehFrase = (s) => FLEX_QUALQUER.test(s) || (/[A-Za-zÀ-ú]{2,}[\s,.!?…]+[A-Za-zÀ-ú]/.test(s) && !/^(img|music|sfx|video|assets)\//.test(s) && !/^[a-z0-9_.:/-]+$/.test(s));

function arquivos(dir, ext) {
  const r = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) r.push(...arquivos(p, ext));
    else if (ext.some((x) => e.name.endsWith(x))) r.push(p);
  }
  return r;
}

const linhaDe = (bruto, i) => bruto.slice(0, Math.max(0, i)).split('\n').length;

/** Strings dos JSON, com quem fala (o "quem" do objeto) e a linha. */
function doJson(arquivo) {
  const bruto = fs.readFileSync(arquivo, 'utf8');
  const dados = JSON.parse(bruto);
  const r = [];
  let cursor = 0;
  const visitar = (v, quem, chave) => {
    if (typeof v === 'string') {
      if (chave === '_sobre' || !ehFrase(v)) return;
      const agulha = JSON.stringify(v).slice(1, 41);
      let i = bruto.indexOf(agulha, cursor);
      if (i < 0) i = bruto.indexOf(agulha);
      if (i >= 0) cursor = i + 1;
      r.push({ arquivo, linha: linhaDe(bruto, i), texto: v, quem: quem ?? null });
    } else if (Array.isArray(v)) v.forEach((x) => visitar(x, quem, chave));
    else if (v && typeof v === 'object') {
      const q = typeof v.quem === 'string' ? v.quem : quem;
      for (const [k, x] of Object.entries(v)) visitar(x, k === 'texto' || k === 'falas' || k === 'escolhas' ? q : (k === 'quem' ? quem : q), k);
    }
  };
  visitar(dados, null, null);
  return r;
}

/** Strings dos .ts (só as que parecem frase). */
function doTs(arquivo) {
  const bruto = fs.readFileSync(arquivo, 'utf8');
  const r = [];
  const re = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;
  let m;
  while ((m = re.exec(bruto))) {
    const v = m[1] ?? m[2] ?? m[3] ?? '';
    // Comentários e importações ficam de fora; a frase precisa ter pelo menos 3 palavras.
    const antes = bruto.slice(bruto.lastIndexOf('\n', m.index) + 1, m.index);
    if (/^\s*(\/\/|\*|import )/.test(antes)) continue;
    if (!ehFrase(v) || (!FLEX_QUALQUER.test(v) && v.split(/\s+/).length < 3)) continue;
    r.push({ arquivo, linha: linhaDe(bruto, m.index), texto: v, quem: null });
  }
  return r;
}

const TODOS = [
  ...arquivos('src/data', ['.json']).flatMap(doJson),
  // O PocketBase falso e o próprio flexionar (código, não texto do jogo) ficam de fora.
  ...arquivos('src', ['.ts']).filter((f) => !/(nuvem[\\/]falso|core[\\/]genero)\.ts$/.test(f)).flatMap(doTs),
];

/* ------------------------------ render ------------------------------ */

const CHAVES = new RegExp(`\\{(${Object.keys(FLEXAO).join('|')})\\}`, 'g');
const temChave = (s) => new RegExp(CHAVES.source).test(s);
const temAB = (s) => /\{[^{}|"]*\|[^{}|"]*\}/.test(s);

/** Fase 6G: cada gênero do herói com o seu par (herói + Nyme, heroína + Lino). */
const PAR_JSON = JSON.parse(fs.readFileSync('src/data/personagens/par.json', 'utf8'));
const PAR = Object.fromEntries(['m', 'f'].map((g) => { const d = PAR_JSON.personagens[PAR_JSON.porGenero[g]]; return [g, { nome: d.nome, genero: d.genero }]; }));

export function render(texto, g) {
  return flexionar(texto, g, PAR[g])
    .replace(CHAVES, (_m, k) => FLEXAO[k][g])
    .replace(/\{nome\}/g, g === 'f' ? 'Liraen' : 'Thaelion')
    .replace(/\{[Dd]ivindade\}/g, 'Sólem');
}

/* ------------------------------ lista 1: flexões ------------------------------ */

const rel = (f) => path.relative(RAIZ, f).replace(/\\/g, '/');
const flexoes = TODOS.filter((e) => temAB(e.texto) || temChave(e.texto)).map((e) => {
  const m = render(e.texto, 'm'), f = render(e.texto, 'f');
  const erros = [...paresProibidos(m, PROIBIDOS, 'm'), ...paresProibidos(f, PROIBIDOS, 'f')];
  return { ...e, m, f, erros };
});

/* ------------------------------ lista 2: masculino fixo ------------------------------ */

// Palavras que, sem flexão, costumam estar erradas quando falam do herói.
const FIXAS = /\b(cansad[oa]s?|sozinh[oa]s?|pront[oa]s?|o escolhido|escolhido|bem-vindo|obrigado|filho|menino|garoto|querido|ferido|perdido|preparado|acordado|sentado|deitado|assustado|nervoso|curioso|corajoso|orgulhoso|sujo|molhado|vivo|morto|lindo|bonito|velho|novo demais)\b/i;
// "-o / -os / -ado / -ido / -eiro / -or" logo depois de "você", "está", "ficou", "parece", "sinto-me"…
const DEPOIS = /\b(você|está|estás|ficou|fica|ficar|ficará|parece|parecia|sinto-me|me sinto|estou|sou|és|seja|estava|continua|anda|nasceu|tão|muito|bem|um pouco)\s+((?:[a-zà-ú]+\s+)?)([a-zà-ú]{3,}(?:o|os|ado|ido|eiro|or))\b/i;
const NAO_GENERO = new Set(['todo', 'pouco', 'muito', 'tanto', 'quanto', 'quando', 'como', 'isso', 'disso', 'nisso', 'isto', 'disto', 'tempo', 'caminho', 'lado', 'medo', 'fogo', 'chão', 'mundo', 'escuro', 'claro', 'certo', 'cedo', 'tarde', 'longo', 'texto', 'jogo', 'menor', 'maior', 'melhor', 'pior', 'favor', 'calor', 'amor', 'sabor', 'senhor', 'primeiro', 'segundo', 'inteiro', 'dinheiro', 'templo', 'livro', 'nado', 'lado', 'passo', 'olho', 'braço', 'corpo', 'perigo', 'dentro', 'junto', 'rápido', 'fundo', 'próximo', 'pedido', 'sentido', 'ouvido', 'barulho', 'vento', 'momento', 'aqui', 'ainda', 'fazendo', 'tentando', 'olhando', 'esperando', 'andando', 'vendo', 'sendo', 'indo', 'vindo', 'subindo', 'caindo', 'rindo', 'segurando', 'pensando', 'falando', 'ouvindo', 'sentindo', 'dizendo', 'chegando', 'lutando', 'correndo', 'dormindo', 'acordando', 'chorando', 'sorrindo', 'tremendo', 'respirando', 'procurando', 'esquecendo', 'mudo', 'mudado', 'cuidado', 'obrigado']);
function suspeitas(t) {
  const r = [];
  const fixa = t.match(FIXAS);
  if (fixa) r.push(fixa[0]);
  const re = new RegExp(DEPOIS.source, 'gi');
  let m;
  while ((m = re.exec(t))) { if (!NAO_GENERO.has(m[3].toLowerCase()) && !r.includes(m[3])) r.push(`${m[1]} ${m[2]}${m[3]}`.replace(/\s+/g, ' ')); }
  return r;
}
const NPC_NAO_HEROI = new Set(['narracao']);
const semFlexao = TODOS.filter((e) => !temAB(e.texto) && !temChave(e.texto)).flatMap((e) => {
  const s = suspeitas(e.texto);
  if (!s.length) return [];
  // Fala de um NPC em primeira pessoa ("Estou cansado", dito pelo Artho) é do gênero do NPC: só entra
  // se a frase se dirige ao herói (você/te/seu).
  const npc = e.quem && !['heroi', 'pensamento'].includes(e.quem) && !NPC_NAO_HEROI.has(e.quem);
  if (npc && !/\b(você|te|tu|seu|sua|contigo)\b/i.test(e.texto)) return [];
  const d = DECISOES.ok.find((x) => rel(e.arquivo) === x.arquivo && e.texto.includes(x.trecho));
  return [{ ...e, suspeitas: s, decisao: d ?? null }];
});

/* ------------------------------ relatório ------------------------------ */

const linhasFlex = flexoes.map((e) => [
  `- **${rel(e.arquivo)}:${e.linha}**${e.quem ? ` (${e.quem})` : ''}${e.erros.length ? ` — **ERRO:** ${e.erros.join(', ')}` : ''}`,
  `  - herói: ${e.m}`,
  `  - heroína: ${e.f}`,
].join('\n'));
const revisar = semFlexao.filter((e) => !e.decisao);
const ok = semFlexao.filter((e) => e.decisao);
const linha2 = (e) => `- **${rel(e.arquivo)}:${e.linha}**${e.quem ? ` (${e.quem})` : ''} — ${e.decisao ? `OK: ${e.decisao.motivo}` : '**REVISAR**'} · _${e.suspeitas.join(', ')}_\n  - ${e.texto}`;
const erros = flexoes.filter((e) => e.erros.length);

const md = `# Revisão de concordância de gênero

Gerado por \`node scripts/revisar-genero.mjs\`, que percorre \`src/data/**/*.json\` e as strings dos
\`.ts\`. Teste automático dos pares proibidos: \`scripts/genero.test.mjs\`, com a lista em
\`scripts/genero-proibidos.json\`.

**A regra.** \`{a|b}\` troca o trecho inteiro que muda com o gênero, não só a última palavra:
\`{Bom menino|Boa menina}.\`, \`{o filho|a filha} de Liessa\`, \`{cansado e sozinho|cansada e sozinha}\`.

## Resumo

| | Total |
|---|---|
| Textos lidos | ${TODOS.length} |
| Flexões (lista 1) | ${flexoes.length} |
| Flexões com par proibido (ERRO) | ${erros.length} |
| Textos sem flexão com suspeita (lista 2) | ${semFlexao.length} |
| — conferidos e OK | ${ok.length} |
| — **REVISAR** | ${revisar.length} |
| **Correções feitas nesta revisão** | ${DECISOES.corrigidos.length} |

## Correções feitas

${DECISOES.corrigidos.map((c) => `- **${c.arquivo}**: “${c.antes}” → “${c.depois}”${c.motivo ? ` (${c.motivo})` : ''}`).join('\n')}

## REVISAR (sem flexão, possível masculino fixo; não alterados)

${revisar.length ? revisar.map(linha2).join('\n') : 'Nenhum.'}

## Lista 1: cada flexão, nas duas versões

${linhasFlex.join('\n')}

## Lista 2: textos sem flexão já conferidos (OK)

${ok.map(linha2).join('\n')}
`;

fs.mkdirSync('relatorios', { recursive: true });
fs.writeFileSync('relatorios/genero.md', md);
console.log(`textos ${TODOS.length} · flexões ${flexoes.length} (erros ${erros.length}) · sem flexão suspeitos ${semFlexao.length} (OK ${ok.length}, REVISAR ${revisar.length})`);
if (erros.length) for (const e of erros) console.log(`ERRO ${rel(e.arquivo)}:${e.linha} ${e.erros.join(', ')}`);
