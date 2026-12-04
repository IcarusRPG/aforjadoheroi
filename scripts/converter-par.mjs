// Fase 6G: troca a Nyme pelo par genérico em todos os dados do jogo e gera relatorios/par.md.
//
//   node scripts/converter-par.mjs            (converte e gera o relatório)
//   node scripts/converter-par.mjs --relatorio (só o relatório, sem mexer nos dados)
//
// 1. Ids internos: "nyme" → "par" (quem, relações, Compêndio, seguidor, conversa), as flags
//    (carinho_nyme → carinho_par…), as cenas (c02-nyme → c02-par…), a batalha (treino-nyme → treino-par),
//    as cenas da tragédia (cena-nyme-* → cena-par-*) e as chaves de "uma vez" (nyme-metade → par-metade).
//    O id do som "flecha-nyme" fica (é interno, não aparece).
// 2. Textos: "a Nyme" → "{par:a|o} {par}", "da Nyme" → "{par:da|do} {par}"… e "Nyme" → "{par}".
// 3. Revisão à mão (lista MANUAL abaixo): pronomes e adjetivos que falam do par ("ela", "dela",
//    "envergonhada"…) e as frases em que o herói e o par aparecem juntos (as duas flexões se misturam).
// O texto é trocado direto no arquivo (sem reformatar o JSON). Idempotente: rodar de novo não muda nada.
//
// O relatório mostra cada frase que cita o par nas 4 combinações (herói + Nyme e heroína + Lino, as do
// jogo; heroína + Nyme e herói + Lino, só para conferir) e marca REVISAR onde vale um olhar humano.
import fs from 'node:fs';
import path from 'node:path';
import { flexionar } from '../src/core/genero.ts';

const SO_RELATORIO = process.argv.includes('--relatorio');
const RAIZ = 'src/data';
/** Arquivos que são DE um par só (ou guardam o nome do arquivo original): ficam como estão. */
const FORA = new Set(['src/data/personagens/par.json', 'src/data/inimigos/nyme.json', 'src/data/inimigos/lino.json', 'src/data/retratos.json', 'src/data/creditos.json'].map(path.normalize));
/** O gerador do Ato I (Python) recebe as mesmas trocas, para não desfazer a conversão ao rodar de novo. */
const EXTRAS = ['scripts/gerar-ato1.py'];

const IDS = {
  nyme: 'par', carinho_nyme: 'carinho_par', nyme_seguindo: 'par_seguindo', nyme_saiu: 'par_saiu', nyme_caiu: 'par_caiu',
  'c02-nyme': 'c02-par', 't-nyme-retorno': 't-par-retorno', 't-alcapao-nyme': 't-alcapao-par', 'e-nyme': 'e-par',
  'treino-nyme': 'treino-par', 'nyme-metade': 'par-metade', 'nyme-sem-reclamar': 'par-sem-reclamar',
};

/** Artigo/contração antes do nome: forma com a Nyme → forma com o Lino. */
const ARTIGOS = { a: 'o', A: 'O', da: 'do', Da: 'Do', na: 'no', Na: 'No', pela: 'pelo', Pela: 'Pelo', 'à': 'ao', 'À': 'Ao' };

/**
 * Revisão à mão: [trecho já convertido pelas regras, trecho final, revisar?, nota]. Cada trecho tem de
 * existir uma vez (senão o script avisa). `revisar` marca a frase no relatório.
 */
