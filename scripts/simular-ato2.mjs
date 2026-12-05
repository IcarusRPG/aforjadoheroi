// Fase 8 · simulação de balanceamento das 4 batalhas do Ato II (Sentinela, Kusarikku, arqueiros, Bashmu).
//
// O herói de nível 3 de cada classe com os atributos padrão do MODO DEV (chave 3, CON 2, mais 1) e as
// escolhas sugeridas da Fase 6G (escolhasPadrao), sem itens (salvo onde dito), com uma política simples.
// Os inimigos vêm dos JSON de src/data/inimigos/ (as regras especiais são as de src/screens/batalha.ts).
//
//   node scripts/simular-ato2.mjs            (1000 batalhas por classe e por cenário)
//   node scripts/simular-ato2.mjs --n 5000
//
// Saída: a tabela de vitórias por classe (isoladas e em cadeia 2→3→4 com os PV e PM carregados).

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REACOES, cdDe, curaFolego, curaFolegoFe, curaToque, dadosDevastador, dadosFurtivo, danoGolpe, danoMisseis, defesaNivel, escolhasPadrao,
  limitePunicao, perfilAtaque, periciaNivel, pmNivel, pvNivel, reacoesDo, resolverAtaque,
} from '../src/regras/nivel3.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const N = Number(process.argv[process.argv.indexOf('--n') + 1]) || 1000;
const CACHE = {};
const inimigo = (id) => structuredClone(CACHE[id] ??= JSON.parse(readFileSync(path.join(ROOT, 'src', 'data', 'inimigos', `${id}.json`), 'utf8')));

/* ---------------------------------------------------------------- dados */
const d = (lados) => 1 + Math.floor(Math.random() * lados);
const rolar = (qtd, lados) => Array.from({ length: qtd }, () => d(lados));
const soma = (a) => a.reduce((t, x) => t + x, 0);
function lerDado(t) {
  const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(t);
  return { qtd: Number(m[1]), lados: Number(m[2]), mod: Number(m[3] ?? 0) };
}

/* ---------------------------------------------------------------- o herói */
const CHAVE = { guerreiro: 'FOR', paladino: 'CAR', ladino: 'DES', monge: 'SAB', arcanista: 'INT' };
export const CLASSES = Object.keys(CHAVE);
const PERICIA_ATR = { luta: 'FOR', reflexos: 'DES', enganacao: 'CAR', iniciativa: 'DES', fortitude: 'CON' };

export function criarHeroi(classe) {
  const a = { FOR: 0, DES: 0, CON: 0, INT: 0, SAB: 0, CAR: 0 };
  a[CHAVE[classe]] = 3;
  a.CON = 2;
  a[CHAVE[classe] === 'DES' ? 'SAB' : 'DES'] = 1;
  const e = escolhasPadrao(classe, a, null);
  const b = { classe, nivel: 3, atributos: a, pmRaca: 0, periciaOrigem: null, bonus: { pv: 0, pm: 0, defesa: 0 }, escolhas: e };
  const pericia = (id) => { const n = periciaNivel(b, id, PERICIA_ATR[id]); return n.metade + n.atributo + n.treino + n.poderes; };
  const perfil = perfilAtaque(b);
  return {
    classe, e, a, perfil,
    pvMax: pvNivel(b), pmMax: pmNivel(b), defesa: defesaNivel(b),
    luta: pericia('luta') + (perfil.atributo !== 'FOR' ? a[perfil.atributo] - a.FOR : 0),
    reflexos: pericia('reflexos'), enganacao: pericia('enganacao'), iniciativa: pericia('iniciativa'),
    tem: (p) => e.poderes.includes(p),
    reacoes: reacoesDo(e),
  };
}

/* ---------------------------------------------------------------- uma batalha */
/**
 * @param o.itens curas na mochila ('2d4'…), usadas na luta com PV ≤ 25%
 * @param o.finta usar o "Fingir desequilíbrio" contra o Bashmu
 * @param o.emboscada o herói age primeiro e o inimigo começa surpreso
 */
