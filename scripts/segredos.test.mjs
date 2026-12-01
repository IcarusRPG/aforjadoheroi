// Fase 6D: os detectores dos 12 segredos de Alétris (puros, sem DOM).
//
//   node --test scripts/segredos.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DetectorEstrela, ehEstrela, reconhecer } from '../src/segredos/detectores/estrela.ts';
import { DetectorRabisco, DetectorSacudida } from '../src/segredos/detectores/tempestade.ts';
import { DetectorCirculos } from '../src/segredos/detectores/circulos.ts';
import { DetectorKonami, passoDaTecla } from '../src/segredos/detectores/konami.ts';
import { ehNomeDeAletris } from '../src/segredos/detectores/nome.ts';
import { DetectorToques } from '../src/segredos/detectores/artho.ts';
import { DetectorParede } from '../src/segredos/detectores/alcapao.ts';
import { DetectorTrocas } from '../src/segredos/detectores/dado.ts';
import { DetectorPaciencia } from '../src/segredos/detectores/paciencia.ts';
import { ehMeiaNoite } from '../src/segredos/detectores/meiaNoite.ts';
import { DetectorDefesa } from '../src/segredos/detectores/defesa.ts';
import { venceuCom1Pv } from '../src/segredos/detectores/umPv.ts';

/* ------------------------------------------------------------------ geradores de traço */

