import MAPA_JSON from '../data/mapas/salao-forja.json';
import { consumirPedidoForja } from '../dev/modo';
import { ASSETS, SFX_ATO1, src, urlAsset } from '../core/assets';
import { aparenciaDoHeroi, caminhoChibi, ligarBusto, cadeiaBusto, roupaDaClasse, roupaDe } from '../core/aparencia';
import { audio } from '../core/audio';
import { verificarCaderno } from '../core/caderno';
import { importar } from '../core/carregar';
import { classePorId, nomeDaClasse } from '../core/classes';
import { pmDaClasse, pvDaClasse } from '../core/progresso';
import { animacoesReduzidas, atualizarCampanha, getEstado, marcarFlag, vestirRoupa } from '../core/estado';
import { garantirEtapa } from '../core/etapas';
import { estadoProgresso, modoTeste, registrarGanchos } from '../core/ganchos';
import { nivelDe } from '../core/pericias';
import { fluxoNivel3 } from './nivel3';
import { NIVEL_DA_FORJA } from '../regras/nivel3';
import { vestir } from './inventario';
import { estadoVideoForja, preCarregarVideoForja, tocarVideoForja, type FimVideo } from './videoForja';
import { irPara, type Tela } from '../core/telas';
import { ehToque, textos } from '../core/textos';
import { abrirModal, botao, esperar, h } from '../core/ui';
import { dadosDeus, interpolar } from '../narrativa/capitulo';
import { criarPalco, type Palco } from '../narrativa/palco';
import type { Controles } from '../exploracao/controles';
import type { Motor } from '../exploracao/motor';
import { blocosDoChao, type DadosMapa } from '../exploracao/tipos';
import { abrirMenuPausa } from './pausa';
import { estadoSeteVozes, tocarSeteVozes, vozesDoSalao } from './seteVozes';

/**
 * Ato I, Parte 6 · O Salão e a Forja: o mapa do Salão (motor de mapas, visto de cima) com a coluna de luz
 * do pedestal, as sete vozes (um deus por vez, Fase 8A), a escolha do coração (pela estátua ou pela lista do menu),
 * a divindade que se apresenta e as telas da Forja: juramento, relíquia, vídeo do renascimento,
 * transformação, nível 3 (com os poderes concedidos), o inventário vestido e o "Erga-se". Termina no "Fim do Ato I".
 */

interface Estatua { id: string; cor: string; base: { x: number; y: number }; foco: { x: number; y: number } }
const MAPA = MAPA_JSON as unknown as DadosMapa & { estatuas: Estatua[]; musica: string };
const DEUSES = MAPA.estatuas.map((e) => e.id);

/** As frases do sonho (Fase 2), pelo deus. */
const VOZES_SONHO = textos.sonho.vozes as Record<string, { titulo: string; mensagem: string }>;
const T = textos.forja;

