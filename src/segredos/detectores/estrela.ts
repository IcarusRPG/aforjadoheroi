/**
 * Fase 6D · gatilho `estrela`: uma estrela de 5 pontas desenhada num traço só (dedo ou mouse).
 *
 * Reconhecedor "$1 Unistroke" (Wobbrock, Wilson e Li, 2007), sem dependências: o traço é reamostrado
 * em 64 pontos, girado pelo "ângulo indicativo" (do centro ao primeiro ponto), escalado (uniforme, para
 * não deformar linhas) e comparado com os modelos pela distância média entre os pontos, na melhor
 * rotação de ±45°. A estrela só vale se o melhor modelo for uma estrela com pontuação ≥ 0,80, o traço
 * tiver ≥ 120 px de largura, terminar perto de onde começou e tiver pelo menos 4 bicos.
 *
 * Arquivo puro (sem imports): os testes de unidade importam direto.
 */

export interface Ponto { x: number; y: number }

const N = 64;
const TAM = 250;
const MEIA_DIAGONAL = 0.5 * Math.sqrt(2 * TAM * TAM);
const GRAU = Math.PI / 180;
const PHI = 0.5 * (-1 + Math.sqrt(5));

export const LIMIAR_ESTRELA = 0.8;
export const LARGURA_MINIMA = 120;

const comprimento = (pts: Ponto[]) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0);

function reamostrar(entrada: Ponto[], n = N): Ponto[] {
  const pts = entrada.map((p) => ({ ...p }));
  const passo = comprimento(pts) / (n - 1);
  if (!(passo > 0)) return Array.from({ length: n }, () => ({ ...pts[0] }));
  const novos: Ponto[] = [{ ...pts[0] }];
  let acumulado = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (acumulado + d >= passo && d > 0) {
      const k = (passo - acumulado) / d;
      const q = { x: pts[i - 1].x + k * (pts[i].x - pts[i - 1].x), y: pts[i - 1].y + k * (pts[i].y - pts[i - 1].y) };
      novos.push(q);
      pts.splice(i, 0, q);
      acumulado = 0;
    } else acumulado += d;
  }
  while (novos.length < n) novos.push({ ...pts[pts.length - 1] });
  return novos.slice(0, n);
}

const centro = (pts: Ponto[]): Ponto => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });

function girar(pts: Ponto[], ang: number): Ponto[] {
  const c = centro(pts);
  const cos = Math.cos(ang), sin = Math.sin(ang);
  return pts.map((p) => ({ x: (p.x - c.x) * cos - (p.y - c.y) * sin + c.x, y: (p.x - c.x) * sin + (p.y - c.y) * cos + c.y }));
}

export function caixa(pts: Ponto[]) {
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  return { x: x0, y: y0, largura: Math.max(...xs) - x0, altura: Math.max(...ys) - y0 };
}

function normalizar(entrada: Ponto[]): Ponto[] {
  let pts = reamostrar(entrada);
  const c = centro(pts);
  pts = girar(pts, -Math.atan2(c.y - pts[0].y, c.x - pts[0].x));
  const b = caixa(pts);
  const k = TAM / Math.max(b.largura, b.altura, 1e-6);
  pts = pts.map((p) => ({ x: p.x * k, y: p.y * k }));
  const c2 = centro(pts);
  return pts.map((p) => ({ x: p.x - c2.x, y: p.y - c2.y }));
}

const distanciaMedia = (a: Ponto[], b: Ponto[]) => a.reduce((s, p, i) => s + Math.hypot(p.x - b[i].x, p.y - b[i].y), 0) / a.length;

function distanciaNoMelhorAngulo(pts: Ponto[], modelo: Ponto[]): number {
  let a = -45 * GRAU, b = 45 * GRAU;
  let x1 = PHI * a + (1 - PHI) * b, f1 = distanciaMedia(girar(pts, x1), modelo);
  let x2 = (1 - PHI) * a + PHI * b, f2 = distanciaMedia(girar(pts, x2), modelo);
  while (Math.abs(b - a) > 2 * GRAU) {
    if (f1 < f2) { b = x2; x2 = x1; f2 = f1; x1 = PHI * a + (1 - PHI) * b; f1 = distanciaMedia(girar(pts, x1), modelo); }
    else { a = x1; x1 = x2; f1 = f2; x2 = (1 - PHI) * a + PHI * b; f2 = distanciaMedia(girar(pts, x2), modelo); }
  }
  return Math.min(f1, f2);
}

/* ---------- modelos ---------- */

const poligono = (cantos: Ponto[]): Ponto[] => {
  const r: Ponto[] = [];
  for (let i = 0; i < cantos.length - 1; i++) for (let k = 0; k < 8; k++) {
    const t = k / 8;
    r.push({ x: cantos[i].x + t * (cantos[i + 1].x - cantos[i].x), y: cantos[i].y + t * (cantos[i + 1].y - cantos[i].y) });
  }
  r.push(cantos[cantos.length - 1]);
  return r;
};
const pontas = (n: number, passo: number, sentido = 1): Ponto[] =>
  Array.from({ length: n + 1 }, (_v, i) => {
    const a = (-90 + sentido * (360 / n) * ((i * passo) % n)) * GRAU;
    return { x: 100 * Math.cos(a), y: 100 * Math.sin(a) };
  });
