import PODERES_JSON from '../data/poderes-concedidos.json';
import { audio } from '../core/audio';
import { classePorId, nomeDaClasse } from '../core/classes';
import { animacoesReduzidas, atualizarCampanha, atualizarPersonagem, atributosDe, getEstado, temFlag, type Personagem } from '../core/estado';
import { verificarCaderno } from '../core/caderno';
import { PERICIAS, baseFicha, bonusPericia, defesaDe, nivelDe, periciaOrigemDe, pvAntesDaForjaDe, type IdPericia } from '../core/pericias';
import { pmDaClasse, pvDaClasse } from '../core/progresso';
import { botao, esperar, h } from '../core/ui';
import { dadosDeus } from '../narrativa/capitulo';
import { vestir } from './inventario';
import {
  CLASSES3, MAGIAS, classe3, NIVEL_DA_FORJA, PODERES_DE_CLASSE, VOTOS, atributosNivel, bloqueio, defesaNivel, perfilAtaque, periciasEscolhiveis,
  pmNivel, pvNivel, quantasMagias, sugestaoPericias, validar, type Atr, type DadosClasse3, type EscolhasNivel3, type IdClasse, type IdVoto, type Selo,
} from '../regras/nivel3';

/**
 * Fase 6G · a ficha nova do nível 3: a subida (os números sobem até os novos, as habilidades da classe
 * aparecem como cartas) e as escolhas, um passo por tela, com "Voltar" em todas:
 * perícias → Voto (Paladino) → poderes de classe → magias (Arcanista) → Poderes Concedidos → resumo.
 * "Confirmar" grava tudo (nível 3, escolhas, Poderes Concedidos, PV e PM cheios) e fica permanente.
 */

const PODERES_DE = (PODERES_JSON as unknown as { deuses: Record<string, PoderConcedido[]> }).deuses;
interface PoderConcedido { id: string; nome: string; custoPM: number | null; acao: string; frequencia: string; descricao: string }
const ACOES: Record<string, string> = { movimento: 'Ação de movimento', padrao: 'Ação padrão', completa: 'Ação completa', livre: 'Ação livre', reacao: 'Reação', passivo: 'Passivo' };
const NOMES_ATR: Record<Atr, string> = { FOR: 'Força', DES: 'Destreza', CON: 'Constituição', INT: 'Inteligência', SAB: 'Sabedoria', CAR: 'Carisma' };

export type EtapaNivel3 = 'animacao' | 'pericias' | 'voto' | 'poderes' | 'magias' | 'concedidos' | 'resumo';

export interface OpcoesNivel3 {
  /** Onde desenhar (a camada da Forja). */
  raiz: HTMLElement;
  aoEtapa?: (e: EtapaNivel3) => void;
}

const nomePericia = (id: string) => (PERICIAS as Record<string, { nome: string }>)[id]?.nome ?? id;
const sinal = (n: number) => (n < 0 ? `−${Math.abs(n)}` : `+${n}`);

