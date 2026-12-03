import Phaser from 'phaser';
import type { Motor } from './motor';

/**
 * Fase 6E · a transformação na Forja (no mapa do Salão), com o herói parado no pedestal, de frente:
 * 1. (0,8 s) a luz se intensifica e o sprite comum fica branco por inteiro;
 * 2. (1,2 s) o sprite branco se desfaz em partículas douradas que sobem, enquanto o sprite da classe se
 *    forma de baixo para cima (uma máscara que sobe, com uma linha de luz na borda);
 * 3. (0,6 s) um clarão curto e um anel de luz no chão; o herói novo dá um passo à frente.
 * A câmera aproxima durante tudo e volta no fim. Com animações reduzidas: um crossfade de 1 s.
 *
 * `aoTrocar` é chamado no instante em que a folha nova passa a valer (o save grava a roupa nova).
 */

export interface EtapaTransformacao { etapa: 'branco' | 'formando' | 'clarao' | 'fim'; progresso: number }

const PROF_EFEITO = 300_010;

function texturas(cena: Phaser.Scene) {
  if (!cena.textures.exists('transf-faisca')) {
    const c = cena.textures.createCanvas('transf-faisca', 8, 8)!;
    const ctx = c.getContext();
    const g = ctx.createRadialGradient(4, 4, 0, 4, 4, 4);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, 8);
    c.refresh();
  }
  if (!cena.textures.exists('transf-luz')) {
    const c = cena.textures.createCanvas('transf-luz', 128, 128)!;
    const ctx = c.getContext();
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    c.refresh();
  }
}

const tween = (cena: Phaser.Scene, cfg: Phaser.Types.Tweens.TweenBuilderConfig) =>
  new Promise<void>((ok) => cena.tweens.add({ ...cfg, onComplete: () => ok() }));
const pausa = (cena: Phaser.Scene, ms: number) => new Promise<void>((ok) => cena.time.delayedCall(ms, () => ok()));

