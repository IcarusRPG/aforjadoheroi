/**
 * Fase 6D · gatilho `tempestade` (só em combate de verdade):
 * - rabisco: com o dedo/mouse pressionado sobre o fundo da batalha, 1.500 px de caminho em até 3 s e
 *   pelo menos 8 mudanças bruscas de direção (mais de 90°);
 * - sacudir: aceleração acima de 15 m/s², 3 vezes em até 1,5 s (sem pedir permissão no iPhone).
 *
 * Arquivo puro (sem imports): os testes de unidade importam direto.
 */

interface PontoT { x: number; y: number; t: number }

export const CAMINHO_MINIMO = 1500;
export const JANELA_RABISCO = 3000;
export const VIRADAS_MINIMAS = 8;
/** Trecho mínimo (px) para medir a direção (tremidas pequenas do dedo não contam como virada). */
const TRECHO = 24;

export class DetectorRabisco {
  private pts: PontoT[] = [];
  private ativo = false;

  apertar(x: number, y: number, t: number): void { this.pts = [{ x, y, t }]; this.ativo = true; }
  soltar(): void { this.ativo = false; this.pts = []; }

  /** Mais um ponto do arrasto; true quando o rabisco fecha a conta. */
  mover(x: number, y: number, t: number): boolean {
    if (!this.ativo) return false;
    this.pts.push({ x, y, t });
    while (this.pts.length > 2 && t - this.pts[0].t > JANELA_RABISCO) this.pts.shift();
    return this.avaliar();
  }

  private avaliar(): boolean {
    const p = this.pts;
    let caminho = 0;
    for (let i = 1; i < p.length; i++) caminho += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
    if (caminho < CAMINHO_MINIMO) return false;
    // Direções em trechos de ~24 px; uma virada = mais de 90° entre dois trechos seguidos.
    const direcoes: number[] = [];
    let base = p[0];
    for (let i = 1; i < p.length; i++) {
      if (Math.hypot(p[i].x - base.x, p[i].y - base.y) < TRECHO) continue;
      direcoes.push(Math.atan2(p[i].y - base.y, p[i].x - base.x));
      base = p[i];
    }
    let viradas = 0;
    for (let i = 1; i < direcoes.length; i++) {
      let d = Math.abs(direcoes[i] - direcoes[i - 1]);
      if (d > Math.PI) d = 2 * Math.PI - d;
      if (d > Math.PI / 2) viradas++;
    }
    return viradas >= VIRADAS_MINIMAS;
  }
}

export const ACELERACAO_MINIMA = 15;
export const JANELA_SACUDIDA = 1500;

export class DetectorSacudida {
  private picos: number[] = [];
  private acima = false;
  /** `aceleracao` em m/s² (módulo, sem a gravidade); true na 3ª sacudida em 1,5 s. */
  medir(aceleracao: number, t: number): boolean {
    const forte = aceleracao > ACELERACAO_MINIMA;
    // Um pico conta uma vez: precisa baixar antes de contar de novo.
    if (forte && !this.acima) {
      this.picos.push(t);
      this.picos = this.picos.filter((x) => t - x <= JANELA_SACUDIDA);
      if (this.picos.length >= 3) { this.picos = []; this.acima = true; return true; }
    }
    this.acima = forte;
    return false;
  }
}
