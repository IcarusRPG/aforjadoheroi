// Fase 6G: as regras do nível 3 (PV, PM, Defesa sem penalidade de armadura, perícias, pré-requisitos, poderes
// e magias que causam dano, curam ou mudam a Defesa).
//
//   node --test scripts/nivel3.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CLASSES3, MAGIAS, REACOES, atributoLuta, atributosNivel, bloqueio, cdDe, curaFolego, curaFolegoFe, curaToque, custoToque, danoGolpe, danoMagia,
  danoMisseis, dadosDevastador, dadosFurtivo, dadosToque, defesaNivel, escolhasPadrao, limitePunicao, magiaPorId, penalidadeAtaque,
  perfilAtaque, periciaNivel, pmNivel, pmSurto, pvNivel, quantasMagias, reacoesDo, resolverAtaque, sugestaoPericias, treinadas, validar,
} from '../src/regras/nivel3.ts';

const atr = (o = {}) => ({ FOR: 0, DES: 0, CON: 0, INT: 0, SAB: 0, CAR: 0, ...o });
const base = (classe, a = {}, o = {}) => ({
  classe, nivel: 3, atributos: atr(a), pmRaca: 0, periciaOrigem: null, bonus: { pv: 0, pm: 0, defesa: 0 },
  escolhas: { pericias: [], poderes: [] }, ...o,
});

/* ------------------------------------------------------------------ PV e PM */

test('PV no nível 3: base + 2 × por nível + 3 × CON, nas 5 classes, com CON variada', () => {
  for (const con of [-1, 0, 1, 2, 3]) {
    assert.equal(pvNivel(base('guerreiro', { CON: con })), 20 + 5 + 5 + 3 * con);
    assert.equal(pvNivel(base('paladino', { CON: con })), 18 + 4 + 4 + 3 * con);
    assert.equal(pvNivel(base('ladino', { CON: con })), 16 + 4 + 4 + 3 * con);
    assert.equal(pvNivel(base('monge', { CON: con })), 18 + 4 + 4 + 3 * con);
    assert.equal(pvNivel(base('arcanista', { CON: con })), 12 + 4 + 4 + 3 * con);
  }
});

test('PM no nível 3: Guerreiro 9, Paladino 12, Ladino 12, Monge 4 + SAB + 8, Arcanista 5 + INT + 10', () => {
  assert.equal(pmNivel(base('guerreiro', { INT: 3, SAB: 3 })), 9);
  assert.equal(pmNivel(base('paladino', { CAR: 3 })), 12);
  assert.equal(pmNivel(base('ladino')), 12);
  for (const sab of [0, 1, 2, 4]) assert.equal(pmNivel(base('monge', { SAB: sab })), 4 + sab + 8);
  for (const int of [0, 2, 3]) assert.equal(pmNivel(base('arcanista', { INT: int })), 5 + int + 10);
});

test('somam por cima: a raça (+1 PM do Ayoran), os poderes (Vigor Marcial, Constituição Arcana) e as bênçãos de Alétris', () => {
  assert.equal(pmNivel(base('arcanista', { INT: 2 }, { pmRaca: 1 })), 5 + 2 + 10 + 1);
  const vigor = base('guerreiro', { CON: 2 }, { escolhas: { pericias: [], poderes: ['vigor-marcial', 'golpe-pesado'] } });
  assert.equal(pvNivel(vigor), 30 + 6 + 3);
  const consti = base('arcanista', { CON: 1 }, { escolhas: { pericias: [], poderes: ['constituicao-arcana', 'magia-potente'] } });
  assert.equal(pvNivel(consti), 20 + 3 + 3);
  // Bênçãos: +2 PV, +1 PM e +1 Defesa somam depois da classe.
  const bencao = base('paladino', { CON: 1 }, { bonus: { pv: 2, pm: 1, defesa: 1 } });
  assert.equal(pvNivel(bencao), 26 + 3 + 2);
  assert.equal(pmNivel(bencao), 12 + 1);
  assert.equal(defesaNivel(bencao), 18 + 1);
  // Aumento de Atributo em CON: +3 PV (retroativo, 3 × CON).
  const aumento = base('monge', { CON: 1, SAB: 2 }, { escolhas: { pericias: [], poderes: ['aumento-de-atributo', 'punho-de-ferro'], atributo: 'CON' } });
  assert.equal(pvNivel(aumento), 26 + 6);
});

