/**
 * Fase 6D · gatilho `circulos`: andar em círculos no mapa de exploração. Soma a rotação da direção do
 * movimento do herói; passando de 5 voltas (1.800°) no mesmo sentido, em até 25 s e dentro de um raio
 * de 4 tiles, dispara. Zera se o herói parar por mais de 2 s ou inverter o sentido.
 *
 * Arquivo puro (sem imports): os testes de unidade importam direto.
 */

/** Um tile do mapa, em pixels do mapa (os mapas de Füllmun e do templo usam ~48 px por passo). */
export const TILE = 48;
export const RAIO_MAXIMO = 4 * TILE;
export const VOLTAS = 5;
export const JANELA_CIRCULOS = 25_000;
export const PARADA_MAXIMA = 2000;
/** Movimento mínimo (px do mapa) para medir a direção. */
const PASSO = 6;
/**
 * Inverter o sentido = virar para o lado contrário mais que isto (somado, sem ser compensado por viradas
 * no sentido das voltas). Um degrau do caminho calculado (tocar para andar) vira 90° para o outro lado e
 * volta logo: não zera.
 */
const TOLERANCIA_CONTRARIA = 100 * Math.PI / 180;

/** Uma virada maior que isto (de uma amostra para a outra) é dar meia-volta, não girar. */
const MEIA_VOLTA = 150 * Math.PI / 180;

interface Amostra { t: number; giro: number; x: number; y: number }

export class DetectorCirculos {
  private amostras: Amostra[] = [];
  private ultimo: { x: number; y: number } | null = null;
  private direcao: number | null = null;
  private sentido = 0;
  private contraria = 0;
  private ultimoMovimento = 0;

  zerar(): void {
    this.amostras = [];
    this.direcao = null;
    this.sentido = 0;
    this.contraria = 0;
  }

  /** Posição do herói (px do mapa) no instante `t` (ms); true quando completa as 5 voltas. */
  posicao(x: number, y: number, t: number): boolean {
    if (!this.ultimo) { this.ultimo = { x, y }; this.ultimoMovimento = t; return false; }
    const dx = x - this.ultimo.x, dy = y - this.ultimo.y;
    if (Math.hypot(dx, dy) < PASSO) {
      if (t - this.ultimoMovimento > PARADA_MAXIMA) this.zerar();
      return false;
    }
    this.ultimo = { x, y };
    this.ultimoMovimento = t;
    const dir = Math.atan2(dy, dx);
    if (this.direcao === null) { this.direcao = dir; return false; }
    let giro = dir - this.direcao;
    while (giro > Math.PI) giro -= 2 * Math.PI;
    while (giro < -Math.PI) giro += 2 * Math.PI;
    this.direcao = dir;
    // Reto, ou meia-volta (ir e voltar no mesmo caminho): não é girar para lado nenhum.
    if (Math.abs(giro) < 1e-3 || Math.abs(giro) > MEIA_VOLTA) { this.amostras.push({ t, giro: 0, x, y }); return this.avaliar(t); }
    const s = Math.sign(giro);
    if (this.sentido === 0) this.sentido = s;
    if (s !== this.sentido) {
      this.contraria += Math.abs(giro);
      if (this.contraria > TOLERANCIA_CONTRARIA) {
        // Inverteu o sentido: recomeça a contar a partir daqui, no sentido novo.
        this.zerar();
        this.direcao = dir;
        this.sentido = s;
        return false;
      }
    } else {
      this.contraria = Math.max(0, this.contraria - Math.abs(giro));
    }
    // Rotação líquida: a virada contrária desconta (um zigue-zague não soma voltas).
    this.amostras.push({ t, giro: giro * this.sentido, x, y });
    return this.avaliar(t);
  }

  /** Graus somados na janela (para os testes). */
  get graus(): number { return Math.round((this.amostras.reduce((s, a) => s + a.giro, 0) * 180) / Math.PI); }

  private avaliar(t: number): boolean {
    while (this.amostras.length && t - this.amostras[0].t > JANELA_CIRCULOS) this.amostras.shift();
    const total = this.amostras.reduce((s, a) => s + a.giro, 0);
    if (total < VOLTAS * 2 * Math.PI) return false;
    const cx = this.amostras.reduce((s, a) => s + a.x, 0) / this.amostras.length;
    const cy = this.amostras.reduce((s, a) => s + a.y, 0) / this.amostras.length;
    const longe = this.amostras.some((a) => Math.hypot(a.x - cx, a.y - cy) > RAIO_MAXIMO);
    if (longe) {
      // Voltas largas demais (andou pelo mapa): esquece a metade mais antiga e continua.
      this.amostras.splice(0, Math.ceil(this.amostras.length / 2));
      return false;
    }
    this.zerar();
    return true;
  }
}
