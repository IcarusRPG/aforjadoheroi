import type { Genero } from './assets';
import {
  VERSAO_SAVE, agora, armazemLocal, gravarSlot, lerSlot, maisRecente, montarRegistro, pedirPersistencia,
  type DadosJogo, type IdSlot, type MetaSave, type RegistroSave,
} from './saves';
import { levarAntigosNosTestes } from '../nuvem/conta';
import { roupaInicial, type Roupa } from './aparencia';
import { atributosComBonus, bonusVazio, normalizarBencaos, type BonusPermanentes, type RegistroBencao } from '../segredos/bonus';
import type { Equipado, EscolhasNivel3 } from '../regras/nivel3';
import { migrarPar, prepararPar, type IdPar } from './par';

/**
 * Estado do jogo em memória. As opções ficam em `fdg.opcoes`; o resto (herói, sonho, campanha e tempo
 * de jogo) vai para os slots de save (src/core/saves.ts): o automático a cada mudança, os manuais só
 * quando o jogador escolhe.
 */

export const ATRIBUTOS = ['FOR', 'DES', 'CON', 'INT', 'SAB', 'CAR'] as const;
export type Atributo = (typeof ATRIBUTOS)[number];
export type MapaAtributos = Record<Atributo, number>;

export interface Personagem {
  nome: string;
  genero: Genero;
  raca: string;
  variante: string | null;
  origem: string;
  atributosComprados: MapaAtributos;
  bonusArake: Atributo[];
  atributosFinais: MapaAtributos;
  /** Id da classe. Saves de antes da escolha de classe têm null e retomam no passo Classe. */
  classe: string | null;
  pvMax?: number;
  pmMax?: number;
  /** Pedras da Forja (fase futura). */
  pedras?: { tolerancia: boolean; egide: boolean; verdade: boolean; preco: boolean };
  criadoEm: string;
  /** Fase 6D: as bênçãos de Alétris desta jornada (uma vez cada). Saves antigos: lista vazia. */
  bencaosAletris?: RegistroBencao[];
  /** Fase 6D: bônus das bênçãos, separados da base; somados depois da classe em todo recálculo. */
  bonusPermanentes?: BonusPermanentes;
  /**
   * Fase 6E: a roupa (busto e sprites): a comum até a transformação na Forja; depois, a da classe.
   * Saves antigos sem o campo: a da classe com o Ato I concluído (core/aparencia.ts › roupaInicial).
   */
  roupa?: Roupa;
  /** Fase 6G: o nível (sem o campo: 1). Sobe a 3 na Forja, depois de confirmar as escolhas. */
  nivel?: number;
  /** Fase 6G: as escolhas do nível 3 (perícias, poderes de classe, atributo, Voto, magias). */
  nivel3?: EscolhasNivel3;
  /** Fase 6G: o inventário vestido (corpo e mãos); as relíquias nunca saem. */
  equipado?: Equipado;
  /** Fase 6G: já viu o vídeo do renascimento nesta jornada (o "Pular" sai em 3 s, não em 8 s). */
  viuVideoForja?: boolean;
  /** Fase 6G: o par (Nyme com herói, Lino com heroína), decidido na criação; nunca muda (core/par.ts). */
  par?: IdPar;
}

/** Atributos da ficha: os da criação (`atributosFinais`, que nunca mudam) + os das bênçãos de Alétris. */
export const atributosDe = (p: Personagem): MapaAtributos => atributosComBonus(p.atributosFinais, p.bonusPermanentes);
/** Bônus permanentes (PV, PM, Defesa, perícias) das bênçãos. */
export const bonusDe = (p: Personagem | null | undefined): BonusPermanentes => p?.bonusPermanentes ?? bonusVazio();