/** A subida ao nível 3 e as escolhas. Resolve depois do "Confirmar" (tudo já gravado). */
export async function fluxoNivel3(o: OpcoesNivel3): Promise<void> {
  const p = getEstado().personagem!;
  const c = CLASSES3[p.classe as IdClasse];
  const classe = classePorId(p.classe)!;
  const nomeClasse = nomeDaClasse(classe, p.genero);
  const origem = periciaOrigemDe(p);
  const base = atributosDe(p);
  const divindade = getEstado().campanha.divindade ?? null;
  const concedidosDisp = divindade ? PODERES_DE[divindade] ?? [] : [];
  const quantosConcedidos = p.classe === 'paladino' ? 2 : 1;

  // Escolhas em andamento (voltam preenchidas ao rever).
  const e: EscolhasNivel3 = p.nivel3 ? structuredClone(p.nivel3) : { pericias: sugestaoPericias(c.id, origem), poderes: [], atributo: null, presenca: null, voto: null, magias: [] };
  let concedidos = (getEstado().campanha.poderes ?? []).filter((x) => concedidosDisp.some((d) => d.id === x)).slice(0, quantosConcedidos);

  const tela = (classeCss: string, ...filhos: (Node | null)[]) => {
    o.raiz.hidden = false;
    const t = h('section', { class: `forja-tela nivel3 ${classeCss}` }, ...filhos);
    o.raiz.replaceChildren(t);
    t.scrollTop = 0;
    requestAnimationFrame(() => t.classList.add('visivel'));
    return t;
  };

  await subida(o, p, c, nomeClasse, tela);

  const passos: EtapaNivel3[] = ['pericias', ...(c.id === 'paladino' ? ['voto' as const] : []), 'poderes', ...(c.id === 'arcanista' ? ['magias' as const] : []), ...(concedidosDisp.length ? ['concedidos' as const] : []), 'resumo'];
  let i = 0;
  for (;;) {
    const etapa = passos[i];
    o.aoEtapa?.(etapa);
    const r = etapa === 'pericias' ? await passoPericias()
      : etapa === 'voto' ? await passoVoto()
      : etapa === 'poderes' ? await passoPoderes()
      : etapa === 'magias' ? await passoMagias()
      : etapa === 'concedidos' ? await passoConcedidos()
      : await passoResumo();
    if (r === 'voltar') { i = Math.max(0, i - 1); continue; }
    if (r === 'rever') { i = 0; continue; }
    if (etapa === 'resumo') break;
    i++;
  }

  // Confirmar: permanente. PV e PM vão ao máximo, já com os valores novos.
  const escolhas: EscolhasNivel3 = { ...e, magias: c.id === 'arcanista' ? e.magias : undefined };
  atualizarPersonagem({ nivel: NIVEL_DA_FORJA, nivel3: escolhas });
  const novo = getEstado().personagem!;
  atualizarCampanha({ poderes: concedidos, pvAtual: pvDaClasse(novo), pmAtual: null });
  audio.sfx('hero-confirm');

  /* ---------------------------------------------------------------- passos */

  function rodape(continuar: HTMLButtonElement, voltar: boolean, ok: (r: 'voltar') => void): HTMLElement {
    return h('div', { class: 'nivel3-rodape' },
      voltar ? botao('Voltar', () => ok('voltar'), { classe: 'btn-discreto nivel3-voltar', som: 'ui-back' }) : null,
      continuar);
  }

  function cabecalho(titulo: string, contador: HTMLElement | null, sub?: string) {
    return h('header', { class: 'nivel3-cabecalho' },
      h('p', { class: 'forja-rotulo' }, `Nível ${NIVEL_DA_FORJA} · ${nomeClasse}`),
      h('h2', { class: 'forja-titulo' }, titulo),
      sub ? h('p', { class: 'nivel3-sub' }, sub) : null,
      contador);
  }

  function passoPericias(): Promise<'ok' | 'voltar'> {
    return new Promise((ok) => {
      const travadas = new Map<string, string>();
      for (const id of c.pericias.obrigatorias) travadas.set(id, 'Classe');
      if (origem && !travadas.has(origem)) travadas.set(origem, `Origem`);
      const escolhidas = new Set(e.pericias.filter((x) => !travadas.has(x)));
      const contador = h('p', { class: 'nivel3-contador', 'aria-live': 'polite' });
      const seguir = botao('Continuar', () => { e.pericias = [...escolhidas]; ok('ok'); }, { classe: 'btn-principal nivel3-continuar' });
      const atualizar = () => {
        contador.textContent = `${escolhidas.size} de ${c.pericias.escolhe}`;
        seguir.disabled = escolhidas.size !== c.pericias.escolhe;
        for (const b of lista.querySelectorAll<HTMLButtonElement>('[data-pericia]:not([data-travada])')) {
          const sel = escolhidas.has(b.dataset.pericia!);
          b.setAttribute('aria-pressed', String(sel));
          b.disabled = !sel && escolhidas.size >= c.pericias.escolhe;
        }
      };
      const linha = (id: string, travada: string | null) => {
        const b = h('button', { type: 'button', class: 'nivel3-pericia', 'data-pericia': id, 'aria-pressed': travada ? 'true' : 'false' },
          h('span', { class: 'nivel3-pericia-nome' }, nomePericia(id)),
          h('span', { class: 'nivel3-pericia-atr' }, (PERICIAS as Record<string, { atributo: string }>)[id]?.atributo ?? ''),
          travada ? h('span', { class: 'nivel3-selo-treino' }, `Treinada · ${travada}`) : null) as HTMLButtonElement;
        if (travada) { b.dataset.travada = '1'; b.disabled = true; b.setAttribute('aria-disabled', 'true'); }
        else b.addEventListener('click', () => {
          if (escolhidas.has(id)) escolhidas.delete(id);
          else if (escolhidas.size < c.pericias.escolhe) escolhidas.add(id);
          audio.sfx('ui-click');
          atualizar();
        });
        return b;
      };
      const lista = h('div', { class: 'nivel3-pericias' },
        ...[...travadas.keys()].map((id) => linha(id, travadas.get(id)!)),
        ...periciasEscolhiveis(c.id).filter((id) => !travadas.has(id)).map((id) => linha(id, null)));
      tela('nivel3-passo-pericias',
        cabecalho(`Escolha ${c.pericias.escolhe} perícias de ${nomeClasse}`, contador, 'Já vêm marcadas com uma sugestão. Toque para trocar. Luta, Pontaria e Iniciativa valem para qualquer classe.'),
        lista,
        rodape(seguir, true, ok));
      atualizar();
    });
  }

  function cartao(o2: { id: string; nome: string; custo: number | null; selo: Selo | string; texto: string; extra?: string | null; bloqueio?: string | null; requisito?: string | null }, aoTocar: () => void): HTMLButtonElement {
    const desc = h('span', { class: 'nivel3-cartao-texto' }, o2.texto);
    const ler = h('span', { class: 'nivel3-ler', role: 'button', tabindex: '0', 'aria-expanded': 'false' }, 'Ler tudo');
    const alternar = (ev: Event) => {
      ev.stopPropagation();
      const aberto = b.classList.toggle('aberto');
      ler.textContent = aberto ? 'Fechar' : 'Ler tudo';
      ler.setAttribute('aria-expanded', String(aberto));
    };
    ler.addEventListener('click', alternar);
    ler.addEventListener('keydown', (ev) => { if ((ev as KeyboardEvent).key === 'Enter' || (ev as KeyboardEvent).key === ' ') alternar(ev); });
    const b = h('button', { type: 'button', class: 'nivel3-cartao', 'data-id': o2.id, 'aria-pressed': 'false' },
      h('span', { class: 'nivel3-cartao-topo' },
        h('span', { class: 'nivel3-cartao-nome' }, o2.nome),
        h('span', { class: `nivel3-selo selo-${String(o2.selo).toLowerCase().replace('ç', 'c').replace('ã', 'a')}` }, String(o2.selo))),
      o2.custo ? h('span', { class: 'nivel3-custo' }, `${o2.custo} PM`) : null,
      desc,
      o2.extra ? h('span', { class: 'nivel3-adaptacao' }, o2.extra) : null,
      o2.requisito ? h('span', { class: 'nivel3-requisito' }, o2.requisito) : null,
      o2.bloqueio ? h('span', { class: 'nivel3-bloqueio' }, o2.bloqueio) : null,
      ler) as HTMLButtonElement;
    if (o2.bloqueio) { b.disabled = true; b.dataset.bloqueado = '1'; }
    b.addEventListener('click', aoTocar);
    return b;
  }

  function passoVoto(): Promise<'ok' | 'voltar'> {
    return new Promise((ok) => {
      const seguir = botao('Continuar', () => ok('ok'), { classe: 'btn-principal nivel3-continuar', desabilitado: !e.voto });
      const contador = h('p', { class: 'nivel3-contador' }, e.voto ? '1 de 1' : '0 de 1');
      const cartas = (Object.keys(VOTOS) as IdVoto[]).map((id) => {
        const v = VOTOS[id];
        const b = cartao({ id, nome: v.nome, custo: v.habilidade.custo, selo: v.habilidade.selo, texto: `${v.habilidade.nome}. ${v.habilidade.texto}`, extra: v.habilidade.adaptacao ?? null }, () => {
          e.voto = id;
          for (const x of cartas) x.setAttribute('aria-pressed', String(x.dataset.id === id));
          contador.textContent = '1 de 1';
          seguir.disabled = false;
          audio.sfx('ui-click');
        });
        b.setAttribute('aria-pressed', String(e.voto === id));
        return b;
      });
      tela('nivel3-passo-voto',
        cabecalho('Escolha o seu Voto', contador, 'A escolha é permanente. Cada Voto define o seu papel no grupo.'),
        h('div', { class: 'nivel3-cartas' }, ...cartas),
        rodape(seguir, true, ok));
    });
  }

  function passoPoderes(): Promise<'ok' | 'voltar'> {
    return new Promise((ok) => {
      const contador = h('p', { class: 'nivel3-contador', 'aria-live': 'polite' });
      const seguir = botao('Continuar', () => ok('ok'), { classe: 'btn-principal nivel3-continuar' });
      const extras = h('div', { class: 'nivel3-extras' });
      const grade = h('div', { class: 'nivel3-cartas' });
      const desenhar = () => {
        // Um poder escolhido que perdeu o pré-requisito (ex.: tirou o Golpe Pesado) sai junto.
        e.poderes = e.poderes.filter((id) => !bloqueio(c.id, id, base, e.poderes, e.atributo ?? null));
        grade.replaceChildren(...c.poderes.map((pd) => {
          const motivo = bloqueio(c.id, pd.id, base, e.poderes, e.atributo ?? null);
          const sel = e.poderes.includes(pd.id);
          const req = pd.requisitos?.length ? `Pré-requisito: ${pd.requisitos.map((r) => ('poder' in r ? c.poderes.find((x) => x.id === r.poder)?.nome : 'atributo' in r ? `${NOMES_ATR[r.atributo]} ${r.valor}` : r.algumAtributo.map((x) => `${NOMES_ATR[x]} ${r.valor}`).join(' ou '))).join(', ')}` : null;
          const b = cartao({ id: pd.id, nome: pd.nome, custo: pd.custo, selo: pd.selo, texto: pd.texto, extra: pd.adaptacao ?? null, requisito: req, bloqueio: sel ? null : motivo }, () => {
            if (sel) e.poderes = e.poderes.filter((x) => x !== pd.id);
            else if (e.poderes.length < PODERES_DE_CLASSE) e.poderes = [...e.poderes, pd.id];
            if (!e.poderes.includes('aumento-de-atributo')) e.atributo = null;
            if (!e.poderes.includes('presenca-de-cavaleiro')) e.presenca = null;
            audio.sfx('ui-click');
            desenhar();
          });
          b.setAttribute('aria-pressed', String(sel));
          if (!sel && e.poderes.length >= PODERES_DE_CLASSE) b.disabled = true;
          return b;
        }));
        // Aumento de Atributo: qual atributo. Presença de Cavaleiro: qual perícia.
        extras.replaceChildren();
        if (e.poderes.includes('aumento-de-atributo')) {
          extras.append(h('div', { class: 'nivel3-escolha-extra', role: 'group', 'aria-label': 'Atributo do Aumento' },
            h('p', { class: 'nivel3-extra-titulo' }, 'Aumento de Atributo: qual atributo recebe +1?'),
            h('div', { class: 'nivel3-opcoes' }, ...(Object.keys(NOMES_ATR) as Atr[]).map((a) => {
              const b = botao(`${a} ${sinal(base[a])} → ${sinal(base[a] + 1)}`, () => { e.atributo = a; desenhar(); }, { classe: 'nivel3-opcao' });
              b.dataset.atributo = a;
              b.setAttribute('aria-pressed', String(e.atributo === a));
              return b;
            }))));
        }
        if (e.poderes.includes('presenca-de-cavaleiro')) {
          extras.append(h('div', { class: 'nivel3-escolha-extra', role: 'group', 'aria-label': 'Perícia da Presença de Cavaleiro' },
            h('p', { class: 'nivel3-extra-titulo' }, 'Presença de Cavaleiro: treinado em qual?'),
            h('div', { class: 'nivel3-opcoes' }, ...(['diplomacia', 'intimidacao'] as const).map((id) => {
              const b = botao(nomePericia(id), () => { e.presenca = id; desenhar(); }, { classe: 'nivel3-opcao' });
              b.dataset.pericia = id;
              b.setAttribute('aria-pressed', String(e.presenca === id));
              return b;
            }))));
        }
        contador.textContent = `${e.poderes.length} de ${PODERES_DE_CLASSE}`;
        seguir.disabled = e.poderes.length !== PODERES_DE_CLASSE
          || (e.poderes.includes('aumento-de-atributo') && !e.atributo)
          || (e.poderes.includes('presenca-de-cavaleiro') && !e.presenca);
      };
      tela('nivel3-passo-poderes',
        cabecalho(`Escolha ${PODERES_DE_CLASSE} poderes de ${nomeClasse}`, contador),
        grade, extras,
        rodape(seguir, true, ok));
      desenhar();
    });
  }

  function passoMagias(): Promise<'ok' | 'voltar'> {
    return new Promise((ok) => {
      const n = quantasMagias(e);
      e.magias = (e.magias ?? []).slice(0, n);
      const contador = h('p', { class: 'nivel3-contador', 'aria-live': 'polite' });
      const seguir = botao('Continuar', () => ok('ok'), { classe: 'btn-principal nivel3-continuar' });
      const grade = h('div', { class: 'nivel3-cartas' });
      const desenhar = () => {
        grade.replaceChildren(...MAGIAS.map((m) => {
          const sel = e.magias!.includes(m.id);
          const ficha = `${m.escola} · ${m.execucao} · alcance ${m.alcance} · ${m.alvo} · ${m.duracao}${m.resistencia ? ` · ${m.resistencia}` : ''}`;
          const apr = m.aprimoramentos.map((a) => `Aprimoramento (+${a.custo} PM): ${a.texto}`).join(' ');
          const b = cartao({ id: m.id, nome: m.nome, custo: m.custo, selo: m.selo, texto: `${ficha}. ${m.texto}${apr ? ` ${apr}` : ''}`, extra: m.adaptacao }, () => {
            e.magias = sel ? e.magias!.filter((x) => x !== m.id) : e.magias!.length < n ? [...e.magias!, m.id] : e.magias!;
            audio.sfx('ui-click');
            desenhar();
          });
          b.setAttribute('aria-pressed', String(sel));
          if (!sel && e.magias!.length >= n) b.disabled = true;
          return b;
        }));
        contador.textContent = `${e.magias!.length} de ${n}`;
        seguir.disabled = e.magias!.length !== n;
      };
      tela('nivel3-passo-magias',
        cabecalho(`Escolha ${n} magias de 1º nível`, contador, n > 5 ? 'Saber Ampliado: +2 magias.' : undefined),
        grade,
        rodape(seguir, true, ok));
      desenhar();
    });
  }

  function passoConcedidos(): Promise<'ok' | 'voltar'> {
    return new Promise((ok) => {
      const d = dadosDeus(divindade);
      const contador = h('p', { class: 'nivel3-contador', 'aria-live': 'polite' });
      const seguir = botao('Continuar', () => ok('ok'), { classe: 'btn-principal nivel3-continuar' });
      const grade = h('div', { class: 'nivel3-cartas' });
      const desenhar = () => {
        grade.replaceChildren(...concedidosDisp.map((pd) => {
          const sel = concedidos.includes(pd.id);
          const b = cartao({ id: pd.id, nome: pd.nome, custo: pd.custoPM, selo: 'Poder Concedido', texto: pd.descricao, extra: [ACOES[pd.acao] ?? pd.acao, pd.frequencia].filter(Boolean).join(' · ') }, () => {
            if (sel) concedidos = concedidos.filter((x) => x !== pd.id);
            else concedidos = concedidos.length < quantosConcedidos ? [...concedidos, pd.id] : [...concedidos.slice(1), pd.id];
            audio.sfx('ui-click');
            desenhar();
          });
          b.classList.add('forja-poder');
          b.dataset.poder = pd.id;
          b.setAttribute('aria-pressed', String(sel));
          return b;
        }));
        contador.textContent = `${concedidos.length} de ${quantosConcedidos}`;
        seguir.disabled = concedidos.length !== quantosConcedidos;
      };
      tela('nivel3-passo-concedidos forja-poderes',
        cabecalho(quantosConcedidos === 2 ? `Escolha 2 Poderes Concedidos de ${d?.nome ?? ''}` : `Escolha 1 Poder Concedido de ${d?.nome ?? ''}`, contador,
          quantosConcedidos === 2 ? 'Fé Jurada: o Paladino recebe dois dos três.' : undefined),
        grade,
        rodape(seguir, true, ok));
      desenhar();
    });
  }

  function passoResumo(): Promise<'ok' | 'voltar' | 'rever'> {
    return new Promise((ok) => {
      const problema = validar(c.id, base, origem, e);
      const ficha = baseFicha({ ...p, nivel: NIVEL_DA_FORJA, nivel3: e } as Personagem)!;
      const atr = atributosNivel(base, e);
      const pv = pvNivel(ficha), pm = pmNivel(ficha), def = defesaNivel(ficha);
      const perfil = perfilAtaque(ficha);
      const pFicha = { ...p, nivel: NIVEL_DA_FORJA, nivel3: e } as Personagem;
      const luta = bonusPericia(pFicha, 'luta').total;
      const t = new Map<string, string>();
      for (const id of c.pericias.obrigatorias) t.set(id, 'Classe');
      if (origem && !t.has(origem)) t.set(origem, 'Origem');
      for (const id of e.pericias) if (!t.has(id)) t.set(id, '');
      if (e.presenca && !t.has(e.presenca)) t.set(e.presenca, 'Poder');
      const poderes = e.poderes.map((id) => c.poderes.find((x) => x.id === id)!).filter(Boolean);
      const linhas: [string, string][] = [
        ['Atributos', (Object.keys(NOMES_ATR) as Atr[]).map((a) => `${a} ${sinal(atr[a])}${atr[a] !== base[a] ? ' (+1)' : ''}`).join(' · ')],
        ['PV', String(pv)], ['PM', String(pm)], ['Defesa', String(def)],
        ['Ataque', `${c.armas.map((a) => a.nome).filter((x, k, l) => l.indexOf(x) === k).join(' e ')} · ${sinal(luta)} (${perfil.atributo})`],
        ['Perícias treinadas', [...t].map(([id, de]) => `${nomePericia(id)} ${sinal(bonusPericia(pFicha, id as IdPericia).total)}${de ? ` (${de})` : ''}`).join(' · ')],
        ['Habilidades', c.habilidades.map((x) => x.nome).join(' · ')],
        ['Poderes', poderes.map((x) => (x.id === 'aumento-de-atributo' && e.atributo ? `${x.nome} (${e.atributo})` : x.id === 'presenca-de-cavaleiro' && e.presenca ? `${x.nome} (${nomePericia(e.presenca)})` : x.nome)).join(' · ')],
      ];
      if (c.id === 'paladino' && e.voto) linhas.push(['Voto', `${VOTOS[e.voto].nome}: ${VOTOS[e.voto].habilidade.nome}`]);
      if (c.id === 'arcanista') linhas.push(['Magias', (e.magias ?? []).map((id) => MAGIAS.find((m) => m.id === id)?.nome ?? id).join(' · ')]);
      if (concedidosDisp.length) linhas.push(['Poderes Concedidos', concedidos.map((id) => concedidosDisp.find((x) => x.id === id)?.nome ?? id).join(' · ')]);
      const confirmar = botao('Confirmar', () => ok('ok'), { classe: 'btn-principal nivel3-confirmar', desabilitado: !!problema });
      tela('nivel3-passo-resumo',
        cabecalho('O que mudou', null, 'Reveja tudo. Depois de confirmar, as escolhas ficam permanentes.'),
        h('dl', { class: 'nivel3-resumo' }, ...linhas.flatMap(([k, v]) => [h('dt', {}, k), h('dd', { 'data-linha': k }, v)])),
        problema ? h('p', { class: 'nivel3-problema', role: 'alert' }, problema) : null,
        h('div', { class: 'nivel3-rodape' },
          botao('Voltar e mudar', () => ok('rever'), { classe: 'btn-discreto nivel3-rever', som: 'ui-back' }),
          confirmar));
    });
  }
}