export async function transformar(m: Motor, chaveNova: string, o: {
  reduzidas: boolean;
  cor?: number;
  aoTrocar: () => void;
  aoEtapa?: (e: EtapaTransformacao) => void;
  /** Para os testes: para em cada etapa até `continuar` (fotos de início, meio e fim). */
  esperarEtapa?: (e: EtapaTransformacao['etapa']) => Promise<void>;
}): Promise<void> {
  const cena = m.cena;
  const heroi = m.heroi;
  const cor = o.cor ?? 0xffd25a;
  texturas(cena);
  m.virar('baixo');
  heroi.anims.stop();
  const quadro = heroi.frame.name;
  const base = { x: heroi.x, y: heroi.y, escala: heroi.scaleX, ox: heroi.originX, oy: heroi.originY, prof: heroi.depth };
  // O novo, já posicionado, invisível até a sua vez.
  const novo = cena.add.sprite(base.x, base.y, chaveNova, 0).setOrigin(base.ox, base.oy).setScale(base.escala).setDepth(base.prof + 0.2).setAlpha(0);
  const etapa = async (e: EtapaTransformacao['etapa'], progresso = 0) => {
    o.aoEtapa?.({ etapa: e, progresso });
    if (o.esperarEtapa) await o.esperarEtapa(e);
  };

  if (o.reduzidas) {
    // Animações reduzidas: crossfade simples de 1 s.
    await etapa('formando', 0.5);
    await Promise.all([tween(cena, { targets: heroi, alpha: 0, duration: 1000 }), tween(cena, { targets: novo, alpha: 1, duration: 1000 })]);
    m.vestirFolha(chaveNova);
    heroi.setAlpha(1);
    novo.destroy();
    o.aoTrocar();
    await etapa('fim', 1);
    return;
  }

  const altura = heroi.displayHeight;
  const topo = base.y - altura * base.oy;
  const pes = topo + altura;
  m.zoomPara(1.35, 900);

  // 1. A luz se intensifica e o corpo fica branco (uma cópia branca por cima, que acende).
  const halo = cena.add.image(base.x, base.y - altura * 0.45, 'transf-luz').setBlendMode(Phaser.BlendModes.ADD).setTint(cor)
    .setDisplaySize(altura * 1.6, altura * 2).setAlpha(0).setDepth(PROF_EFEITO);
  const branco = cena.add.sprite(base.x, base.y, heroi.texture.key, quadro).setOrigin(base.ox, base.oy).setScale(base.escala)
    .setDepth(base.prof + 0.1).setTintFill(0xffffff).setAlpha(0);
  await etapa('branco', 0);
  await Promise.all([
    tween(cena, { targets: branco, alpha: 1, duration: 800, ease: 'Sine.easeIn' }),
    tween(cena, { targets: halo, alpha: 0.9, duration: 800 }),
  ]);
  await etapa('branco', 1);
  heroi.setAlpha(0);

  // 2. O branco se desfaz em faíscas que sobem; o novo se forma de baixo para cima (máscara + linha de luz).
  const forma = cena.make.graphics({}, false);
  const desenhar = (k: number) => {
    const y = pes - (altura + 4) * k;
    forma.clear().fillStyle(0xffffff).fillRect(base.x - altura, y, altura * 2, pes - y + 4);
    return y;
  };
  desenhar(0);
  const mascaraNovo = forma.createGeometryMask();
  const mascaraBranco = forma.createGeometryMask();
  mascaraBranco.setInvertAlpha(true);
  novo.setMask(mascaraNovo).setAlpha(1);
  branco.setMask(mascaraBranco);
  const linha = cena.add.rectangle(base.x, pes, heroi.displayWidth * 1.3, 2, 0xfff3c4).setBlendMode(Phaser.BlendModes.ADD).setDepth(PROF_EFEITO + 1);
  const faiscas = cena.add.particles(0, 0, 'transf-faisca', {
    x: { min: base.x - heroi.displayWidth * 0.35, max: base.x + heroi.displayWidth * 0.35 },
    y: { min: topo, max: pes },
    speedY: { min: -70, max: -30 },
    speedX: { min: -12, max: 12 },
    lifespan: { min: 700, max: 1300 },
    scale: { start: 0.9, end: 0 },
    alpha: { start: 1, end: 0 },
    tint: [0xffd25a, 0xffe9a0, 0xfff3c4, cor],
    blendMode: Phaser.BlendModes.ADD,
    frequency: 18,
    quantity: 2,
  }).setDepth(PROF_EFEITO + 2);
  const prog = { k: 0 };
  const formar = (ate: number, duracao: number) => tween(cena, {
    targets: prog, k: ate, duration: duracao, ease: ate < 1 ? 'Sine.easeIn' : 'Sine.easeOut',
    onUpdate: () => {
      const y = desenhar(prog.k);
      linha.setY(y).setAlpha(prog.k < 0.97 ? 1 : 0);
      // As faíscas saem só do que ainda é branco (acima da linha).
      faiscas.updateConfig({ y: { min: topo, max: Math.max(topo + 1, y) } });
      o.aoEtapa?.({ etapa: 'formando', progresso: prog.k });
    },
  });
  await etapa('formando', 0);
  // Em duas metades (a do meio é a foto do meio nos testes).
  await formar(0.5, 600);
  await etapa('formando', 0.5);
  await formar(1, 600);
  faiscas.stop();
  linha.destroy();
  branco.destroy();
  novo.clearMask(true);
  mascaraBranco.destroy();

  // 3. Clarão, anel de luz no chão; a folha nova passa a valer e o herói dá um passo à frente.
  m.vestirFolha(chaveNova);
  heroi.setAlpha(1);
  novo.destroy();
  o.aoTrocar();
  await etapa('clarao', 0);
  cena.cameras.main.flash(220, 255, 244, 214);
  const anel = cena.add.ellipse(base.x, pes, 20, 8).setStrokeStyle(3, cor, 1).setFillStyle(cor, 0.15).setBlendMode(Phaser.BlendModes.ADD).setDepth(base.prof - 1);
  void tween(cena, { targets: anel, scaleX: 9, scaleY: 9, alpha: 0, duration: 600, ease: 'Cubic.easeOut' }).then(() => anel.destroy());
  void tween(cena, { targets: halo, alpha: 0, duration: 600 }).then(() => halo.destroy());
  heroi.anims.play('andar-baixo', true);
  await tween(cena, { targets: heroi, y: base.y + 10, duration: 520, ease: 'Sine.easeOut', onUpdate: () => heroi.setDepth(heroi.y) });
  heroi.anims.stop();
  m.virar('baixo');
  m.zoomPara(1, 900);
  await pausa(cena, 300);
  cena.time.delayedCall(1500, () => faiscas.destroy());
  await etapa('fim', 1);
}
