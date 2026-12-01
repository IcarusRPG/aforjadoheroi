// Fase 6C: renderiza TODAS as cenas e textos do jogo com herói e com heroína e falha se aparecer um
// par proibido (adjetivo, artigo ou pronome do gênero errado junto de um substantivo: "Bom menina",
// "o filha", "um guerreira", "Bem-vindo, heroína"…). A lista fica em scripts/genero-proibidos.json.
//
//   node --test scripts/genero.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { flexionar } from '../src/core/genero.ts';
import { carregarProibidos, paresProibidos } from './genero-regras.mjs';

const REGRAS = carregarProibidos();
const FLEXAO = JSON.parse(fs.readFileSync('src/data/textos.json', 'utf8')).flexao;
const CHAVES = new RegExp(`\\{(${Object.keys(FLEXAO).join('|')})\\}`, 'g');

/** O mesmo que o jogo faz (interpolar + fmt). */
function render(texto, g) {
  return flexionar(texto, g)
    .replace(CHAVES, (_m, k) => FLEXAO[k][g])
    .replace(/\{nome\}/g, g === 'f' ? 'Liraen' : 'Thaelion')
    .replace(/\{[Dd]ivindade\}/g, 'Sólem');
}

/** Todas as strings de um JSON, com um caminho legível. */
function strings(v, caminho = '', r = []) {
  if (typeof v === 'string') r.push({ caminho, texto: v });
  else if (Array.isArray(v)) v.forEach((x, i) => strings(x, `${caminho}[${i}]`, r));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) strings(x, caminho ? `${caminho}.${k}` : k, r);
  return r;
}

function jsons(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? jsons(p) : e.name.endsWith('.json') ? [p] : [];
  });
}

test('o verificador pega os erros da lista (ele mesmo funciona)', () => {
  for (const ruim of ['Bom menina.', 'Você é o filha de Liessa.', 'Era um guerreira.', 'Bem-vindo, heroína!', 'Boa menino.', 'Ela é a filho.']) {
    assert.ok(paresProibidos(ruim, REGRAS).length, `deveria acusar: ${ruim}`);
  }
  for (const bom of ['Boa menina.', 'Bom menino.', 'Você é a filha de Liessa.', 'Era uma guerreira corajosa.', 'Bem-vinda, heroína!', 'A Aylin está a salvo.']) {
    assert.deepEqual(paresProibidos(bom, REGRAS), [], `não deveria acusar: ${bom}`);
  }
});

test('todas as cenas e textos, com herói e com heroína: nenhum par proibido', () => {
  const achados = [];
  for (const arquivo of jsons('src/data')) {
    for (const { caminho, texto } of strings(JSON.parse(fs.readFileSync(arquivo, 'utf8')))) {
      for (const g of ['m', 'f']) {
        const r = render(texto, g);
        for (const p of paresProibidos(r, REGRAS)) achados.push(`${arquivo} ${caminho} (${g === 'f' ? 'heroína' : 'herói'}): "${p}" em "${r}"`);
      }
    }
  }
  assert.deepEqual(achados, []);
});

test('Parte 1 do Ato I: "Bom menino." com herói e "Boa menina." com heroína', () => {
  const ato1 = JSON.parse(fs.readFileSync('src/data/capitulos/ato1.json', 'utf8'));
  const cena = ato1.cenas.find((c) => c.id === 'c1-02-silencio');
  const fala = cena.falas.find((f) => f.quem === 'artho').texto;
  assert.equal(render(fala, 'm'), 'Bom menino.');
  assert.equal(render(fala, 'f'), 'Boa menina.');
});

test('nome da classe na revelação: Guerreira, Paladina, Ladina, Monja e Arcanista (Maga)', () => {
  const dados = JSON.parse(fs.readFileSync('src/data/classes.json', 'utf8'));
  const lista = Array.isArray(dados) ? dados : dados.classes ?? Object.values(dados);
  const f = Object.fromEntries(lista.map((c) => [c.nome.m, c.nome.f]));
  assert.equal(f.Guerreiro, 'Guerreira');
  assert.equal(f.Paladino, 'Paladina');
  assert.equal(f.Ladino, 'Ladina');
  assert.equal(f.Monge, 'Monja');
  assert.equal(f['Arcanista (Mago)'], 'Arcanista (Maga)');
  const erga = JSON.parse(fs.readFileSync('src/data/textos.json', 'utf8'));
  const modelo = JSON.stringify(erga).match(/"ergaSe":"([^"]+)"/)[1];
  assert.equal(modelo.replace('{classe}', f.Monge).replace('{divindade}', 'Sólem'), 'Erga-se, Monja de Sólem');
});
