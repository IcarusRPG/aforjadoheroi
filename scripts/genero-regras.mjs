// Fase 6C: as regras dos pares proibidos (usadas pelo relatório e pelo teste de gênero).
import fs from 'node:fs';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const alt = (l) => l.map(esc).join('|');
// Fronteira de palavra que entende acentos (o \b do JavaScript não entende "ã" nem "í").
const ANTES = '(?<![\\p{L}-])';
const DEPOIS = '(?![\\p{L}-])';

export function carregarProibidos(arquivo = 'scripts/genero-proibidos.json') {
  const p = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  const comb = (dets, subs) => new RegExp(`${ANTES}(${alt(dets)})\\s+(${alt(subs)})${DEPOIS}`, 'giu');
  return {
    pares: p.pares.map((x) => new RegExp(`${ANTES}${esc(x)}${DEPOIS}`, 'iu')),
    combinacoes: [comb(p.determinantesMasc, p.substantivosFem), comb(p.determinantesFem, p.substantivosMasc)],
  };
}

/** Os pares proibidos encontrados no texto já renderizado. */
export function paresProibidos(texto, regras) {
  const achados = [];
  for (const r of regras.pares) { const m = texto.match(r); if (m) achados.push(m[0]); }
  for (const r of regras.combinacoes) for (const m of texto.matchAll(new RegExp(r.source, r.flags))) achados.push(m[0]);
  return [...new Set(achados)];
}