const MANUAL = [
  // Prólogo · o templo
  ['{par}. Sua amiga de longa data, um pouco mais alta que você, os cabelos entre o loiro e o castanho balançando ao vento. Ela aprendeu a lutar',
    '{par}. {par:Sua amiga|Seu amigo} de longa data, um pouco {par:mais alta|mais alto} que você, os cabelos entre o loiro e o castanho balançando ao vento. {par:Ela|Ele} aprendeu a lutar', false],
  // O Lino é guarda do templo (a Nyme, da vila).
  ['Hoje é guarda de Füllmun; você escolheu os livros.', 'Hoje é {par:guarda de Füllmun|guarda do templo}; você escolheu os livros.', false],
  ['Por um instante, você fica olhando para ela. Os olhos claros', 'Por um instante, você fica olhando para {par:ela|ele}. Os olhos claros', false],
  ['você vai ao chão, com ela por cima, sorrindo.', 'você vai ao chão, com {par:ela|ele} por cima, sorrindo.', false],
  ['E agora, quem está com cara de bobo?', 'E agora, quem está com cara de {bobo|boba}?', true, 'dito pelo par ao herói: a flexão é a do HERÓI (antes era sempre "bobo")'],
  ['Eu me sinto… querida e segura.', 'Eu me sinto… {par:querida e segura|querido e seguro}.', true, 'quem fala é o par: a flexão é a DO PAR (Nyme: querida; Lino: querido). O pedido falava em flexão do herói; nas combinações do jogo dá o mesmo texto'],
  ['puxa um livro grosso da prateleira, ainda envergonhada.', 'puxa um livro grosso da prateleira, ainda {par:envergonhada|envergonhado}.', false],
  ['{Vocês dois trabalham bem juntos|Vocês duas trabalham bem juntas}.', 'Vocês dois trabalham bem juntos.', true, 'herói e par: com o par do gênero oposto é sempre "dois" (heroína + Nyme, que o jogo não monta, pediria "duas")'],
  ['E nem reclamou. Tô impressionada.', 'E nem reclamou. Tô {par:impressionada|impressionado}.', false],
  ['sorri, orgulhosa da sua coragem. Mas algo no ar fica mais denso. Ela decide deixar vocês dois a sós.',
    'sorri, {par:orgulhosa|orgulhoso} da sua coragem. Mas algo no ar fica mais denso. {par:Ela|Ele} decide deixar vocês dois a sós.', false],
  ['Ela te abraça e te dá um beijo no rosto.', '{par:Ela|Ele} te abraça e te dá um beijo no rosto.', false],
  ['"Ela sai pela porta."', '"{par:Ela|Ele} sai pela porta."', false],
  ['Ela se vira para trás e olha para vocês, como quem diz: eu cuido disso.', '{par:Ela|Ele} se vira para trás e olha para vocês, como quem diz: eu cuido disso.', false],
  ['escorrega dos dedos dela…', 'escorrega dos dedos {par:dela|dele}…', false],
  ['Ela se vira uma última vez para vocês', '{par:Ela|Ele} se vira uma última vez para vocês', false],
  ['E então ela tomba.', 'E então {par:ela|ele} tomba.', false],
  ['Eu me sinto querida e segura.', 'Eu me sinto {par:querida e segura|querido e seguro}.', true, 'lembrança da fala do par: flexão DO PAR'],
  // Ato I
  ['escolheu proteger você. Não torne a escolha dela em vão.', 'escolheu proteger você. Não torne a escolha {par:dela|dele} em vão.', false],
  // Compêndio
  ['"raca": "Meia-elfa", "papel": "Guarda de Füllmun, amiga de infância"', '"raca": "{par:Meia-elfa|Meio-elfo}", "papel": "{par:Guarda de Füllmun|Guarda do templo}, {par:amiga|amigo} de infância"', false],
  ['Guarda de Füllmun e sua amiga de infância. Aprendeu a lutar ao seu lado, com Bran e Liessa.',
    '{par:Guarda de Füllmun|Guarda do templo de Sólem} e {par:sua amiga|seu amigo} de infância. Aprendeu a lutar ao seu lado, com Bran e Liessa.{par:| Ninguém na vila maneja uma espada curta como ele.}', false],
  ['Irmã mais velha da Aylin. Nunca admite uma derrota, nem caída de costas no chão.', '{par:Irmã mais velha|Irmão mais velho} da Aylin. Nunca admite uma derrota, nem {par:caída|caído} de costas no chão.', false],
  ['Disse que se sente querida e segura perto de você.', 'Disse que se sente {par:querida e segura|querido e seguro} perto de você.', true, 'quem se sente assim é o par: flexão DO PAR'],
  // Intro de Füllmun
  ['E há **{par}**. Meia-elfa, guarda da vila, sua melhor amiga desde que vocês dois aprenderam a segurar uma espada.',
    'E há **{par}**. {par:Meia-elfa|Meio-elfo}, {par:guarda da vila|guarda do templo}, {par:sua melhor amiga|seu melhor amigo} desde que vocês dois aprenderam a segurar uma espada.', true, '"vocês dois": com o par do gênero oposto, sempre certo'],
  // Tutorial do treino
  ['sua Luta contra a Fortitude dela. Se ela cair, o treino acaba.', 'sua Luta contra a Fortitude {par:dela|dele}. Se {par:ela|ele} cair, o treino acaba.', false],
  ['"Ela está se defendendo.', '"{par:Ela|Ele} está se defendendo.', false],
  // Notas internas (não aparecem no jogo, mas passam pelo teste de gênero)
  ['Só dados: o Ato I lê este arquivo. {par:A|O} {par} não entra.', 'Só dados: o Ato I lê este arquivo. O par não entra.', false],
  ['"nome": "O templo · O treino com {par:a|o} {par}"', '"nome": "O templo · O treino com o par"', false],
  ['"nome": "O treino com {par:a|o} {par}"', '"nome": "O treino com o par"', false],
];
/** Frases revisadas sem troca: ficam como estão, mas entram no relatório com a nota. */
const REVISADAS = [
  ['Vocês dois riem alto', 'herói e par riem juntos: com o par do gênero oposto, "dois" está sempre certo (antes, com heroína e Nyme, pedia "duas")'],
  ['Vocês se levantam depressa, tentando parecer sérios.', 'herói e par: masculino plural, certo para um par misto'],
  ['Os dois ficam vermelhos', 'herói e par: masculino plural, certo para um par misto'],
  ['Você sempre chega atrasad{o|a}, {nome}… mas sempre chega.', 'dito pelo par (lembrança no túnel): a flexão continua a do HERÓI'],
  ['Você está {atrasado|atrasada} mais uma vez, {nome}.', 'dito pelo par: a flexão continua a do HERÓI'],
];