/** A subida: "Nível 3" com brilho dourado, os números sobem um por vez e as habilidades aparecem como cartas. */
async function subida(o: OpcoesNivel3, p: Personagem, c: DadosClasse3, nomeClasse: string, tela: (classe: string, ...f: (Node | null)[]) => HTMLElement) {
  o.aoEtapa?.('animacao');
  const antes = { pv: nivelDe(p) >= NIVEL_DA_FORJA ? pvDaClasse(p) ?? 0 : pvAntesDaForjaDe(p), pm: nivelDe(p) >= NIVEL_DA_FORJA ? pmDaClasse(p) ?? 0 : 0, def: defesaDe(p), atq: bonusPericia(p, 'luta').total };
  const p3 = { ...p, nivel: NIVEL_DA_FORJA, nivel3: { pericias: [], poderes: [] } } as Personagem;
  const b3 = baseFicha(p3)!;
  const depois = { pv: pvNivel(b3), pm: pmNivel(b3), def: defesaNivel(b3), atq: bonusPericia(p3, 'luta').total };
  const linhas = (['pv', 'pm', 'def', 'atq'] as const).map((k) => {
    const valor = h('span', { class: 'nivel3-valor', 'data-valor': k }, k === 'atq' ? sinal(antes[k]) : String(antes[k]));
    const dif = h('span', { class: 'nivel3-dif', 'data-dif': k });
    return { k, el: h('div', { class: 'nivel3-linha' }, h('span', { class: 'nivel3-rotulo' }, { pv: 'PV', pm: 'PM', def: 'Defesa', atq: 'Ataque' }[k]), valor, dif), valor, dif };
  });
  const cartas = h('div', { class: 'nivel3-habilidades' });
  const seguir = botao('Continuar', () => {}, { classe: 'btn-principal nivel3-continuar', desabilitado: true });
  tela('nivel3-subida',
    h('h1', { class: 'nivel3-titulo' }, `Nível ${NIVEL_DA_FORJA}`),
    h('p', { class: 'forja-rotulo' }, nomeClasse),
    h('div', { class: 'nivel3-ficha' }, ...linhas.map((l) => l.el)),
    cartas,
    seguir);
  audio.sfx('start');
  const reduz = animacoesReduzidas();
  await esperar(reduz ? 0 : 700);
  for (const l of linhas) {
    const de = antes[l.k], para = depois[l.k];
    const passos = reduz ? 1 : 14;
    for (let i = 1; i <= passos; i++) {
      if (!reduz) await esperar(45);
      const v = Math.round(de + (para - de) * (i / passos));
      l.valor.textContent = l.k === 'atq' ? sinal(v) : String(v);
    }
    if (para !== de) { l.dif.textContent = sinal(para - de); l.el.classList.add('subiu'); }
    if (!reduz) { audio.sfx('ui-click'); await esperar(220); }
  }
  for (const hab of c.habilidades.filter((x) => x.nivel <= NIVEL_DA_FORJA)) {
    const carta = h('div', { class: 'nivel3-habilidade', 'data-habilidade': hab.id },
      h('p', { class: 'nivel3-habilidade-nome' }, hab.nome), h('p', { class: 'nivel3-habilidade-resumo' }, hab.resumo));
    cartas.append(carta);
    if (!reduz) { requestAnimationFrame(() => carta.classList.add('visivel')); await esperar(380); } else carta.classList.add('visivel');
  }
  seguir.disabled = false;
  seguir.focus({ preventScroll: true });
  await new Promise<void>((ok) => seguir.addEventListener('click', () => ok(), { once: true }));
}