export interface Config {
  /** 0 a 1 */
  musica: number;
  /** 0 a 1 */
  efeitos: number;
  mudo: boolean;
  /**
   * Tremores de tela (câmera) no sonho. Sem valor salvo, o padrão é ligado — ou desligado se o sistema
   * pede menos movimento (prefers-reduced-motion).
   */
  tremores?: boolean;
  /** Dicas de tutorial (Fase 4D). Sem valor = ainda não perguntado (saves antigos: sem dicas). */
  tutorial?: boolean;
  /** Ids das dicas já mostradas (valem para todas as aventuras). */
  dicasVistas?: string[];
  /** A tela de ajuda de Fülmun já apareceu sozinha uma vez. */
  ajudaFullmunVista?: boolean;
  /**
   * Animações reduzidas (Fase 5): o dado aparece com um fade, sem giro; o mapa fica sem fumaça, fogo,
   * lanternas, varal, copas e água; sem tremores. Sem valor salvo, segue o prefers-reduced-motion.
   */
  animacoesReduzidas?: boolean;
  /** Dado escolhido (src/data/dados.json). Padrão: "azul". */
  dado?: string;
  /** Em tela cheia, trava a tela na horizontal nos mapas e batalhas. */
  travarHorizontal?: boolean;
  /** A dica "Adicionar à Tela de Início" (iPhone) já apareceu no menu inicial. */
  dicaIphoneVista?: boolean;
}

/** Progresso do sonho dos deuses (primeira cena de exploração). */
export interface ProgressoSonho {
  concluido: boolean;
  /** Ids das estátuas cuja voz o herói já ouviu. */
  ouvidas: string[];
}

/** Um passo do caminho do jogador: a cena e, se houve, a escolha feita nela. */
export interface PassoCaminho {
  cena: string;
  escolha?: string;
  resultado?: string;
}

/**
 * Progresso no Prólogo e nos atos. `cena` é a cena atual (null ou "inicio" = começo da parte, com o
 * cartão); `modo` diz se ela retoma nas falas ou direto nas escolhas.
 */
export interface Campanha {
  /** 0 = Prólogo (Amanhecer Tardio); 1 = Ato I (Provação Sob a Luz); 2 = Ato II (em breve)… */
  ato: number;
  /**
   * Parte do ato. No Prólogo: "fullmun" (quarto → vila → Mirtilo) ou "templo" (lâmina → treino →
   * biblioteca → tragédia). Nos atos: 1, 2, 3…
   */
  parte?: ParteCapitulo | number;
  cena: string | null;
  modo: 'falas' | 'escolhas';
  flags: string[];
  caminho: PassoCaminho[];
  /** Escolhas "uma vez só" já usadas ("cena#índice"). */
  usadas: string[];
  /** PV atuais do herói (null = cheio). */
  pvAtual: number | null;
  bonusProximoTeste: number;
  /** Cena com a escolha que levou à última batalha (Game Over → "Tentar novamente"). */
  cenaAntesDaBatalha: string | null;
  // ---- Fase 4 (versaoSave 4) ----
  /** Marcas do relógio do atraso (0 a 4). */
  atraso: number;
  missoes: Record<string, EstadoMissao>;
  /** Quantidade de cada item (cura, itens-chave, peças de missão). */
  inventario: Record<string, number>;
  reais: number;
  /** Pontos de relação por personagem. */
  relacoes: Record<string, number>;
  compendio: ProgressoCompendio;
  /** Caderno de estudos (Fase 4E): o que já foi anunciado e se há novidade. Ausente em saves antigos. */
  caderno?: { anunciados: string[]; novidade: boolean; lidas?: string[] };
  /** Itens de mapa já recolhidos e pontos já usados (ids únicos: "fullmun:lenco", "salao:mancha-3"…). */
  coletados: string[];
  /** Contadores livres (abóboras quebradas, manchas limpas, estantes…). */
  contadores: Record<string, number>;
  /** Onde o jogo retoma: numa cena (tela de capítulo) ou num mapa, na posição salva. */
  local: LocalJogo;
  /** Fase lateral (Fase 6): o estado no início da parte (o Continuar do game over volta para ele). */
  inicioParte?: { parte: number; pv: number | null; flags: string[]; coletados: string[]; contadores: Record<string, number> };
  /** Fase 6B: os testes de perícia do ato, com a frase do resultado (Diário). */
  registro?: { ato: number; texto: string }[];
  /** Ato I (Fase 6): a voz escolhida na Forja (id do deus) e os poderes concedidos escolhidos. */
  divindade?: string | null;
  poderes?: string[];
  /** Fase 6G: PM atuais (null = cheios). */
  pmAtual?: number | null;
  // ---- Fase 8 (versaoSave 9) ----
  /** Ato II: o momento atual ("invasao", "ruas", "praca"…), o mesmo de `parte` (1 a 12) em texto. */
  momento?: string;
  /**
   * Ato II: o ponto de volta da batalha em andamento (o Continuar do game over recomeça a batalha com os
   * PV e PM de quando ela começou). Apagado na vitória.
   */
  checkpoint?: CheckpointBatalha | null;
}