/* ------------------------------------------------------------------ Defesa */

test('Defesa: armadura pesada sem a Destreza e sem penalidade (Guerreiro 16, Paladino 18 com o escudo)', () => {
  for (const des of [-1, 0, 2, 4]) {
    assert.equal(defesaNivel(base('guerreiro', { DES: des })), 16);
    assert.equal(defesaNivel(base('paladino', { DES: des })), 18);
  }
});

test('Defesa: leve e túnica somam a Destreza; o Monge soma DES + SAB (Defesa Interior)', () => {
  for (const des of [-1, 0, 1, 3]) {
    assert.equal(defesaNivel(base('ladino', { DES: des })), 12 + des);
    assert.equal(defesaNivel(base('arcanista', { DES: des })), 12 + des);
    for (const sab of [0, 2, 3]) assert.equal(defesaNivel(base('monge', { DES: des, SAB: sab })), 11 + des + sab);
  }
});

test('sem penalidade de armadura: nenhuma perícia perde pontos pela couraça ou pelo escudo', () => {
  const b = base('paladino', { DES: 2 });
  for (const p of ['acrobacia', 'furtividade', 'reflexos', 'atletismo']) {
    const n = periciaNivel(b, p, p === 'atletismo' ? 'FOR' : 'DES');
    assert.ok(Object.values(n).every((v) => v >= 0), `${p} sem número negativo`);
  }
});

/* ------------------------------------------------------------------ perícias */

test('perícia no nível 3: metade do nível (1) + atributo + treino (+2 se treinada) + poderes', () => {
  const b = base('ladino', { DES: 3, SAB: 1 }, { periciaOrigem: 'investigacao', escolhas: { pericias: ['acrobacia'], poderes: ['olhos-atentos', 'finta'] } });
  assert.deepEqual(periciaNivel(b, 'acrobacia', 'DES'), { metade: 1, atributo: 3, treino: 2, poderes: 0 });
  assert.deepEqual(periciaNivel(b, 'furtividade', 'DES'), { metade: 1, atributo: 3, treino: 2, poderes: 0 }); // obrigatória
  assert.deepEqual(periciaNivel(b, 'investigacao', 'INT'), { metade: 1, atributo: 0, treino: 2, poderes: 2 }); // origem + Olhos Atentos
  assert.deepEqual(periciaNivel(b, 'diplomacia', 'CAR'), { metade: 1, atributo: 0, treino: 0, poderes: 0 });
  const t = treinadas(b);
  assert.equal(t.get('investigacao'), 'origem');
  assert.equal(t.get('furtividade'), 'classe');
});

test('sugestão de perícias: troca as já treinadas por outras da lista; sempre a quantidade certa', () => {
  for (const c of Object.keys(CLASSES3)) {
    const s = sugestaoPericias(c, 'religiao');
    assert.equal(s.length, CLASSES3[c].pericias.escolhe, c);
    assert.ok(!s.includes('religiao'), `${c}: a da origem não gasta escolha`);
  }
  assert.deepEqual(sugestaoPericias('paladino', 'religiao'), ['fortitude', 'cura', 'adestramento']);
});

test('Presença de Cavaleiro: +2 em Diplomacia e Intimidação e treina a escolhida', () => {
  const b = base('paladino', { CAR: 2 }, { escolhas: { pericias: [], poderes: ['presenca-de-cavaleiro', 'fe-marcial'], presenca: 'diplomacia' } });
  assert.deepEqual(periciaNivel(b, 'diplomacia', 'CAR'), { metade: 1, atributo: 2, treino: 2, poderes: 2 });
  assert.deepEqual(periciaNivel(b, 'intimidacao', 'CAR'), { metade: 1, atributo: 2, treino: 0, poderes: 2 });
});

/* ------------------------------------------------------------------ pré-requisitos e escolhas */