/** Gerador pseudoaleatório com semente (os testes não mudam de uma rodada para a outra). */
function aleatorio(semente) {
  let s = semente >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/** Estrela de 5 pontas num traço só, começando na ponta `inicio`, girada, com tremor do dedo. */
function estrela({ cx = 300, cy = 300, raio = 100, rotacao = 0, inicio = 0, sentido = 1, tremor = 0, semente = 1 } = {}) {
  const r = aleatorio(semente);
  const pontas = Array.from({ length: 6 }, (_v, i) => {
    const k = (inicio + sentido * 2 * i) % 5;
    const a = ((-90 + 72 * ((k + 5) % 5)) * Math.PI) / 180 + rotacao;
    return { x: cx + raio * Math.cos(a), y: cy + raio * Math.sin(a) };
  });
  const pts = [];
  for (let i = 0; i < 5; i++) {
    for (let t = 0; t < 1; t += 0.05) {
      pts.push({
        x: pontas[i].x + t * (pontas[i + 1].x - pontas[i].x) + (r() - 0.5) * tremor,
        y: pontas[i].y + t * (pontas[i + 1].y - pontas[i].y) + (r() - 0.5) * tremor,
      });
    }
  }
  pts.push(pontas[5]);
  return pts;
}

const circulo = (raio = 120, voltas = 1) => Array.from({ length: 80 * voltas + 1 }, (_v, i) => {
  const a = (i / 80) * 2 * Math.PI;
  return { x: 300 + raio * Math.cos(a), y: 300 + raio * Math.sin(a) };
});
const linha = (x0, y0, x1, y1, n = 40) => Array.from({ length: n + 1 }, (_v, i) => ({ x: x0 + ((x1 - x0) * i) / n, y: y0 + ((y1 - y0) * i) / n }));
function rabiscoAleatorio(semente, n = 60) {
  const r = aleatorio(semente);
  const pts = [{ x: 300, y: 300 }];
  for (let i = 0; i < n; i++) {
    const u = pts[pts.length - 1];
    pts.push({ x: Math.max(0, Math.min(600, u.x + (r() - 0.5) * 160)), y: Math.max(0, Math.min(600, u.y + (r() - 0.5) * 160)) });
  }
  return pts;
}

/* ------------------------------------------------------------------ estrela */

test('estrela: aceita estrelas em tamanhos, rotações, pontas e sentidos diferentes', () => {
  let n = 0;
  for (const raio of [70, 110, 200]) {
    for (const graus of [0, 17, 45, 90, 144, 200, 300]) {
      for (const inicio of [0, 2, 3]) {
        for (const sentido of [1, -1]) {
          const pts = estrela({ raio, rotacao: (graus * Math.PI) / 180, inicio, sentido, tremor: raio * 0.08, semente: ++n });
          assert.ok(ehEstrela(pts), `devia aceitar: raio ${raio}, ${graus}°, ponta ${inicio}, sentido ${sentido} (${JSON.stringify(reconhecer(pts))})`);
        }
      }
    }
  }
});

test('estrela: rejeita círculos, rabiscos, linhas e estrelas pequenas demais', () => {
  assert.equal(ehEstrela(circulo()), false, 'círculo');
  assert.equal(ehEstrela(circulo(150, 2)), false, 'dois círculos');
  assert.equal(ehEstrela(linha(100, 300, 500, 300)), false, 'linha');
  assert.equal(ehEstrela(linha(100, 100, 500, 500)), false, 'diagonal');
  assert.equal(ehEstrela([...linha(100, 300, 500, 300), ...linha(500, 300, 100, 305)]), false, 'vai e volta');
  for (let s = 1; s <= 40; s++) assert.equal(ehEstrela(rabiscoAleatorio(s)), false, `rabisco ${s}`);
  // Menos de 120 px de largura não vale (um toque tremido não vira estrela).
  assert.equal(ehEstrela(estrela({ raio: 50 })), false, 'estrela de 95 px');
});

test('estrela: o detector só avalia o traço com o dedo pressionado', () => {
  const d = new DetectorEstrela();
  const pts = estrela({ raio: 120 });
  d.apertar(pts[0].x, pts[0].y);
  for (const p of pts.slice(1)) d.mover(p.x, p.y);
  assert.equal(d.soltar(), true);
  // Sem apertar, mover não monta traço nenhum.
  for (const p of pts) d.mover(p.x, p.y);
  assert.equal(d.soltar(), false);
});

/* ------------------------------------------------------------------ tempestade */

test('tempestade: um arrastar normal não dispara; um rabisco forte dispara', () => {
  const d = new DetectorRabisco();
  // Arrastar comum: um deslize longo e reto, ida e volta devagar.
  d.apertar(0, 300, 0);
  let disparou = false;
  for (let i = 1; i <= 120; i++) disparou ||= d.mover(i * 8, 300 + Math.sin(i / 10) * 20, i * 16);
  assert.equal(disparou, false, 'deslize reto');
  d.soltar();
  // Ida e volta lenta (mais de 3 s): não junta 1.500 px na janela.
  d.apertar(100, 300, 0);
  for (let i = 1; i <= 400; i++) disparou ||= d.mover(100 + 300 * Math.abs(Math.sin(i / 60)), 300, i * 30);
  assert.equal(disparou, false, 'vai e vem devagar');
  d.soltar();
  // Rabisco: zigue-zague rápido de 200 px por perna, 12 pernas em ~1 s.
  d.apertar(100, 300, 0);
  let t = 0;
  for (let perna = 0; perna < 12 && !disparou; perna++) {
    for (let k = 1; k <= 10; k++) {
      t += 8;
      const x = perna % 2 === 0 ? 100 + k * 20 : 300 - k * 20;
      disparou ||= d.mover(x, 300 + perna * 3, t);
    }
  }
  assert.equal(disparou, true, 'rabisco');
});

test('tempestade: sacudir 3 vezes em 1,5 s dispara; 2 vezes, ou espaçadas, não', () => {
  const s = new DetectorSacudida();
  const picos = (ts) => ts.some((t) => [s.medir(20, t), s.medir(2, t + 40)][0]);
  assert.equal(picos([0, 600]), false);
  assert.equal(picos([5000, 6000, 7000]), false);
  assert.equal(picos([10000, 10400, 10800]), true);
});

/* ------------------------------------------------------------------ círculos */

/** Herói andando (a 150 px/s, como no mapa) por uma lista de pontos, amostrado a 60 quadros por segundo. */
function andar(det, caminho, t0 = 0) {
  let t = t0;
  let disparou = false;
  for (let i = 1; i < caminho.length; i++) {
    const a = caminho[i - 1], b = caminho[i];
    const passos = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 2.5));
    for (let k = 1; k <= passos; k++) {
      t += 16.7;
      disparou ||= det.posicao(a.x + ((b.x - a.x) * k) / passos, a.y + ((b.y - a.y) * k) / passos, t);
    }
  }
  return { disparou, t };
}