/** Fase 8: o começo de uma batalha do Ato II (ver Campanha.checkpoint). */
export interface CheckpointBatalha {
  batalha: string;
  vitoria: string;
  derrota: string;
  retorno?: 'capitulo' | 'mapa';
  pv: number | null;
  pm: number | null;
  flags: string[];
}

export type ParteCapitulo = 'fullmun' | 'templo';

export type EstadoMissao = 'nao_iniciada' | 'aceita' | 'concluida' | 'recusada';

export interface LocalJogo {
  tela: 'capitulo' | 'mapa' | 'lateral';
  /** Fase lateral: o painel atual (save a cada painel). */
  painel?: number;
  mapa?: string;
  x?: number;
  y?: number;
  direcao?: string;
  /** Versão das coordenadas do mapa salvo (Fülmun 2: o mapa de chão + objetos, 2400 px de largura). */
  versaoMapa?: number;
}

/** Quantos parágrafos de cada ficha o jogador já viu, e o que ainda não abriu. */
export interface ProgressoCompendio {
  /** Personagens conhecidos (ficha liberada). */
  conhecidos: string[];
  /** Criaturas encontradas; `sabe` = "O que você sabe" liberado. */
  bestiario: Record<string, { sabe: boolean }>;
  /** Parágrafos já anunciados por ficha (para os avisos de novidade). */
  vistos: Record<string, number>;
  /** Há novidade não vista (ponto dourado no menu de pausa). */
  novidade: boolean;
}

/** Relações iniciais (Fase 4). Também usadas na migração de saves antigos. */
export const RELACOES_INICIAIS: Readonly<Record<string, number>> = {
  artho: 2, par: 2, aylin: 1, 'vo-hulda': 0, osric: 0, kobanu: 0, gerulf: 0, tobias: 0, selene: 0, dagna: 0,
};

export interface EstadoJogo {
  versao: 1;
  /** Formato do save (4 = Fase 4: atraso, missões, inventário, relações, Compêndio; 5 = slots). */
  versaoSave?: number;
  config: Config;
  personagem: Personagem | null;
  sonho: ProgressoSonho;
  campanha: Campanha;
  /** Segundos de jogo com a aba visível (seguem com o save). */
  tempoDeJogo: number;
}

/** Save único de antes da Fase 4B (migra para o slot automático). */
const CHAVE_ANTIGA = 'a-forja-do-heroi:estado';
const CHAVE_OPCOES = 'fdg.opcoes';
const configPadrao = (): Config => ({ musica: 0.7, efeitos: 0.8, mudo: false });

const padrao = (): EstadoJogo => ({
  versao: 1,
  versaoSave: VERSAO_SAVE,
  config: configPadrao(),
  personagem: null,
  sonho: { concluido: false, ouvidas: [] },
  campanha: campanhaNova(),
  tempoDeJogo: 0,
});

export const campanhaNova = (): Campanha => ({
  ato: 0, parte: 'fullmun', cena: null, modo: 'falas', flags: [], caminho: [], usadas: [], pvAtual: null, bonusProximoTeste: 0, cenaAntesDaBatalha: null,
  atraso: 0, missoes: {}, inventario: {}, reais: 0, relacoes: { ...RELACOES_INICIAIS },
  compendio: { conhecidos: [], bestiario: {}, vistos: {}, novidade: false },
  coletados: [], contadores: {}, local: { tela: 'capitulo' },
});

/**
 * Migração de saves anteriores à Fase 4. Um save parado em "Capítulo 02 · Em breve" (capítulo 2,
 * cena "inicio") entra no início do Capítulo 02 com as relações iniciais, atraso 2, sem cesto e com o
 * inventário vazio. Saves no meio do Capítulo 01 antigo recomeçam na soleira (a corrida virou o mapa).
 */
