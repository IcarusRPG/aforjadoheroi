// Fase 6D: o registro das Bênçãos de Alétris (uma vez só) e os bônus permanentes, que sobrevivem à
// Forja e ao carregar o save.
//
//   node --test scripts/bencaos.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aplicarRecompensa, atributosComBonus, bonusVazio, jaTem, normalizarBencaos, registrar, rotuloRecompensa } from '../src/segredos/bonus.ts';

/* ------------------------------------------------------------------ registro e bônus */

test('uma vez só: o mesmo gatilho repetido não registra de novo', () => {
  const p = normalizarBencaos({ nome: 'Thaelion' });
  assert.equal(registrar(p, { id: 'estrela', quando: '2026-12-01T00:00:00Z', local: 'Füllmun', recompensa: '+1 FOR' }), true);
  assert.equal(registrar(p, { id: 'estrela', quando: '2026-12-01T00:01:00Z', local: 'Füllmun', recompensa: '+1 DES' }), false);
  assert.equal(p.bencaosAletris.length, 1);
  assert.equal(jaTem(p, 'estrela'), true);
  assert.equal(jaTem(p, 'konami'), false);
});

test('bônus: somados depois da classe, sobrevivem à Forja e ao carregar o save', () => {
  const finais = { FOR: 2, DES: 1, CON: 1, INT: 0, SAB: 0, CAR: -1 };
  const p = normalizarBencaos({ nome: 'Liraen', atributosFinais: { ...finais } });
  aplicarRecompensa(p.bonusPermanentes, { tipo: 'atributo', atributo: 'CON' });
  aplicarRecompensa(p.bonusPermanentes, { tipo: 'pv', valor: 2 });
  aplicarRecompensa(p.bonusPermanentes, { tipo: 'pericia', pericia: 'acrobacia', valor: 1 });
  // A base não muda: os bônus ficam separados.
  assert.deepEqual(p.atributosFinais, finais);
  // A Forja (Guerreiro: 20 + CON) calcula a partir dos atributos com o bônus, e soma os PV extras depois.
  const pvForja = (q) => 20 + atributosComBonus(q.atributosFinais, q.bonusPermanentes).CON + q.bonusPermanentes.pv;
  assert.equal(pvForja(p), 20 + 2 + 2);
  // Salvar e carregar (JSON + migração) mantém tudo.
  const carregado = normalizarBencaos(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(carregado.bonusPermanentes, p.bonusPermanentes);
  assert.equal(pvForja(carregado), 24);
  // Save antigo (sem nada): listas vazias.
  const antigo = normalizarBencaos({ nome: 'Antigo' });
  assert.deepEqual(antigo.bencaosAletris, []);
  assert.deepEqual(antigo.bonusPermanentes, bonusVazio());
  assert.equal(rotuloRecompensa({ tipo: 'atributo', atributo: 'FOR' }), '+1 FOR');
});
