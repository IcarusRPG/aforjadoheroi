import PONTOS_JSON from '../data/dev/pontos.json';
import PODERES from '../data/poderes-concedidos.json';
import { roupaDaClasse, type Roupa } from '../core/aparencia';
import { CLASSES, classePorId, pedrasIniciais, pmPrimeiroNivel, pvPrimeiroNivel } from '../core/classes';
import { ATRIBUTOS, campanhaNova, getEstado, substituirJogo, type Atributo, type Campanha, type MapaAtributos, type Personagem } from '../core/estado';
import type { Genero } from '../core/assets';
import { atributosFinais, bonusAEscolher } from '../core/regras';
import { irPara, type NomeTela } from '../core/telas';
import { telaDaCampanha } from '../screens/fimCapitulo';
import { pedirForja } from './modo';
import { periciaOrigemDe } from '../core/pericias';
import { classe3, escolhasPadrao, type IdClasse } from '../regras/nivel3';
import { parDoGenero, type IdPar } from '../core/par';

/**
 * Fase 6E · MODO DEV: os pontos de início (src/data/dev/pontos.json) e a montagem do jogo de teste.
 * Todo ponto novo das próximas fases entra no JSON (ver o comentário no topo dele e o CLAUDE.md).
 */

export interface PontoInicio {
  id: string;
  grupo: string;
  nome: string;
  /** 1 = antes da Forja (roupa comum); 3 = depois (forjado, roupa da classe). */
  nivel: 1 | 3;
  campanha: Partial<Campanha>;
  tela?: NomeTela;
  batalha?: { batalha: string; vitoria: string; derrota: string; retorno?: 'capitulo' | 'mapa'; checkpoint?: boolean; emboscada?: boolean };
  forja?: 'transformacao';
}

export const DADOS_DEV = PONTOS_JSON as unknown as {
  flagsAjustaveis: string[];
  relacoesAjustaveis: string[];
  grupos: { id: string; nome: string }[];
  pontos: PontoInicio[];
};
export const pontoPorId = (id: string) => DADOS_DEV.pontos.find((p) => p.id === id) ?? null;

export const RACAS_DEV = ['arake', 'ayoran', 'azakar', 'nyashi'] as const;
export const DEUSES_DEV = ['solem', 'justar', 'ardor', 'expiria', 'eternus', 'mentis', 'irae'] as const;
const PODERES_DE = (PODERES as unknown as { deuses: Record<string, { id: string; nome: string }[]> }).deuses;
export const poderesDoDeus = (deus: string) => PODERES_DE[deus] ?? [];
export const quantosPoderes = (classe: string) => (classe === 'paladino' ? 2 : 1);

/** Atributos comprados "padrão da classe": o atributo-chave em 3, CON em 2, o resto do saldo espalhado. */
export function atributosPadrao(classe: string): MapaAtributos {
  const chave = (classePorId(classe)?.atributoChave ?? 'FOR') as Atributo;
  const m = Object.fromEntries(ATRIBUTOS.map((a) => [a, 0])) as MapaAtributos;
  m[chave] = 3;
  if (chave !== 'CON') m.CON = 2;
  const outro = chave === 'DES' ? 'SAB' : 'DES';
  m[outro as Atributo] = 1;
  return m;
}

export interface HeroiDev {
  nome: string;
  raca: (typeof RACAS_DEV)[number];
  genero: Genero;
  classe: string;
  divindade: string;
  /** null = o nível do ponto. */
  nivel: 1 | 3 | null;
  /** Comprados (antes dos bônus de raça). */
  atributos: MapaAtributos;
  /** null = automáticos (os primeiros válidos). */
  poderes: string[] | null;
  /** auto = comum antes da Forja, da classe depois. */
  roupa: 'auto' | 'comum' | 'classe';
  /** Fase 6G: auto = o do gênero (herói → Nyme, heroína → Lino); ou forçado, para testar. */
  par: 'auto' | IdPar;
}

export interface AjustesDev {
  flags: string[];
  relacoes: Record<string, number>;
  pv: number | null;
  pm: number | null;
  reais: number;
  itens: Record<string, number>;
}

export function heroiPadrao(): HeroiDev {
  return { nome: 'Teste', raca: 'arake', genero: 'm', classe: 'guerreiro', divindade: 'solem', nivel: null, atributos: atributosPadrao('guerreiro'), poderes: null, roupa: 'auto', par: 'auto' };
}

const sortear = <T,>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)];
export function heroiAleatorio(): HeroiDev {
  const classe = sortear(CLASSES.filter((c) => c.jogavelDemo).map((c) => c.id));
  return {
    nome: sortear(['Teste', 'Lira', 'Bram', 'Iara', 'Tomas', 'Nara']),
    raca: sortear(RACAS_DEV), genero: sortear(['m', 'f'] as const), classe, divindade: sortear(DEUSES_DEV),
    nivel: null, atributos: atributosPadrao(classe), poderes: null, roupa: 'auto', par: 'auto',
  };
}