test('círculos: 5 voltas pequenas no mesmo sentido disparam', () => {
  const d = new DetectorCirculos();
  const volta = Array.from({ length: 33 }, (_v, i) => ({ x: 500 + 70 * Math.cos((i / 32) * 2 * Math.PI), y: 500 + 70 * Math.sin((i / 32) * 2 * Math.PI) }));
  const caminho = Array.from({ length: 6 }, () => volta).flat();
  assert.equal(andar(d, caminho).disparou, true);
});

test('círculos: andar normalmente pelo mapa não dispara', () => {
  const d = new DetectorCirculos();
  const r = aleatorio(7);
  // 3 minutos de passeio: vai até um ponto, para um pouco, vira para outro…
  const caminho = [{ x: 1200, y: 700 }];
  for (let i = 0; i < 60; i++) caminho.push({ x: 200 + r() * 2000, y: 200 + r() * 1000 });
  assert.equal(andar(d, caminho).disparou, false, 'passeio');
  // Ida e volta no mesmo corredor (inverte o sentido o tempo todo).
  const corredor = Array.from({ length: 30 }, (_v, i) => ({ x: i % 2 ? 900 : 600, y: 500 + (i % 4) * 10 }));
  assert.equal(andar(d, corredor).disparou, false, 'corredor');
  // Voltas grandes demais (raio de 8 tiles) não contam.
  const grande = Array.from({ length: 6 * 32 + 1 }, (_v, i) => ({ x: 1000 + 380 * Math.cos((i / 32) * 2 * Math.PI), y: 600 + 380 * Math.sin((i / 32) * 2 * Math.PI) }));
  assert.equal(andar(new DetectorCirculos(), grande).disparou, false, 'voltas largas');
  // Tocar para andar: o caminho em degraus (direita, cima, direita, cima…) indo e voltando no mesmo canto.
  const escada = [];
  for (let ida = 0; ida < 12; ida++) {
    for (let k = 0; k < 5; k++) {
      const base = ida % 2 ? 4 - k : k;
      escada.push({ x: 500 + base * 30, y: 500 - base * 30 }, { x: 500 + (base + (ida % 2 ? 0 : 1)) * 30, y: 500 - base * 30 });
    }
  }
  assert.equal(andar(new DetectorCirculos(), escada).disparou, false, 'escada de ida e volta');
});

test('círculos: parar mais de 2 s ou inverter o sentido zera a contagem', () => {
  const volta = (s) => Array.from({ length: 33 }, (_v, i) => ({ x: 500 + 70 * Math.cos((s * i / 32) * 2 * Math.PI), y: 500 + 70 * Math.sin((s * i / 32) * 2 * Math.PI) }));
  // 3 voltas num sentido + 3 no outro: nunca chega a 5 no mesmo sentido.
  const d = new DetectorCirculos();
  assert.equal(andar(d, [...volta(1), ...volta(1), ...volta(1), ...volta(-1), ...volta(-1), ...volta(-1)]).disparou, false);
  // 3 voltas, parado 3 s, mais 3 voltas: não dispara.
  const e = new DetectorCirculos();
  const r1 = andar(e, [...volta(1), ...volta(1), ...volta(1)]);
  for (let t = r1.t; t < r1.t + 3000; t += 100) e.posicao(570, 500, t);
  assert.equal(andar(e, [...volta(1), ...volta(1), ...volta(1)], r1.t + 3000).disparou, false);
});

/* ------------------------------------------------------------------ konami, nome e os outros */