test('pré-requisitos: Golpe Pesado exige Força 1; Golpe Devastador exige o Golpe Pesado escolhido na mesma tela', () => {
  const a = atr({ FOR: 0, CON: 2 });
  assert.equal(bloqueio('guerreiro', 'golpe-pesado', a, [], null), 'Exige Força 1');
  // O Aumento de Atributo em FOR, escolhido nesta mesma tela, libera.
  assert.equal(bloqueio('guerreiro', 'golpe-pesado', a, ['aumento-de-atributo'], 'FOR'), null);
  assert.equal(bloqueio('guerreiro', 'golpe-devastador', atr({ FOR: 2 }), [], null), 'Exige Golpe Pesado');
  assert.equal(bloqueio('guerreiro', 'golpe-devastador', atr({ FOR: 2 }), ['golpe-pesado'], null), null);
  assert.equal(bloqueio('guerreiro', 'estudo-do-inimigo', atr(), [], null), 'Exige Inteligência 1 ou Sabedoria 1');
  assert.equal(bloqueio('guerreiro', 'estudo-do-inimigo', atr({ SAB: 1 }), [], null), null);
  assert.equal(bloqueio('paladino', 'fe-marcial', atr({ CAR: 1 }), [], null), 'Exige Carisma 2');
  assert.equal(bloqueio('guerreiro', 'vigor-marcial', atr({ CON: 0 }), [], null), 'Exige Constituição 1');
});

test('Saber Ampliado libera +2 magias (7 no total)', () => {
  assert.equal(quantasMagias({ poderes: ['magia-potente', 'fragilizar'] }), 5);
  assert.equal(quantasMagias({ poderes: ['saber-ampliado', 'fragilizar'] }), 7);
});

test('validação: escolhas padrão são válidas nas 5 classes; o Paladino precisa do Voto e o Arcanista das magias', () => {
  const atributos = { guerreiro: atr({ FOR: 3, CON: 2 }), paladino: atr({ CAR: 3, CON: 2 }), ladino: atr({ DES: 3, CON: 2 }), monge: atr({ SAB: 3, CON: 2 }), arcanista: atr({ INT: 3, CON: 2 }) };
  for (const [c, a] of Object.entries(atributos)) {
    const e = escolhasPadrao(c, a, 'misticismo');
    assert.equal(validar(c, a, 'misticismo', e), null, c);
  }
  const pal = escolhasPadrao('paladino', atributos.paladino, null);
  assert.equal(validar('paladino', atributos.paladino, null, { ...pal, voto: null }), 'Escolha o Voto');
  const arc = { ...escolhasPadrao('arcanista', atributos.arcanista, null), poderes: ['magia-potente', 'fragilizar'] };
  arc.magias = MAGIAS.slice(0, 5).map((m) => m.id);
  assert.equal(validar('arcanista', atributos.arcanista, null, arc), null);
  assert.equal(validar('arcanista', atributos.arcanista, null, { ...arc, magias: arc.magias.slice(0, 4) }), 'Escolha 5 magias');
  assert.equal(validar('arcanista', atributos.arcanista, null, { ...arc, poderes: ['saber-ampliado', 'magia-potente'] }), 'Escolha 7 magias');
});

test('Aumento de Atributo: +1 no atributo escolhido', () => {
  const a = atributosNivel(atr({ DES: 2 }), { pericias: [], poderes: ['aumento-de-atributo'], atributo: 'DES' });
  assert.equal(a.DES, 3);
  assert.equal(atributosNivel(atr({ DES: 2 }), { pericias: [], poderes: ['finta'], atributo: 'DES' }).DES, 2);
});

/* ------------------------------------------------------------------ ataque e dano */