export function batalha(H, ids, o) {
  let pv = o.pv ?? H.pvMax;
  let pm = o.pm ?? H.pmMax;
  const itens = [...(o.itens ?? [])];
  const usados = new Set();
  let armadura = 0;
  const ini = ids.map((id, k) => {
    const x = inimigo(id);
    // Ajuste para calibrar: { pv, bonus } (bonus = o do primeiro ataque).
    const aj = o.ajuste?.[id];
    if (aj?.pv) x.pv = aj.pv;
    if (aj?.bonus !== undefined) Object.values(x.ataques)[0].bonus = aj.bonus;
    return { k, x, pv: x.pv, pvMax: x.pv, ativo: true, turnos: 0, escudoUsado: false, furioso: false, isca: null, exposto: false,
      proximoSopro: x.sopro?.primeiro ?? 0, surpreso: !!o.emboscada, deseq: false, pasmo: false, agiu: false, desprevenido: false };
  });
  // Iniciativa (empate: maior bônus; persistindo, o herói).
  const ordem = [{ id: 'h', v: d(20) + H.iniciativa, b: H.iniciativa }, ...ini.map((i) => ({ id: i, v: d(20) + i.x.iniciativa, b: i.x.iniciativa }))]
    .sort((a, b) => b.v - a.v || b.b - a.b || (a.id === 'h' ? -1 : b.id === 'h' ? 1 : 0));
  if (o.emboscada || o.heroiPrimeiro) ordem.unshift(...ordem.splice(ordem.findIndex((x) => x.id === 'h'), 1));
  const ativos = () => ini.filter((i) => i.ativo);
  const defesaDe = (i) => i.x.defesa - (i.surpreso ? 2 : 0) - (i.deseq ? i.x.golpeEsmagador?.penalidadeDefesa ?? 4 : 0) - (i.desprevenido || (H.tem('surpreender') && !i.agiu) ? 5 : 0);
  const ferir = (i, n) => {
    i.pv -= n;
    if (i.pv <= 0) i.ativo = false;
    else if (i.x.furia && !i.furioso && i.pv * 2 < i.pvMax) i.furioso = true;
  };
  const alvo = () => ativos().sort((a, b) => a.pv - b.pv)[0];

  function atacar(i) {
    const golpes = [{ arma: H.perfil.armas[0], soma: true }];
    if (H.classe === 'ladino' && H.perfil.armas[1]) golpes.push({ arma: H.perfil.armas[1], soma: false });
    let devastador = H.tem('golpe-devastador') && pm >= 4;
    if (devastador) pm -= 2;
    let furtivo = false;
    for (const [k, g] of golpes.entries()) {
      if (!i.ativo) break;
      const bonus = H.luta + (i.exposto ? 5 : 0);
      const margem = g.arma.margem - (i.exposto ? 2 : 0);
      const r = resolverAtaque(d(20), bonus, defesaDe(i), margem);
      if (r.acerto && i.x.escudo && !i.escudoUsado) { i.escudoUsado = true; i.desprevenido = false; continue; }
      if (r.acerto) {
        let dano = danoGolpe({ dados: rolar(g.arma.qtd, g.arma.lados), atributo: H.perfil.danoAtributo, somaAtributo: g.soma, extra: H.perfil.danoExtra, critico: r.critico, mult: g.arma.mult });
        if (k === 0 && devastador) dano += soma(rolar(dadosDevastador(3), g.arma.lados));
        if (H.classe === 'ladino' && !furtivo && g.arma.agil && (i.desprevenido || (H.tem('surpreender') && !i.agiu))) { furtivo = true; dano += soma(rolar(dadosFurtivo(3), 6)); }
        ferir(i, dano);
        // Punição Consagrada (1 PM: +1d6), guardando 2 PM para a cura.
        if (H.classe === 'paladino' && i.ativo && pm >= 3) { pm -= limitePunicao(3, false); ferir(i, d(6)); }
        // Golpe Atordoante (2 PM): Fortitude contra a CD ou Pasmo.
        if (H.tem('golpe-atordoante') && i.ativo && !i.pasmo && pm >= 2) { pm -= 2; if (d(20) + (i.x.fortitude ?? 0) < cdDe(3, H.a.SAB)) i.pasmo = true; }
      }
      i.desprevenido = false;
    }
  }

  function turnoHeroi() {
    // Curas: o fôlego (movimento) e os itens/toque (ação) com PV baixos.
    const baixo = () => pv <= H.pvMax * 0.4;
    if (baixo() && H.classe === 'guerreiro' && !usados.has('folego')) { usados.add('folego'); pv = Math.min(H.pvMax, pv + curaFolego(d(8), 3, H.a.CON)); }
    if (baixo() && H.tem('folego-da-fe') && !usados.has('folego-fe') && pm >= 2) { usados.add('folego-fe'); pm -= 2; pv = Math.min(H.pvMax, pv + curaFolegoFe(d(8), 3)); }
    if (pv <= H.pvMax * 0.25 && itens.length) { const it = itens.shift(); const dd = lerDado(it); pv = Math.min(H.pvMax, pv + soma(rolar(dd.qtd, dd.lados)) + dd.mod); return; }
    if (baixo() && H.classe === 'paladino' && !usados.has('toque') && pm >= 2) { usados.add('toque'); pm -= 2; pv = Math.min(H.pvMax, pv + curaToque(rolar(1, 8), H.a.CAR)); return; }
    const i = alvo();
    // Bashmu: fingir quando ele não está exposto (e o sopro não vem agora); atacar quando está.
    if (o.finta && i.x.sopro && !i.exposto && !i.isca) {
      if (d(20) + H.enganacao >= 13) i.isca = 'sucesso'; else i.isca = 'falha';
      return;
    }
    if (H.classe === 'arcanista') {
      // Armadura Arcana no começo; depois Mísseis (com Magia Potente se der).
      if (!armadura && pm >= 1 && o.armadura !== false) { pm -= 1; armadura = 4; return; }
      if (pm >= 3) { pm -= 3; ferir(i, danoMisseis(rolar(3, 4)) + d(6)); return; }
      if (pm >= 1) { pm -= 1; ferir(i, danoMisseis(rolar(3, 4))); return; }
    }
    atacar(i);
  }

  let reacaoUsada = false;
  function turnoInimigo(i) {
    i.surpreso = false;
    i.deseq = false;
    i.agiu = true;
    if (i.pasmo) { i.pasmo = false; i.turnos++; return; }
    const n = i.turnos + 1;
    i.turnos++;
    const extraFuria = i.furioso ? i.x.furia.danoExtra : 0;
    if (i.x.sopro && !i.isca && n >= i.proximoSopro) {
      const s = i.x.sopro;
      const dd = lerDado(s.dano);
      const bruto = Math.max(1, soma(rolar(dd.qtd, dd.lados)) + dd.mod + extraFuria);
      pv -= d(20) + H.reflexos >= s.cd ? Math.floor(bruto / 2) : bruto;
      i.proximoSopro = n + s.cada;
      return;
    }
    const atq = Object.values(i.x.ataques)[0];
    const ge = i.x.golpeEsmagador;
    const esm = !!ge && n % ge.cada === 0;
    const isca = i.isca;
    i.isca = null;
    const d20 = d(20);
    const total = d20 + atq.bonus + (isca === 'sucesso' ? -5 : isca === 'falha' ? 2 : 0);
    let def = H.defesa + armadura;
    let acerto = d20 !== 1 && (d20 === 20 || total >= def);
    // Reação (Escudo Arcano etc.): se o bônus faz errar e há PM.
    if (acerto && d20 !== 20 && !reacaoUsada) {
      const r = H.reacoes.find((id) => pm >= REACOES[id].custo + 1 && total < def + REACOES[id].defesa);
      if (r) { pm -= REACOES[r].custo; reacaoUsada = true; def += REACOES[r].defesa; acerto = total >= def; }
    }
    if (acerto) {
      const dd = lerDado(atq.dano);
      const base = Math.max(1, soma(rolar(dd.qtd, dd.lados)) + dd.mod + (esm ? ge.danoExtra : 0) + extraFuria);
      pv -= base * (d20 >= (i.x.margemCritico ?? 20) ? 2 : 1);
    }
    if (esm) i.deseq = true;
    if (isca === 'sucesso') i.exposto = true;
  }

  for (let rodada = 0; rodada < 60; rodada++) {
    for (const t of ordem) {
      if (pv <= 0 || !ativos().length) break;
      if (t.id === 'h') {
        reacaoUsada = false;
        turnoHeroi();
        for (const i of ini) i.exposto = false;
      } else if (t.id.ativo) turnoInimigo(t.id);
    }
    if (pv <= 0) return { vitoria: false, pv: 0, pm, itens };
    if (!ativos().length) return { vitoria: true, pv, pm, itens };
  }
  return { vitoria: false, pv, pm, itens };
}

