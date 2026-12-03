import { atualizarConfig, getEstado, gravarJornada, type Personagem } from '../core/estado';
import { modoDevAtivo } from '../dev/modo';
import { localDoJogo } from '../core/lugar';
import { agora } from '../core/saves';
import { telaAtual } from '../core/telas';
import { fmt, textos } from '../core/textos';
import { avisar } from '../core/toasts';
import { pausarTela } from '../core/tutorial';
import { clienteNuvem, modoConta, temNuvem, usuarioAtual, atualizarUsuario } from '../nuvem/conta';
import {
  IDS_BENCAOS, RECOMPENSAS, aplicarRecompensa, jaTem, normalizarBencaos, registrar, rotuloRecompensa,
  type IdBencao, type Recompensa, type RegistroBencao,
} from './bonus';
import { abrirCenaBencao } from './cena';

/**
 * Fase 6D: o registro central das Bênçãos de Alétris. Cada detector (src/segredos/detectores/) só diz
 * "aconteceu"; aqui se decide se vale (uma vez só), abre a cena, aplica a recompensa e grava.
 *
 * ALCANCE_BENCAOS:
 * - 'jornada' (padrão): a lista fica no save (`personagem.bencaosAletris`). Um herói novo descobre tudo
 *   de novo; o convidado ganha na hora e perde ao fechar o jogo, como todo o resto.
 * - 'conta': a lista de descobertas fica no registro do usuário no PocketBase, num campo json `bencaos`
 *   da coleção `users` (que ainda NÃO existe: ver pocketbase/BENCAOS.md). A recompensa continua indo
 *   para o herói em jogo; uma bênção que a conta já descobriu não acontece de novo em nenhum herói.
 */
export type AlcanceBencaos = 'jornada' | 'conta';
export const ALCANCE_BENCAOS = 'jornada' as AlcanceBencaos;

const T = () => textos.bencaos;

/** Bênçãos ganhas sem herói em memória (tela de título num aparelho novo): vão para o próximo herói. */
interface Pendente { registro: RegistroBencao; recompensa: Recompensa }
const pendentes: Pendente[] = [];

interface Pedido { id: IdBencao; local?: string; aoAplicar?: (r: Recompensa) => void }
const fila: Pedido[] = [];
let aberta: IdBencao | null = null;
let esperando: (() => void)[] = [];
let ultimaFrase = -1;

/** A conta já descobriu esta bênção (só no alcance 'conta'). */
const daConta = (id: IdBencao): boolean =>
  ALCANCE_BENCAOS === 'conta' && modoConta() === 'conta' && !!usuarioAtual()?.bencaos?.includes(id);

/** A bênção já aconteceu (nesta jornada, na conta, pendente para o próximo herói ou na fila)? */
export function descoberta(id: IdBencao): boolean {
  return jaTem(getEstado().personagem, id) || daConta(id) || pendentes.some((p) => p.registro.id === id)
    || aberta === id || fila.some((f) => f.id === id);
}

/** As bênçãos desta jornada (e as pendentes, sem herói), na ordem em que aconteceram. */
export function bencaosDaJornada(): RegistroBencao[] {
  const p = getEstado().personagem;
  return [...(p?.bencaosAletris ?? []), ...pendentes.map((x) => x.registro)];
}

export const cenaDeBencaoAberta = (): boolean => aberta !== null;

/** Resolve quando não houver nenhuma cena de bênção aberta nem na fila. */
export function aguardarBencaos(): Promise<void> {
  if (!aberta && !fila.length) return Promise.resolve();
  return new Promise((ok) => esperando.push(ok));
}

/** Nome legível de onde o herói está. */
export function localAtual(): string {
  const tela = telaAtual();
  if (tela === 'menu') return T().localTitulo;
  if (tela === 'criacao') return T().localCriacao;
  const e = getEstado();
  const l = e.personagem ? localDoJogo(e).local : '';
  if (tela === 'batalha') return l ? `${T().localBatalha} · ${l}` : T().localBatalha;
  return l || T().localTitulo;
}

/**
 * O gatilho `id` aconteceu. Se for a primeira vez (na jornada), a cena de Alétris abre (na fila, se já
 * houver outra aberta). Devolve false quando não faz nada (repetição: nem cena, nem frase).
 */
export function disparar(id: IdBencao, o: { local?: string; aoAplicar?: (r: Recompensa) => void } = {}): boolean {
  if (descoberta(id)) return false;
  fila.push({ id, ...o });
  void processar();
  return true;
}