/** Save antigo com o Ato I concluído (forjado) e ainda abaixo do nível 3: oferece a subida. */
export function precisaSubirNivel3(): boolean {
  const p = getEstado().personagem;
  return !!p && temFlag('forjado') && nivelDe(p) < NIVEL_DA_FORJA && !!classe3(p.classe);
}

/**
 * "A Forja mudou. Seu herói pode subir ao nível 3 agora." O botão abre a subida e as escolhas (sem o
 * vídeo, que fica no Compêndio › Memórias) e o inventário vestido. Resolve quando termina.
 */
export async function oferecerNivel3(): Promise<void> {
  const raiz = h('div', { class: 'forja forja-oferta' });
  document.body.append(raiz);
  const subir = botao('Subir ao nível 3', () => {}, { classe: 'btn-principal forja-oferta-subir' });
  const t = h('section', { class: 'forja-tela visivel forja-oferta-tela' },
    h('p', { class: 'forja-rotulo' }, 'A Forja'),
    h('h2', { class: 'forja-titulo' }, 'A Forja mudou. Seu herói pode subir ao nível 3 agora.'),
    subir);
  raiz.replaceChildren(t);
  subir.focus({ preventScroll: true });
  await new Promise<void>((ok) => subir.addEventListener('click', () => ok(), { once: true }));
  audio.sfx('hero-confirm');
  await fluxoNivel3({ raiz });
  const seguir = botao('Continuar', () => {}, { classe: 'btn-principal', desabilitado: true });
  const area = h('div', { class: 'forja-vestir' });
  raiz.replaceChildren(h('section', { class: 'forja-tela visivel forja-vestindo' },
    h('p', { class: 'forja-rotulo' }, 'A Forja'), h('h2', { class: 'forja-titulo' }, 'Os deuses vestem você'), area, seguir));
  await vestir(area);
  seguir.disabled = false;
  seguir.focus({ preventScroll: true });
  await new Promise<void>((ok) => seguir.addEventListener('click', () => ok(), { once: true }));
  verificarCaderno();
  raiz.remove();
}