export function telaSalao(): Tela {
  const p = getEstado().personagem!;
  const classe = classePorId(p.classe);
  const c0 = getEstado().campanha;
  // Começo da parte: cena "inicio" (o fim da Parte 5 marca). Depois da entrada, o save grava cena null
  // com o Salão como lugar: retomar continua dali (Fase 6B; antes recomeçava).
  const comecoDaParte = c0.cena === 'inicio' || c0.local.tela !== 'mapa';

  const jogoEl = h('div', { class: 'salao-jogo' });
  const palcoEl = h('div', { class: 'lateral-palco salao-palco' });
  const forjaEl = h('div', { class: 'forja', hidden: true });
  const el = h('div', { class: 'tela-salao' }, jogoEl, palcoEl, forjaEl);

  let motor: Motor | null = null;
  let controles: Controles | null = null;
  let palco: Palco | null = null;
  let cenaAberta: string | null = null;
  let ocupado = false;
  let saiu = false;
  let fecharPausa: (() => void) | null = null;
  let pronto = false;
  let etapaForja: string | null = null;
  /** Fase 6E: a transformação do sprite (para os testes e as fotos). */
  let transf: { etapa: string; progresso: number } | null = null;
  /** Testes com ?transfPassos=1: a transformação para em cada etapa até o gancho continuarTransformacao. */
  let seguirTransf: (() => void) | null = null;
  let pacote: typeof import('../exploracao/pacote') | null = null;
  let efeitos: EfeitosSalao | null = null;
  /** Fase 8A: a sequência das sete vozes está na tela (a música volta ao volume normal ao sair). */
  let vozesAtivas = false;

  const feito = (id: string) => getEstado().campanha.coletados.includes(`salao:${id}`);
  const marcar = (id: string) => { if (!feito(id)) atualizarCampanha({ coletados: [...getEstado().campanha.coletados, `salao:${id}`] }); };
  const deus = () => dadosDeus(getEstado().campanha.divindade);

  function travar(sim: boolean) {
    ocupado = sim;
    motor?.bloquear(sim);
    controles?.habilitar(!sim);
    if (sim) controles?.mostrarInteracao(false);
  }

  function falar(id: string): Promise<void> {
    return new Promise((ok) => {
      cenaAberta = id;
      travar(true);
      el.classList.add('com-palco');
      palco?.destruir();
      palcoEl.replaceChildren();
      const fechar = () => {
        palco?.destruir();
        palco = null;
        palcoEl.replaceChildren();
        el.classList.remove('com-palco');
        cenaAberta = null;
        travar(false);
        ok();
      };
      palco = criarPalco({ sobreMapa: true, aoBatalha: () => {}, aoFim: fechar, aoMapa: fechar, aoVoltar: fechar });
      palcoEl.append(palco.el);
      void palco.entrar(id, 'falas');
    });
  }

  /* ------------------------------------------------------------ as sete vozes */

  /** Posição na tela (CSS px) de um ponto do mapa. */
  function naTela(x: number, y: number) {
    const cam = motor!.cena.cameras.main;
    const v = cam.worldView;
    const canvas = motor!.cena.game.canvas;
    const k = canvas.getBoundingClientRect().width / canvas.width;
    const r = jogoEl.getBoundingClientRect();
    return { x: r.left + (x - v.x) * cam.zoom * k, y: r.top + (y - v.y) * cam.zoom * k };
  }

  /**
   * Fase 8A: as sete vozes, um deus por vez (Sólem, Justar, Ardor, Expiria, Eternus, Mentis, Irae): a
   * estátua acende com um feixe até o pedestal, a imagem do deus entra do lado dela e a frase do sonho é
   * digitada. Depois do sétimo (ou do PULAR), as sete acendem juntas e vem a caixa de sempre.
   */
  async function seteVozes() {
    if (!motor || feito('vozes')) return;
    marcar('vozes');
    travar(true);
    await motor.caminharAte(MAPA.pontos!.frentePedestal.x, MAPA.pontos!.frentePedestal.y);
    motor.virar('cima');
    if (saiu) return;
    // A música da Forja mais baixa durante a sequência.
    vozesAtivas = true;
    audio.volumeRelativo(0.4);
    await tocarSeteVozes({
      raiz: el,
      vozes: vozesDoSalao(),
      aoAcender: (id) => efeitos?.vozAcesa(id),
      aoTodas: () => { efeitos?.vozesJuntas(); audio.sfx('divine-chord', { ganho: 0.7 }); },
      cancelada: () => saiu,
    });
    vozesAtivas = false;
    audio.volumeRelativo(1);
    if (saiu) return;
    await falar('f-vozes');
    efeitos?.vozesFim();
    travar(false);
  }

  /* ------------------------------------------------------------ a escolha do coração */

  async function ouvirEstatua(id: string) {
    if (ocupado || getEstado().campanha.divindade || !feito('vozes')) return;
    efeitos?.destacar(id);
    audio.sfx('statue-glow', { ganho: 0.7 });
    await falar(`f-voz-${id}`);
    if (getEstado().campanha.divindade) return seguirVoz();
    efeitos?.destacar(null);
  }

  function escolherEmLista() {
    if (getEstado().campanha.divindade || ocupado) return;
    let fechar = () => {};
    const lista = h('div', { class: 'forja-lista' }, ...DEUSES.map((id) => {
      const frase = interpolar(PALAVRAS[id]);
      const b = h('button', { type: 'button', class: 'forja-lista-item', 'data-deus': id, style: `--cor: ${MAPA.estatuas.find((e) => e.id === id)!.cor}` },
        h('span', { class: 'forja-lista-titulo' }, VOZES_SONHO[id].titulo),
        h('span', { class: 'forja-lista-frase' }, `“${frase}”`));
      b.addEventListener('click', () => {
        fechar();
        atualizarCampanha({ divindade: id });
        marcarFlag('escolheu_voz');
        void seguirVoz();
      });
      return b;
    }));
    fechar = abrirModal(T.listaTitulo, h('div', {}, h('p', { class: 'forja-lista-intro' }, T.listaIntro), lista), textos.cenas.fechar);
  }

  async function seguirVoz() {
    const d = deus();
    if (!d || !motor) return;
    travar(true);
    efeitos?.seguir(d.id);
    audio.sfx('statue-awaken');
    await esperar(1600);
    // A divindade se apresenta: grande e luminosa sobre o Salão escurecido.
    const apres = h('div', { class: 'forja-divindade', 'data-deus': d.id, style: `--cor: ${corDe(d.id)}` },
      h('img', { class: 'forja-divindade-img', src: src(`img/panteao/${d.imagem}.webp`), alt: d.nome, draggable: 'false' }),
      h('div', { class: 'forja-divindade-texto' },
        h('h2', { class: 'forja-divindade-nome' }, d.nome),
        h('p', { class: 'forja-divindade-grupo' }, d.grupo === 'alfar' ? 'Alfar' : 'Baldur'),
        h('p', { class: 'forja-divindade-dominio' }, d.dominio)));
    el.append(apres);
    requestAnimationFrame(() => apres.classList.add('visivel'));
    audio.sfx('divine-chord');
    await esperar(1800);
    await falar('f-apresentacao');
    travar(true);
    apres.classList.add('saindo');
    await esperar(600);
    apres.remove();
    await forja();
  }

  /* ------------------------------------------------------------ a Forja */

  function tela(classe: string, ...filhos: (Node | null)[]) {
    forjaEl.hidden = false;
    const t = h('section', { class: `forja-tela ${classe}` }, ...filhos);
    forjaEl.replaceChildren(t);
    requestAnimationFrame(() => t.classList.add('visivel'));
    return t;
  }
  const clique = (b: HTMLButtonElement) => new Promise<void>((ok) => b.addEventListener('click', () => ok(), { once: true }));

  async function forja() {
    const d = deus()!;
    const c = getEstado().campanha;
    // Fase 6E (MODO DEV): o ponto "A transformação" começa direto depois da relíquia.
    if (consumirPedidoForja() === 'transformacao') return forjaDepoisDaReliquia(d);
    // 1. Juramento: os três votos, cada um com o eco do túnel antes do "Eu juro".
    etapaForja = 'juramento';
    const ecos: Record<string, string> = {
      tolerancia: c.flags.includes('caminho_tolerancia') ? T.ecos.toleranciaCom : T.ecos.toleranciaSem,
      coragem: c.flags.includes('seguiu_a_luz') ? T.ecos.coragemLuz : T.ecos.coragem,
      protecao: T.ecos.protecao,
    };
    for (const [i, voto] of (['tolerancia', 'coragem', 'protecao'] as const).entries()) {
      const btn = botao(T.euJuro, () => {}, { classe: 'btn-principal forja-juro' });
      tela('forja-juramento',
        h('p', { class: 'forja-rotulo' }, `${T.juramento} · ${i + 1}/3`),
        h('h2', { class: 'forja-voto', 'data-voto': voto }, interpolar(T.votos[voto])),
        h('p', { class: 'forja-eco' }, interpolar(ecos[voto])),
        btn);
      btn.focus({ preventScroll: true });
      await clique(btn);
      audio.sfx('hero-confirm');
      marcarFlag(`jurou_${voto}`);
    }
    const seguir1 = botao(textos.cenas.continuar, () => {}, { classe: 'btn-principal' });
    tela('forja-juramento forja-depois',
      h('p', { class: 'forja-fala' }, h('strong', {}, `${T.voce}: `), interpolar(T.depoisVoce)),
      h('p', { class: 'forja-fala' }, h('strong', {}, `${d.nome}: `), interpolar(T.depoisDeus)),
      seguir1);
    await clique(seguir1);

    // 2. A relíquia da classe, com um zoom lento; as quatro pedras dormem (a da Tolerância brilha fraco).
    // Fase 6G: tocar na relíquia leva ao vídeo do renascimento (o toque libera o som no celular).
    etapaForja = 'reliquia';
    const tolerancia = getEstado().campanha.flags.includes('caminho_tolerancia');
    const pedras = h('div', { class: 'forja-pedras', 'aria-label': T.pedras },
      ...(['tolerancia', 'egide', 'verdade', 'preco'] as const).map((id) =>
        h('span', { class: `forja-pedra pedra-${id === 'preco' ? 'vermelha' : 'azul'}${id === 'tolerancia' && tolerancia ? ' brilha' : ''}`, 'data-pedra': id, title: T.nomesPedras[id] })));
    const tocarReliquia = h('button', { type: 'button', class: 'forja-reliquia-quadro forja-reliquia-tocar', 'aria-label': `Tocar na relíquia (${classe?.reliquia ?? ''})` },
      h('img', { class: 'forja-reliquia-img', src: src(ASSETS.cena(`cena-reliquia-${p.classe}`)), alt: classe?.reliquia ?? '', 'data-classe': p.classe ?? '' })) as HTMLButtonElement;
    const seguir3 = botao('Tocar na relíquia', () => {}, { classe: 'btn-principal forja-tocar-reliquia' });
    tela('forja-reliquia',
      tocarReliquia,
      h('p', { class: 'forja-texto' }, T.reliquiaTexto),
      pedras,
      tolerancia ? h('p', { class: 'forja-eco' }, T.toleranciaBrilha) : null,
      seguir3);
    audio.sfx('statue-glow');
    // O vídeo começa DENTRO do toque (síncrono), para o som tocar no celular.
    const video = await new Promise<Promise<FimVideo>>((ok) => {
      const ir = () => { tocarReliquia.disabled = seguir3.disabled = true; ok(tocarVideoForja()); };
      tocarReliquia.addEventListener('click', ir, { once: true });
      seguir3.addEventListener('click', ir, { once: true });
    });
    etapaForja = 'video';
    forjaEl.hidden = true;
    forjaEl.replaceChildren();
    await video;

    await forjaDepoisDaReliquia(d);
  }

  async function forjaDepoisDaReliquia(d: NonNullable<ReturnType<typeof deus>>) {
    // 3. Fase 6E: a transformação no mapa (o sprite comum vira o da classe). Retomar depois de transformado: pula.
    await transformacao();

    // 4. Fase 6G: a ficha nova do nível 3 (a cura acontece aqui: PV e PM ao máximo, já com os valores novos).
    if (nivelDe(getEstado().personagem) < NIVEL_DA_FORJA) {
      etapaForja = 'nivel3';
      forjaEl.hidden = false;
      await fluxoNivel3({ raiz: forjaEl, aoEtapa: (e) => { etapaForja = `nivel3:${e}`; } });
    }
    marcarFlag('forjado');

    // 5. Vestindo: a peça abençoada e a relíquia voam para o inventário vestido.
    etapaForja = 'vestindo';
    const seguir5 = botao(textos.cenas.continuar, () => {}, { classe: 'btn-principal', desabilitado: true });
    const areaVestir = h('div', { class: 'forja-vestir' });
    tela('forja-vestindo', h('p', { class: 'forja-rotulo' }, 'A Forja'), h('h2', { class: 'forja-titulo' }, 'Os deuses vestem você'), areaVestir, seguir5);
    await vestir(areaVestir);
    seguir5.disabled = false;
    seguir5.focus({ preventScroll: true });
    await clique(seguir5);

    // 6. Revelação: "Erga-se, {Classe} de {Divindade}", com o busto do herói determinado.
    etapaForja = 'revelacao';
    const nomeClasse = classe ? nomeDaClasse(classe, p.genero) : '';
    const fim = botao(textos.cenas.continuar, () => {}, { classe: 'btn-principal' });
    // Fase 6E: começa no busto comum (determinado), um clarão branco de 0,3 s, e o busto da classe
    // (determinado, com brilho). Com animações reduzidas, um crossfade.
    const roupaNova = roupaDaClasse(p.classe);
    const antes = ligarBusto(h('img', { class: 'forja-busto forja-busto-antes', alt: '', 'aria-hidden': 'true' }) as HTMLImageElement, cadeiaBusto(p, 'comum', 'determinado'));
    const busto = ligarBusto(h('img', { class: 'forja-busto forja-busto-novo', alt: p.nome }) as HTMLImageElement, cadeiaBusto(p, roupaNova, 'determinado'));
    busto.dataset.expressao = 'determinado';
    busto.dataset.roupa = roupaNova;
    const flash = h('div', { class: 'forja-busto-flash', 'aria-hidden': 'true' });
    const quadroBusto = h('div', { class: 'forja-busto-quadro', 'data-fase': 'antes' }, antes, busto, flash);
    tela('forja-revelacao',
      quadroBusto,
      h('h1', { class: 'forja-erga' }, T.ergaSe.replace('{classe}', nomeClasse).replace('{divindade}', d.nome)),
      fim);
    audio.sfx('start');
    void (async () => {
      await esperar(animacoesReduzidas() ? 400 : 700);
      quadroBusto.dataset.fase = animacoesReduzidas() ? 'troca' : 'clarao';
      await esperar(animacoesReduzidas() ? 1000 : 300);
      quadroBusto.dataset.fase = 'depois';
    })();
    // O que é liberado: o Caderno (anotação e perguntas respondidas) e o Compêndio (o nome de cada voz).
    verificarCaderno();
    await clique(fim);
    etapaForja = null;
    void irPara('fimCapitulo', undefined, { duracao: 1200 });
  }

  /** Fase 6E: o sprite comum vira o da classe, no pedestal, de frente; a roupa nova vai para o save. */
  async function transformacao() {
    const roupaNova = roupaDaClasse(p.classe);
    if (roupaNova === 'comum' || getEstado().personagem?.roupa === roupaNova || !motor || !pacote) {
      if (roupaNova !== 'comum' && getEstado().personagem?.roupa !== roupaNova) vestirRoupa(roupaNova);
      return;
    }
    etapaForja = 'transformacao';
    transf = { etapa: 'preparando', progresso: 0 };
    forjaEl.hidden = true;
    const pedestal = MAPA.pontos!.pedestal;
    motor.teleportar(pedestal.x, pedestal.y + 30, 'baixo');
    motor.seguirCamera();
    const chave = await motor.carregarFolhaHeroi(src(caminhoChibi(p, roupaNova)));
    if (!chave) { vestirRoupa(roupaNova); transf = { etapa: 'fim', progresso: 1 }; return; }
    audio.sfx('tochas-acendendo', { ganho: 0.35 });
    window.setTimeout(() => audio.sfx('divine-chord', { ganho: 0.6 }), 700);
    const passos = modoTeste() && new URLSearchParams(location.search).has('transfPassos');
    await pacote.transformar(motor, chave, {
      reduzidas: animacoesReduzidas(),
      cor: Number.parseInt(corDe(getEstado().campanha.divindade ?? '').slice(1), 16),
      aoTrocar: () => vestirRoupa(roupaNova),
      aoEtapa: (e) => { transf = e; },
      esperarEtapa: passos ? () => new Promise<void>((ok) => { seguirTransf = ok; }) : undefined,
    });
    await esperar(500);
  }

  const corDe = (id: string) => MAPA.estatuas.find((e) => e.id === id)?.cor ?? '#ffd25a';

  /* ------------------------------------------------------------ entrada */

  function interagir() {
    if (!motor || ocupado) return;
    const id = motor.proximo();
    if (id && DEUSES.includes(id)) void ouvirEstatua(id);
  }

  function abrirPausa() {
    if (fecharPausa || ocupado) return;
    motor?.pausar(true);
    controles?.habilitar(false);
    fecharPausa = abrirMenuPausa({
      aoFechar: () => { fecharPausa = null; motor?.pausar(false); if (!ocupado) controles?.habilitar(true); },
      // Opção acessível: a mesma escolha, numa lista.
      ajuda: !getEstado().campanha.divindade && feito('vozes') ? { rotulo: T.escolherLista, abrir: escolherEmLista } : undefined,
    });
  }

  registrarGanchos({
    avancar: () => palco?.tocar(),
    // Teleporta para perto e caminha até o ponto (os gatilhos só disparam andando).
    andarAte: (x: number, y: number) => { if (!motor) return; motor.teleportar(x, Math.min(y + 110, 1180)); void motor.caminharAte(x, y); },
    interagir: () => interagir(),
    escolherLista: () => escolherEmLista(),
    continuarTransformacao: () => { const f = seguirTransf; seguirTransf = null; f?.(); },
    state: () => ({
      ...estadoProgresso(),
      tela: 'salao',
      cena: cenaAberta,
      digitando: palco?.digitando() ?? false,
      escolhas: palco?.escolhasVisiveis() ?? [],
      ocupado,
      pronto,
      heroi: motor?.posicao() ?? null,
      proximo: motor?.proximo() ?? null,
      // Fase 8A: a sequência das sete vozes (substitui os balões juntos).
      vozes: estadoSeteVozes(),
      estatuasTela: motor ? Object.fromEntries(MAPA.estatuas.map((e) => { const q = naTela(e.foco.x, e.foco.y); return [e.id, { x: Math.round(q.x), y: Math.round(q.y) }]; })) : null,
      coluna: efeitos?.estado() ?? null,
      forja: etapaForja,
      transformacao: transf,
      roupa: roupaDe(getEstado().personagem),
      bustoRevelacao: (forjaEl.querySelector<HTMLElement>('.forja-busto-quadro')?.dataset.fase) ?? null,
      pvMaxForja: pvDaClasse(getEstado().personagem ?? p),
      pmMaxForja: pmDaClasse(getEstado().personagem ?? p),
      video: estadoVideoForja(),
    }),
  });

  return {
    el,
    aoEntrar() {
      void (async () => {
        preCarregarVideoForja();
        const sons = audio.carregarEfeitos([...SFX_ATO1]);
        await garantirEtapa('a1salao', el);
        await sons;
        if (saiu) return;
        const pac = await importar(() => import('../exploracao/pacote'));
        pacote = pac;
        const { Controles } = await importar(() => import('../exploracao/controles'));
        controles = new Controles({ raiz: el, toque: ehToque(), rotuloInteragir: textos.cenas.continuar, rotuloPausa: textos.cenas.pausa, aoInteragir: interagir, aoPausar: abrirPausa });
        controles.habilitar(false);
        const l = getEstado().campanha.local;
        const ini = !comecoDaParte && l.tela === 'mapa' && l.mapa === MAPA.id && l.x !== undefined ? { x: l.x, y: l.y ?? MAPA.inicio.y } : MAPA.inicio;
        motor = await pac.criarMotor({
          container: jogoEl,
          mapa: MAPA,
          blocos: blocosDoChao(MAPA).map((b) => ({ ...b, url: src(b.imagem) })),
          heroi: { raca: p.raca, genero: p.genero, spriteUrl: urlAsset(await aparenciaDoHeroi(getEstado())!.spriteResolvido()) },
          entrada: () => controles?.vetor() ?? { x: 0, y: 0 },
          debugPermitido: import.meta.env.DEV,
          debugInicial: false,
          inicio: { ...ini, direcao: 'cima' },
          aoProximidade: (id) => controles?.mostrarInteracao(!!id && !ocupado && feito('vozes') && !getEstado().campanha.divindade),
          aoEntrarGatilho: (id) => { if (id === 'pedestal') void seteVozes(); },
          aoPasso: () => audio.sfx('step-marble', { taxa: 0.85 + Math.random() * 0.3, ganho: 0.45 }),
          aoCriar: (m) => { efeitos = new EfeitosSalao(m, pac.Phaser, MAPA.estatuas, MAPA.pontos!.pedestal, animacoesReduzidas()); },
        });
        if (saiu) { motor.destruir(); return; }
        motor.bloquear(true);
        if (comecoDaParte) {
          audio.pararMusica(600);
          // Sem cartão de "Parte N" (Fase 6B): só o fade da troca de tela.
          await esperar(600);
          if (saiu) return;
          atualizarCampanha({ cena: null, local: { tela: 'mapa', mapa: MAPA.id } });
        }
        // Ao entrar, um silêncio de 1 s antes da música.
        window.setTimeout(() => { if (!saiu) audio.tocarMusica(ASSETS.musica(MAPA.musica), 2500); }, 1000);
        if (!feito('entrada')) {
          marcar('entrada');
          await falar('f-entrada');
        }
        if (getEstado().campanha.divindade) {
          efeitos?.seguir(getEstado().campanha.divindade!);
          pronto = true;
          return void forja();
        }
        motor.bloquear(false);
        controles.habilitar(true);
        pronto = true;
      })();
    },
    aoSair() {
      saiu = true;
      if (vozesAtivas) audio.volumeRelativo(1);
      palco?.destruir();
      fecharPausa?.();
      controles?.destruir();
      efeitos?.destruir();
      motor?.destruir();
      motor = null;
      efeitos = null;
      document.querySelectorAll('.modal-fundo').forEach((m) => m.remove());
    },
  };
}