test('konami: teclado e toque, com até 2 s entre os passos', () => {
  const seq = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  const k = new DetectorKonami();
  assert.equal(seq.map((t, i) => k.passo(passoDaTecla(t), i * 300)).at(-1), true);
  const lento = new DetectorKonami();
  assert.equal(seq.map((t, i) => lento.passo(passoDaTecla(t), i * 2500)).some(Boolean), false);
  const toque = new DetectorKonami();
  const passos = ['cima', 'cima', 'baixo', 'baixo', 'esquerda', 'direita', 'esquerda', 'direita', 'logo', 'logo'];
  assert.equal(passos.map((p, i) => toque.passo(p, i * 500)).at(-1), true);
  // Um passo errado no meio não fecha o código.
  const errado = new DetectorKonami();
  assert.equal(['cima', 'cima', 'baixo', 'esquerda', 'baixo', 'esquerda', 'direita', 'esquerda', 'direita', 'b', 'a'].map((p, i) => errado.passo(p, i * 100)).some(Boolean), false);
});

test('nome: aceita "ALÉTRIS", "aletris" e " Alétris "', () => {
  for (const n of ['ALÉTRIS', 'aletris', ' Alétris ', 'Alétris']) assert.equal(ehNomeDeAletris(n), true, n);
  for (const n of ['Aletrís x', 'Alet', 'Alétria', '']) assert.equal(ehNomeDeAletris(n), false, n);
});

test('artho, alcapao, dado, paciencia, meia-noite, defesa e 1pv', () => {
  const a = new DetectorToques();
  assert.equal([0, 300, 600, 900, 1200, 1500, 1800].map((t) => a.tocar(t)).at(-1), true);
  assert.equal([0, 900, 1800, 2700, 3600, 4500, 5400].map((t) => new DetectorToques().tocar(t)).some(Boolean), false);

  const p = new DetectorParede();
  let n = 0;
  for (let i = 0; i < 10; i++) { n += p.quadro(8881, 8880, true) ? 1 : 0; p.quadro(8930, 8880, false); }
  assert.equal(n, 1, '10 batidas, afastando entre elas');
  const colado = new DetectorParede();
  assert.equal(Array.from({ length: 50 }, () => colado.quadro(8880, 8880, true)).some(Boolean), false, 'empurrar sem se afastar conta uma vez só');

  const d = new DetectorTrocas();
  d.inicio('azul');
  assert.equal(['vermelho', 'azul', 'vermelho', 'azul', 'vermelho', 'azul', 'vermelho'].map((c, i) => d.escolher(c, i * 500)).at(-1), true);
  const lento = new DetectorTrocas();
  lento.inicio('azul');
  assert.equal(['vermelho', 'azul', 'vermelho', 'azul', 'vermelho', 'azul', 'vermelho'].map((c, i) => lento.escolher(c, i * 2000)).some(Boolean), false);

  const pc = new DetectorPaciencia();
  for (let s = 0; s < 179; s++) assert.equal(pc.passar(1000, true), false);
  pc.mexeu();
  for (let s = 0; s < 100; s++) pc.passar(1000, false);
  assert.equal(pc.segundos, 0, 'com o MENU aberto ou a aba escondida não conta');
  let disparou = false;
  for (let s = 0; s < 180; s++) disparou ||= pc.passar(1000, true);
  assert.equal(disparou, true);

  assert.equal(ehMeiaNoite(new Date(2026, 11, 1, 0, 0, 10)), true);
  assert.equal(ehMeiaNoite(new Date(2026, 11, 1, 0, 5, 59)), true);
  assert.equal(ehMeiaNoite(new Date(2026, 11, 1, 0, 6, 0)), false);
  assert.equal(ehMeiaNoite(new Date(2026, 11, 1, 23, 59, 0)), false);

  const df = new DetectorDefesa();
  assert.deepEqual(['aguardar', 'aguardar', 'aguardar', 'aguardar'].map((c) => df.turno(c)), [false, false, true, false]);
  const atacou = new DetectorDefesa();
  assert.equal(['bicuda', 'aguardar', 'aguardar', 'aguardar'].map((c) => atacou.turno(c)).some(Boolean), false);

  assert.equal(venceuCom1Pv({ vitoria: true, treino: false, pv: 1 }), true);
  assert.equal(venceuCom1Pv({ vitoria: true, treino: true, pv: 1 }), false);
  assert.equal(venceuCom1Pv({ vitoria: false, treino: false, pv: 1 }), false);
  assert.equal(venceuCom1Pv({ vitoria: true, treino: false, pv: 2 }), false);
});