/* ---------------------------------------------------------------- cenários */
const ITENS_RESGATE = ['2d4', '1d6', '1d6'];
const pct = (n) => `${Math.round((n / N) * 100)}%`;

export function rodar(ajuste = {}) {
  const linhas = [];
  for (const classe of CLASSES) {
    const H = criarHeroi(classe);
    const c = { sent: 0, sentEmb: 0, kus: 0, arq: 0, bas: 0, basFinta: 0, basItens: 0, basMelhor: 0, cadeia: 0, cadeiaItens: 0, pvAntesBas: 0 };
    // A política contra o Bashmu: só atacar ou fingir e atacar, a que vencer mais nesta classe.
    let comFinta = 0, semFinta = 0;
    for (let k = 0; k < 1000; k++) { comFinta += +batalha(H, ['bashmu'], { ajuste, finta: true }).vitoria; semFinta += +batalha(H, ['bashmu'], { ajuste }).vitoria; }
    const finta = comFinta > semFinta;
    c.politica = finta ? 'finta' : 'ataque';
    for (let k = 0; k < N; k++) {
      if (batalha(H, ['sentinela-karuun'], { ajuste }).vitoria) c.sent++;
      if (batalha(H, ['sentinela-karuun'], { ajuste, emboscada: true }).vitoria) c.sentEmb++;
      if (batalha(H, ['kusarikku'], { ajuste }).vitoria) c.kus++;
      if (batalha(H, ['lahmu', 'lahamu'], { ajuste, heroiPrimeiro: true }).vitoria) c.arq++;
      if (batalha(H, ['bashmu'], { ajuste }).vitoria) c.bas++;
      if (batalha(H, ['bashmu'], { ajuste, finta: true }).vitoria) c.basFinta++;
      if (batalha(H, ['bashmu'], { ajuste, finta, itens: ITENS_RESGATE }).vitoria) c.basItens++;
      if (batalha(H, ['bashmu'], { ajuste, finta }).vitoria) c.basMelhor++;
      // Cadeia 2 → 3 → 4: os PV e PM não voltam. Com itens: a mochila dos resgates, usada só na luta.
      for (const comItens of [false, true]) {
        let r = batalha(H, ['kusarikku'], { ajuste });
        if (!r.vitoria) continue;
        r = batalha(H, ['lahmu', 'lahamu'], { ajuste, heroiPrimeiro: true, pv: r.pv, pm: r.pm });
        if (!r.vitoria) continue;
        if (!comItens) c.pvAntesBas += r.pv;
        // Com itens: entre as batalhas, no menu, cura o que der antes do Bashmu (o que sobrar vai para a luta).
        let pvB = r.pv;
        const mochila = comItens ? [...ITENS_RESGATE] : [];
        while (mochila.length && pvB <= H.pvMax - 4) { const dd = lerDado(mochila.shift()); pvB = Math.min(H.pvMax, pvB + soma(rolar(dd.qtd, dd.lados)) + dd.mod); }
        r = batalha(H, ['bashmu'], { ajuste, finta, pv: pvB, pm: r.pm, itens: mochila });
        if (r.vitoria) c[comItens ? 'cadeiaItens' : 'cadeia']++;
      }
    }
    linhas.push({ classe, pvMax: H.pvMax, pmMax: H.pmMax, defesa: H.defesa, luta: H.luta, ...c });
  }
  return linhas;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const l = rodar();
  console.log(`${N} batalhas por classe e por cenário\n`);
  console.log('| Classe | PV/PM/Def/Ataque | Sentinela | Sentinela (emboscada) | Kusarikku | Arqueiros | Bashmu (só ataca) | Bashmu (com finta) | Bashmu (melhor política) | Bashmu (melhor + itens) | Cadeia 2→3→4 | Cadeia com itens |');
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const x of l) {
    console.log(`| ${x.classe} | ${x.pvMax}/${x.pmMax}/${x.defesa}/+${x.luta} | ${pct(x.sent)} | ${pct(x.sentEmb)} | ${pct(x.kus)} | ${pct(x.arq)} | ${pct(x.bas)} | ${pct(x.basFinta)} | ${pct(x.basMelhor)} (${x.politica}) | ${pct(x.basItens)} | ${pct(x.cadeia)} | ${pct(x.cadeiaItens)} |`);
  }
  const media = (k) => pct(l.reduce((t, x) => t + x[k], 0) / l.length);
  console.log(`| **média** | | ${media('sent')} | ${media('sentEmb')} | ${media('kus')} | ${media('arq')} | ${media('bas')} | ${media('basFinta')} | ${media('basMelhor')} | ${media('basItens')} | ${media('cadeia')} | ${media('cadeiaItens')} |`);
}