function arquivos(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? arquivos(p) : e.name.endsWith('.json') ? [p] : [];
  });
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LETRA = '\\p{L}';

function regras(texto) {
  let t = texto;
  // Ids (sempre entre aspas: valor, chave ou item de lista; aspas simples no gerador Python).
  for (const [de, para] of Object.entries(IDS)) t = t.replace(new RegExp(`(["'])${esc(de)}\\1`, 'g'), `$1${para}$1`);
  t = t.replace(/cena-nyme-/g, 'cena-par-');
  // Textos: contrações e artigos, depois o nome sozinho.
  t = t.replace(new RegExp(`(?<![${LETRA}])(${Object.keys(ARTIGOS).map(esc).join('|')}) Nyme(?![${LETRA}])`, 'gu'), (_m, art) => `{par:${art}|${ARTIGOS[art]}} {par}`);
  t = t.replace(new RegExp(`(?<![${LETRA}-])Nyme(?![${LETRA}-])`, 'gu'), '{par}');
  return t;
}

function converter(texto) {
  let t = regras(texto);
  for (const [de, para] of MANUAL) t = t.split(de).join(para);
  return t;
}

const alvos = [...arquivos(RAIZ).filter((f) => !FORA.has(path.normalize(f))), ...EXTRAS];
const usados = new Set();
let mudados = 0;
for (const f of alvos) {
  const antes = fs.readFileSync(f, 'utf8');
  const intermediario = regras(antes);
  for (const [de, para] of MANUAL) if (intermediario.includes(de) || intermediario.includes(para)) usados.add(de);
  const depois = converter(antes);
  if (depois !== antes) {
    mudados++;
    if (!SO_RELATORIO) fs.writeFileSync(f, depois);
  }
}
if (!SO_RELATORIO) {
  for (const [de] of MANUAL) if (!usados.has(de)) console.warn(`  trecho manual não encontrado: ${de}`);
  console.log(`Convertidos: ${mudados} arquivo(s).`);
}