/** Diário: as escolhas do nível 3, uma por linha. */
export function resumoEscolhasNivel3(p: Personagem | null = getEstado().personagem): string[] {
  if (!p?.nivel3 || nivelDe(p) < NIVEL_DA_FORJA || !(p.classe && p.classe in CLASSES3)) return [];
  const c = CLASSES3[p.classe as IdClasse];
  const e = p.nivel3;
  const nomePoder = (id: string) => {
    const x = c.poderes.find((y) => y.id === id);
    if (!x) return id;
    if (id === 'aumento-de-atributo' && e.atributo) return `${x.nome} (${e.atributo})`;
    if (e.presenca && /presen/.test(id)) return `${x.nome} (${nomePericia(e.presenca)})`;
    return x.nome;
  };
  const concedidos = (getEstado().campanha.poderes ?? []).map((id) => Object.values(PODERES_DE).flat().find((x) => x.id === id)?.nome).filter(Boolean);
  return [
    `Subi ao nível 3 na Forja.`,
    `Perícias treinadas: ${e.pericias.map(nomePericia).join(', ')}.`,
    ...(e.voto ? [`Voto: ${VOTOS[e.voto as IdVoto].nome}.`] : []),
    `Poderes de classe: ${e.poderes.map(nomePoder).join(', ')}.`,
    ...(e.magias?.length ? [`Magias: ${e.magias!.map((id) => MAGIAS.find((m) => m.id === id)?.nome ?? id).join(', ')}.`] : []),
    ...(concedidos.length ? [`Poderes concedidos: ${concedidos.join(', ')}.`] : []),
  ];
}