/** As frases próprias de cada deus, ditas ao escolher a estátua (as mesmas das cenas f-voz-*). */
const PALAVRAS: Record<string, string> = {
  solem: 'Onde houver escuridão, leve a luz. Mesmo quando ela queimar suas mãos.',
  justar: 'Toda escolha tem peso. Eu ensino a carregá-lo sem cair.',
  ardor: 'Nenhuma corrente é forte o bastante para quem decide ser livre.',
  expiria: 'Eu guardo o último suspiro de todos. Proteja os que ainda não devem partir.',
  eternus: 'Todo fim é um recomeço. Eu vejo o caminho que você ainda não vê.',
  mentis: 'O tempo ensina a quem tem paciência. Pense antes, e vença depois.',
  irae: 'Sua fúria não é fraqueza. Deixe-a ser a tempestade que protege.',
};

/* ------------------------------------------------------------ efeitos do Salão (Phaser) */

type PhaserNS = typeof import('phaser');

/**
 * A luz mágica do pedestal (por código; não há abertura no teto): uma coluna de luz dourada que sobe do
 * pedestal e se perde no escuro, com faíscas e runas subindo devagar; os veios dourados do chão brilham
 * de leve. As estátuas acendem na cor do deus; ao seguir uma voz, a coluna toma a cor dela e as outras
 * estátuas apagam devagar.
 */