function migrar(c: Campanha, versao: number | undefined): Campanha {
  const base = campanhaNova();
  const m: Campanha = {
    ...base, ...c,
    relacoes: { ...base.relacoes, ...(c.relacoes ?? {}) },
    compendio: { ...base.compendio, ...(c.compendio ?? {}) },
    local: c.local ?? base.local,
  };
  // Fase 5: Fülmun ficou 2400/1672 maior (chão + objetos); a posição salva no mapa antigo acompanha.
  if (m.local?.mapa === 'fullmun' && m.local.x !== undefined && (m.local.versaoMapa ?? 1) < 2) {
    const k = 2400 / 1672;
    m.local = { ...m.local, x: Math.round(m.local.x * k), y: Math.round((m.local.y ?? 0) * k), versaoMapa: 2 };
  }
  const v = m as Campanha & { capitulo?: number };
  if ((versao ?? 1) < 4) {
    if ((v.capitulo ?? 1) >= 2) {
      Object.assign(m, { capitulo: 2, cena: null, modo: 'falas', atraso: 2, inventario: {}, reais: 0, relacoes: { ...RELACOES_INICIAIS }, local: { tela: 'capitulo' } });
    } else if (m.cena && ['c01-hulda', 'c01-osric', 'c01-kobanu'].includes(m.cena)) {
      Object.assign(m, { cena: 'c01-soleira', modo: 'escolhas' });
    }
  }
  // Fase 5C (versaoSave 6): um capítulo só, com duas partes. O antigo Capítulo 02 vira a parte "templo"
  // do Capítulo 01, na mesma cena ("inicio" = começo da parte); o antigo "Capítulo 03 · Em breve" vira o 02.
  if ((versao ?? 1) < 6) {
    if (v.capitulo === 2) {
      Object.assign(v, { capitulo: 1, parte: 'templo', cena: v.cena === 'inicio' ? null : v.cena });
      if (!v.flags.includes('chegou_templo')) v.flags = [...v.flags, 'chegou_templo'];
    } else if ((v.capitulo ?? 1) >= 3) Object.assign(v, { capitulo: v.capitulo! - 1, parte: undefined });
  }
  // Fase 6 (versaoSave 7): capítulos viram Prólogo + atos. O Capítulo 01 é o Prólogo (ato 0, mesma parte
  // e cena); o "Capítulo 02 · Em breve" é o começo do Ato I (parte 1, cena "inicio").
  if ((versao ?? 1) < 7 || typeof v.ato !== 'number') {
    const cap = v.capitulo ?? 1;
    if (cap <= 1) Object.assign(v, { ato: 0 });
    else Object.assign(v, { ato: 1, parte: 1, cena: 'inicio', modo: 'falas', local: { tela: 'capitulo' } });
    delete v.capitulo;
  }
  // Fase 6G (versaoSave 8): o que era da Nyme (flags, cenas, relação, Compêndio) passa a ser do "par".
  if ((versao ?? 1) < 8) migrarPar(m);
  if (m.ato === 0 && typeof m.parte !== 'string') m.parte = 'fullmun';
  if (m.ato >= 1 && typeof m.parte !== 'number') m.parte = 1;
  return m;
}

/** Fase 6E: o campo `roupa` (saves antigos: pela campanha). */
const vestir = (p: Personagem, c: Campanha | null): Personagem => ({ ...p, roupa: roupaInicial(p, c) });

/** Fase 6E: a transformação na Forja: o herói passa a vestir a roupa da classe (busto e sprites). */
export function vestirRoupa(roupa: Roupa): void {
  if (!estado.personagem) return;
  estado.personagem = { ...estado.personagem, roupa };
  salvar();
}

/** Fase 6G: grava o herói inteiro (nível 3, escolhas, equipamento). */
export function atualizarPersonagem(parcial: Partial<Personagem>): void {
  if (!estado.personagem) return;
  estado.personagem = { ...estado.personagem, ...parcial };
  salvar();
}