/* ---------- relatório ---------- */
const PARES = { nyme: { nome: 'Nyme', genero: 'f' }, lino: { nome: 'Lino', genero: 'm' } };
const FLEXAO = JSON.parse(fs.readFileSync('src/data/textos.json', 'utf8')).flexao;
const CHAVES = new RegExp(`\\{(${Object.keys(FLEXAO).join('|')})\\}`, 'g');
const render = (texto, g, par) => flexionar(texto, g, PARES[par]).replace(CHAVES, (_m, k) => FLEXAO[k][g])
  .replace(/\{nome\}/g, g === 'f' ? 'Liraen' : 'Thaelion').replace(/\{[Dd]ivindade\}/g, 'Sólem');

function strings(v, caminho = '', r = []) {
  if (typeof v === 'string') r.push({ caminho, texto: v });
  else if (Array.isArray(v)) v.forEach((x, i) => strings(x, `${caminho}[${i}]`, r));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) strings(x, caminho ? `${caminho}.${k}` : k, r);
  return r;
}
const notaDe = (texto) => {
  const m = MANUAL.find(([, para, rev]) => rev && texto.includes(para.replace(/^"|"$/g, '')));
  if (m) return m[3];
  const r = REVISADAS.find(([trecho]) => texto.includes(trecho));
  return r ? r[1] : null;
};
const HEROI_AB = /\{(?!par[:}])[^{}|]*\|[^{}|]*\}/;
const L = ['# O par do herói (Fase 6G)', '',
  'Gerado por `node scripts/converter-par.mjs`. Com herói, a **Nyme**; com heroína, o **Lino**. Cada frase que cita o par aparece nas',
  '4 combinações: as duas do jogo (herói + Nyme, heroína + Lino) e as duas que o jogo não monta (só para conferir as flexões',
  'separadas: `{a|b}` é do herói, `{par:x|y}` é do par). **REVISAR** = frase em que o herói e o par aparecem juntos, ou que teve',
  'uma decisão à mão (a nota diz qual).', ''];
const revisar = [];
let n = 0;
for (const f of arquivos(RAIZ).filter((x) => !FORA.has(path.normalize(x)))) {
  const lista = strings(JSON.parse(fs.readFileSync(f, 'utf8'))).filter(({ texto, caminho }) => /\{par[:}]/.test(texto) || (notaDe(texto) && !/_sobre|_comentario/.test(caminho)));
  if (!lista.length) continue;
  L.push(`## ${f.split(path.sep).join('/')}`, '');
  for (const { caminho, texto } of lista) {
    n++;
    const nota = notaDe(texto);
    const misto = HEROI_AB.test(texto) && /\{par[:}]/.test(texto);
    const marca = nota || misto ? ' **REVISAR**' : '';
    if (marca) revisar.push(`${f.split(path.sep).join('/')} · ${caminho}: ${nota ?? 'herói e par na mesma frase'}`);
    L.push(`- \`${caminho}\`${marca}${nota ? ` — ${nota}` : misto ? ' — herói e par na mesma frase' : ''}`);
    L.push(`  - herói + Nyme: ${render(texto, 'm', 'nyme')}`);
    L.push(`  - heroína + Lino: ${render(texto, 'f', 'lino')}`);
    L.push(`  - (conferência) heroína + Nyme: ${render(texto, 'f', 'nyme')}`);
    L.push(`  - (conferência) herói + Lino: ${render(texto, 'm', 'lino')}`);
  }
  L.push('');
}
L.splice(7, 0, `${n} frases. ${revisar.length} marcadas para revisar:`, '', ...revisar.map((r) => `- ${r}`), '');
fs.mkdirSync('relatorios', { recursive: true });
fs.writeFileSync('relatorios/par.md', L.join('\n') + '\n');
console.log(`Relatório: relatorios/par.md (${n} frases, ${revisar.length} para revisar).`);