/** Os ajustes de partida de um ponto (os padrões que a tela mostra). */
export function ajustesPadrao(ponto: PontoInicio): AjustesDev {
  const base = campanhaNova();
  const c = { ...base, ...ponto.campanha };
  return {
    flags: [...(c.flags ?? [])],
    relacoes: Object.fromEntries(DADOS_DEV.relacoesAjustaveis.map((id) => [id, c.relacoes?.[id] ?? base.relacoes[id] ?? 0])),
    pv: null,
    pm: null,
    reais: c.reais ?? 0,
    itens: { ...(c.inventario ?? {}) },
  };
}

/** Monta o herói e a campanha do ponto (sem mexer no estado). */
export function montarJogo(heroi: HeroiDev, ponto: PontoInicio, aj: AjustesDev): { personagem: Personagem; campanha: Campanha } {
  const classe = classePorId(heroi.classe) ?? CLASSES[0];
  // Araké escolhe 3 atributos (+1): os três primeiros que não estão no máximo.
  const bonus = ATRIBUTOS.slice(0, bonusAEscolher(heroi.raca)) as Atributo[];
  const finais = atributosFinais(heroi.atributos, heroi.raca, bonus);
  const nivel = heroi.nivel ?? ponto.nivel;
  const depois = nivel >= 3;
  const roupa: Roupa = heroi.roupa === 'comum' ? 'comum' : heroi.roupa === 'classe' || depois ? roupaDaClasse(classe.id) : 'comum';
  const personagem: Personagem = {
    nome: heroi.nome.trim() || 'Teste',
    genero: heroi.genero,
    raca: heroi.raca,
    variante: heroi.raca === 'azakar' ? 'luz' : null,
    origem: 'estudioso',
    atributosComprados: { ...heroi.atributos },
    bonusArake: bonus,
    atributosFinais: finais,
    classe: classe.id,
    pvMax: pvPrimeiroNivel(classe, finais),
    pmMax: pmPrimeiroNivel(classe, finais, heroi.raca),
    pedras: pedrasIniciais(),
    criadoEm: new Date().toISOString(),
    roupa,
    par: heroi.par === 'auto' ? parDoGenero(heroi.genero) : heroi.par,
  };
  // Nível 3 (Fase 6G): as escolhas sugeridas e o equipamento da classe já vestido.
  if (depois && classe3(classe.id)) {
    personagem.nivel = 3;
    personagem.nivel3 = escolhasPadrao(classe.id as IdClasse, finais, periciaOrigemDe(personagem));
    personagem.equipado = { ...classe3(classe.id)!.equipado };
  }
  const base = campanhaNova();
  const pc = ponto.campanha;
  const flags = new Set([...aj.flags]);
  // Nível 3: a Forja já aconteceu.
  if (depois) for (const f of ['forjado', 'escolheu_voz']) flags.add(f);
  const poderes = heroi.poderes ?? poderesDoDeus(heroi.divindade).slice(0, quantosPoderes(classe.id)).map((x) => x.id);
  const campanha: Campanha = {
    ...base,
    ...pc,
    flags: [...flags],
    relacoes: { ...base.relacoes, ...(pc.relacoes ?? {}), ...aj.relacoes },
    inventario: { ...aj.itens },
    reais: aj.reais,
    pvAtual: aj.pv,
    missoes: { ...(pc.missoes ?? {}) },
    compendio: { ...base.compendio, ...(pc.compendio ?? {}) },
    coletados: [...(pc.coletados ?? [])],
    contadores: { ...(pc.contadores ?? {}) },
    local: { ...(pc.local ?? base.local) },
    ...(pc.ato && pc.ato >= 1 && (depois || ponto.forja) ? { divindade: heroi.divindade, poderes: depois ? poderes : [] } : {}),
  };
  if (ponto.forja === 'transformacao') campanha.poderes = poderes;
  return { personagem, campanha };
}

/** Começa aqui: grava o jogo de teste no slot DEV e vai para a tela do ponto. */
export function comecarNoPonto(heroi: HeroiDev, ponto: PontoInicio, aj: AjustesDev): void {
  const { personagem, campanha } = montarJogo(heroi, ponto, aj);
  // Fase 8A: o ponto do sonho começa do zero (sem vozes ouvidas), direto no mapa e com os pensamentos.
  const sonho = ponto.tela === 'sonho' ? { concluido: false, ouvidas: [] } : { concluido: true, ouvidas: ['solem', 'justar', 'irae'] };
  substituirJogo({ personagem, sonho, campanha });
  pedirForja(ponto.forja ?? null);
  if (ponto.batalha) { void irPara('batalha', { ...ponto.batalha }, { duracao: 500 }); return; }
  void irPara(ponto.tela ?? telaDaCampanha(), undefined, { duracao: 500 });
}

/** O herói em jogo, para a tela "Ir para outro ponto de início" já vir preenchida. */
export function heroiDoJogo(): HeroiDev | null {
  const e = getEstado();
  const p = e.personagem;
  if (!p || !p.classe) return null;
  return {
    nome: p.nome, raca: p.raca as HeroiDev['raca'], genero: p.genero, classe: p.classe,
    divindade: e.campanha.divindade ?? 'solem', nivel: null, atributos: { ...p.atributosComprados }, poderes: null, roupa: 'auto',
    par: p.par && p.par !== parDoGenero(p.genero) ? p.par : 'auto',
  };
}