/** Normaliza o jogo de um save (de qualquer versão) para o formato atual. */
function lerJogo(dados: Partial<EstadoJogo> & { versaoSave?: number }): Pick<EstadoJogo, 'personagem' | 'sonho' | 'campanha' | 'tempoDeJogo'> {
  const base = padrao();
  // Fase 6G: o par do personagem (saves sem o campo: pelo gênero; heroína antiga → Lino, com aviso).
  return prepararPar({
    personagem: dados.personagem ? vestir(normalizarBencaos(dados.personagem as Personagem), dados.campanha ? migrar(dados.campanha as Campanha, dados.versaoSave) : null) : null,
    sonho: {
      concluido: dados.sonho?.concluido === true,
      ouvidas: Array.isArray(dados.sonho?.ouvidas) ? dados.sonho!.ouvidas.filter((x) => typeof x === 'string') : [],
    },
    campanha: dados.campanha ? migrar(dados.campanha as Campanha, dados.versaoSave) : base.campanha,
    tempoDeJogo: typeof dados.tempoDeJogo === 'number' && dados.tempoDeJogo >= 0 ? Math.floor(dados.tempoDeJogo) : 0,
  });
}

/** O jogo de um slot, com a versão do save (sem ela, a migração da Fase 4 trataria a campanha como antiga). */
const jogoDoRegistro = (r: RegistroSave) =>
  lerJogo({ ...(r.jogo as unknown as Partial<EstadoJogo>), versaoSave: r.versaoSave });

function lerOpcoes(): Config {
  try {
    const bruto = localStorage.getItem(CHAVE_OPCOES);
    return { ...configPadrao(), ...(bruto ? (JSON.parse(bruto) as Partial<Config>) : {}) };
  } catch {
    return configPadrao();
  }
}

function gravarOpcoes(c: Config): void {
  try { localStorage.setItem(CHAVE_OPCOES, JSON.stringify(c)); } catch (erro) { console.warn('Não foi possível salvar as opções.', erro); }
}

/* ---------- metadados do card (o nome legível do lugar vem de quem conhece mapas e capítulos) ---------- */

type ConstrutorLocal = (e: Pick<EstadoJogo, 'personagem' | 'sonho' | 'campanha'>) => { ato: number; parte?: string | number; local: string };
let construirLocal: ConstrutorLocal = (e) => ({ ato: e.sonho.concluido ? e.campanha.ato : 0, local: '' });
export function definirConstrutorLocal(fn: ConstrutorLocal): void { construirLocal = fn; }

function metaDe(jogo: Pick<EstadoJogo, 'personagem' | 'sonho' | 'campanha' | 'tempoDeJogo'>, tipo: 'auto' | 'manual'): Omit<MetaSave, 'versaoSave'> {
  const p = jogo.personagem!;
  return {
    nomeHeroi: p.nome, raca: p.raca, variante: p.variante, genero: p.genero, classe: p.classe, roupa: p.roupa ?? 'comum',
    ...construirLocal(jogo),
    tempoDeJogo: jogo.tempoDeJogo,
    salvoEm: agora().toISOString(),
    tipo,
    dado: estado.config.dado ?? 'azul',
    ...(p.bencaosAletris?.some((b) => b.id === 'nome') ? { escolhidoAletris: true } : {}),
  };
}

const copia = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/**
 * Migra o save único antigo (`a-forja-do-heroi:estado`) para o slot automático, e as opções dele para
 * `fdg.opcoes`. Os manuais começam vazios. A chave antiga sai depois de migrada.
 */
function migrarSaveAntigo(): void {
  let bruto: string | null = null;
  try { bruto = localStorage.getItem(CHAVE_ANTIGA); } catch { return; }
  if (bruto === null) return;
  try {
    const dados = JSON.parse(bruto) as Partial<EstadoJogo> & { versaoSave?: number };
    try {
      if (dados.config && localStorage.getItem(CHAVE_OPCOES) === null) gravarOpcoes({ ...configPadrao(), ...dados.config });
    } catch { /* sem armazenamento */ }
    const jogo = lerJogo(dados);
    if (jogo.personagem && armazemLocal.ler('auto') === null) {
      const reg = montarRegistro(metaDe(jogo, 'auto'), copia(jogo) as unknown as DadosJogo);
      if (dados.personagem?.criadoEm) reg.meta.salvoEm = new Date(Math.max(Date.parse(dados.personagem.criadoEm) || 0, 0)).toISOString();
      if (!armazemLocal.gravar('auto', JSON.stringify(reg))) return;
    }
    localStorage.removeItem(CHAVE_ANTIGA);
  } catch (erro) {
    console.warn('Save antigo ilegível; ficou onde estava.', erro);
  }
}