function sortearFrase(): string {
  const frases = T().frases;
  let i = Math.floor(Math.random() * frases.length);
  if (frases.length > 1 && i === ultimaFrase) i = (i + 1 + Math.floor(Math.random() * (frases.length - 1))) % frases.length;
  ultimaFrase = i;
  return frases[i];
}

async function processar(): Promise<void> {
  if (aberta) return;
  const pedido = fila.shift();
  if (!pedido) {
    const e = esperando;
    esperando = [];
    e.forEach((f) => f());
    return;
  }
  aberta = pedido.id;
  const local = pedido.local ?? localAtual();
  pausarTela(true);
  try {
    const recompensa: Recompensa = { ...RECOMPENSAS[pedido.id] };
    const p = getEstado().personagem;
    const frase = pedido.id === 'nome' ? T().fraseNome : sortearFrase();
    const escolha = await abrirCenaBencao({ id: pedido.id, frase, recompensa, personagem: p });
    if (recompensa.tipo === 'atributo') recompensa.atributo = escolha ?? undefined;
    const primeira = bencaosDaJornada().length === 0;
    const registro: RegistroBencao = { id: pedido.id, quando: agora().toISOString(), local, recompensa: rotuloRecompensa(recompensa), frase };
    if (p) aplicarNaJornada(p, registro, recompensa);
    else pendentes.push({ registro, recompensa });
    pedido.aoAplicar?.(recompensa);
    void salvarNaConta(pedido.id);
    if (primeira) avisar(T().novaPagina, 'toast-compendio', 'compendio');
  } finally {
    aberta = null;
    pausarTela(false);
    void processar();
  }
}

/** Aplica a recompensa ao herói em memória e grava a jornada. */
function aplicarNaJornada(p: Personagem, registro: RegistroBencao, r: Recompensa): void {
  normalizarBencaos(p);
  if (!registrar(p as Personagem & { bencaosAletris: RegistroBencao[] }, registro)) return;
  aplicarRecompensa(p.bonusPermanentes!, r);
  const c = getEstado().campanha;
  if (r.tipo === 'item') c.inventario[r.item] = (c.inventario[r.item] ?? 0) + 1;
  if (r.tipo === 'titulo') c.reais += r.reais;
  // Fase 6E: no MODO DEV, a bênção fica só no herói de teste (não muda as opções do jogo de verdade).
  if (r.tipo === 'dado' && !modoDevAtivo()) atualizarConfig({ dado: 'arco-iris' });
  gravarJornada();
  // Vida e PM na tela (cabeçalho do MENU, mapa) acompanham a ficha nova.
  window.dispatchEvent(new CustomEvent('fdg:ficha'));
}

/**
 * Herói novo: as bênçãos pendentes (ganhas sem herói, na tela de título) passam a ser dele. Um
 * "+1 atributo à escolha" pendente abre a escolha agora, com os valores do herói recém-criado.
 */
export async function entregarPendentes(): Promise<void> {
  const p = getEstado().personagem;
  if (!p) return;
  for (const x of pendentes.splice(0)) {
    if (x.recompensa.tipo === 'atributo' && !x.recompensa.atributo) {
      aberta = x.registro.id;
      pausarTela(true);
      try {
        const escolha = await abrirCenaBencao({ id: x.registro.id, frase: sortearFrase(), recompensa: x.recompensa, personagem: p });
        x.recompensa.atributo = escolha ?? undefined;
        x.registro.recompensa = rotuloRecompensa(x.recompensa);
      } finally {
        aberta = null;
        pausarTela(false);
      }
    }
    aplicarNaJornada(p, x.registro, x.recompensa);
  }
}

/** Alcance 'conta': guarda o id na conta (campo json `bencaos` da coleção `users`). */
async function salvarNaConta(id: IdBencao): Promise<void> {
  if (ALCANCE_BENCAOS !== 'conta' || modoConta() !== 'conta' || !temNuvem() || modoDevAtivo()) return;
  const u = usuarioAtual();
  if (!u || u.bencaos?.includes(id)) return;
  try {
    atualizarUsuario(await clienteNuvem().atualizar({ bencaos: [...(u.bencaos ?? []), id] }));
  } catch { /* sem rede: fica só na jornada; a próxima bênção tenta de novo com a lista inteira */ }
}

/** Para a página do Compêndio e o Diário. */
export const feitoDe = (id: IdBencao): string => fmt(T().feitos[id], getEstado().personagem?.genero ?? 'm');
export const TOTAL_BENCAOS = IDS_BENCAOS.length;
