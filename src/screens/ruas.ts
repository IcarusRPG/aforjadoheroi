import RUAS from '../data/lateral/ato2-ruas.json';
import { registrarPulo } from '../dev/modo';
import { ASSETS, SFX_ATO2, src } from '../core/assets';
import { aparenciaDoHeroi, ligarBusto } from '../core/aparencia';
import { audio, type LoopAmbiente } from '../core/audio';
import { importar } from '../core/carregar';
import { forcarD20, rolarD20 } from '../core/dados';
import { animacoesReduzidas, atualizarCampanha, getEstado, marcarFlag, tremoresLigados } from '../core/estado';
import { etapaDoCapitulo, garantirEtapa } from '../core/etapas';
import { estadoProgresso, modoTeste, registrarGanchos } from '../core/ganchos';
import { bonusPericia, type IdPericia } from '../core/pericias';
import { darItem, mudarRelacao, pvMaxAtual, somarContador } from '../core/progresso';
import { irPara, type Tela } from '../core/telas';
import { ehToque, textos } from '../core/textos';
import { esperar, h } from '../core/ui';
import { camadaNumeros, mostrarNumero, textoDoNumero, type TipoNumero } from '../core/numeros';
import type { MotorLateral } from '../exploracao/lateral';
import { criarPalco, precisaEspelhar, type Palco } from '../narrativa/palco';
import { mostrarRolagem } from '../narrativa/rolagem';
import { proximaParteDoAto } from './fimCapitulo';
import { abrirMenuPausa } from './pausa';

/**
 * Fase 8 · Ato II, partes 3 e 4: as ruas de Fülmun em chamas e a passagem guardada pela Sentinela.
 * O motor lateral do Ato I (exploracao/lateral.ts) desenha e move, com a luz cheia (sem a escuridão da
 * tocha), o brilho do incêndio, as brasas e a fumaça; esta tela cuida das regras:
 * - Duas casas com gente presa (Vó Hulda e Tobias). Uma tela antes da porta, Audição CD 12 (passiva, uma
 *   vez, com o selo do dado). Sucesso: as batidas, a porta brilha e oferece "Salvar" ou "Seguir em frente".
 *   Falha: a porta fica como as outras (sem ponto de interação).
 * - Salvar é Atletismo (Hulda CD 12, Tobias CD 14). Sucesso: a porta cede, o morador aparece e agradece
 *   (item, flag, relação, aldeões salvos). Falha: 1d4 de dano do fogo, e dá para tentar de novo.
 * - Sem o LEVANTE: se o fogo levaria os PV a 0, o herói fica com 1 ("Você cambaleia, mas se levanta.").
 * - No terceiro painel começa a Parte 4 (a passagem): perto da Sentinela, "Aproximar-se em silêncio"
 *   (Furtividade CD 13; sucesso = emboscada) ou "Enfrentar"; depois, a batalha a2-sentinela.
 * - Save a cada painel (local lateral com x, y e painel) e no começo de cada parte.
 */

interface Porta {
  id: string; npc: string; x: number; y: number; audicao: number; raio: number; cdAudicao: number; cdAtletismo: number;
  figura: { x: number; y: number }; flag: string; item: string; qtd: number;
}
const D = RUAS as unknown as {
  altura: number; alturaHeroi: number; velocidade: number;
  paineis: { id: string; x: number; w: number; chao: [number, number] }[];
  limites: [number, number];
  partes: Record<string, { inicio: { x: number; y: number } }>;
  passagem: number;
  portas: Porta[];
  sentinela: { x: number; y: number; altura: number; quadro: number; aproximar: number; cd: number };
  focos: { x: number; y: number; r: number }[];
};
/** As cenas de cada porta (ato2-ruas.json). */
const CENAS: Record<string, { ouve: string; porta: string; salvo: string }> = {
  hulda: { ouve: 'a2m3-hulda-ouve', porta: 'a2m3-hulda-porta', salvo: 'a2m3-hulda-salva' },
  tobias: { ouve: 'a2m3-tobias-ouve', porta: 'a2m3-tobias-porta', salvo: 'a2m3-tobias-salvo' },
};
const NOME_PERICIA: Partial<Record<IdPericia, string>> = { audicao: 'Audição', atletismo: 'Atletismo', furtividade: 'Furtividade' };
/** O texto quando o fogo levaria os PV a 0 (sem LEVANTE nas ruas). */
const TEXTO_CAMBALEIA = 'Você cambaleia, mas se levanta.';