const estado: EstadoJogo = padrao();
estado.config = lerOpcoes();
/** Fase 6D: de qual slot veio o jogo em memória (o menu grava uma bênção nele, sem mexer nos outros). */
let slotDeOrigem: IdSlot = 'auto';

/**
 * Abre o jogo: migra o save antigo e carrega as opções e o save mais recente (para o Compêndio do
 * menu e o Continuar). O main.ts chama uma vez, depois de registrar o construtor dos nomes de lugar.
 */
export function iniciarEstado(): void {
  migrarSaveAntigo();
  levarAntigosNosTestes();
  estado.config = lerOpcoes();
  const recente = maisRecente();
  if (recente) { Object.assign(estado, jogoDoRegistro(recente.registro)); slotDeOrigem = recente.slot; }
}

export const getEstado = (): Readonly<EstadoJogo> => estado;

/**
 * Fase 4C: o armazém de saves mudou (entrou numa conta, virou convidado, saiu). Fora de um jogo em
 * andamento, o jogo em memória passa a ser o save mais recente do armazém novo (ou nenhum).
 */
export function recarregarDoArmazem(): void {
  const config = estado.config;
  Object.assign(estado, padrao(), { config });
  const recente = maisRecente();
  if (recente) { Object.assign(estado, jogoDoRegistro(recente.registro)); slotDeOrigem = recente.slot; }
}

/** Grava o jogo em andamento no automático agora (convidado que acabou de criar conta). */
export function salvarAgora(): boolean {
  if (!estado.personagem) return false;
  return gravarSlot('auto', montarRegistro(metaDe(estado, 'auto'), copia(retratoAtual(false)) as unknown as DadosJogo));
}

/** Autosave: grava o jogo atual no slot automático (sempre por cima). Sem herói, não há o que salvar. */
function salvar(): void {
  if (!estado.personagem) return;
  gravarSlot('auto', montarRegistro(metaDe(estado, 'auto'), copia(retratoAtual(false)) as unknown as DadosJogo));
}

/* ---------- início da cena: um save manual no meio de uma cena volta para o começo dela ---------- */

/** Campanha de quando a cena atual começou (antes dos efeitos de entrada). null = fora de cena. */
let inicioCena: Campanha | null = null;

/** O palco chama ao entrar numa cena, antes de aplicar os efeitos de entrada. */
export function marcarInicioCena(cena: string, modo: 'falas' | 'escolhas'): void {
  inicioCena = copia({ ...estado.campanha, cena, modo });
}
export function limparInicioCena(): void { inicioCena = null; }
export const emCena = (): boolean => inicioCena !== null;

function retratoAtual(doInicioDaCena: boolean): Pick<EstadoJogo, 'personagem' | 'sonho' | 'campanha' | 'tempoDeJogo'> {
  const campanha = doInicioDaCena && inicioCena ? inicioCena : estado.campanha;
  return { personagem: estado.personagem, sonho: estado.sonho, campanha, tempoDeJogo: estado.tempoDeJogo };
}

/** Save manual: no meio de uma cena, grava o começo dela; no mapa, a posição exata. */
export function salvarManual(slot: Exclude<IdSlot, 'auto'>): boolean {
  if (!estado.personagem) return false;
  const jogo = copia(retratoAtual(true));
  const ok = gravarSlot(slot, montarRegistro(metaDe(jogo, 'manual'), jogo as unknown as DadosJogo));
  if (ok) pedirPersistencia();
  return ok;
}

/** Troca o jogo em memória pelo de um save (o automático só muda no próximo autosave). */
export function carregarSlot(slot: IdSlot): boolean {
  const info = lerSlot(slot);
  if (info.estado !== 'ok') return false;
  Object.assign(estado, jogoDoRegistro(info.registro));
  slotDeOrigem = slot;
  inicioCena = null;
  return true;
}

/**
 * Fase 6D: grava a jornada em memória depois de uma bênção. Jogando, é o autosave de sempre; fora do
 * jogo (tela de título, Opções do menu), grava no próprio slot de onde ela veio, sem trocar o automático.
 */