test('perfil de ataque: Montante com Golpe Pesado soma o dobro da Força; adagas e punhos usam a Destreza; Fé Marcial usa o Carisma', () => {
  const g = perfilAtaque({ classe: 'guerreiro', atributos: atr({ FOR: 3 }), escolhas: { pericias: [], poderes: ['golpe-pesado', 'vigor-marcial'] } });
  assert.equal(g.atributo, 'FOR');
  assert.equal(g.danoAtributo, 6);
  assert.equal(g.armas[0].qtd, 2);
  const l = perfilAtaque({ classe: 'ladino', atributos: atr({ FOR: 0, DES: 3 }), escolhas: { pericias: [], poderes: [] } });
  assert.equal(l.atributo, 'DES');
  assert.equal(l.armas.length, 2);
  const m = perfilAtaque({ classe: 'monge', atributos: atr({ FOR: 1, DES: 2 }), escolhas: { pericias: [], poderes: ['punho-de-ferro', 'mente-serena'] } });
  assert.equal(m.atributo, 'DES');
  assert.equal(m.danoExtra, 2);
  const p = perfilAtaque({ classe: 'paladino', atributos: atr({ FOR: 1, CAR: 3 }), escolhas: { pericias: [], poderes: ['fe-marcial', 'guarda-subita'] } });
  assert.equal(p.atributo, 'CAR');
  assert.equal(p.danoAtributo, 3);
});

test('Fase 8B: o Ladino ataca e causa dano com a Destreza (FOR 0, DES 3: +3 no ataque e no dano); o Guerreiro continua com a Força', () => {
  assert.equal(atributoLuta('ladino'), 'DES');
  for (const c of ['guerreiro', 'paladino', 'monge', 'arcanista', null]) assert.equal(atributoLuta(c), 'FOR');
  // Antes da Forja (a Bicuda): a Luta e o dano do Ladino usam a DES.
  const b = base('ladino', { FOR: 0, DES: 3 });
  assert.equal(periciaNivel(b, 'luta', atributoLuta('ladino')).atributo, 3);
  const l = perfilAtaque(b);
  assert.equal(l.atributo, 'DES');
  assert.equal(l.danoBase, 'DES');
  assert.equal(l.danoAtributo, 3);
  // Duas Armas: as duas adagas somam a DES (1d4 + 3 cada uma).
  assert.equal(danoGolpe({ dados: [2], atributo: l.danoAtributo, somaAtributo: true, extra: 0, critico: false }), 5);
  assert.match(CLASSES3.ladino.habilidades.find((h) => h.id === 'duas-armas').resumo, /as duas somam a Destreza/);
  // Guerreiro: a Força no ataque e no dano, mesmo com mais Destreza.
  const g = perfilAtaque(base('guerreiro', { FOR: 2, DES: 3 }));
  assert.equal(g.atributo, 'FOR');
  assert.equal(g.danoBase, 'FOR');
  assert.equal(g.danoAtributo, 2);
  assert.equal(periciaNivel(base('guerreiro', { FOR: 2, DES: 3 }), 'luta', atributoLuta('guerreiro')).atributo, 2);
  // Monge (pergunta em aberto para o Adam): nada muda; a DES só no teste, o dano com a Força.
  const m = perfilAtaque(base('monge', { FOR: 1, DES: 2 }));
  assert.equal(m.atributo, 'DES');
  assert.equal(m.danoBase, 'FOR');
  assert.equal(m.danoAtributo, 1);
});

test('crítico na margem: 19 com o Montante e as adagas; 20 com os punhos; 1 natural erra', () => {
  assert.deepEqual(resolverAtaque(19, 2, 30, 19), { acerto: false, critico: false, total: 21 }); // na margem, mas errou
  assert.deepEqual(resolverAtaque(19, 5, 20, 19), { acerto: true, critico: true, total: 24 });
  assert.deepEqual(resolverAtaque(19, 5, 20, 20), { acerto: true, critico: false, total: 24 });
  assert.equal(resolverAtaque(1, 30, 10, 19).acerto, false);
  assert.equal(resolverAtaque(20, -5, 40, 20).critico, true);
});

test('dano do golpe: dados + atributo (o golpe extra não soma o atributo) + extras; crítico ×2', () => {
  assert.equal(danoGolpe({ dados: [4, 5], atributo: 6, somaAtributo: true, extra: 0, critico: false }), 15);
  assert.equal(danoGolpe({ dados: [4, 5], atributo: 6, somaAtributo: true, extra: 0, critico: true }), 30);
  assert.equal(danoGolpe({ dados: [3], atributo: 3, somaAtributo: false, extra: 0, critico: false }), 3); // 2ª adaga
  assert.equal(danoGolpe({ dados: [1], atributo: -3, somaAtributo: true, extra: 0, critico: false }), 1); // mínimo 1
  assert.equal(danoGolpe({ dados: [6], atributo: 2, somaAtributo: true, extra: 2, critico: false }), 10); // Punho de Ferro
});