/** Dados de dano forçados nos testes. */
let danosForcados: number[] = [];
const rolarDano = (lados: number) => danosForcados.shift() ?? 1 + Math.floor(Math.random() * lados);

export function telaRuas(): Tela {
  const p = getEstado().personagem!;
  const c0 = getEstado().campanha;
  let parte = c0.parte === 4 ? 4 : 3;
  const comecoDaParte = c0.cena === 'inicio' || c0.local.tela !== 'lateral' || c0.local.x === undefined;

  // O calor do incêndio (uma vinheta laranja, tremulando) por cima do canvas, dentro da faixa do jogo.
  const calor = h('div', { class: 'ruas-calor', 'aria-hidden': 'true' });
  const jogoEl = h('div', { class: 'lateral-jogo' }, calor);
  const palcoEl = h('div', { class: 'lateral-palco' });
  const pv = h('p', { class: 'lateral-pv', 'aria-live': 'polite' });
  const busto = h('img', { class: 'lateral-busto', alt: '', hidden: true, draggable: 'false' });
  const aviso = h('p', { class: 'lateral-aviso', hidden: true, 'aria-live': 'polite' });
  const el = h('div', { class: `tela-lateral tela-ruas parte-${parte} entrando` }, jogoEl, pv, busto, aviso, palcoEl);

  let motor: MotorLateral | null = null;
  let palco: Palco | null = null;
  let cenaAberta: string | null = null;
  let saiu = false;
  let ocupado = false;
  let emAcao = false;
  let pronto = false;
  let fecharPausa: (() => void) | null = null;
  let loopFogo: LoopAmbiente | null = null;
  let timerMadeira = 0;
  let painelAtual = -1;
  /** O resultado de cada Audição (null = ainda não rolou), para os testes. */
  const audicoes: Record<string, boolean | null> = {};

  const pvMax = () => pvMaxAtual();
  const pvAtual = () => getEstado().campanha.pvAtual ?? pvMax();
  const mostrarPv = () => { pv.textContent = `PV ${pvAtual()}/${pvMax()}`; };
  const chave = (id: string) => `lateral:a2:${id}`;
  const feito = (id: string) => getEstado().campanha.coletados.includes(chave(id));
  const marcar = (id: string) => { if (!feito(id)) atualizarCampanha({ coletados: [...getEstado().campanha.coletados, chave(id)] }); };
  const temFlag = (f: string) => getEstado().campanha.flags.includes(f);

  const controles = new (class { c: import('../exploracao/controles').Controles | null = null; })();

  /* ------------------------------------------------------------ números, avisos e busto */

  function numeroNoHeroi(t: string, tipo: TipoNumero) {
    if (!motor) return;
    const camadaN = camadaNumeros(el);
    const q = motor.heroiNaTela();
    const c = camadaN.getBoundingClientRect();
    mostrarNumero(camadaN, { x: q.x - c.left, topo: q.topo - c.top, altura: q.altura, chave: 'heroi' }, t, tipo);
  }
  let timerAviso = 0;
  function avisar(texto: string, ms = 2800) {
    window.clearTimeout(timerAviso);
    aviso.textContent = texto;
    aviso.hidden = false;
    aviso.classList.remove('some');
    if (ms > 0) timerAviso = window.setTimeout(() => { aviso.classList.add('some'); timerAviso = window.setTimeout(() => { aviso.hidden = true; }, 350); }, ms);
  }
  function registrar(texto: string) {
    const c = getEstado().campanha;
    atualizarCampanha({ registro: [...(c.registro ?? []), { ato: c.ato, texto }] });
  }
  function bustoRapido(expressao: string, ms = 1400) {
    const cadeia = aparenciaDoHeroi(getEstado())!.bustos(expressao);
    ligarBusto(busto as HTMLImageElement, cadeia);
    busto.dataset.expressao = expressao;
    busto.classList.toggle('espelhado', precisaEspelhar(cadeia[0], 'heroi'));
    busto.hidden = false;
    busto.classList.remove('some');
    window.setTimeout(() => busto.classList.add('some'), ms);
    window.setTimeout(() => { busto.hidden = true; }, ms + 400);
  }

  /* ------------------------------------------------------------ falas por cima da fase */

  /** Abre uma cena de ato2-ruas.json por cima da rua; devolve a escolha feita (texto), se a cena tiver. */
  function falar(id: string): Promise<string | null> {
    return new Promise((ok) => {
      if (!motor || saiu) return ok(null);
      salvarPosicao();
      const antes = getEstado().campanha.caminho.length;
      cenaAberta = id;
      ocupado = true;
      motor.bloquear(true);
      controles.c?.habilitar(false);
      controles.c?.mostrarInteracao(false);
      el.classList.add('com-palco');
      palco?.destruir();
      palcoEl.replaceChildren();
      palco = criarPalco({ sobreMapa: true, aoBatalha: () => {}, aoFim: () => fechar(), aoMapa: () => fechar(), aoVoltar: () => fechar() });
      function fechar() {
        palco?.destruir();
        palco = null;
        palcoEl.replaceChildren();
        el.classList.remove('com-palco');
        cenaAberta = null;
        ocupado = false;
        motor?.bloquear(false);
        controles.c?.habilitar(true);
        mostrarPv();
        const passo = getEstado().campanha.caminho.slice(antes).reverse().find((q) => q.cena === id && q.escolha);
        ok(passo?.escolha ?? null);
      }
      palcoEl.append(palco.el);
      void palco.entrar(id, 'falas');
    });
  }

  /* ------------------------------------------------------------ testes e o fogo */

  /** Um teste de perícia com o selo do dado: a frase de antes e a de depois (que vai para o Diário). */
  async function teste(pericia: IdPericia, cd: number, f: { antes?: string; sucesso?: string; falha?: string } = {}) {
    const b = bonusPericia(p, pericia, 0);
    const titulo = NOME_PERICIA[pericia] ?? pericia;
    if (f.antes) avisar(f.antes, 0);
    const r = await mostrarRolagem(el, { titulo, d20: rolarD20(), partes: b.partes, alvo: cd, esperarToque: false, giroMs: modoTeste() ? 200 : 700 });
    const depois = r.sucesso ? f.sucesso : f.falha;
    if (depois) avisar(depois);
    else if (f.antes) aviso.hidden = true;
    registrar(`${titulo} (CD ${cd}): ${depois ?? (r.sucesso ? 'sucesso' : 'falha')}`);
    return r;
  }

  /** Dano do fogo (1d4). Sem LEVANTE: se fosse a 0, fica com 1 PV e se levanta. */
  function danoDoFogo(lados = 4): number {
    const dano = rolarDano(lados);
    const antes = pvAtual();
    const caiu = antes - dano <= 0;
    atualizarCampanha({ pvAtual: caiu ? 1 : antes - dano });
    audio.sfx('coracao-menos');
    if (tremoresLigados()) motor?.tremer();
    bustoRapido('dor');
    numeroNoHeroi(textoDoNumero('dano', dano), 'dano');
    mostrarPv();
    if (caiu) {
      motor?.textoSobre(TEXTO_CAMBALEIA, '#ffd2a1');
      window.setTimeout(() => avisar(TEXTO_CAMBALEIA, 3200), 900);
      registrar(TEXTO_CAMBALEIA);
    }
    return dano;
  }

  /* ------------------------------------------------------------ save */

  const painelDoX = (x: number) => D.paineis.findIndex((q) => x >= q.x && x < q.x + q.w);
  function salvarPosicao() {
    if (!motor) return;
    const { x, y } = motor.posicao();
    atualizarCampanha({ cena: null, local: { tela: 'lateral', x: Math.round(x), y: Math.round(y), painel: painelDoX(x) } });
  }
  /** O save do começo da parte (o Continuar do game over volta para cá). */
  function salvarInicioParte() {
    const c = getEstado().campanha;
    atualizarCampanha({ inicioParte: { parte, pv: c.pvAtual, flags: [...c.flags], coletados: [...c.coletados], contadores: { ...c.contadores } } });
  }

  /* ------------------------------------------------------------ as portas */

  type EstadoPorta = 'fechada' | 'ouvida' | 'aberta' | 'ignorada' | 'surda';
  function estadoPorta(q: Porta): EstadoPorta {
    if (temFlag(q.flag) || feito(`${q.id}:salvo`)) return 'aberta';
    if (feito(`${q.id}:seguiu`)) return 'ignorada';
    if (feito(`${q.id}:ouviu`)) return 'ouvida';
    if (feito(`${q.id}:surdo`)) return 'surda';
    return 'fechada';
  }
  /** A porta brilha enquanto tem gente presa e o herói ouviu. */
  function acenderMarcadores() {
    for (const q of D.portas) motor?.marcador(`porta-${q.id}`, q.x, q.y, estadoPorta(q) === 'ouvida');
  }
  const portaPerto = (x: number) => D.portas.find((q) => estadoPorta(q) === 'ouvida' && Math.abs(x - q.x) < q.raio) ?? null;

  async function ouvirPorta(q: Porta) {
    emAcao = true;
    motor?.bloquear(true);
    const r = await teste('audicao', q.cdAudicao, { sucesso: 'Você ouve batidas abafadas numa porta adiante.', falha: 'O estalar do fogo abafa tudo.' });
    audicoes[q.id] = r.sucesso;
    if (r.sucesso) {
      marcar(`${q.id}:ouviu`);
      audio.sfx('batidas-porta');
      window.setTimeout(() => { if (!saiu) audio.sfx('socorro-abafado'); }, 700);
      acenderMarcadores();
      await falar(CENAS[q.id].ouve);
    } else marcar(`${q.id}:surdo`);
    motor?.bloquear(false);
    emAcao = false;
  }

  /** Diante da porta: "Salvar" (Atletismo) ou "Seguir em frente". */
  async function diantePorta(q: Porta) {
    if (emAcao || ocupado) return;
    emAcao = true;
    marcar(`${q.id}:chegou`);
    controles.c?.mostrarInteracao(false);
    const escolha = await falar(CENAS[q.id].porta);
    if (escolha === 'Seguir em frente') {
      marcar(`${q.id}:seguiu`);
      acenderMarcadores();
      registrar(`Você seguiu em frente sem abrir a porta (${q.id === 'hulda' ? 'Vó Hulda' : 'Tobias'}).`);
    } else if (escolha === 'Salvar') {
      motor?.bloquear(true);
      const r = await teste('atletismo', q.cdAtletismo, {
        antes: 'Você joga o ombro contra a porta em chamas.',
        sucesso: 'A porta cede!',
        falha: 'A porta não cede, e o fogo te queima.',
      });
      if (r.sucesso) await salvar(q);
      else {
        audio.sfx('kick', { ganho: 0.4 });
        danoDoFogo(4);
        await esperar(modoTeste() ? 100 : 700);
        // A porta continua brilhando: o botão de interação deixa tentar de novo.
      }
      motor?.bloquear(false);
    }
    emAcao = false;
  }

  async function salvar(q: Porta) {
    audio.sfx('porta-arrombada');
    if (tremoresLigados()) motor?.tremer();
    marcar(`${q.id}:salvo`);
    marcarFlag(q.flag);
    acenderMarcadores();
    await motor?.figura(q.npc, { alpha: 1, ms: animacoesReduzidas() ? 0 : 900 });
    await falar(CENAS[q.id].salvo);
    darItem(q.item, q.qtd);
    audio.sfx('pegar-item');
    mudarRelacao(q.npc, 1);
    somarContador('aldeoes_salvos', 1);
  }

  /* ------------------------------------------------------------ a passagem (Parte 4) */

  function comecarParte4() {
    parte = 4;
    el.classList.remove('parte-3');
    el.classList.add('parte-4');
    atualizarCampanha({ parte: 4, momento: 'passagem', cena: null, checkpoint: null });
    salvarPosicao();
    salvarInicioParte();
  }

  async function sentinela() {
    if (!motor) return;
    emAcao = true;
    marcar('sentinela');
    motor.bloquear(true);
    const escolha = await falar('a2m4-sentinela');
    if (saiu || !motor) return;
    motor.bloquear(true);
    let emboscada = false;
    if (escolha === 'Aproximar-se em silêncio') {
      const r = await teste('furtividade', D.sentinela.cd, { antes: 'Você se aproxima devagar, pelas sombras do arco.' });
      emboscada = r.sucesso;
    }
    if (emboscada) marcarFlag('emboscada');
    registrar(emboscada ? 'Você pegou o sentinela de surpresa.' : 'O sentinela viu você chegar.');
    await falar(emboscada ? 'a2m4-emboscada' : 'a2m4-ouvido');
    if (saiu || !motor) return;
    motor.bloquear(true);
    salvarPosicao();
    atualizarCampanha({ cenaAntesDaBatalha: null });
    saiu = true;
    void irPara('batalha', {
      batalha: 'a2-sentinela', vitoria: 'a2m4-vitoria', derrota: 'a2m4-vitoria', retorno: 'capitulo', checkpoint: true, emboscada,
    }, { duracao: 700 });
  }

  /* ------------------------------------------------------------ a cada passo */

  async function aoMover(x: number) {
    if (!motor || ocupado || emAcao || saiu) return;
    const painel = painelDoX(x);
    if (painel !== painelAtual) { painelAtual = painel; salvarPosicao(); }
    // O fogo: mais alto perto dos incêndios.
    if (loopFogo) {
      const d = Math.min(...D.focos.map((f) => Math.abs(f.x - x)));
      loopFogo.ganho(0.18 + 0.5 * Math.max(0, 1 - d / 650), 300);
    }
    if (parte === 3) {
      for (const q of D.portas) {
        const est = estadoPorta(q);
        if (est === 'fechada' && x >= q.audicao && x < q.x) return void ouvirPorta(q);
        if (est === 'ouvida' && Math.abs(x - q.x) < q.raio * 0.6 && !feito(`${q.id}:chegou`)) return void diantePorta(q);
      }
      if (x >= D.passagem) {
        comecarParte4();
        emAcao = true;
        await falar('a2m4-inicio');
        emAcao = false;
        return;
      }
    } else if (!feito('sentinela') && x >= D.sentinela.aproximar) return void sentinela();
    controles.c?.mostrarInteracao(parte === 3 && !!portaPerto(x));
  }

  async function interagir() {
    if (!motor || ocupado || emAcao) return;
    const q = portaPerto(motor.posicao().x);
    if (q) await diantePorta(q);
  }

  function pular() {
    if (!motor || ocupado || emAcao) return;
    if (motor.pular()) audio.sfx('kick', { ganho: 0.35 });
  }

  function agendarMadeira() {
    window.clearTimeout(timerMadeira);
    timerMadeira = window.setTimeout(() => {
      if (saiu) return;
      audio.sfx('madeira-desabando', { ganho: 0.45 });
      agendarMadeira();
    }, 8000 + Math.random() * 7000);
  }

  /** MODO DEV: "Pular a cena atual" pula a parte (a próxima começa). */
  const tirarPulo = registrarPulo(() => { if (saiu) return false; saiu = true; proximaParteDoAto(); return true; });

  function abrirPausa() {
    if (fecharPausa || ocupado) return;
    motor?.bloquear(true);
    controles.c?.habilitar(false);
    fecharPausa = abrirMenuPausa({ aoFechar: () => { fecharPausa = null; motor?.bloquear(false); controles.c?.habilitar(true); } });
  }

  /* ------------------------------------------------------------ ganchos de teste */

  registrarGanchos({
    avancar: () => palco?.tocar(),
    teleportar: (x: number, y?: number) => motor?.teleportar(x, y ?? motor.posicao().y),
    andarAte: (x: number, y?: number) => motor?.teleportar(x, y ?? motor.posicao().y),
    pular: () => pular(),
    interagir: () => void interagir(),
    forceDano: (v: number[]) => { danosForcados = [...v]; },
    forceRoll: (v: number[]) => forcarD20(v),
    state: () => {
      const l = motor?.estado() ?? null;
      return {
        ...estadoProgresso(),
        tela: 'ruas',
        parte,
        momento: getEstado().campanha.momento ?? null,
        cena: cenaAberta,
        digitando: palco?.digitando() ?? false,
        escolhas: palco?.escolhasVisiveis() ?? [],
        ocupado: ocupado || emAcao,
        pronto,
        x: l ? Math.round(l.x) : null,
        painel: l ? painelDoX(l.x) : null,
        pv: pvAtual(),
        pvMax: pvMax(),
        portas: Object.fromEntries(D.portas.map((q) => [q.id, estadoPorta(q)])),
        audicoes: { ...audicoes },
        figuras: l?.figuras ?? [],
        marcadores: l?.marcadores ?? [],
        fogo: l?.fogo ?? null,
        luz: l?.luz ?? null,
        lateral: l,
        interacao: controles.c ? !controles.c.botaoInteragir.hidden : false,
        busto: busto.hidden ? null : busto.dataset.expressao,
        aviso: aviso.hidden ? null : aviso.textContent,
        registro: getEstado().campanha.registro ?? [],
      };
    },
  });

  return {
    el,
    aoEntrar() {
      void (async () => {
        const sons = audio.carregarEfeitos([...SFX_ATO2]);
        await garantirEtapa(etapaDoCapitulo(), el);
        await sons;
        if (saiu) return;
        if (getEstado().campanha.pvAtual === null) atualizarCampanha({ pvAtual: pvMax() });
        if (comecoDaParte) salvarInicioParte();
        mostrarPv();
        const { Controles } = await importar(() => import('../exploracao/controles'));
        controles.c = new Controles({
          raiz: el, toque: ehToque(), rotuloInteragir: textos.cenas.continuar, rotuloPausa: textos.cenas.pausa,
          aoInteragir: () => void interagir(), aoPausar: abrirPausa, aoPular: pular, rotuloPular: 'PULAR', teclaPular: 'Espaço',
        });
        controles.c.habilitar(false);
        const pac = await importar(() => import('../exploracao/pacote'));
        const urls: Record<string, string> = { heroi: src(await aparenciaDoHeroi(getEstado())!.lateralResolvida()) };
        for (const q of D.paineis) urls[`painel-${q.id}`] = src(`img/lateral/${q.id}.webp`);
        urls['figura-vo-hulda'] = src(ASSETS.chibi('vo-hulda'));
        urls['figura-tobias'] = src(ASSETS.chibi('tobias'));
        urls['figura-sentinela'] = src(ASSETS.chibi('sentinela-karuun'));
        const l = getEstado().campanha.local;
        const ini = !comecoDaParte && l.x !== undefined ? { x: l.x, y: l.y ?? D.partes[String(parte)].inicio.y } : D.partes[String(parte)].inicio;
        const [hulda, tobias] = D.portas;
        const s = D.sentinela;
        motor = await pac.criarMotorLateral({
          container: jogoEl, paineis: D.paineis, urls, altura: D.altura, alturaHeroi: D.alturaHeroi, velocidade: D.velocidade,
          frente: [], pocas: [], inicio: ini, limites: D.limites, reduzidas: animacoesReduzidas(),
          figuras: [
            { id: 'vo-hulda', x: hulda.figura.x, y: hulda.figura.y, altura: D.alturaHeroi * 0.82, quadro: 0, alpha: estadoPorta(hulda) === 'aberta' ? 1 : 0, respirar: true },
            { id: 'tobias', x: tobias.figura.x, y: tobias.figura.y, altura: D.alturaHeroi * 0.9, quadro: 0, alpha: estadoPorta(tobias) === 'aberta' ? 1 : 0, respirar: true },
            { id: 'sentinela', x: s.x, y: s.y, altura: s.altura, quadro: s.quadro, respirar: true },
          ],
          fogo: { focos: D.focos },
        });
        if (saiu) { motor.destruir(); return; }
        motor.bloquear(true);
        motor.definirEntrada(() => controles.c?.vetor() ?? { x: 0, y: 0 });
        // Luz cheia: o incêndio ilumina a rua (sem a escuridão da tocha do Ato I).
        motor.luz({ raio: 0, ambiente: 1 });
        acenderMarcadores();
        audio.tocarMusica(ASSETS.musica('invasao'), 2000, { ganho: 0.5 });
        loopFogo = audio.loopAmbiente('fogo-loop', 0.3, 1500);
        agendarMadeira();
        requestAnimationFrame(() => el.classList.remove('entrando'));
        if (comecoDaParte) {
          await esperar(modoTeste() ? 150 : 600);
          if (saiu) return;
          atualizarCampanha({ cena: null });
          salvarPosicao();
          await falar(parte === 4 ? 'a2m4-inicio' : 'a2m3-inicio');
          if (saiu) return;
        }
        motor.aoMover((x) => void aoMover(x));
        motor.bloquear(false);
        controles.c.habilitar(true);
        pronto = true;
      })();
    },
    aoSair() {
      tirarPulo();
      saiu = true;
      window.clearTimeout(timerMadeira);
      window.clearTimeout(timerAviso);
      palco?.destruir();
      fecharPausa?.();
      loopFogo?.parar(600);
      controles.c?.destruir();
      motor?.destruir();
      motor = null;
      document.querySelectorAll('.modal-fundo, .rolagem-fundo').forEach((m) => m.remove());
    },
  };
}