const circulo = (sentido: number): Ponto[] => Array.from({ length: 65 }, (_v, i) => {
  const a = (-90 + sentido * (360 / 64) * i) * GRAU;
  return { x: 100 * Math.cos(a), y: 100 * Math.sin(a) };
});

const MODELOS: { nome: string; pts: Ponto[] }[] = [
  { nome: 'estrela', pts: poligono(pontas(5, 2, 1)) },
  { nome: 'estrela', pts: poligono(pontas(5, 2, -1)) },
  { nome: 'circulo', pts: circulo(1) },
  { nome: 'circulo', pts: circulo(-1) },
  { nome: 'pentagono', pts: poligono(pontas(5, 1, 1)) },
  { nome: 'pentagono', pts: poligono(pontas(5, 1, -1)) },
  { nome: 'triangulo', pts: poligono(pontas(3, 1, 1)) },
  { nome: 'triangulo', pts: poligono(pontas(3, 1, -1)) },
  { nome: 'quadrado', pts: poligono([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }, { x: 0, y: 0 }]) },
  { nome: 'linha', pts: poligono([{ x: 0, y: 0 }, { x: 200, y: 0 }]) },
  { nome: 'vai-e-volta', pts: poligono([{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 0, y: 10 }]) },
  { nome: 'zigue-zague', pts: poligono([{ x: 0, y: 0 }, { x: 40, y: 100 }, { x: 80, y: 0 }, { x: 120, y: 100 }, { x: 160, y: 0 }, { x: 200, y: 100 }]) },
  { nome: 'v', pts: poligono([{ x: 0, y: 0 }, { x: 50, y: 100 }, { x: 100, y: 0 }]) },
].map((m) => ({ nome: m.nome, pts: normalizar(m.pts) }));

/** Bicos do traço: pontos (já reamostrados) onde a direção vira mais de 100°. */
function bicos(entrada: Ponto[]): number {
  const pts = reamostrar(entrada);
  const viradas: number[] = [];
  for (let i = 2; i < pts.length - 2; i++) {
    const a = Math.atan2(pts[i].y - pts[i - 2].y, pts[i].x - pts[i - 2].x);
    const b = Math.atan2(pts[i + 2].y - pts[i].y, pts[i + 2].x - pts[i].x);
    let d = Math.abs(b - a);
    if (d > Math.PI) d = 2 * Math.PI - d;
    viradas.push(d);
  }
  let n = 0;
  for (let i = 0; i < viradas.length; i++) {
    if (viradas[i] < 100 * GRAU) continue;
    // Um bico ocupa alguns pontos seguidos: conta só o pico.
    if (i > 0 && viradas[i - 1] >= 100 * GRAU) continue;
    n++;
  }
  return n;
}

export interface Reconhecimento { nome: string; pontuacao: number }

/** O modelo mais parecido com o traço e a pontuação (0 a 1). */
export function reconhecer(traco: Ponto[]): Reconhecimento {
  if (traco.length < 8) return { nome: 'nada', pontuacao: 0 };
  const pts = normalizar(traco);
  let melhor = { nome: 'nada', d: Infinity };
  for (const m of MODELOS) {
    const d = distanciaNoMelhorAngulo(pts, m.pts);
    if (d < melhor.d) melhor = { nome: m.nome, d };
  }
  return { nome: melhor.nome, pontuacao: 1 - melhor.d / MEIA_DIAGONAL };
}

/** O traço é uma estrela de 5 pontas (em qualquer tamanho e rotação, a partir de 120 px de largura)? */
export function ehEstrela(traco: Ponto[]): boolean {
  if (traco.length < 10) return false;
  const b = caixa(traco);
  if (b.largura < LARGURA_MINIMA) return false;
  // Fechada: termina perto de onde começou (até 35% do tamanho).
  const ini = traco[0], fim = traco[traco.length - 1];
  if (Math.hypot(fim.x - ini.x, fim.y - ini.y) > 0.35 * Math.max(b.largura, b.altura)) return false;
  if (bicos(traco) < 4) return false;
  const r = reconhecer(traco);
  return r.nome === 'estrela' && r.pontuacao >= LIMIAR_ESTRELA;
}

/** Acompanha um traço com o dedo/mouse pressionado; `soltar` diz se ele foi uma estrela. */
export class DetectorEstrela {
  private traco: Ponto[] = [];
  private ativo = false;
  apertar(x: number, y: number): void { this.traco = [{ x, y }]; this.ativo = true; }
  mover(x: number, y: number): void {
    if (!this.ativo) return;
    const u = this.traco[this.traco.length - 1];
    if (Math.hypot(x - u.x, y - u.y) >= 2) this.traco.push({ x, y });
    // Um traço enorme (o dedo parado andando pelo mapa) não vira estrela: guarda só o fim.
    if (this.traco.length > 1500) this.traco.splice(0, this.traco.length - 1500);
  }
  /** Dedo levantado: era uma estrela? */
  soltar(): boolean {
    if (!this.ativo) return false;
    this.ativo = false;
    const r = ehEstrela(this.traco);
    this.traco = [];
    return r;
  }
  cancelar(): void { this.ativo = false; this.traco = []; }
}
