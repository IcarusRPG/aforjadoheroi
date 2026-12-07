import REGIOES from '../data/regioes.json';
import { aparenciaDoHeroi } from '../core/aparencia';
import { ASSETS, SFX_ATO2, SFX_CAPITULO, SFX_FASE4, src, type NomeSfx } from '../core/assets';
import { audio } from '../core/audio';
import { lerDado, rolar, rolarD20 } from '../core/dados';
import { atributosDe, atualizarCampanha, getEstado, marcarFlag } from '../core/estado';
import { estadoProgresso, registrarGanchos } from '../core/ganchos';
import { atributosFicha, baseFicha, bonusPericia, defesaDe, nivelDe, pvAntesDaForjaDe, type IdPericia } from '../core/pericias';
import { ITENS_DEF, curarCom, darItem, encontrarCriatura, mudarRelacao, pmAtual, pmMaxAtual, pvMaxAtual, qtdItem, somarContador } from '../core/progresso';
import { definirTempoReacao, perguntarReacao, tempoReacao } from '../core/reacao';
import {
  MAGIAS, REACOES, cdDe, curaFolego, curaFolegoFe, curaToque, custoToque, dadosDevastador, dadosFurtivo, dadosToque, danoGolpe, danoMagia, danoMisseis,
  atributoLuta, limitePunicao, penalidadeAtaque, perfilAtaque, pmSurto, reacoesDo, resolverAtaque, type Arma, type Magia,
} from '../regras/nivel3';
import { irPara, type Tela } from '../core/telas';
import { fmt, textos } from '../core/textos';
import { botao, botaoMenu, esperar, h } from '../core/ui';
import { carregarFolha, SpriteBatalha } from '../batalha/sprite';
import { INIMIGOS, batalhaPorId, type AtaqueDados, type DadosBatalha, type DadosInimigo } from '../batalha/inimigos';
import { avaliar, mostrarRolagem } from '../narrativa/rolagem';
import { criarDado } from '../narrativa/dado';
import { abrirMenuPausa } from './pausa';
import { dica as dicaTutorial } from '../core/tutorial';
import { alvoDoElemento, camadaNumeros, mostrarNumero, textoDoNumero, type TipoNumero } from '../core/numeros';
import { segredosDaBatalha } from '../segredos/ligar';
import { aguardarBencaos } from '../segredos/registro';
import { ofertaPena, temPena } from '../segredos/pena';

/**
 * Batalha no estilo Final Fantasy VI: até 3 inimigos à esquerda (em formação escalonada, virados para a
 * direita), o herói à direita, janela de comandos embaixo, mensagem no topo e a ordem dos turnos numa
 * faixa. Tudo vem dos dados: src/data/batalhas/*.json e src/data/inimigos/*.json.
 *
 * Regras (sistema Icarus, antes da Forja): iniciativa d20 + DES de cada um, ordem fixa; ataque d20 +
 * Luta (FOR; o Ladino, DES) contra a Defesa; 20 natural acerta e dobra o dano, 1 natural erra. Não existe fugir.
 * Rasteira (manobra): teste oposto d20 + Luta contra d20 + Fortitude do alvo; empate fica com o alvo.
 */

export interface ParamsBatalha {
  /** Id de src/data/batalhas/ (ou de um inimigo, para uma luta de um contra um). */
  batalha?: string;
  /** Formato antigo (Fase 3). */
  inimigo?: string;
  vitoria: string;
  derrota: string;
  /** Para onde voltar depois: a tela de capítulo (padrão) ou o mapa. */
  retorno?: 'capitulo' | 'mapa';
  /**
   * Fase 8 (Ato II): guarda o começo desta batalha em `campanha.checkpoint` (PV, PM e flags). Na derrota,
   * vai para o game over, cujo Continuar recomeça a batalha daqui. Apagado na vitória.
   */
  checkpoint?: boolean;
  /** Fase 8: emboscada (Sentinela): o herói age primeiro e o inimigo começa surpreso (−2 na Defesa na 1ª rodada). */
  emboscada?: boolean;
}

type Comando = 'bicuda' | 'intimidar' | 'acalmar' | 'aguardar' | 'item' | 'rasteira' | 'atacar' | 'poderes' | 'magia' | 'fingir';
/** Fase 6G: condições dos inimigos (poderes e magias do nível 3). */
interface Cond { pasmo?: boolean; inconsciente?: boolean; enredado?: boolean; chamas?: boolean; fraco?: boolean; debilitado?: boolean; ofuscado?: number; desprevenido?: boolean; agiu?: boolean; estudado?: boolean;
  /** Fase 8: surpreso (emboscada, −2 na Defesa até o 1º turno dele) e desequilibrado (Golpe Esmagador, −4 até o próximo turno dele). */
  surpreso?: boolean; desequilibrado?: boolean }
type Fim = 'vitoria' | 'derrota' | 'rasteira' | null;

interface Inimigo {
  uid: string;
  dados: DadosInimigo;
  nome: string;
  pv: number;
  pvMax: number;
  ativo: boolean;
  assustado: boolean;
  caido: boolean;
  defesaExtra: number;
  turnos: number;
  sprite: SpriteBatalha;
  cond: Cond;
  // ---- Fase 8: especiais do Ato II ----
  /** O Escudo da Sentinela já bloqueou um golpe. */
  escudoUsado: boolean;
  /** Fúria do Bashmu (abaixo da metade dos PV): +dano até o fim. */
  furioso: boolean;
  /** "Fingir desequilíbrio": o resultado vale para a próxima ação dele (sucesso −5, falha +2). */
  isca: 'sucesso' | 'falha' | null;
  /** Mordeu a isca e ficou desequilibrado: o próximo ataque do herói tem +5 e a margem de crítico 2 maior. */
  exposto: boolean;
  /** O turno (1, 2, 3…) do próximo Sopro de Fogo. */
  proximoSopro: number;
}

const T = textos.batalha;
/** Fase 8: rótulos dos comandos extras que não estão em textos.json. */
const ROTULOS_EXTRAS: Record<string, string> = { fingir: 'Fingir desequilíbrio' };
const FORMACOES: [number, number][][] = [[], [[2, 8]], [[0, 18], [30, 4]], [[42, 4], [6, 58], [0, 0]]];