test('dados extras: Golpe Devastador (+1 dado no 3º), Ataque Furtivo (1d6), Punição Consagrada (máx. 1 PM; +1 contra a sentenciada)', () => {
  assert.equal(dadosDevastador(3), 1);
  assert.equal(dadosDevastador(5), 2);
  assert.equal(dadosFurtivo(3), 1);
  assert.equal(dadosFurtivo(5), 2);
  assert.equal(limitePunicao(3, false), 1);
  assert.equal(limitePunicao(3, true), 2);
});

/* ------------------------------------------------------------------ curas */

test('curas: Recobrar o Fôlego (1d8 + nível + CON), Fôlego da Fé (1d8 + nível), Toque Restaurador (1d8 + CAR, mín. 1; Mãos Abertas custa 1)', () => {
  assert.equal(curaFolego(5, 3, 2), 10);
  assert.equal(curaFolegoFe(5, 3), 8);
  assert.equal(dadosToque(3), 1);
  assert.equal(curaToque([4], 3), 7);
  assert.equal(curaToque([1], -3), 1);
  assert.equal(custoToque('mao-aberta'), 1);
  assert.equal(custoToque('sentenca'), 2);
  assert.equal(pmSurto(3, 3), 4);
  assert.equal(pmSurto(3, 0), 2);
});

/* ------------------------------------------------------------------ reações e Defesa */

test('reações mudam a Defesa contra o ataque: Guarda Súbita +5, Passo de Lado +3, Véu de Mana +4, Escudo Arcano +5', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(REACOES).map(([k, r]) => [k, [r.custo, r.defesa]])),
    { 'guarda-subita': [2, 5], 'passo-de-lado': [1, 3], 'veu-de-mana': [2, 4], 'escudo-arcano': [1, 5] });
  assert.deepEqual(reacoesDo({ pericias: [], poderes: ['veu-de-mana', 'fragilizar'], magias: ['escudo-arcano', 'sono'] }), ['veu-de-mana', 'escudo-arcano']);
  // Um ataque 17 contra Defesa 15 acerta; com a Guarda Súbita (+5 → 20), erra.
  assert.equal(resolverAtaque(14, 3, 15, 20).acerto, true);
  assert.equal(resolverAtaque(14, 3, 15 + REACOES['guarda-subita'].defesa, 20).acerto, false);
  // Armadura Arcana: +4 na Defesa até o fim do combate.
  assert.equal(defesaNivel(base('arcanista', { DES: 1 }), 4), 17);
  // Postura Defensiva: +2.
  assert.equal(defesaNivel(base('monge', { DES: 2, SAB: 3 }), 2), 18);
});

/* ------------------------------------------------------------------ magias */

test('magias: Mísseis (1d4+1 por dardo, sem teste), Cone, Pulso e Golpe Espiritual (metade com a resistência), CD = 10 + 1 + INT', () => {
  assert.equal(danoMisseis([1, 2, 3]), 9);
  assert.equal(danoMisseis([4, 4, 4, 4]), 20); // aprimorado: +1 dardo
  assert.equal(danoMagia([3, 5], false, true), 8);
  assert.equal(danoMagia([3, 5], true, true), 4);
  assert.equal(danoMagia([6, 6, 6], true, true), 9); // Golpe Espiritual com Vontade
  assert.equal(cdDe(3, 3), 14);
  assert.equal(MAGIAS.length, 10);
  assert.equal(magiaPorId('cone-de-chamas').aprimoramentos.length, 2);
});

test('condições: Fraco −2, Debilitado −5, Ofuscado −2 nos ataques do inimigo', () => {
  assert.equal(penalidadeAtaque({ fraco: true }), -2);
  assert.equal(penalidadeAtaque({ fraco: true, debilitado: true }), -5);
  assert.equal(penalidadeAtaque({ ofuscado: true }), -2);
  assert.equal(penalidadeAtaque({}), 0);
});