export function gravarJornada(): void {
  if (!estado.personagem) return;
  if (contando || slotDeOrigem === 'auto') { salvar(); return; }
  const info = lerSlot(slotDeOrigem);
  const jogo = info.estado === 'ok'
    ? { ...(info.registro.jogo as unknown as Pick<EstadoJogo, 'personagem' | 'sonho' | 'campanha' | 'tempoDeJogo'>), personagem: estado.personagem, campanha: estado.campanha }
    : retratoAtual(false);
  gravarSlot(slotDeOrigem, montarRegistro(metaDe(jogo, 'manual'), copia(jogo) as unknown as DadosJogo));
}

/* ---------- tempo de jogo: só com a aba visível e fora do menu e da criação ---------- */

let contando = false;
export function contarTempo(sim: boolean): void { contando = sim; }
if (typeof window !== 'undefined') {
  window.setInterval(() => {
    if (contando && estado.personagem && document.visibilityState === 'visible') estado.tempoDeJogo++;
  }, 1000);
  // Ao esconder a aba (ou fechar), guarda o tempo de jogo no automático.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden' || !contando || !estado.personagem) return;
    // Só guarda o tempo se o automático ainda é desta aventura (outra aba pode ter gravado outra).
    const auto = lerSlot('auto');
    if (auto.estado === 'ok' && JSON.stringify(auto.registro.jogo.personagem) !== JSON.stringify(estado.personagem)) return;
    salvar();
  });
}

const sistemaPedeMenosMovimento = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Animações reduzidas? (Opções; sem valor salvo, o que o sistema pede.) */
export function animacoesReduzidas(): boolean {
  const salvo = estado.config.animacoesReduzidas;
  return typeof salvo === 'boolean' ? salvo : sistemaPedeMenosMovimento();
}

/** A câmera pode tremer? (Opções → "Tremores de tela"; desligados com animações reduzidas. O som toca de qualquer jeito.) */
export function tremoresLigados(): boolean {
  if (animacoesReduzidas()) return false;
  const salvo = estado.config.tremores;
  if (typeof salvo === 'boolean') return salvo;
  return !sistemaPedeMenosMovimento();
}

export function atualizarConfig(parcial: Partial<Config>): void {
  Object.assign(estado.config, parcial);
  gravarOpcoes(estado.config);
  marcarAnimacoes();
}

/** Classe "animacoes-reduzidas" no <html>, para o CSS (Fase 6: memória, LEVANTE, tocha, cartões). */
export function marcarAnimacoes(): void {
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('animacoes-reduzidas', animacoesReduzidas());
}

/**
 * Fase 6E (MODO DEV): troca o jogo inteiro em memória por um montado na hora (herói, sonho e campanha)
 * e grava no armazém atual (o slot DEV, travado pelo modo).
 */
export function substituirJogo(jogo: { personagem: Personagem; sonho: EstadoJogo['sonho']; campanha: Campanha }): void {
  Object.assign(estado, lerJogo({ ...jogo, tempoDeJogo: 0, versaoSave: VERSAO_SAVE }));
  slotDeOrigem = 'auto';
  inicioCena = null;
  salvar();
}

/** Salva um herói novo (e zera o progresso do sonho, que é dele). */
export function salvarPersonagem(p: Personagem): void {
  estado.personagem = { ...normalizarBencaos(p), roupa: p.roupa ?? 'comum' };
  slotDeOrigem = 'auto';
  estado.sonho = { concluido: false, ouvidas: [] };
  estado.campanha = campanhaNova();
  estado.tempoDeJogo = 0;
  inicioCena = null;
  // Primeiro autosave da aventura nova: só aqui o slot automático passa a ser dela.
  salvar();
}

/** Atualiza o progresso do capítulo e salva. */
export function atualizarCampanha(parcial: Partial<Campanha>): void {
  Object.assign(estado.campanha, parcial);
  salvar();
}

export function temFlag(flag: string): boolean {
  return estado.campanha.flags.includes(flag);
}

export function marcarFlag(flag: string): void {
  if (!temFlag(flag)) {
    estado.campanha.flags.push(flag);
    salvar();
  }
}

/** Registra uma voz ouvida no sonho (sem repetir). */
export function ouvirVoz(id: string): void {
  if (!estado.sonho.ouvidas.includes(id)) {
    estado.sonho.ouvidas.push(id);
    salvar();
  }
}

export function concluirSonho(): void {
  estado.sonho.concluido = true;
  salvar();
}

/** Há herói em memória (do save mais recente ou da aventura em andamento). */
export const temSave = (): boolean => estado.personagem !== null;