export function telaBatalha(params?: unknown): Tela {
  const prm = params as ParamsBatalha;
  const def: DadosBatalha = batalhaPorId(prm.batalha ?? prm.inimigo!);
  const regiao = (REGIOES as Record<string, { fundo: string; musica: string }>)[def.regiao];
  const p = getEstado().personagem!;
  // Fase 6G: no nível 3, os PV e os PM da classe, a Defesa da peça, a relíquia, os poderes e as magias.
  const b3 = baseFicha(p);
  const e3 = b3 ? p.nivel3 ?? null : null;
  const nivel = nivelDe(p);
  const pvMax = b3 ? pvMaxAtual() : pvAntesDaForjaDe(p);
  const defesa = defesaDe(p);
  const treino = def.treino === true;
  const pvAntes = Math.max(1, Math.min(pvMax, getEstado().campanha.pvAtual ?? pvMax));
  const pmMax = b3 ? pmMaxAtual() : 0;
  const pmAntes = b3 ? pmAtual() : 0;

  // ---- estado da luta ----
  let pvHeroi = treino ? pvMax : pvAntes;
  let heroiCaido = false;
  let preparado = false;
  let fim: Fim = null;
  let vez: string | null = null;
  let causouDano = false;
  const log: string[] = [];
  let ordem: { id: string; nome: string; valor: number }[] = [];
  let inimigos: Inimigo[] = [];
  let saiu = false;
  /** Fase 6D: a bênção da tempestade (+1 de dano em todos os ataques do herói até o fim deste combate). */
  let tempestade = false;
  // ---- Fase 6G: nível 3 ----
  let pm = treino ? pmMax : pmAntes;
  const perfil = b3 ? perfilAtaque(b3) : null;
  const temPoder = (id: string) => !!e3?.poderes.includes(id);
  const classe3 = b3?.classe ?? null;
  /** Usados uma vez por combate (Recobrar o Fôlego, Fôlego da Fé, Toque Restaurador, Surto Arcano). */
  const usados = new Set<string>();
  let movimentoUsado = false;
  let reacaoUsada = false;
  let furtivoNaRodada = false;
  /** Postura Defensiva: +2 até o início do próximo turno. Armadura Arcana: +4 até o fim do combate. */
  let defesaPostura = 0;
  let armaduraArcana = 0;
  /** Olhar do Juiz: a sentenciada (uid). */
  let sentenciada: string | null = null;
  /** Escudo Arcano: imune a Mísseis até o próximo turno (sem efeito aqui: nenhum inimigo lança mísseis). */
  let modsAtaque: string[] = [];
  interface PoderCombate { id: string; nome: string; custo: number; tipo: 'movimento' | 'padrao' | 'livre'; pode: () => string | null; usar: () => Promise<void> }
  let poderEscolhido: PoderCombate | null = null;
  let magiaEscolhida: { magia: Magia; aprimoramentos: number[]; potente: boolean; fragilizar: boolean } | null = null;
  const defesaAtual = () => defesa + defesaPostura + armaduraArcana;
  /** Fase 8: emboscada ou arqueiros que reagem tarde. */
  const heroiPrimeiro = !!prm.emboscada || def.heroiPrimeiro === true;
  // Fase 8 (Ato II): o ponto de volta desta batalha (PV, PM e flags de agora).
  if (prm.checkpoint && !treino) {
    const c = getEstado().campanha;
    atualizarCampanha({
      checkpoint: { batalha: prm.batalha ?? def.id, vitoria: prm.vitoria, derrota: prm.derrota, retorno: prm.retorno, pv: c.pvAtual ?? null, pm: c.pmAtual ?? null, flags: [...c.flags] },
    });
  }

  // ---- elementos ----
  const arena = h('div', { class: 'batalha-arena' });
  arena.style.backgroundImage = `url("${src(ASSETS.fundoBatalha(regiao.fundo))}")`;
  const mensagem = h('p', { class: 'batalha-mensagem', 'aria-live': 'polite' });
  const faixaTurnos = h('ol', { class: 'batalha-turnos', 'aria-label': T.ordem });
  const ladoInimigo = h('div', { class: 'batalha-lado inimigos' });
  const ladoHeroi = h('div', { class: 'batalha-lado herois' });
  const efeitos = h('div', { class: 'batalha-efeitos', 'aria-hidden': 'true' });
  const escuro = h('div', { class: 'batalha-escuro' });
  arena.append(ladoInimigo, ladoHeroi, efeitos, h('div', { class: 'batalha-topo' }, mensagem, faixaTurnos), escuro);
  // Pausa: Opções e Voltar ao menu; o Salvar aparece desabilitado durante a batalha.
  const btnPausa = botaoMenu('batalha-btn-pausa');
  let pausaAberta = false;
  btnPausa.addEventListener('click', () => {
    if (pausaAberta) return;
    pausaAberta = true;
    abrirMenuPausa({ emBatalha: true, aoFechar: () => { pausaAberta = false; } });
  });
  arena.append(btnPausa);

  const listaComandos = h('div', { class: 'batalha-comandos', role: 'group', 'aria-label': T.comandos });
  const dica = h('p', { class: 'batalha-dica' });
  const barraPv = h('div', { class: 'pv-barra' }, h('div', { class: 'pv-preenchido' }));
  const numeroPv = h('span', { class: 'pv-numero' });
  const status = h('span', { class: 'batalha-status' });
  const barraPm = h('div', { class: 'pm-barra' }, h('div', { class: 'pm-preenchido' }));
  const numeroPm = h('span', { class: 'pm-numero' });
  const defesaEl = h('p', { class: 'ficha-defesa' });
  const ficha = h('div', { class: 'batalha-ficha' },
    h('p', { class: 'ficha-nome' }, p.nome, status),
    h('div', { class: 'ficha-pv' }, h('span', { class: 'pv-rotulo' }, 'PV'), barraPv, numeroPv),
    b3 ? h('div', { class: 'ficha-pm' }, h('span', { class: 'pv-rotulo' }, 'PM'), barraPm, numeroPm) : null,
    defesaEl);
  const registro = h('ol', { class: 'batalha-log' });
  const btnRegistro = h('button', { type: 'button', class: 'batalha-btn-log', 'aria-expanded': 'false' }, T.registro);
  const caixaLog = h('div', { class: 'batalha-caixa-log', hidden: true }, registro);
  btnRegistro.addEventListener('click', () => {
    caixaLog.hidden = !caixaLog.hidden;
    btnRegistro.setAttribute('aria-expanded', String(!caixaLog.hidden));
  });
  const janela = h('div', { class: 'batalha-janela' },
    h('div', { class: 'janela-esquerda' }, listaComandos, dica),
    h('div', { class: 'janela-direita' }, ficha, btnRegistro));
  const el = h('div', { class: 'tela-batalha' }, arena, janela, caixaLog);
  // Fase 6D: rabisco no fundo / sacudir (tempestade), defesa nos ratos e vitória com 1 PV.
  const segredos = segredosDaBatalha({ arena, idBatalha: def.id, treino, aoTempestade: () => { tempestade = true; atualizarFicha(); } });
  const iconeTempestade = h('span', { class: 'batalha-tempestade', role: 'img', 'aria-label': textos.bencaos.tempestadeAtiva, title: textos.bencaos.tempestadeAtiva, hidden: true });
  ficha.querySelector('.ficha-nome')!.append(iconeTempestade);

  let heroi!: SpriteBatalha;

  // ---- utilidades ----
  const msg = (t: string) => { mensagem.textContent = t; };
  const registrar = (linha: string) => {
    log.push(linha);
    registro.append(h('li', {}, linha));
    registro.scrollTop = registro.scrollHeight;
  };
  const sfx = (n: string | undefined) => n && audio.sfx(n as NomeSfx);
  const sinal = (n: number) => (n < 0 ? `−${Math.abs(n)}` : `+${n}`);
  const ativos = () => inimigos.filter((i) => i.ativo);
  const metade = (n: number) => Math.ceil(n / 2);
  const comNome = (t: string, i: Inimigo) => t.replace(/\{nome\}/g, i.nome).replace(/\{inimigo\}/g, i.nome);

  function atualizarFicha() {
    const frac = Math.max(0, pvHeroi / pvMax);
    (barraPv.firstElementChild as HTMLElement).style.width = `${frac * 100}%`;
    barraPv.classList.toggle('baixo', frac <= 0.25);
    numeroPv.textContent = `${Math.max(0, pvHeroi)} / ${pvMax}`;
    status.textContent = heroiCaido ? ` · ${T.caido}` : '';
    iconeTempestade.hidden = !tempestade;
    if (b3) {
      (barraPm.firstElementChild as HTMLElement).style.width = `${pmMax ? Math.max(0, pm / pmMax) * 100 : 0}%`;
      numeroPm.textContent = `${pm} / ${pmMax}`;
    }
    const extra = defesaPostura + armaduraArcana;
    defesaEl.textContent = `${T.defesa} ${defesaAtual()}${extra ? ` (${sinal(extra)})` : ''}${treino ? ` · ${T.treino}` : ''}`;
  }

  /** Pose parada do herói: ajoelhado com 25% dos PV ou menos; caído com 0 ou derrubado. */
  function poseHeroiParado() {
    if (pvHeroi <= 0 || heroiCaido) return 'caido';
    return pvHeroi / pvMax <= 0.25 ? 'ferido' : 'parado';
  }
  function heroiEmGuarda() {
    if (!heroi) return; // sprites ainda carregando
    const pose = poseHeroiParado();
    heroi.mudarPose(pose);
    heroi.respirar(pose === 'parado');
  }
  function poseInimigoParado(i: Inimigo) {
    const d = i.dados;
    if (i.pv <= 0 && d.poses.derrotado) return d.poses.derrotado;
    if (i.caido && d.poses.caido) return d.poses.caido;
    if ((i.cond.desequilibrado || i.exposto) && d.poses.desequilibrado) return d.poses.desequilibrado;
    if (i.cond.surpreso && d.poses.surpreso) return d.poses.surpreso;
    if (i.defesaExtra && d.poses.defendendo) return d.poses.defendendo;
    if (i.assustado && d.poses.assustada) return d.poses.assustada;
    if (d.exaustoComPv && i.pv <= d.exaustoComPv && d.poses.exausto) return d.poses.exausto;
    return d.poses.parado;
  }
  function inimigoEmGuarda(i: Inimigo) {
    if (!i.ativo) return;
    const pose = poseInimigoParado(i);
    i.sprite.mudarPose(pose);
    i.sprite.respirar(pose === i.dados.poses.parado);
  }

  /**
   * Fase 6C: número sobre a cabeça do alvo (o componente comum, src/core/numeros.ts), numa camada
   * acima dos sprites: dano em vermelho, crítico maior, cura em verde, "Errou" em cinza, efeito em amarelo.
   */
  const camada = camadaNumeros(arena);
  const chaves = new WeakMap<SpriteBatalha, string>();
  let seqAlvo = 0;
  const chaveDe = (s: SpriteBatalha) => { if (!chaves.has(s)) chaves.set(s, `alvo${++seqAlvo}`); return chaves.get(s)!; };
  /** Inimigas (genero "f" no JSON: a Nyme e as ratazanas; o Lino não): o efeito concorda no feminino. */
  const ehEla = (i: Inimigo) => i.dados.genero === 'f';
  function numeroSobre(alvo: SpriteBatalha, textoNum: string, tipo: TipoNumero) {
    mostrarNumero(camada, alvoDoElemento(camada, alvo.corpoVisivel(), chaveDe(alvo)), textoNum, tipo);
  }

  /**
   * O d20 animado sobre quem rola (Fase 5): o dado do jogador; o do adversário em cinza. Versão curta,
   * sem esperar toque (um toque na arena pula a animação). Some sozinho logo depois.
   */
  async function dadoNaArena(valor: number, quem: SpriteBatalha, cinza = false) {
    if (saiu) return;
    const d = criarDado({ tamanho: 78, cinza, classe: 'batalha-dado' });
    const r = quem.el.getBoundingClientRect();
    const a = arena.getBoundingClientRect();
    d.el.style.left = `${r.left - a.left + r.width / 2}px`;
    d.el.style.top = `${Math.max(46, r.top - a.top + r.height * 0.05)}px`;
    efeitos.append(d.el);
    const pular = () => d.pular();
    arena.addEventListener('pointerdown', pular);
    await d.rolar(valor, { curto: true });
    arena.removeEventListener('pointerdown', pular);
    window.setTimeout(() => { d.el.classList.add('saindo'); window.setTimeout(() => d.el.remove(), 300); }, 650);
  }

  /** Ícone que espatifa sobre o alvo (abóbora quebrada). */
  function iconeQuebrando(alvo: SpriteBatalha, icone: string) {
    const r = alvo.el.getBoundingClientRect();
    const a = arena.getBoundingClientRect();
    const img = h('img', { class: 'batalha-icone-quebra', src: src(ASSETS.item(icone)), alt: '' });
    img.style.left = `${r.left - a.left + r.width * 0.6}px`;
    img.style.top = `${r.top - a.top + r.height * 0.55}px`;
    efeitos.append(img);
    setTimeout(() => img.remove(), 1300);
  }

  // ---- dicas de tutorial: as mesmas do resto do jogo (src/data/tutorial.json), uma vez cada ----
  async function dicaDe(quando: string) {
    if (saiu) return;
    const comRasteira = (def.comandosExtras ?? []).includes('rasteira');
    const id = quando === 'inicio' ? 'batalha-turnos'
      : quando === 'primeiroTurnoHeroi' ? (comRasteira ? 'rasteira' : 'batalha-atacar')
      : quando === 'aposAtaqueInimigo' ? 'batalha-aguardar'
      : quando === 'aposAcao:defender' && comRasteira ? 'rasteira-defesa'
      : null;
    if (id) await dicaTutorial(id);
  }

  // ---- iniciativa ----
  async function rolarIniciativa() {
    const rolagens: { id: string; nome: string; valor: number; bonus: number }[] = [];
    const dH = rolarD20();
    const bH = bonusPericia(p, 'iniciativa').total;
    rolagens.push({ id: 'heroi', nome: p.nome, valor: dH + bH, bonus: bH });
    registrar(fmt(T.logIniciativa, p.genero, { nome: p.nome, d: dH, b: sinal(bH), t: dH + bH }));
    const dados: Promise<void>[] = [dadoNaArena(dH, heroi)];
    for (const i of inimigos) {
      const d = rolarD20();
      rolagens.push({ id: i.uid, nome: i.nome, valor: d + i.dados.iniciativa, bonus: i.dados.iniciativa });
      registrar(fmt(T.logIniciativa, p.genero, { nome: i.nome, d, b: sinal(i.dados.iniciativa), t: d + i.dados.iniciativa }));
      dados.push(dadoNaArena(d, i.sprite, true));
    }
    // Os dados de todos rolam juntos.
    await Promise.all(dados);
    // Empate: maior bônus age antes; persistindo, o herói.
    ordem = rolagens.sort((a, b) => b.valor - a.valor || b.bonus - a.bonus || (a.id === 'heroi' ? -1 : b.id === 'heroi' ? 1 : 0))
      .map(({ id, nome, valor }) => ({ id, nome, valor }));
    // Fase 8: emboscada e arqueiros que reagem tarde: o herói age primeiro (a ordem é fixa: vale para a 1ª rodada).
    if (heroiPrimeiro) {
      const k = ordem.findIndex((o) => o.id === 'heroi');
      ordem.unshift(...ordem.splice(k, 1));
      registrar(prm.emboscada ? 'Emboscada: você age primeiro.' : 'Eles reagem tarde: você age primeiro.');
    }
    desenharFaixa();
    msg(`${T.iniciativaRotulo}: ${ordem.map((o) => `${o.nome} ${o.valor}`).join(' · ')}`);
    el.classList.add('mostrando-iniciativa');
    await esperar(1500);
    el.classList.remove('mostrando-iniciativa');
  }

  /** Faixa da ordem: quem fugiu sai dela. */
  function desenharFaixa() {
    const vivos = ordem.filter((o) => o.id === 'heroi' || inimigos.find((i) => i.uid === o.id)?.ativo);
    faixaTurnos.replaceChildren(...vivos.map((o) => h('li', { 'data-id': o.id, class: o.id === vez ? 'atual' : '' },
      h('span', { class: 'turno-nome' }, o.nome), h('span', { class: 'turno-valor' }, String(o.valor)))));
  }

  function marcarVez(id: string) {
    vez = id;
    for (const li of faixaTurnos.children) li.classList.toggle('atual', (li as HTMLElement).dataset.id === id);
  }

  // ---- comandos ----
  let escolher: ((c: { cmd: Comando; alvo?: Inimigo; item?: string }) => void) | null = null;

  function montarComandos() {
    const conversa = inimigos.every((i) => i.dados.aceitaConversa);
    const semConversa = inimigos.every((i) => i.dados.semConversa);
    // Fase 6G: no nível 3, "Atacar" com a relíquia no lugar da Bicuda; "Poderes" e "Magia" (Arcanista).
    const itens: [Comando, string, boolean][] = [b3 ? ['atacar', 'Atacar', true] : ['bicuda', T.cmd.bicuda, true]];
    for (const extra of def.comandosExtras ?? []) itens.push([extra as Comando, (T.cmd as Record<string, string>)[extra] ?? ROTULOS_EXTRAS[extra] ?? extra, true]);
    if (b3 && listaPoderes().length) itens.push(['poderes', 'Poderes', true]);
    if (b3 && magiasDeCombate().length) itens.push(['magia', 'Magia', true]);
    if (!semConversa) itens.push(['intimidar', T.cmd.intimidar, conversa], ['acalmar', T.cmd.acalmar, conversa]);
    itens.push(['aguardar', T.cmd.aguardar, true], ['item', T.cmd.item, temItensDeCura()]);
    listaComandos.replaceChildren(...itens.map(([id, rotulo, ok]) => {
      const b = botao(rotulo, () => void aoComando(id), { classe: 'batalha-cmd', som: 'ui-confirm' });
      b.dataset.comando = id;
      b.dataset.liberado = ok ? '1' : '0';
      const ajuda = (b3 ? AJUDA3[id] : undefined) ?? (T.ajudaComandos as Record<string, string>)[id];
      if (!ok && (id === 'intimidar' || id === 'acalmar')) b.setAttribute('aria-description', T.furiosoDemais);
      else if (ajuda) b.setAttribute('aria-description', ajuda);
      if (ajuda) ajudaDoComando(b, !ok && (id === 'intimidar' || id === 'acalmar') ? T.furiosoDemais : ajuda);
      return b;
    }));
    dica.textContent = !semConversa && !conversa ? T.furiosoDemais : '';
  }

  /**
   * Ajuda sempre disponível (mesmo sem tutorial): passar o mouse ou segurar o dedo num comando mostra a
   * descrição de uma linha. Segurar não executa o comando.
   */
  let balaoAjuda: HTMLElement | null = null;
  function mostrarAjuda(b: HTMLElement, texto: string) {
    esconderAjuda();
    const r = b.getBoundingClientRect();
    const a = arena.getBoundingClientRect();
    balaoAjuda = h('div', { class: 'batalha-cmd-ajuda', role: 'tooltip' }, texto);
    arena.append(balaoAjuda);
    const w = balaoAjuda.offsetWidth;
    balaoAjuda.style.left = `${Math.min(Math.max(6, r.left - a.left + r.width / 2 - w / 2), a.width - w - 6)}px`;
    balaoAjuda.style.top = `${Math.max(6, r.top - a.top - balaoAjuda.offsetHeight - 8)}px`;
  }
  function esconderAjuda() {
    balaoAjuda?.remove();
    balaoAjuda = null;
  }
  function ajudaDoComando(b: HTMLButtonElement, texto: string) {
    let timer = 0;
    let segurou = false;
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') mostrarAjuda(b, texto); });
    b.addEventListener('pointerleave', () => { clearTimeout(timer); esconderAjuda(); });
    b.addEventListener('pointerdown', (e) => {
      segurou = false;
      if (e.pointerType === 'mouse') return;
      timer = window.setTimeout(() => { segurou = true; mostrarAjuda(b, texto); }, 450);
    });
    b.addEventListener('pointerup', () => { clearTimeout(timer); if (segurou) window.setTimeout(esconderAjuda, 1400); });
    b.addEventListener('pointercancel', () => { clearTimeout(timer); esconderAjuda(); });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    // Segurou para ler: o toque não vira comando.
    b.addEventListener('click', (e) => { if (segurou) { segurou = false; e.stopImmediatePropagation(); } }, { capture: true });
  }

  const AJUDA3: Record<string, string> = {
    atacar: 'Ataca com a relíquia. Antes, dá para somar poderes que gastam PM.',
    poderes: 'Os poderes da classe: curas, posturas e golpes especiais.',
    magia: 'Lança uma magia gastando PM.',
    aguardar: 'Prepara um ataque que acerta antes do próximo ataque inimigo.',
    fingir: 'Enganação contra CD 13. Se ele cair, ataca com −5 e fica desequilibrado: seu próximo ataque ganha +5 e mais chance de crítico.',
  };
  const temItensDeCura = () => Object.entries(ITENS_DEF).some(([id, d]) => d.tipo === 'cura' && qtdItem(id) > 0);

  function habilitarComandos(sim: boolean) {
    for (const b of listaComandos.querySelectorAll<HTMLButtonElement>('.batalha-cmd')) {
      if (b.dataset.comando === 'item') b.dataset.liberado = temItensDeCura() ? '1' : '0';
      b.disabled = !sim || b.dataset.liberado !== '1';
    }
    janela.classList.toggle('esperando', sim);
    if (sim) listaComandos.querySelector<HTMLButtonElement>('.batalha-cmd:not(:disabled)')?.focus({ preventScroll: true });
  }

  /** Bicuda e Rasteira escolhem o alvo (setas ou toque) se houver mais de um inimigo. */
  async function aoComando(cmd: Comando) {
    if (!escolher) return;
    if (cmd === 'item') return escolherItem();
    if (cmd === 'poderes') return escolherPoder();
    if (cmd === 'magia') return escolherMagia();
    if (cmd === 'atacar' && modificadoresDisponiveis().length) return escolherModificadores();
    if (cmd === 'atacar') modsAtaque = [];
    if ((cmd === 'bicuda' || cmd === 'rasteira' || cmd === 'atacar') && ativos().length > 1) return escolherAlvo(cmd);
    escolher({ cmd, alvo: ativos()[0] });
  }

  /* ---------------------------------------------------------------- Fase 6G: menus do nível 3 */

  /** Uma tela de submenu na janela de comandos (com Voltar). */
  function submenu(botoes: HTMLButtonElement[], titulo?: string, aoVoltar?: () => void) {
    const voltar = botao(T.voltar, () => {
      if (aoVoltar) return aoVoltar();
      montarComandos();
      habilitarComandos(true);
      msg(fmt(T.vezDoHeroi, p.genero, { nome: p.nome }));
    }, { classe: 'batalha-cmd batalha-voltar', som: 'ui-back' });
    listaComandos.replaceChildren(...botoes, voltar);
    if (titulo) msg(titulo);
    (listaComandos.querySelector('.batalha-cmd:not(:disabled)') as HTMLButtonElement | null)?.focus({ preventScroll: true });
  }

  /** Os modificadores do Atacar (gastam PM ao atacar). */
  function modificadoresDisponiveis(): { id: string; nome: string; custo: number }[] {
    const l: { id: string; nome: string; custo: number }[] = [];
    if (temPoder('golpe-certeiro')) l.push({ id: 'golpe-certeiro', nome: 'Golpe Certeiro (+3)', custo: 2 });
    if (temPoder('golpe-devastador') && perfil?.armas[0].duasMaos) l.push({ id: 'golpe-devastador', nome: 'Golpe Devastador', custo: 2 });
    if (temPoder('quebra-guarda')) l.push({ id: 'quebra-guarda', nome: 'Quebra-Guarda', custo: 2 });
    if (classe3 === 'monge') l.push({ id: 'rajada-de-golpes', nome: 'Rajada de Golpes', custo: 1 });
    return l;
  }

  function escolherModificadores() {
    const mods = modificadoresDisponiveis();
    const marcados = new Set<string>();
    const custo = () => mods.filter((m) => marcados.has(m.id)).reduce((t, m) => t + m.custo, 0);
    const ir = botao('Atacar', () => {}, { classe: 'batalha-cmd batalha-mod-ir', som: 'ui-confirm' });
    const botoes = mods.map((m) => {
      const b = botao(`${m.nome} · ${m.custo} PM`, () => { if (marcados.has(m.id)) marcados.delete(m.id); else marcados.add(m.id); desenhar(); }, { classe: 'batalha-cmd batalha-mod', som: 'ui-click' });
      b.dataset.mod = m.id;
      return b;
    });
    function desenhar() {
      for (const b of botoes) {
        const m = mods.find((x) => x.id === b.dataset.mod)!;
        b.setAttribute('aria-pressed', String(marcados.has(m.id)));
        b.disabled = !marcados.has(m.id) && custo() + m.custo > pm;
      }
      ir.textContent = custo() ? `Atacar (${custo()} PM)` : 'Atacar';
    }
    ir.addEventListener('click', () => {
      modsAtaque = [...marcados];
      montarComandos();
      if (ativos().length > 1) escolherAlvo('atacar');
      else escolher?.({ cmd: 'atacar', alvo: ativos()[0] });
    });
    submenu([...botoes, ir], 'Somar algum poder ao ataque?');
    desenhar();
  }

  function listaPoderes(): PoderCombate[] {
    const l: PoderCombate[] = [];
    const uma = (id: string) => (usados.has(id) ? 'Já usado neste combate' : null);
    if (classe3 === 'guerreiro') l.push({ id: 'recobrar-o-folego', nome: 'Recobrar o Fôlego', custo: 0, tipo: 'movimento', pode: () => uma('recobrar-o-folego'),
      usar: async () => curarHeroi('Recobrar o Fôlego', curaFolego(rolar(1, 8)[0], nivel, atributosFicha(p).CON), '1d8 + nível + CON') });
    if (temPoder('folego-da-fe')) l.push({ id: 'folego-da-fe', nome: 'Fôlego da Fé', custo: 2, tipo: 'movimento', pode: () => uma('folego-da-fe'),
      usar: async () => curarHeroi('Fôlego da Fé', curaFolegoFe(rolar(1, 8)[0], nivel), '1d8 + nível') });
    if (temPoder('postura-defensiva')) l.push({ id: 'postura-defensiva', nome: 'Postura Defensiva', custo: 1, tipo: 'movimento', pode: () => (defesaPostura ? 'Já em postura' : null),
      usar: async () => {
        defesaPostura = 2;
        atualizarFicha();
        numeroSobre(heroi, '+2 Defesa', 'efeito');
        msg(`${p.nome} assume a Postura Defensiva (+2 na Defesa).`);
        registrar('Postura Defensiva: +2 na Defesa até o próximo turno');
        await esperar(800);
      } });
    if (e3?.voto === 'sentenca') l.push({ id: 'olhar-do-juiz', nome: 'Olhar do Juiz', custo: 1, tipo: 'movimento', pode: () => null,
      usar: async () => {
        const alvo = await alvoPara('Olhar do Juiz');
        sentenciada = alvo.uid;
        numeroSobre(alvo.sprite, 'Sentenciado', 'efeito');
        msg(`${p.nome} sentencia ${alvo.nome}: +1 no ataque contra ele.`);
        registrar(`Olhar do Juiz: ${alvo.nome} sentenciado`);
        await esperar(800);
      } });
    if (e3?.voto === 'muralha') l.push({ id: 'interpor-se', nome: 'Interpor-se', custo: 1, tipo: 'livre', pode: () => 'Sem efeito agora (não há aliado na batalha)', usar: async () => {} });
    if (classe3 === 'paladino') {
      l.push({ id: 'toque-restaurador', nome: 'Toque Restaurador', custo: custoToque(e3?.voto), tipo: 'padrao', pode: () => uma('toque-restaurador'),
        usar: async () => {
          const n = dadosToque(nivel);
          await curarHeroi('Toque Restaurador', curaToque(rolar(n, 8), atributosFicha(p).CAR), `${n}d8 + CAR`);
        } });
    }
    if (temPoder('finta')) l.push({ id: 'finta', nome: 'Finta', custo: 1, tipo: 'padrao', pode: () => null, usar: async () => finta(await alvoPara('Finta')) });
    if (temPoder('chute-giratorio')) l.push({ id: 'chute-giratorio', nome: 'Chute Giratório', custo: 2, tipo: 'padrao', pode: () => null,
      usar: async () => {
        msg(`${p.nome} gira num chute contra todos!`);
        for (const i of [...ativos()]) { if (fim) break; await atacar(i, { prefixo: 'Chute Giratório', semMods: true }); }
      } });
    if (temPoder('surto-arcano')) l.push({ id: 'surto-arcano', nome: 'Surto Arcano', custo: 0, tipo: 'livre', pode: () => uma('surto-arcano') ?? (pm >= pmMax ? 'PM cheios' : null),
      usar: async () => {
        const n = Math.min(pmMax - pm, pmSurto(nivel, atributosFicha(p).INT));
        pm += n;
        atualizarFicha();
        numeroSobre(heroi, `+${n} PM`, 'cura');
        msg(`Surto Arcano: +${n} PM.`);
        registrar(`Surto Arcano: +${n} PM`);
        await esperar(700);
      } });
    return l;
  }

  function escolherPoder() {
    submenu(listaPoderes().map((x) => {
      const motivo = x.pode() ?? (x.tipo === 'movimento' && movimentoUsado ? 'Ação de movimento já usada neste turno' : null) ?? (pm < x.custo ? 'PM insuficientes' : null);
      const rotulo = `${x.nome}${x.custo ? ` · ${x.custo} PM` : ''}${x.tipo === 'movimento' ? ' · movimento' : x.tipo === 'livre' ? ' · livre' : ''}`;
      const b = botao(rotulo, () => {
        if (motivo) { msg(`${x.nome}: ${motivo}.`); return; }
        poderEscolhido = x;
        montarComandos();
        escolher?.({ cmd: 'poderes' });
      }, { classe: 'batalha-cmd batalha-poder', som: 'ui-confirm' });
      b.dataset.poder = x.id;
      if (motivo) { b.dataset.liberado = '0'; b.setAttribute('aria-disabled', 'true'); b.title = motivo; }
      return b;
    }), 'Qual poder?');
  }

  function magiasDeCombate(): Magia[] {
    return (e3?.magias ?? []).map((id) => MAGIAS.find((m) => m.id === id)!).filter((m) => m && m.id !== 'escudo-arcano');
  }
  const causaDano = (m: Magia) => ['misseis-magicos', 'cone-de-chamas', 'pulso-de-mana', 'golpe-espiritual'].includes(m.id);
  const custoMagia = (m: Magia, apr: number[], potente: boolean, fragilizar: boolean) =>
    m.custo + apr.reduce((t, k) => t + m.aprimoramentos[k].custo, 0) + (potente ? 2 : 0) + (fragilizar ? 1 : 0);

  function escolherMagia() {
    submenu(magiasDeCombate().map((m) => {
      // Luz em batalha: só o clarão (o aprimoramento vem marcado).
      const minimo = m.id === 'luz' ? 2 : m.custo;
      const b = botao(`${m.nome} · ${minimo} PM`, () => configurarMagia(m), { classe: 'batalha-cmd batalha-magia', som: 'ui-confirm' });
      b.dataset.magia = m.id;
      if (pm < minimo) { b.disabled = true; b.dataset.liberado = '0'; }
      return b;
    }), 'Qual magia?');
  }

  function configurarMagia(m: Magia) {
    const apr = new Set<number>(m.id === 'luz' ? [0] : []);
    let potente = false;
    let fragilizar = false;
    const ir = botao('Lançar', () => {}, { classe: 'batalha-cmd batalha-lancar', som: 'ui-confirm' });
    const opcoes: HTMLButtonElement[] = [];
    const desenhar = () => {
      const total = custoMagia(m, [...apr], potente, fragilizar);
      for (const b of opcoes) {
        const k = b.dataset.apr!;
        const marcado = k === 'potente' ? potente : k === 'fragilizar' ? fragilizar : apr.has(Number(k));
        b.setAttribute('aria-pressed', String(marcado));
        const c = k === 'potente' ? 2 : k === 'fragilizar' ? 1 : m.aprimoramentos[Number(k)].custo;
        b.disabled = (m.id === 'luz' && k === '0') || (!marcado && total + c > pm);
      }
      ir.textContent = `Lançar (${total} PM)`;
      ir.disabled = total > pm;
    };
    m.aprimoramentos.forEach((a, k) => {
      const b = botao(`${a.texto} · +${a.custo} PM`, () => { if (apr.has(k)) apr.delete(k); else apr.add(k); desenhar(); }, { classe: 'batalha-cmd batalha-apr', som: 'ui-click' });
      b.dataset.apr = String(k);
      opcoes.push(b);
    });
    if (temPoder('magia-potente') && causaDano(m)) {
      const b = botao('Magia Potente: +1d6 · +2 PM', () => { potente = !potente; desenhar(); }, { classe: 'batalha-cmd batalha-apr', som: 'ui-click' });
      b.dataset.apr = 'potente';
      opcoes.push(b);
    }
    if (temPoder('fragilizar') && m.resistencia && m.id !== 'luz') {
      const b = botao('Fragilizar: −2 na resistência · +1 PM', () => { fragilizar = !fragilizar; desenhar(); }, { classe: 'batalha-cmd batalha-apr', som: 'ui-click' });
      b.dataset.apr = 'fragilizar';
      opcoes.push(b);
    }
    ir.addEventListener('click', () => {
      magiaEscolhida = { magia: m, aprimoramentos: [...apr], potente, fragilizar };
      montarComandos();
      const umAlvo = !['cone-de-chamas', 'teia', 'armadura-arcana'].includes(m.id);
      if (umAlvo && ativos().length > 1) escolherAlvo('magia');
      else escolher?.({ cmd: 'magia', alvo: ativos()[0] });
    });
    submenu([...opcoes, ir], `${m.nome}: ${m.adaptacao}`, () => escolherMagia());
    desenhar();
  }

  /** Para poderes com alvo: pergunta o alvo (se houver mais de um). */
  function alvoPara(titulo: string): Promise<Inimigo> {
    const vivos = ativos();
    if (vivos.length === 1) return Promise.resolve(vivos[0]);
    return new Promise((ok) => {
      listaComandos.replaceChildren(...vivos.map((i, k) => {
        const b = botao(i.nome, () => ok(i), { classe: 'batalha-cmd batalha-alvo', som: 'ui-confirm' });
        b.dataset.alvo = String(k);
        b.dataset.liberado = '1';
        return b;
      }));
      msg(`${titulo}: escolha o alvo.`);
      habilitarComandos(true);
    });
  }

  function escolherAlvo(cmd: Comando) {
    const vivos = ativos();
    let atual = 0;
    const marcar = () => vivos.forEach((i, k) => i.sprite.el.classList.toggle('alvo-ativo', k === atual));
    const terminar = (i: Inimigo | null) => {
      vivos.forEach((x) => x.sprite.el.classList.remove('alvo-ativo', 'alvo-possivel'));
      window.removeEventListener('keydown', tecla);
      montarComandos();
      if (i) escolher?.({ cmd, alvo: i });
      else habilitarComandos(true);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { atual = (atual + vivos.length - 1) % vivos.length; marcar(); e.preventDefault(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { atual = (atual + 1) % vivos.length; marcar(); e.preventDefault(); }
      else if (e.key === 'Escape') terminar(null);
    };
    window.addEventListener('keydown', tecla);
    vivos.forEach((i) => {
      i.sprite.el.classList.add('alvo-possivel');
      i.sprite.el.onclick = () => { if (i.sprite.el.classList.contains('alvo-possivel')) terminar(i); };
    });
    msg(T.escolhaAlvo);
    listaComandos.replaceChildren(
      ...vivos.map((i, k) => {
        const b = botao(i.nome, () => terminar(i), { classe: 'batalha-cmd batalha-alvo', som: 'ui-confirm' });
        b.dataset.alvo = String(k);
        b.addEventListener('focus', () => { atual = k; marcar(); });
        return b;
      }),
      botao(T.voltar, () => terminar(null), { classe: 'batalha-cmd', som: 'ui-back' }),
    );
    marcar();
    (listaComandos.querySelector('.batalha-alvo') as HTMLButtonElement | null)?.focus({ preventScroll: true });
  }

  function escolherItem() {
    const curas = Object.entries(ITENS_DEF).filter(([id, d]) => d.tipo === 'cura' && qtdItem(id) > 0);
    listaComandos.replaceChildren(
      ...curas.map(([id, d]) => {
        const b = botao(`${d.nome} ×${qtdItem(id)}`, () => { montarComandos(); escolher?.({ cmd: 'item', item: id }); }, { classe: 'batalha-cmd batalha-item', som: 'ui-confirm' });
        b.dataset.item = id;
        return b;
      }),
      botao(T.voltar, () => { montarComandos(); habilitarComandos(true); }, { classe: 'batalha-cmd', som: 'ui-back' }),
    );
    (listaComandos.querySelector('.batalha-item') as HTMLButtonElement | null)?.focus({ preventScroll: true });
  }

  // ---- ações do herói ----
  /** Fase 8B: a Luta no registro, com o atributo dela: "Luta (DES 3, treino 2)". */
  const contaLuta = (luta: { partes: { rotulo: string; valor: number }[] }) => `Luta (${luta.partes.map((x) => `${x.rotulo} ${x.valor}`).join(', ')})`;

  async function bicuda(alvo: Inimigo, prefixo = '') {
    const luta = bonusPericia(p, 'luta');
    let d = rolarD20();
    const defAlvo = alvo.dados.defesa + alvo.defesaExtra - defesaMenos(alvo);
    msg(prefixo || fmt(T.bicuda, p.genero, { nome: p.nome }));
    await dadoNaArena(d, heroi);
    // Fase 6D: a Pena de Arco-íris refaz a rolagem do ataque (o resultado novo vale, mesmo pior).
    if (await ofertaPena(arena)) { d = rolarD20(); await dadoNaArena(d, heroi); }
    const r = avaliar(d, luta.partes, defAlvo);
    const acerto = d !== 1 && (d === 20 || r.total >= defAlvo);
    const critico = d === 20;
    let dano = 0;
    let rolagemDano = '';
    if (acerto) {
      // Fase 8B: o Ladino soma a Destreza no dano (as outras classes, a Força).
      const atrDano = atributoLuta(p.classe);
      const forca = atributosDe(p)[atrDano];
      const rolarDano = () => {
        const [dd] = rolar(1, 4);
        dano = Math.max(1, dd + forca) * (critico ? 2 : 1) + (tempestade ? 1 : 0);
        rolagemDano = `1d4 [${dd}] + ${atrDano} ${forca} = ${Math.max(1, dd + forca)}${critico ? ` × 2` : ''}${tempestade ? ' + 1' : ''}${critico || tempestade ? ` = ${dano}` : ''}`;
      };
      rolarDano();
      // A Pena também vale para o dano: o valor aparece e, se usar, rola de novo.
      if (temPena()) {
        msg(textos.bencaos.pena.dano.replace('{conta}', rolagemDano));
        if (await ofertaPena(arena)) { rolarDano(); msg(textos.bencaos.pena.dano.replace('{conta}', rolagemDano)); await esperar(700); }
      }
    }
    await heroi.atacar('ataque', 20, async () => {
      if (!acerto) {
        sfx('miss');
        numeroSobre(alvo.sprite, T.errouNumero, 'errou');
        return;
      }
      sfx(critico ? 'crit' : 'kick');
      numeroSobre(alvo.sprite, textoDoNumero('dano', dano), critico ? 'critico' : 'dano');
      alvo.pv -= dano;
      causouDano = true;
      await alvo.sprite.levarDano(alvo.dados.poses.atingido);
    });
    registrar(`${T.cmd.bicuda}: ${d} + ${contaLuta(luta)} = ${r.total} ${T.contra} ${T.defesa} ${defAlvo}${alvo.nome !== inimigos[0].nome || inimigos.length > 1 ? ` (${alvo.nome})` : ''} · ${acerto ? (critico ? T.critico : T.acerto) : T.erro}${acerto ? ` · ${rolagemDano}` : ''}`);
    if (!acerto && def.aoErrar) {
      sfx(def.aoErrar.som);
      iconeQuebrando(alvo.sprite, def.aoErrar.icone);
      const n = somarContador(def.aoErrar.contador);
      msg(def.aoErrar.mensagem);
      registrar(`${def.aoErrar.mensagem} (${n})`);
      await esperar(900);
    }
    if (acerto && critico && alvo.dados.poses.tonto && alvo.pv > alvo.dados.fogeComPv) {
      alvo.sprite.mudarPose(alvo.dados.poses.tonto);
      await esperar(700);
    }
    heroiEmGuarda();
    await depoisDoDano(alvo);
  }

  /* ---------------------------------------------------------------- Fase 6G: ações do nível 3 */

  /** Um aviso com botões que some sozinho (reações, Punição Consagrada, Golpe Atordoante): src/core/reacao.ts. */
  const perguntarRapido = <K extends string>(texto: string, opcoes: { id: K; rotulo: string }[], ms: number | null) => perguntarReacao(arena, texto, opcoes, ms);

  function gastarPm(n: number) {
    pm = Math.max(0, pm - n);
    atualizarFicha();
  }

  async function curarHeroi(nome: string, valor: number, conta: string) {
    const antes = pvHeroi;
    pvHeroi = Math.min(pvMax, pvHeroi + valor);
    const n = pvHeroi - antes;
    atualizarFicha();
    heroiEmGuarda();
    sfx('coracao-mais');
    numeroSobre(heroi, textoDoNumero('cura', n), 'cura');
    msg(`${nome}: ${p.nome} recupera ${n} PV.`);
    registrar(`${nome}: ${conta} = ${valor} · +${n} PV`);
    await esperar(900);
  }

  /** Desprevenido: −5 na Defesa (Finta, Surpreender, Inconsciente). Enredado: −2. */
  function desprevenidoContra(i: Inimigo): boolean {
    return !!i.cond.desprevenido || !!i.cond.inconsciente || (temPoder('surpreender') && !i.cond.agiu);
  }
  function defesaDoAlvo(i: Inimigo, quebraGuarda: boolean): number {
    return i.dados.defesa + (quebraGuarda ? 0 : i.defesaExtra) - (desprevenidoContra(i) ? 5 : 0) - (i.cond.enredado ? 2 : 0) - defesaMenos(i);
  }
  /** Fase 8: surpreso (−2) e desequilibrado depois do Golpe Esmagador (−4). */
  function defesaMenos(i: Inimigo): number {
    return (i.cond.surpreso ? 2 : 0) + (i.cond.desequilibrado ? i.dados.golpeEsmagador?.penalidadeDefesa ?? 4 : 0);
  }
  /** Bônus de ataque com a relíquia: Luta com o atributo do perfil (Ágil: DES; Fé Marcial: CAR). */
  function bonusAtaque(i: Inimigo, certeiro: boolean): { total: number; partes: string } {
    const luta = bonusPericia(p, 'luta');
    const a = atributosFicha(p);
    // A Luta já usa o atributo dela (o Ladino: DES); o perfil só troca quando é outro (Ágil, Fé Marcial).
    const atrLuta = atributoLuta(p.classe);
    const troca = perfil && perfil.atributo !== atrLuta ? a[perfil.atributo] - a[atrLuta] : 0;
    const extras: [string, number][] = [];
    if (troca) extras.push([perfil!.atributo, troca]);
    if (certeiro) extras.push(['Golpe Certeiro', 3]);
    if (sentenciada === i.uid) extras.push(['Olhar do Juiz', 1]);
    if (temPoder('estudo-do-inimigo') && i.cond.estudado) extras.push(['Estudo', 1]);
    if (i.exposto) extras.push(['Finta', 5]);
    const total = luta.total + extras.reduce((t, [, n]) => t + n, 0);
    return { total, partes: `+ ${contaLuta(luta)}${extras.map(([n, v]) => ` ${v < 0 ? '−' : '+'} ${n} ${Math.abs(v)}`).join('')}` };
  }

  /**
   * Atacar com a relíquia (nível 3): um golpe por arma (Duas Armas: as duas adagas; a segunda sem o
   * atributo no dano), mais o golpe extra da Rajada. Modificadores pagos antes; Punição Consagrada e Golpe
   * Atordoante perguntados depois do acerto.
   */
  async function atacar(alvo: Inimigo, o: { prefixo?: string; semMods?: boolean } = {}) {
    if (!perfil) return bicuda(alvo, o.prefixo);
    const mods = o.semMods ? [] : modsAtaque;
    modsAtaque = [];
    const custoMods = mods.reduce((t, id) => t + (id === 'rajada-de-golpes' ? 1 : 2), 0);
    if (custoMods) { gastarPm(custoMods); registrar(`PM: ${mods.join(', ')} (−${custoMods})`); }
    const golpes: { arma: Arma; somaAtributo: boolean; nome: string }[] = [{ arma: perfil.armas[0], somaAtributo: true, nome: perfil.armas[0].nome }];
    // Duas Armas: a segunda adaga também soma a Destreza no dano (regra do Adam, Fase 8B).
    if (classe3 === 'ladino' && perfil.armas[1] && !o.semMods) golpes.push({ arma: perfil.armas[1], somaAtributo: true, nome: `${perfil.armas[1].nome} (2ª)` });
    if (mods.includes('rajada-de-golpes')) golpes.push({ arma: perfil.armas[0], somaAtributo: false, nome: 'Rajada' });
    msg(o.prefixo ?? `${p.nome} ataca ${alvo.nome}!`);
    for (const [k, g] of golpes.entries()) {
      if (fim || !alvo.ativo) break;
      const bonus = bonusAtaque(alvo, mods.includes('golpe-certeiro'));
      const defAlvo = defesaDoAlvo(alvo, mods.includes('quebra-guarda'));
      let d = rolarD20();
      await dadoNaArena(d, heroi);
      if (k === 0 && await ofertaPena(arena)) { d = rolarD20(); await dadoNaArena(d, heroi); }
      // Fase 8: o Bashmu exposto (mordeu a isca): a margem de crítico aumenta em 2 (19–20 vira 17–20).
      const margem = g.arma.margem - (alvo.exposto ? 2 : 0);
      const r = resolverAtaque(d, bonus.total, defAlvo, margem);
      // Fase 8: o Escudo da Sentinela bloqueia o primeiro golpe que acertaria.
      const bloqueou = r.acerto && !!alvo.dados.escudo && !alvo.escudoUsado;
      if (bloqueou) alvo.escudoUsado = true;
      let dano = 0;
      let conta = '';
      if (r.acerto && !bloqueou) {
        const dados = rolar(g.arma.qtd, g.arma.lados);
        dano = danoGolpe({ dados, atributo: perfil.danoAtributo, somaAtributo: g.somaAtributo, extra: perfil.danoExtra + (tempestade ? 1 : 0), critico: r.critico, mult: g.arma.mult });
        conta = `${g.arma.qtd}d${g.arma.lados} [${dados.join(', ')}]${g.somaAtributo ? ` + ${perfil.danoBase} ${perfil.danoAtributo}` : ''}${perfil.danoExtra ? ` +${perfil.danoExtra}` : ''}${tempestade ? ' +1' : ''}${r.critico ? ` × ${g.arma.mult}` : ''}`;
        if (k === 0 && mods.includes('golpe-devastador')) {
          const extra = rolar(dadosDevastador(nivel), g.arma.lados);
          dano += extra.reduce((t, x) => t + x, 0);
          conta += ` + Devastador [${extra.join(', ')}]`;
        }
        if (classe3 === 'ladino' && !furtivoNaRodada && g.arma.agil && desprevenidoContra(alvo)) {
          furtivoNaRodada = true;
          const extra = rolar(dadosFurtivo(nivel), 6);
          dano += extra.reduce((t, x) => t + x, 0);
          conta += ` + Furtivo [${extra.join(', ')}]`;
        }
      }
      await heroi.atacar('ataque', 20, async () => {
        if (!r.acerto) { sfx('miss'); numeroSobre(alvo.sprite, T.errouNumero, 'errou'); return; }
        if (bloqueou) {
          sfx('miss');
          alvo.sprite.respirar(false);
          alvo.sprite.mudarPose(alvo.dados.poses.bloqueio ?? alvo.dados.poses.atingido);
          numeroSobre(alvo.sprite, 'Bloqueou!', 'efeito');
          return;
        }
        sfx(r.critico ? 'crit' : 'kick');
        numeroSobre(alvo.sprite, textoDoNumero('dano', dano), r.critico ? 'critico' : 'dano');
        alvo.pv -= dano;
        causouDano = true;
        await alvo.sprite.levarDano(alvo.dados.poses.atingido);
      });
      registrar(`${g.nome}: ${d} ${bonus.partes} = ${r.total} ${T.contra} ${T.defesa} ${defAlvo}${inimigos.length > 1 ? ` (${alvo.nome})` : ''}${margem < g.arma.margem ? ` · crítico ${margem}–20` : ''} · ${bloqueou ? 'bloqueado pelo escudo' : r.acerto ? (r.critico ? T.critico : T.acerto) : T.erro}${r.acerto && !bloqueou ? ` · ${conta} = ${dano}` : ''}`);
      if (bloqueou) {
        msg(`${alvo.nome} ergue o escudo. Bloqueou!`);
        await esperar(700);
        heroiEmGuarda();
        inimigoEmGuarda(alvo);
        continue;
      }
      // A Finta vale para o próximo ataque; o Estudo do Inimigo, para os seguintes.
      alvo.cond.desprevenido = false;
      if (temPoder('estudo-do-inimigo')) alvo.cond.estudado = true;
      if (r.acerto) {
        if (alvo.cond.inconsciente) { alvo.cond.inconsciente = false; numeroSobre(alvo.sprite, 'Acordou', 'efeito'); }
        if (classe3 === 'paladino' && alvo.pv > 0) await punicao(alvo);
        if (temPoder('golpe-atordoante') && perfil.armas[0].desarmado && alvo.pv > 0 && !alvo.cond.pasmo) await atordoar(alvo);
      }
      heroiEmGuarda();
      if (alvo.pv <= 0 || (treino && alvo.pv <= metade(alvo.pvMax)) || alvo.pv <= alvo.dados.fogeComPv) { await depoisDoDano(alvo); return; }
      await checarFuria(alvo);
      inimigoEmGuarda(alvo);
    }
  }

  async function punicao(alvo: Inimigo) {
    const max = Math.min(pm, limitePunicao(nivel, sentenciada === alvo.uid));
    if (max < 1) return;
    const opcoes = Array.from({ length: max }, (_, k) => ({ id: String(k + 1), rotulo: `Usar ${k + 1} PM: +${k + 1}d6` }));
    const r = await perguntarRapido('Punição Consagrada?', opcoes, null);
    if (!r) return;
    const n = Number(r);
    gastarPm(n);
    const dados = rolar(n, 6);
    const extra = dados.reduce((t, x) => t + x, 0);
    alvo.pv -= extra;
    sfx('crit');
    numeroSobre(alvo.sprite, textoDoNumero('dano', extra), 'critico');
    registrar(`Punição Consagrada: ${n} PM · ${n}d6 [${dados.join(', ')}] = ${extra} de Essência`);
    await esperar(600);
  }

  async function atordoar(alvo: Inimigo) {
    if (pm < 2) return;
    const r = await perguntarRapido('Golpe Atordoante? (2 PM)', [{ id: 'sim', rotulo: 'Usar 2 PM' }], null);
    if (!r) return;
    gastarPm(2);
    const cd = cdDe(nivel, atributosFicha(p).SAB);
    const d = rolarD20();
    await dadoNaArena(d, alvo.sprite, true);
    const t = d + (alvo.dados.fortitude ?? 0);
    const falhou = t < cd;
    if (falhou) { alvo.cond.pasmo = true; numeroSobre(alvo.sprite, 'Pasmo', 'efeito'); }
    registrar(`Golpe Atordoante: Fortitude ${d} ${sinal(alvo.dados.fortitude ?? 0)} = ${t} · CD ${cd} · ${falhou ? 'Pasmo' : 'resistiu'}`);
    await esperar(600);
  }

  async function finta(alvo: Inimigo) {
    const b = bonusPericia(p, 'enganacao');
    const dH = rolarD20();
    const dA = rolarD20();
    const tH = dH + b.total;
    const tA = dA + (alvo.dados.intuicao ?? 0);
    const venceu = tH > tA;
    msg(`${p.nome} finge um golpe…`);
    await mostrarOposto(dH, tH, dA, tA, alvo.nome, venceu, venceu ? 'Desprevenido!' : 'Não caiu.');
    if (venceu) { alvo.cond.desprevenido = true; numeroSobre(alvo.sprite, 'Desprevenido', 'efeito'); }
    registrar(`Finta: Enganação ${dH} ${sinal(b.total)} = ${tH} × Intuição ${dA} ${sinal(alvo.dados.intuicao ?? 0)} = ${tA} · ${venceu ? 'desprevenido' : 'falhou'}`);
  }

  /** O teste de resistência de um inimigo contra uma magia (Fragilizar: −2). */
  async function resistir(i: Inimigo, tipo: 'Fortitude' | 'Reflexos' | 'Vontade', cd: number, fragil: boolean): Promise<boolean> {
    const bonus = (tipo === 'Fortitude' ? i.dados.fortitude ?? 0 : tipo === 'Reflexos' ? i.dados.reflexos ?? i.dados.iniciativa : i.dados.vontade ?? 0) - (fragil ? 2 : 0);
    const d = rolarD20();
    await dadoNaArena(d, i.sprite, true);
    const passou = d + bonus >= cd;
    registrar(`${i.nome}: ${tipo} ${d} ${sinal(bonus)} = ${d + bonus} · CD ${cd} · ${passou ? 'passou' : 'falhou'}`);
    return passou;
  }

  async function lancarMagia(alvo: Inimigo) {
    const esc = magiaEscolhida;
    magiaEscolhida = null;
    if (!esc) return;
    const { magia: m, aprimoramentos: apr, potente, fragilizar } = esc;
    const tem = (efeito: string) => apr.some((k) => m.aprimoramentos[k].efeito === efeito);
    const custo = custoMagia(m, apr, potente, fragilizar);
    gastarPm(custo);
    const cd = cdDe(nivel, atributosFicha(p).INT);
    msg(`${p.nome} lança ${m.nome}!`);
    sfx('statue-glow');
    registrar(`${m.nome}: ${custo} PM${apr.length ? ` (${apr.map((k) => m.aprimoramentos[k].texto).join(' ')})` : ''}${potente ? ' · Magia Potente' : ''}${fragilizar ? ' · Fragilizar' : ''}`);
    await heroi.atacar('ataque', 0, async () => {});
    const extraD6 = () => (apr.filter((k) => m.aprimoramentos[k].efeito === 'dado').length + (potente ? 1 : 0));
    const ferir = async (i: Inimigo, dano: number, conta: string) => {
      if (dano <= 0) { numeroSobre(i.sprite, '0', 'errou'); return; }
      sfx('kick');
      numeroSobre(i.sprite, textoDoNumero('dano', dano), 'dano');
      i.pv -= dano;
      causouDano = true;
      if (i.cond.inconsciente) i.cond.inconsciente = false;
      registrar(`${m.nome} em ${i.nome}: ${conta} = ${dano}`);
      await i.sprite.levarDano(i.dados.poses.atingido);
    };
    const area = ativos().slice(0, 3);
    if (m.id === 'misseis-magicos') {
      const dardos = 3 + apr.length;
      const d4 = rolar(dardos, 4);
      const pot = potente ? rolar(1, 6) : [];
      await ferir(alvo, danoMisseis(d4) + pot.reduce((t, x) => t + x, 0), `${dardos} × (1d4+1) [${d4.join(', ')}]${pot.length ? ` + 1d6 [${pot[0]}]` : ''}`);
      await depoisDoDano(alvo);
    } else if (m.id === 'cone-de-chamas' || m.id === 'pulso-de-mana' || m.id === 'golpe-espiritual') {
      const alvos = m.id === 'cone-de-chamas' ? area : [alvo];
      const base = m.id === 'golpe-espiritual' ? 3 : 2;
      const res = m.id === 'cone-de-chamas' ? 'Reflexos' : m.id === 'pulso-de-mana' ? 'Fortitude' : 'Vontade';
      for (const i of alvos) {
        if (fim) break;
        const n = base + extraD6() + (m.id === 'golpe-espiritual' && i.dados.espirito ? 1 : 0);
        const dados = rolar(n, 6);
        const passou = await resistir(i, res, cd, fragilizar);
        await ferir(i, danoMagia(dados, passou, true), `${n}d6 [${dados.join(', ')}]${passou ? ' ÷ 2' : ''}`);
        if (!passou && m.id === 'cone-de-chamas' && tem('chamas') && i.pv > 0) { i.cond.chamas = true; numeroSobre(i.sprite, 'Em chamas', 'efeito'); }
        if (!passou && m.id === 'pulso-de-mana' && tem('caido') && i.pv > 0) { i.caido = true; numeroSobre(i.sprite, ehEla(i) ? T.efeitoCaida : T.efeitoCaido, 'efeito'); i.sprite.mudarPose(i.dados.poses.caido ?? i.dados.poses.atingido); }
        await depoisDoDano(i);
      }
    } else if (m.id === 'armadura-arcana') {
      armaduraArcana = 4;
      atualizarFicha();
      numeroSobre(heroi, '+4 Defesa', 'efeito');
      registrar('Armadura Arcana: +4 na Defesa até o fim do combate');
    } else if (m.id === 'sono' || m.id === 'raio-debilitante' || m.id === 'luz') {
      const alvos = tem('alvo') ? [alvo, ...ativos().filter((x) => x !== alvo).slice(0, 1)] : [alvo];
      for (const i of alvos) {
        const passou = await resistir(i, m.id === 'raio-debilitante' ? 'Fortitude' : 'Vontade', cd, fragilizar);
        if (passou) { numeroSobre(i.sprite, 'Resistiu', 'errou'); continue; }
        if (m.id === 'sono') { i.cond.inconsciente = true; numeroSobre(i.sprite, 'Dormindo', 'efeito'); i.sprite.respirar(false); i.sprite.mudarPose(i.dados.poses.caido ?? i.dados.poses.atingido); }
        else if (m.id === 'luz') { i.cond.ofuscado = 1; numeroSobre(i.sprite, 'Ofuscado', 'efeito'); }
        else if (tem('debilitado')) { i.cond.debilitado = true; numeroSobre(i.sprite, 'Debilitado', 'efeito'); }
        else { i.cond.fraco = true; numeroSobre(i.sprite, 'Fraco', 'efeito'); }
      }
    } else if (m.id === 'teia') {
      for (const i of area) {
        const passou = await resistir(i, 'Reflexos', cd, fragilizar);
        if (passou) { numeroSobre(i.sprite, 'Resistiu', 'errou'); continue; }
        i.cond.enredado = true;
        numeroSobre(i.sprite, 'Enredado', 'efeito');
      }
    }
    await esperar(600);
    heroiEmGuarda();
  }

  /** Antes da ação do inimigo: condições que tomam o turno (Em Chamas, Pasmo, Inconsciente, Enredado). */
  async function condicoesDoInimigo(i: Inimigo): Promise<boolean> {
    const c = i.cond;
    if (c.chamas) {
      c.chamas = false;
      const [d] = rolar(1, 6);
      i.pv -= d;
      numeroSobre(i.sprite, textoDoNumero('dano', d), 'dano');
      msg(`${i.nome} queima e gasta o turno apagando as chamas.`);
      registrar(`Em Chamas: ${i.nome} sofre 1d6 = ${d} e se apaga`);
      await esperar(900);
      await depoisDoDano(i);
      return true;
    }
    if (c.pasmo) {
      c.pasmo = false;
      msg(`${i.nome} está pasmo e perde o turno.`);
      registrar(`${i.nome}: Pasmo (perde o turno)`);
      await esperar(900);
      return true;
    }
    if (c.inconsciente) {
      msg(`${i.nome} dorme.`);
      registrar(`${i.nome}: Inconsciente (perde o turno)`);
      await esperar(800);
      return true;
    }
    if (c.enredado) {
      const d = rolarD20();
      const t = d + (i.dados.fortitude ?? 0);
      const cd = cdDe(nivel, atributosFicha(p).INT);
      if (t >= cd) c.enredado = false;
      msg(c.enredado ? `${i.nome} se debate na teia.` : `${i.nome} se livra da teia.`);
      registrar(`${i.nome}: Enredado · ${d} ${sinal(i.dados.fortitude ?? 0)} = ${t} · CD ${cd} · ${c.enredado ? 'continua preso' : 'livre'}`);
      await esperar(900);
      return true;
    }
    return false;
  }

  /** A reação do herói quando o ataque vai acertar: devolve o bônus de Defesa usado (0 = nenhum). */
  async function reagir(total: number, d20: number): Promise<number> {
    if (!e3 || reacaoUsada || d20 === 20) return 0;
    const opcoes = reacoesDo(e3).filter((id) => pm >= REACOES[id].custo).map((id) => ({ id, rotulo: `Usar ${REACOES[id].nome} (${REACOES[id].custo} PM, +${REACOES[id].defesa})` }));
    if (!opcoes.length) return 0;
    reacoesMostradas++;
    const r = await perguntarRapido(`O golpe vai acertar (${total} contra ${defesaAtual()}).`, opcoes, tempoReacao());
    if (!r) return 0;
    reacaoUsada = true;
    gastarPm(REACOES[r].custo);
    numeroSobre(heroi, `+${REACOES[r].defesa} Defesa`, 'efeito');
    registrar(`${REACOES[r].nome}: ${REACOES[r].custo} PM · +${REACOES[r].defesa} na Defesa`);
    return REACOES[r].defesa;
  }
  let reacoesMostradas = 0;

  /** Depois de levar dano: foge, fica assustado ou (no treino) encerra pela metade dos PV. */
  async function depoisDoDano(alvo: Inimigo) {
    if (treino && alvo.pv <= metade(alvo.pvMax)) { fim = 'vitoria'; return; }
    // Fase 8: ninguém morre: com 0 PV, fica na pose de derrota (caído; o Bashmu, de joelhos) e sai da luta.
    if (alvo.pv <= 0 && alvo.dados.poses.derrotado) return inimigoDerrotado(alvo);
    await checarFuria(alvo);
    if (alvo.pv <= alvo.dados.fogeComPv) {
      if (alvo.dados.fogeNoProprioTurno) {
        alvo.assustado = true;
        numeroSobre(alvo.sprite, ehEla(alvo) ? T.efeitoAssustada : T.efeitoAssustado, 'efeito');
        inimigoEmGuarda(alvo);
        if (alvo.pv <= 0) await inimigoFoge(alvo, 'fugiu');
      } else {
        await inimigoFoge(alvo, 'fugiu');
      }
      return;
    }
    inimigoEmGuarda(alvo);
  }

  async function rasteira(alvo: Inimigo) {
    const luta = bonusPericia(p, 'luta');
    const dH = rolarD20();
    const dA = rolarD20();
    const forti = alvo.dados.fortitude ?? 0;
    const tH = dH + luta.total;
    const tA = dA + forti;
    const venceu = tH > tA;
    const ela = ehEla(alvo);
    const veredito = venceu ? (ela ? T.elaCai : T.eleCai) : (ela ? T.elaAguenta : T.eleAguenta);
    const linha = `${T.cmd.rasteira}: ${dH} + ${contaLuta(luta)} = ${tH} × ${T.fortitudeDe.replace('{nome}', alvo.nome)}: ${dA} + ${forti} = ${tA} · ${veredito}`;
    msg(fmt(T.rasteiraMsg, p.genero, { nome: p.nome }));
    sfx('rasteira');
    await heroi.rasteira(() => {
      if (venceu) {
        alvo.caido = true;
        numeroSobre(alvo.sprite, ehEla(alvo) ? T.efeitoCaida : T.efeitoCaido, 'efeito');
        alvo.sprite.respirar(false);
        alvo.sprite.mudarPose(alvo.dados.poses.caido ?? alvo.dados.poses.atingido);
      }
    });
    await mostrarOposto(dH, tH, dA, tA, alvo.nome, venceu, veredito);
    registrar(linha);
    heroiEmGuarda();
    if (venceu && treino) fim = 'rasteira';
  }

  /** As duas rolagens lado a lado (teste oposto). */
  async function mostrarOposto(dH: number, tH: number, dA: number, tA: number, nomeAlvo: string, venceu: boolean, veredito: string) {
    // Os dois dados do teste oposto: o do jogador e o do adversário (em cinza).
    const dadoH = criarDado({ tamanho: 72, classe: 'oposta-dado' });
    const dadoA = criarDado({ tamanho: 72, cinza: true, classe: 'oposta-dado' });
    const totalH = h('p', { class: 'oposta-total', hidden: true }, `= ${tH}`);
    const totalA = h('p', { class: 'oposta-total', hidden: true }, `= ${tA}`);
    const vered = h('p', { class: 'oposta-veredito', hidden: true }, veredito);
    const caixa = h('div', { class: `rolagem-oposta ${venceu ? 'sucesso' : 'falha'}`, role: 'status' },
      h('div', { class: 'oposta-lado' }, h('p', { class: 'oposta-quem' }, p.nome), dadoH.el, h('p', { class: 'oposta-d20', hidden: true }, String(dH)), totalH),
      h('p', { class: 'oposta-x' }, '×'),
      h('div', { class: 'oposta-lado' }, h('p', { class: 'oposta-quem' }, nomeAlvo), dadoA.el, h('p', { class: 'oposta-d20', hidden: true }, String(dA)), totalA),
      vered);
    arena.append(caixa);
    const pular = () => { dadoH.pular(); dadoA.pular(); };
    caixa.addEventListener('pointerdown', pular);
    await Promise.all([dadoH.rolar(dH, { curto: true }), dadoA.rolar(dA, { curto: true, silencioso: true })]);
    caixa.removeEventListener('pointerdown', pular);
    totalH.hidden = totalA.hidden = vered.hidden = false;
    await esperar(1500);
    caixa.remove();
  }

  async function conversar(cmd: 'intimidar' | 'acalmar', alvo: Inimigo) {
    const pericia: IdPericia = cmd === 'intimidar' ? 'intimidacao' : 'adestramento';
    const cd = cmd === 'intimidar' ? alvo.dados.cdIntimidar ?? 12 : alvo.dados.cdAcalmar ?? 15;
    msg(fmt(cmd === 'intimidar' ? T.intimidando : T.acalmando, p.genero, { nome: p.nome }));
    const b = bonusPericia(p, pericia);
    const r = await mostrarRolagem(el, { titulo: T.cmd[cmd], d20: rolarD20(), partes: b.partes, alvo: cd, esperarToque: false, giroMs: 800 });
    registrar(`${T.cmd[cmd]}: ${r.conta} · CD ${cd} · ${r.sucesso ? T.sucesso : T.falha}`);
    if (!r.sucesso) {
      msg(cmd === 'intimidar' ? T.intimidarFalhou : T.acalmarFalhou);
      await esperar(1100);
      return;
    }
    marcarFlag(cmd === 'intimidar' ? 'intimidou' : 'acalmou');
    if (alvo.dados.poses.recuando) {
      alvo.sprite.respirar(false);
      alvo.sprite.mudarPose(alvo.dados.poses.recuando);
    }
    msg(fmt(cmd === 'intimidar' ? T.intimidarDeuCerto : T.acalmarDeuCerto, p.genero, { inimigo: alvo.nome }));
    await esperar(1000);
    await inimigoFoge(alvo, cmd === 'intimidar' ? 'fugiu' : 'acalmou');
  }

  async function usarItem(id: string) {
    const d = ITENS_DEF[id];
    const r = curarCom(d.cura!, pvHeroi);
    darItem(id, -1);
    pvHeroi = r.novo;
    atualizarFicha();
    heroiEmGuarda();
    numeroSobre(heroi, textoDoNumero('cura', r.recuperou), 'cura');
    msg(fmt(T.usouItem, p.genero, { nome: p.nome, item: d.nome, n: r.recuperou }));
    registrar(`${T.cmd.item}: ${d.nome} · ${d.cura} = ${r.rolagem} · +${r.recuperou} PV`);
    await esperar(1000);
  }

  /* ---------------------------------------------------------------- Fase 8: os especiais do Ato II */

  async function inimigoDerrotado(i: Inimigo) {
    if (!i.ativo) return;
    i.ativo = false;
    i.cond.desequilibrado = false;
    i.exposto = false;
    i.sprite.respirar(false);
    i.sprite.el.classList.remove('brasas', 'furioso');
    i.sprite.mudarPose(i.dados.poses.derrotado);
    sfx('fall');
    const texto = comNome(i.dados.mensagemDerrota ?? '{nome} cai.', i);
    msg(texto);
    registrar(texto);
    desenharFaixa();
    await esperar(1000);
    if (!ativos().length) fim = 'vitoria';
  }

  /** Fúria (Bashmu): abaixo da metade dos PV, +dano até o fim. */
  async function checarFuria(i: Inimigo) {
    const f = i.dados.furia;
    if (!f || i.furioso || i.pv <= 0 || i.pv * 2 >= i.pvMax) return;
    i.furioso = true;
    sfx('rugido');
    i.sprite.el.classList.add('furioso');
    numeroSobre(i.sprite, `Fúria · +${f.danoExtra} dano`, 'efeito');
    const texto = comNome(f.mensagem ?? '{nome} ruge, furioso!', i);
    msg(texto);
    registrar(`${texto} (Fúria: +${f.danoExtra} no dano até o fim)`);
    await esperar(1100);
  }

  /** Dica que aparece na arena por alguns segundos (Golpe Esmagador, "Fingir desequilíbrio"). Uma vez cada. */
  const dicasMostradas: string[] = [];
  function dicaNaTela(texto: string) {
    if (dicasMostradas.includes(texto) || saiu) return;
    dicasMostradas.push(texto);
    registrar(`Dica: ${texto}`);
    const caixa = h('div', { class: 'batalha-dica-especial', role: 'status' }, texto);
    arena.append(caixa);
    window.setTimeout(() => { caixa.classList.add('saindo'); window.setTimeout(() => caixa.remove(), 400); }, 5000);
  }

  /** Sopro de Fogo (Bashmu): 3d6 de fogo; Reflexos contra a CD reduz à metade. */
  async function soprar(i: Inimigo) {
    const s = i.dados.sopro!;
    i.sprite.el.classList.remove('brasas');
    msg(comNome(s.mensagem, i));
    i.sprite.respirar(false);
    i.sprite.mudarPose(i.dados.poses[s.pose] ?? s.pose);
    i.sprite.el.classList.add('soprando');
    sfx(s.som);
    await esperar(800);
    const b = bonusPericia(p, 'reflexos');
    const r = await mostrarRolagem(el, { titulo: 'Reflexos', d20: rolarD20(), partes: b.partes, alvo: s.cd, esperarToque: false, giroMs: 800 });
    const dd = lerDado(s.dano);
    const dados = rolar(dd.qtd, dd.lados);
    const extra = i.furioso ? i.dados.furia?.danoExtra ?? 0 : 0;
    const bruto = Math.max(1, dados.reduce((t, x) => t + x, 0) + dd.mod + extra);
    const dano = r.sucesso ? Math.floor(bruto / 2) : bruto;
    i.sprite.el.classList.remove('soprando');
    numeroSobre(heroi, textoDoNumero('dano', dano), 'dano');
    pvHeroi = Math.max(0, pvHeroi - dano);
    atualizarFicha();
    await heroi.levarDano('atingido');
    registrar(`${s.nome}: Reflexos ${r.conta} · CD ${s.cd} · ${r.sucesso ? 'metade' : 'cheio'} · ${s.dano} [${dados.join(', ')}]${extra ? ` +${extra} Fúria` : ''} = ${bruto}${r.sucesso ? ` ÷ 2 = ${dano}` : ''} de fogo`);
    msg(r.sucesso ? `Você se joga de lado: metade do fogo (${dano}).` : `As chamas te envolvem (${dano}).`);
    inimigoEmGuarda(i);
    heroiEmGuarda();
    await esperar(700);
    if (pvHeroi <= 0) fim = 'derrota';
  }

  /** No turno antes do Sopro: o aviso. */
  async function avisoSopro(i: Inimigo) {
    const s = i.dados.sopro;
    if (!s || fim || i.turnos + 1 < i.proximoSopro) return;
    i.sprite.el.classList.add('brasas');
    msg(comNome(s.aviso, i));
    registrar(comNome(s.aviso, i));
    await esperar(1300);
  }

  /** "Fingir desequilíbrio" (Bashmu): Enganação contra a CD. Usa a ação; pode repetir. */
  async function fingir(alvo: Inimigo) {
    const cd = def.cdFingir ?? 13;
    msg(`${p.nome} finge perder o equilíbrio…`);
    const b = bonusPericia(p, 'enganacao');
    const r = await mostrarRolagem(el, { titulo: 'Fingir desequilíbrio', d20: rolarD20(), partes: b.partes, alvo: cd, esperarToque: false, giroMs: 800 });
    registrar(`Fingir desequilíbrio: Enganação ${r.conta} · CD ${cd} · ${r.sucesso ? 'ele morde a isca' : 'ele não acredita'}`);
    if (r.sucesso) {
      alvo.isca = 'sucesso';
      marcarFlag('finta_bashmu');
      numeroSobre(alvo.sprite, 'Mordeu a isca', 'efeito');
      msg(`${alvo.nome} morde a isca e se prepara para avançar.`);
    } else {
      alvo.isca = 'falha';
      numeroSobre(alvo.sprite, 'Não acredita', 'errou');
      msg('Ele não acredita.');
    }
    heroiEmGuarda();
    await esperar(1000);
  }

  async function inimigoFoge(i: Inimigo, motivo: 'fugiu' | 'acalmou') {
    sfx(i.dados.id.startsWith('ratazana') ? 'rato-guincho' : 'pig-squeal');
    const texto = fmt(motivo === 'fugiu' ? T.inimigoFoge : T.inimigoVolta, p.genero, { inimigo: i.nome });
    msg(texto);
    registrar(texto);
    i.ativo = false;
    await i.sprite.fugir(i.dados.poses.fugindo);
    desenharFaixa();
    if (!ativos().length) fim = 'vitoria';
  }

  // ---- turno do inimigo ----
  let acaoForcada: string | null = null;
  function escolherAcao(i: Inimigo): AtaqueDados & { id: string } {
    const ia = i.dados.ia;
    let id = ia.ataque ?? Object.keys(i.dados.ataques)[0];
    if (acaoForcada) { id = acaoForcada; acaoForcada = null; return { id, ...i.dados.ataques[id] }; }
    if (ia.tipo === 'investida' || ia.tipo === 'padrao') {
      if (i.turnos === 0 && ia.primeiro) id = ia.primeiro;
      else if (heroiCaido && ia.seCaido) id = ia.seCaido;
      else if (ia.senao) {
        let x = Math.random();
        for (const [nome, peso] of ia.senao) { if ((x -= peso) <= 0) { id = nome; break; } }
      }
    }
    return { id, ...i.dados.ataques[id] };
  }

  /** Aguardar: o ataque preparado sai antes da ação do inimigo. true = o turno dele acabou (fugiu, caiu, fim). */
  async function revidar(i: Inimigo): Promise<boolean> {
    if (!preparado) return false;
    preparado = false;
    el.classList.remove('heroi-preparado');
    if (b3) await atacar(i, { prefixo: fmt(T.revida, p.genero, { nome: p.nome }), semMods: true });
    else await bicuda(i, fmt(T.revida, p.genero, { nome: p.nome }));
    if (fim || !i.ativo || i.assustado) return true;
    await esperar(300);
    return false;
  }

  async function turnoDoInimigo(i: Inimigo) {
    if (i.assustado && i.dados.fogeNoProprioTurno) return inimigoFoge(i, 'fugiu');
    i.defesaExtra = 0;
    // Fase 8: a surpresa (emboscada) e o desequilíbrio do Golpe Esmagador acabam no turno dele.
    if (i.cond.surpreso || i.cond.desequilibrado) {
      i.cond.surpreso = false;
      i.cond.desequilibrado = false;
      inimigoEmGuarda(i);
    }
    if (i.caido) {
      i.caido = false;
      msg(fmt(T.inimigoLevanta, p.genero, { inimigo: i.nome }));
      registrar(fmt(T.inimigoLevanta, p.genero, { inimigo: i.nome }));
      await esperar(900);
      inimigoEmGuarda(i);
      i.turnos++;
      return;
    }
    // Fase 6G: Em Chamas, Pasmo, Inconsciente e Enredado tomam o turno.
    if (await condicoesDoInimigo(i)) {
      i.cond.agiu = true;
      i.turnos++;
      if (i.ativo) inimigoEmGuarda(i);
      return;
    }
    i.cond.agiu = true;
    // Fase 8: o número deste turno dele (1, 2, 3…), para o Golpe Esmagador e o Sopro de Fogo.
    const nTurno = i.turnos + 1;
    // Sopro de Fogo: no turno marcado; se ele mordeu a isca, avança com a lâmina e o sopro fica para depois.
    if (i.dados.sopro && !i.isca && nTurno >= i.proximoSopro) {
      i.turnos++;
      if (await revidar(i)) return;
      // Marca o próximo antes de soprar: o sopro espera a rolagem e o log sai antes de ele terminar.
      i.proximoSopro = nTurno + i.dados.sopro.cada;
      await soprar(i);
      return;
    }
    const atq = escolherAcao(i);
    i.turnos++;
    if (atq.acao === 'provocar') {
      msg(`${i.nome}: “${comNome(atq.mensagem, i)}”`);
      registrar(`${i.nome}: ${atq.nome}`);
      await esperar(1300);
      return;
    }
    if (atq.acao === 'defender') {
      i.defesaExtra = atq.bonusDefesa ?? 2;
      inimigoEmGuarda(i);
      msg(comNome(atq.mensagem, i));
      registrar(`${i.nome}: ${atq.nome} (+${i.defesaExtra} ${T.defesa})`);
      await esperar(900);
      await dicaDe(`aposAcao:${atq.id}`);
      return;
    }
    // Aguardar: a Bicuda preparada sai antes do ataque.
    if (await revidar(i)) return;
    // Fase 8: Golpe Esmagador (Kusarikku): a cada N turnos dele, +dano; depois fica desequilibrado.
    const ge = i.dados.golpeEsmagador;
    const esmagador = !!ge && nTurno % ge.cada === 0;
    const isca = i.isca;
    i.isca = null;
    const modIsca = isca === 'sucesso' ? -5 : isca === 'falha' ? 2 : 0;
    msg(esmagador ? comNome(ge!.mensagem, i) : isca === 'sucesso' ? `${i.nome} morde a isca e avança com tudo!` : comNome(atq.mensagem, i));
    const d = rolarD20();
    await dadoNaArena(d, i.sprite, true);
    // Fase 6G: Fraco/Debilitado/Ofuscado tiram do ataque; a Defesa soma a postura e a Armadura Arcana.
    const penal = penalidadeAtaque({ fraco: i.cond.fraco, debilitado: i.cond.debilitado, ofuscado: !!i.cond.ofuscado }) + modIsca;
    const total = d + (atq.bonus ?? 0) + penal;
    let defesaContra = defesaAtual();
    let acerto = d !== 1 && (d === 20 || total >= defesaContra);
    if (i.cond.ofuscado) i.cond.ofuscado--;
    // A reação aparece quando o ataque vai acertar; a rolagem só se resolve depois da resposta.
    if (acerto && b3) {
      defesaContra += await reagir(total, d);
      acerto = d !== 1 && (d === 20 || total >= defesaContra);
    }
    // Fase 8: margem de crítico do inimigo (Bashmu: 18–20).
    const critico = acerto && d >= (i.dados.margemCritico ?? 20);
    const dd = lerDado(atq.dano ?? '1d2');
    const extraDano = (esmagador ? ge!.danoExtra : 0) + (i.furioso ? i.dados.furia?.danoExtra ?? 0 : 0);
    const base = rolar(dd.qtd, dd.lados).reduce((a, b) => a + b, 0) + dd.mod + extraDano;
    const dano = acerto ? Math.max(1, base) * (critico ? 2 : 1) : 0;
    sfx(atq.som);
    const pose = atq.pose ? i.dados.poses[atq.pose] ?? atq.pose : i.dados.poses.ataque;
    await i.sprite.atacar(pose, atq.id === 'investida' || esmagador ? 60 : 30, async () => {
      if (!acerto) {
        sfx('miss');
        numeroSobre(heroi, T.errouNumero, 'errou');
        return;
      }
      sfx(critico ? 'crit' : 'kick');
      numeroSobre(heroi, textoDoNumero('dano', dano), critico ? 'critico' : 'dano');
      pvHeroi = Math.max(0, pvHeroi - dano);
      atualizarFicha();
      await heroi.levarDano('atingido');
    });
    const extras = `${esmagador ? ` +${ge!.danoExtra} Esmagador` : ''}${i.furioso && i.dados.furia ? ` +${i.dados.furia.danoExtra} Fúria` : ''}`;
    registrar(`${esmagador ? ge!.nome : atq.nome}${inimigos.length > 1 ? ` (${i.nome})` : ''}: ${d} ${sinal(atq.bonus ?? 0)}${penal ? ` ${sinal(penal)}` : ''}${isca === 'sucesso' ? ' (isca)' : isca === 'falha' ? ' (não acreditou)' : ''} = ${total} ${T.contra} ${T.defesa} ${defesaContra} · ${acerto ? (critico ? T.critico : T.acerto) : T.erro}${acerto ? ` · ${atq.dano}${extras} = ${Math.max(1, base)}${critico ? ` × 2 = ${dano}` : ''}` : ''}`);
    inimigoEmGuarda(i);
    if (treino && pvHeroi <= metade(pvMax)) { heroiEmGuarda(); fim = 'derrota'; return; }
    if (pvHeroi <= 0) { heroiEmGuarda(); fim = 'derrota'; return; }
    // Fase 8: depois do golpe pesado, ele perde o equilíbrio até o próximo turno dele.
    if (esmagador) {
      i.cond.desequilibrado = true;
      inimigoEmGuarda(i);
      numeroSobre(i.sprite, 'Ele perdeu o equilíbrio!', 'efeito');
      registrar(`${i.nome} perdeu o equilíbrio (−${ge!.penalidadeDefesa} na Defesa até o próximo turno dele)`);
      dicaNaTela(ge!.dica);
      await esperar(900);
    }
    // Mordeu a isca: desequilibrado até o fim do próximo turno do herói.
    if (isca === 'sucesso') {
      i.exposto = true;
      inimigoEmGuarda(i);
      numeroSobre(i.sprite, 'Desequilibrado', 'efeito');
      msg(`${i.nome} avançou demais e perdeu o equilíbrio!`);
      registrar(`${i.nome} desequilibrado: o seu próximo ataque tem +5 e crítico 2 pontos mais fácil`);
      await esperar(900);
    }
    if (acerto && i.dados.dicaAoAcertar) dicaNaTela(i.dados.dicaAoAcertar);
    // Investida: se acertou, Fortitude (CON) contra a CD ou o herói fica Caído.
    if (acerto && atq.derruba) {
      const b = bonusPericia(p, atq.derruba.pericia as IdPericia);
      const dF = rolarD20();
      await dadoNaArena(dF, heroi);
      const r = avaliar(dF, b.partes, atq.derruba.cd);
      registrar(`${T.fortitude}: ${r.conta} · CD ${atq.derruba.cd} · ${r.sucesso ? T.sucesso : T.falha}`);
      if (!r.sucesso) {
        heroiCaido = true;
        heroiEmGuarda();
        sfx('fall');
        msg(fmt(T.derrubado, p.genero, { nome: p.nome }));
        atualizarFicha();
        await esperar(900);
      } else {
        msg(fmt(T.resistiu, p.genero, { nome: p.nome }));
        await esperar(800);
      }
    }
    heroiEmGuarda();
    await avisoSopro(i);
    await dicaDe('aposAtaqueInimigo');
  }

  // ---- turno do herói ----
  async function turnoDoHeroi() {
    if (heroiCaido) {
      msg(T.levantando);
      registrar(fmt(T.logLevantando, p.genero, { nome: p.nome }));
      await esperar(1000);
      heroiCaido = false;
      atualizarFicha();
      heroiEmGuarda();
    }
    msg(fmt(T.vezDoHeroi, p.genero, { nome: p.nome }));
    await dicaDe('primeiroTurnoHeroi');
    if (pvHeroi <= metade(pvMax) && temItensDeCura()) await dicaTutorial('batalha-item');
    // Fase 6G: o começo do turno renova a reação, a ação de movimento e o Ataque Furtivo; a Postura acaba.
    movimentoUsado = false;
    reacaoUsada = false;
    furtivoNaRodada = false;
    if (defesaPostura) { defesaPostura = 0; atualizarFicha(); }
    if (b3) montarComandos();
    let escolha: { cmd: Comando; alvo?: Inimigo; item?: string };
    for (;;) {
      habilitarComandos(true);
      escolha = await new Promise<{ cmd: Comando; alvo?: Inimigo; item?: string }>((ok) => { escolher = ok; });
      escolher = null;
      habilitarComandos(false);
      // Poderes de movimento e livres não gastam a ação padrão: o menu volta.
      if (escolha.cmd === 'poderes' && poderEscolhido) {
        const x: PoderCombate = poderEscolhido;
        poderEscolhido = null;
        if (x.custo) gastarPm(x.custo);
        if (['recobrar-o-folego', 'folego-da-fe', 'toque-restaurador', 'surto-arcano'].includes(x.id)) usados.add(x.id);
        if (x.tipo === 'movimento') movimentoUsado = true;
        registrar(`${x.nome}${x.custo ? ` (${x.custo} PM)` : ''}`);
        await x.usar();
        montarComandos();
        if (fim || x.tipo === 'padrao') break;
        msg(fmt(T.vezDoHeroi, p.genero, { nome: p.nome }));
        continue;
      }
      break;
    }
    const alvo = escolha.alvo ?? ativos()[0];
    if (escolha.cmd === 'poderes') { /* já resolvido acima */ }
    else if (escolha.cmd === 'atacar') await atacar(alvo);
    else if (escolha.cmd === 'magia') await lancarMagia(alvo);
    else if (escolha.cmd === 'bicuda') await bicuda(alvo);
    else if (escolha.cmd === 'rasteira') await rasteira(alvo);
    else if (escolha.cmd === 'item' && escolha.item) await usarItem(escolha.item);
    else if (escolha.cmd === 'intimidar' || escolha.cmd === 'acalmar') await conversar(escolha.cmd, alvo);
    else if (escolha.cmd === 'fingir') await fingir(alvo);
    else {
      preparado = true;
      el.classList.add('heroi-preparado');
      msg(fmt(T.aguardando, p.genero, { nome: p.nome }));
      registrar(fmt(T.aguardando, p.genero, { nome: p.nome }));
      await esperar(900);
    }
    segredos.turno(escolha.cmd);
    // Fase 8: o desequilíbrio do Bashmu (isca) acaba no fim deste turno do herói.
    for (const i of inimigos) if (i.exposto) { i.exposto = false; inimigoEmGuarda(i); }
  }

  // ---- fim ----
  function aplicarFim(chave: string) {
    const f = def.fins?.[chave];
    if (!f) return;
    for (const fl of f.flag === undefined ? [] : Array.isArray(f.flag) ? f.flag : [f.flag]) marcarFlag(fl);
    for (const [id, n] of Object.entries(f.relacao ?? {})) mudarRelacao(id, n);
  }

  function seguirPara(cena: string) {
    void irPara(prm.retorno === 'mapa' ? 'mapa' : 'capitulo', { cena }, { duracao: 700 });
  }

  async function vitoria() {
    heroi.respirar(false);
    heroi.mudarPose('vitoria');
    if (def.semVinheta) audio.pararMusica(1800);
    else audio.tocarVinheta(ASSETS.musica('vitoria'));
    msg(fim === 'rasteira' ? fmt(T.treinoRasteira, p.genero, { inimigo: inimigos[0].nome }) : treino ? T.treinoVitoria : T.vitoria);
    el.classList.add('vitoria');
    aplicarFim(fim === 'rasteira' ? 'rasteira' : 'vitoria');
    if (def.flagDano && causouDano) marcarFlag(def.flagDano);
    atualizarCampanha({ pvAtual: treino ? pvAntes : pvHeroi, ...(b3 ? { pmAtual: treino ? pmAntes : pm } : {}) });
    // Fase 8: a vitória apaga o checkpoint da batalha.
    if (getEstado().campanha.checkpoint) atualizarCampanha({ checkpoint: null });
    if (!treino) marcarFlag(def.flagVitoria ?? 'venceu_' + def.id.split('-')[0]);
    segredos.fim({ vitoria: true, pv: pvHeroi });
    await esperar(600);
    await aguardarBencaos();
    mostrarContinuar(prm.vitoria);
  }

  async function derrota() {
    heroi.respirar(false);
    if (def.flagDano && causouDano) marcarFlag(def.flagDano);
    if (treino) {
      heroi.mudarPose('ferido');
      const n = inimigos[0];
      if (n.dados.poses.vitoria) { n.sprite.respirar(false); n.sprite.mudarPose(n.dados.poses.vitoria); }
      audio.pararMusica(1800);
      msg(fmt(T.treinoDerrota, p.genero, { inimigo: n.nome }));
      aplicarFim('derrota');
      // O treino devolve os PV e os PM de antes.
      atualizarCampanha({ pvAtual: pvAntes, ...(b3 ? { pmAtual: pmAntes } : {}) });
      await esperar(600);
      return mostrarContinuar(prm.derrota);
    }
    heroi.mudarPose('caido');
    sfx('fall');
    msg(fmt(T.derrota, p.genero, { nome: p.nome }));
    atualizarCampanha({ pvAtual: 0 });
    el.classList.add('derrota');
    await esperar(2200);
    if (saiu) return;
    // Fase 8: com checkpoint, o game over; o Continuar de lá recomeça esta batalha.
    if (prm.checkpoint) return void irPara('gameOver', { checkpoint: true }, { duracao: 900 });
    seguirPara(prm.derrota);
  }

  function mostrarContinuar(cena: string) {
    const b = botao(T.continuar, () => seguirPara(cena), { classe: 'btn-principal batalha-continuar' });
    listaComandos.replaceChildren(b);
    dica.textContent = '';
    b.focus({ preventScroll: true });
  }

  async function lutar() {
    await rolarIniciativa();
    await dicaDe('inicio');
    while (!fim && !saiu) {
      for (const o of ordem) {
        if (fim || saiu) break;
        const i = inimigos.find((x) => x.uid === o.id);
        if (i && !i.ativo) continue;
        // Fase 6D: com a cena de Alétris aberta, a luta espera.
        await aguardarBencaos();
        if (fim || saiu) break;
        marcarVez(o.id);
        if (o.id === 'heroi') await turnoDoHeroi();
        else await turnoDoInimigo(i!);
        await esperar(250);
      }
    }
    vez = null;
    if (saiu) return;
    if (fim === 'derrota') await derrota();
    else await vitoria();
  }

  // ---- escala dos sprites (inteira quando possível) ----
  function escalar() {
    if (!heroi || !inimigos.length) return;
    const altura = arena.clientHeight;
    const largInimigos = Math.max(...inimigos.map((i) => i.sprite.larguraQuadro)) * (inimigos.length > 1 ? 1.5 : 1);
    const porAltura = altura / (heroi.alturaQuadro * 2.15);
    const porLargura = (arena.clientWidth * 0.86) / (heroi.larguraQuadro + largInimigos);
    const bruto = Math.min(porAltura, porLargura);
    const k = bruto >= 2 ? Math.min(4, Math.floor(bruto)) : bruto >= 1.5 ? 1.5 : 1;
    heroi.escalar(k);
    inimigos.forEach((i) => i.sprite.escalar(k));
    el.style.setProperty('--escala', String(k));
  }
  const observador = new ResizeObserver(() => escalar());

  registrarGanchos({
    /** Fase 6C: mostra um número sobre o herói (-1) ou um inimigo (0, 1…), para conferir e fotografar. */
    numero: (k: number, texto: string, tipo: TipoNumero) => numeroSobre(k < 0 ? heroi : inimigos[k].sprite, texto, tipo),
    setPv: (n: number) => { pvHeroi = n; atualizarFicha(); heroiEmGuarda(); },
    setPvInimigo: (n: number, k = 0) => { if (inimigos[k]) inimigos[k].pv = n; },
    /** A próxima ação do inimigo (ex.: "espada"), em vez do sorteio da IA. */
    forcarAcaoInimigo: (id: string) => { acaoForcada = id; },
    setPm: (n: number) => { pm = n; atualizarFicha(); },
    /** Quanto tempo a reação fica na tela (para conferir e fotografar). */
    tempoReacao: (ms: number | null) => definirTempoReacao(ms),
    condicao: (k: number, c: Partial<Cond>) => { if (inimigos[k]) Object.assign(inimigos[k].cond, c); },
    comando: (c: Comando) => void aoComando(c),
    alvo: (k: number) => (listaComandos.querySelectorAll<HTMLButtonElement>('.batalha-alvo')[k])?.click(),
    desfazerInimigo: () => inimigos[0]?.sprite.desfazer(),
    /** Fase 8: quantos turnos o inimigo já teve (para chegar no Golpe Esmagador e no Sopro de Fogo). */
    setTurnosInimigo: (n: number, k = 0) => { if (inimigos[k]) inimigos[k].turnos = n; },
    state: () => ({
      ...estadoProgresso(),
      tela: 'batalha',
      batalha: def.id,
      inimigo: inimigos[0]?.dados.id ?? null,
      inimigos: inimigos.map((i) => ({
        uid: i.uid, id: i.dados.id, nome: i.nome, pv: i.pv, ativo: i.ativo, pose: i.sprite.pose, caido: i.caido, defesaExtra: i.defesaExtra,
        defesa: defesaDoAlvo(i, false), turnos: i.turnos, escudoUsado: i.escudoUsado, furioso: i.furioso, isca: i.isca, exposto: i.exposto, proximoSopro: i.proximoSopro,
      })),
      heroiPrimeiro, emboscada: !!prm.emboscada, checkpoint: !!prm.checkpoint, dicas: [...dicasMostradas],
      pvHeroi, pvMax, defesa, treino,
      pvInimigo: (ativos()[0] ?? inimigos[0])?.pv ?? null,
      ordem: ordem.filter((o) => o.id === 'heroi' || inimigos.find((i) => i.uid === o.id)?.ativo).map((o) => o.id),
      iniciativa: ordem.map((o) => o.valor),
      vez,
      poseHeroi: heroi?.pose ?? null,
      poseInimigo: inimigos[0]?.sprite.pose ?? null,
      heroiCaido, preparado, fim, tempestade,
      nivel, pm, pmMax, defesaAtual: defesaAtual(), defesaPostura, armaduraArcana, sentenciada, reacaoUsada, movimentoUsado, reacoesMostradas,
      condicoes: inimigos.map((i) => ({ ...i.cond })),
      reacaoVisivel: !!arena.querySelector('.batalha-reacao'),
      comandos: [...listaComandos.querySelectorAll<HTMLButtonElement>('.batalha-cmd[data-comando]')].map((b) => ({ id: b.dataset.comando, habilitado: b.dataset.liberado === '1' })),
      log: [...log],
    }),
  });

  return {
    el,
    aoEntrar() {
      void (async () => {
        await audio.carregarEfeitos([...SFX_CAPITULO, ...SFX_FASE4, ...(getEstado().campanha.ato >= 2 ? SFX_ATO2 : [])]);
        audio.tocarMusica(ASSETS.musica(def.musica ?? regiao.musica), 1200);
        for (const b of def.bestiario ?? []) encontrarCriatura(b);
        const ids = [...new Set(def.inimigos)];
        const [fH, ...folhas] = await Promise.all([
          // Fase 6E: a folha da roupa; as de classe ainda não chegaram, então vale a comum até lá.
          aparenciaDoHeroi(getEstado())!.batalhaResolvida().then((c) => carregarFolha(c)),
          ...ids.map((id) => carregarFolha(ASSETS.spriteBatalhaInimigo(INIMIGOS[id].sprite))),
        ]);
        if (saiu) return;
        heroi = new SpriteBatalha(fH, 'heroi', 'direita');
        ladoHeroi.append(heroi.el);
        const contagem: Record<string, number> = {};
        const repetidos = (id: string) => def.inimigos.filter((x) => x === id).length > 1;
        const formacao = FORMACOES[Math.min(3, def.inimigos.length)];
        inimigos = def.inimigos.slice(0, 3).map((id, k) => {
          const dados = INIMIGOS[id];
          contagem[id] = (contagem[id] ?? 0) + 1;
          const nome = repetidos(id) ? `${dados.nome} ${'ABC'[contagem[id] - 1]}` : dados.nome;
          const sprite = new SpriteBatalha(folhas[ids.indexOf(id)], 'inimigo', 'esquerda');
          const [x, y] = formacao[k];
          Object.assign(sprite.el.style, { position: 'absolute', left: `${x}%`, bottom: `${y}%`, zIndex: String(20 - Math.round(y / 5)) });
          sprite.el.dataset.uid = k === 0 ? 'inimigo' : `inimigo-${k + 1}`;
          ladoInimigo.append(sprite.el);
          const pv = treino ? dados.pv : dados.pv;
          return {
            uid: sprite.el.dataset.uid, dados, nome, pv, pvMax: dados.pv, ativo: true, assustado: false, caido: false, defesaExtra: 0, turnos: 0, sprite,
            // Fase 8: a emboscada pega o inimigo surpreso (−2 na Defesa até o primeiro turno dele).
            cond: prm.emboscada && dados.poses.surpreso ? { surpreso: true } : {},
            escudoUsado: false, furioso: false, isca: null, exposto: false, proximoSopro: dados.sopro?.primeiro ?? 0,
          } satisfies Inimigo;
        });
        ladoInimigo.classList.toggle('varios', inimigos.length > 1);
        montarComandos();
        habilitarComandos(false);
        atualizarFicha();
        escalar();
        observador.observe(arena);
        heroiEmGuarda();
        inimigos.forEach(inimigoEmGuarda);
        el.classList.add('pronta');
        msg(inimigos.length > 1 ? fmt(T.aparecemVarios, p.genero, { inimigo: inimigos[0].dados.nome }) : fmt(T.aparece, p.genero, { inimigo: inimigos[0].nome }));
        await esperar(1100);
        if (!saiu) await lutar();
      })();
    },
    aoSair() {
      saiu = true;
      segredos.destruir();
      observador.disconnect();
      delete (window as unknown as { __fdg?: unknown }).__fdg;
    },
  };
}