class EfeitosSalao {
  private coluna: Phaser.GameObjects.Image;
  private base: Phaser.GameObjects.Image;
  private veu: Phaser.GameObjects.Rectangle;
  private brilhos = new Map<string, Phaser.GameObjects.Image>();
  /** Fase 8A: o feixe fino de cada estátua até o pedestal (as sete vozes). */
  private feixes = new Map<string, Phaser.GameObjects.Graphics>();
  private acesas = new Set<string>();
  private timer: Phaser.Time.TimerEvent | null = null;
  private cor = 0xffd25a;
  private escolhido: string | null = null;

  constructor(private m: Motor, Ph: PhaserNS, private estatuas: Estatua[], pedestal: { x: number; y: number }, private reduzidas: boolean) {
    const cena = m.cena;
    const PROF_ALTO = 300_000;
    if (!cena.textures.exists('salao-coluna')) {
      const c = cena.textures.createCanvas('salao-coluna', 64, 512)!;
      const ctx = c.getContext();
      const g = ctx.createLinearGradient(0, 512, 0, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 512);
      // Bordas suaves.
      const lados = ctx.createLinearGradient(0, 0, 64, 0);
      lados.addColorStop(0, 'rgba(0,0,0,1)');
      lados.addColorStop(0.3, 'rgba(0,0,0,0)');
      lados.addColorStop(0.7, 'rgba(0,0,0,0)');
      lados.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = lados;
      ctx.fillRect(0, 0, 64, 512);
      c.refresh();
    }
    if (!cena.textures.exists('salao-halo')) {
      const c = cena.textures.createCanvas('salao-halo', 128, 128)!;
      const ctx = c.getContext();
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.3)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      c.refresh();
    }
    this.veu = cena.add.rectangle(0, 0, 1254, 1254, 0x000000, 0).setOrigin(0, 0).setDepth(PROF_ALTO - 2);
    this.base = cena.add.image(pedestal.x, pedestal.y + 20, 'salao-halo').setBlendMode(Ph.BlendModes.ADD).setDisplaySize(420, 220).setTint(this.cor).setAlpha(0.55).setDepth(PROF_ALTO);
    this.coluna = cena.add.image(pedestal.x, pedestal.y + 10, 'salao-coluna').setOrigin(0.5, 1).setBlendMode(Ph.BlendModes.ADD)
      .setDisplaySize(150, 720).setTint(this.cor).setAlpha(0.8).setDepth(PROF_ALTO + 1);
    for (const e of estatuas) {
      this.brilhos.set(e.id, cena.add.image(e.foco.x, e.foco.y, 'salao-halo').setBlendMode(Ph.BlendModes.ADD)
        .setDisplaySize(300, 360).setTint(Number.parseInt(e.cor.slice(1), 16)).setAlpha(0).setDepth(PROF_ALTO - 1));
    }
    for (const e of estatuas) {
      const g = cena.add.graphics().setBlendMode(Ph.BlendModes.ADD).setDepth(PROF_ALTO - 1).setAlpha(0);
      const cor = Number.parseInt(e.cor.slice(1), 16);
      g.lineStyle(14, cor, 0.18).lineBetween(e.foco.x, e.foco.y + 40, pedestal.x, pedestal.y);
      g.lineStyle(4, cor, 0.85).lineBetween(e.foco.x, e.foco.y + 40, pedestal.x, pedestal.y);
      this.feixes.set(e.id, g);
    }
    if (!reduzidas) {
      cena.tweens.add({ targets: this.coluna, alpha: { from: 0.65, to: 0.9 }, duration: 2400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      cena.tweens.add({ targets: this.base, alpha: { from: 0.4, to: 0.7 }, duration: 3100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      // Faíscas e pequenas runas subindo devagar.
      const runas = ['ᚱ', 'ᛟ', 'ᚨ', 'ᛉ', 'ᛞ', 'ᛊ', 'ᚦ'];
      this.timer = cena.time.addEvent({
        delay: 260, loop: true, callback: () => {
          const runa = Math.random() < 0.25;
          const x = pedestal.x + (Math.random() * 2 - 1) * 48;
          const o = runa
            ? cena.add.text(x, pedestal.y - 10, runas[Math.floor(Math.random() * runas.length)], { fontFamily: 'serif', fontSize: '22px', color: '#fff3c4' }).setOrigin(0.5)
            : cena.add.image(x, pedestal.y - 10, 'salao-halo').setDisplaySize(10, 10);
          o.setDepth(PROF_ALTO + 2).setAlpha(0.9);
          if ('setBlendMode' in o) (o as Phaser.GameObjects.Image).setBlendMode(Ph.BlendModes.ADD);
          if ('setTint' in o) (o as Phaser.GameObjects.Image).setTint(this.cor);
          cena.tweens.add({ targets: o, y: pedestal.y - 420 - Math.random() * 160, x: x + (Math.random() * 2 - 1) * 30, alpha: 0, duration: 3200 + Math.random() * 1600, onComplete: () => o.destroy() });
        },
      });
    }
  }

  /** Uma estátua acende na cor do deus e as outras escurecem um pouco (null: tudo volta). */
  destacar(id: string | null) {
    this.m.cena.tweens.add({ targets: this.veu, fillAlpha: id ? 0.25 : 0, duration: 400 });
    for (const [k, b] of this.brilhos) this.m.cena.tweens.add({ targets: b, alpha: k === id ? 0.8 : 0, duration: 400 });
  }

  /** Fase 8A: uma voz da sequência: véu a 55%, só a estátua dela acesa, com o feixe até o pedestal (null: apaga). */
  vozAcesa(id: string | null) {
    const t = this.reduzidas ? 150 : 400;
    this.acesas = new Set(id ? [id] : []);
    this.m.cena.tweens.add({ targets: this.veu, fillAlpha: 0.55, duration: t });
    for (const [k, b] of this.brilhos) this.m.cena.tweens.add({ targets: b, alpha: k === id ? 0.95 : 0, duration: t });
    for (const [k, g] of this.feixes) this.m.cena.tweens.add({ targets: g, alpha: k === id ? 1 : 0, duration: t });
  }

  /** Fase 8A: depois do sétimo, as sete acendem juntas e os sete feixes se encontram no pedestal. */
  vozesJuntas() {
    const t = this.reduzidas ? 150 : 700;
    this.acesas = new Set(this.estatuas.map((e) => e.id));
    this.m.cena.tweens.add({ targets: this.veu, fillAlpha: 0.55, duration: t });
    for (const [, b] of this.brilhos) this.m.cena.tweens.add({ targets: b, alpha: 0.75, duration: t });
    for (const [, g] of this.feixes) this.m.cena.tweens.add({ targets: g, alpha: 1, duration: t });
  }

  /** Fase 8A: fim da sequência: o véu sai e as estátuas e os feixes apagam. */
  vozesFim() {
    this.acesas.clear();
    this.m.cena.tweens.add({ targets: this.veu, fillAlpha: 0, duration: 600 });
    for (const [, b] of this.brilhos) this.m.cena.tweens.add({ targets: b, alpha: 0, duration: 600 });
    for (const [, g] of this.feixes) this.m.cena.tweens.add({ targets: g, alpha: 0, duration: 600 });
  }

  /** Seguiu a voz: a estátua acende de vez, as outras apagam devagar e a coluna toma a cor do deus. */
  seguir(id: string) {
    this.escolhido = id;
    const e = this.estatuas.find((x) => x.id === id);
    this.cor = e ? Number.parseInt(e.cor.slice(1), 16) : this.cor;
    this.coluna.setTint(this.cor);
    this.base.setTint(this.cor);
    this.m.cena.tweens.add({ targets: this.veu, fillAlpha: 0.5, duration: this.reduzidas ? 10 : 1800 });
    for (const [k, b] of this.brilhos) this.m.cena.tweens.add({ targets: b, alpha: k === id ? 1 : 0, duration: this.reduzidas ? 10 : 1800 });
  }

  estado() {
    return { cor: `#${this.cor.toString(16).padStart(6, '0')}`, escolhido: this.escolhido, visivel: this.coluna.visible && this.coluna.alpha > 0.3, acesas: [...this.acesas], veu: Math.round(this.veu.fillAlpha * 100) / 100 };
  }

  destruir() { this.timer?.remove(); }
}
