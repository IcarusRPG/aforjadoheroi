import { ASSETS, src } from '../core/assets';
import { audio } from '../core/audio';
import { atualizarCampanha, getEstado, marcarFlag, type ParteCapitulo } from '../core/estado';
import { existeTela, irPara, type NomeTela, type Tela } from '../core/telas';
import { textos } from '../core/textos';
import { botao, h } from '../core/ui';
import { ATOS, dadosDeus, interpolar, nomeAto, parteAtual, resumoDoFim } from '../narrativa/capitulo';
import { aparenciaDoHeroi, ligarBusto } from '../core/aparencia';
import { classePorId, nomeDaClasse } from '../core/classes';
import { resumoDoAto2 } from '../ato2/resumo';

/**
 * "Fim do Prólogo — Amanhecer Tardio" (ou "Fim do Ato I — …"), com um resumo único das partes (até 8
 * linhas, pelas flags; o par por último). O Continuar salva o avanço para o ato seguinte (ato: 1,
 * parte: 1, cena: "inicio") com o estado do herói (PV atual e flags).
 */
/**
 * Fim da última cena de uma parte (na tela de capítulo ou sobre um mapa). Se o capítulo tem outra parte
 * (Fülmun → Templo), segue para ela com o cartão de local, salvando (o save automático do antigo fim de
 * capítulo); senão, a tela de fim de capítulo.
 */
/**
 * A tela onde o jogo está agora: no Prólogo, a cena ou o mapa salvo; no Ato I, a Parte 1 é a tela de
 * cenas, as Partes 2 a 5 são a fase lateral e a 6 é o Salão da Forja; depois do último ato pronto, o
 * "Em breve".
 */
export function telaDaCampanha(): NomeTela {
  const c = getEstado().campanha;
  if (!ATOS[c.ato]) return 'emBreve';
  if (c.ato >= 1) {
    // Fase 8: o último ato pronto já terminou ("O Ato III está sendo forjado.").
    if (c.momento === 'fim') return 'emBreve';
    const tela = telaDaParte(c.ato, typeof c.parte === 'number' ? c.parte : 1);
    return existeTela(tela) ? tela : 'emBreve';
  }
  return c.local.tela === 'mapa' ? 'mapa' : 'capitulo';
}

/** Fase 8: a tela de uma parte de um ato (`telasPartes` no JSON do ato; sem ela, a tela de cenas). */
export function telaDaParte(ato: number, parte: number): NomeTela {
  return (ATOS[ato]?.telasPartes?.[parte] as NomeTela | undefined) ?? 'capitulo';
}

/** O local salvo no começo de uma parte (a tela de cenas, a fase lateral ou o mapa do Salão). */
function localDaParte(tela: NomeTela): { tela: 'capitulo' | 'mapa' | 'lateral' } {
  return { tela: tela === 'lateral' || tela === 'ruas' ? 'lateral' : tela === 'salao' ? 'mapa' : 'capitulo' };
}

/** Começa a parte seguinte do ato (save no início dela) e vai para a tela dela, com o cartão da parte. */
export function proximaParteDoAto(): void {
  const c = getEstado().campanha;
  const cap = parteAtual(c);
  const parte = (typeof c.parte === 'number' ? c.parte : 1) + 1;
  if (parte > (cap.totalPartes ?? 1)) { void irPara('fimCapitulo', undefined, { duracao: 900 }); return; }
  atualizarCampanha({ parte, momento: cap.momentos?.[parte], cena: 'inicio', modo: 'falas', checkpoint: null, local: localDaParte(telaDaParte(c.ato, parte)) });
  void irPara(telaDaCampanha(), undefined, { duracao: 900 });
}

export function terminarParte(): void {
  const c0 = getEstado().campanha;
  if (c0.ato >= 1) return proximaParteDoAto();
  const cap = parteAtual(c0);
  if (cap.proximaParte) {
    marcarFlag(`chegou_${cap.proximaParte}`);
    atualizarCampanha({ parte: cap.proximaParte as ParteCapitulo, cena: null, modo: 'falas', local: { tela: 'capitulo' } });
    void irPara('capitulo', undefined, { duracao: 900 });
    return;
  }
  void irPara('fimCapitulo', undefined, { duracao: 900 });
}

/**
 * Resumo do "Fim do Ato I" (até 6 linhas): o caminho dos símbolos, quantas flechas, se levantou, a coragem
 * no escuro, a voz escolhida e a classe.
 */
export function resumoDoAto1(): string[] {
  const c = getEstado().campanha;
  const p = getEstado().personagem;
  const tem = (f: string) => c.flags.includes(f);
  const flechas = c.contadores.flechas ?? 0;
  const classe = p ? classePorId(p.classe) : null;
  const linhas = [
    tem('caminho_tolerancia') ? 'Você achou o caminho entre os símbolos dos outros deuses.' : 'Você aprendeu o caminho dos símbolos, mesmo ferid{o|a}.',
    flechas === 1 ? 'Uma flecha te acertou no caminho.' : `${flechas} flechas te acertaram no caminho.`,
    tem('levantou') ? 'Você caiu. E se levantou.' : 'Você não caiu nenhuma vez.',
    tem('coragem_escuro') ? 'No escuro total, você não parou.' : 'No escuro, suas pernas tremeram, mas você seguiu em frente.',
    'Você seguiu a voz de {Divindade}.',
    classe && p ? `Você se ergueu como ${nomeDaClasse(classe, p.genero)}.` : null,
  ];
  return linhas.filter((l): l is string => !!l).slice(0, 6).map((l) => interpolar(l));
}

/**
 * Fase 6E: no "Fim do Ato I", o busto da classe (normal) ao lado do resumo, com o nome, a classe e a
 * divindade embaixo.
 */
function fimComHeroi(resumo: HTMLElement): HTMLElement {
  const e = getEstado();
  const p = e.personagem;
  const ap = aparenciaDoHeroi(e);
  if (!p || !ap) return resumo;
  const classe = classePorId(p.classe);
  const deus = dadosDeus(e.campanha.divindade);
  const busto = ligarBusto(h('img', { class: 'fim-heroi-busto', alt: p.nome, draggable: 'false' }) as HTMLImageElement, ap.bustos());
  busto.dataset.roupa = ap.roupa;
  return h('div', { class: 'fim-corpo' },
    h('figure', { class: 'fim-heroi' }, busto,
      h('figcaption', {},
        h('span', { class: 'fim-heroi-nome' }, p.nome),
        h('span', { class: 'fim-heroi-classe' }, [classe ? nomeDaClasse(classe, p.genero) : null, deus ? `de ${deus.nome}` : null].filter(Boolean).join(' '))),
    ),
    resumo);
}

export function telaFimCapitulo(): Tela {
  const T = textos.cenas.fim;
  const c = { ...getEstado().campanha };
  const cap = ATOS[c.ato] ?? ATOS[0];
  // A última parte (o templo) dá o fundo e a música da tela.
  const ultima = parteAtual(c);
  const resumo = c.ato === 1 ? resumoDoAto1() : c.ato === 2 ? resumoDoAto2() : resumoDoFim(cap.numero);
  const prox = cap.proximoCapitulo.numero;
  // Fase 8: depois do último ato pronto, o save fica no fim dele ("momento: fim") e o Continuar mostra o
  // "O Ato III está sendo forjado." (tela Em breve), que volta ao menu.
  const ultimoPronto = !ATOS[prox];
  const salvarFim = () => (ultimoPronto
    ? atualizarCampanha({ momento: 'fim', cena: null, checkpoint: null, local: { tela: 'capitulo' } })
    : atualizarCampanha({ ato: prox, parte: 1, momento: ATOS[prox]?.momentos?.[1], cena: 'inicio', modo: 'falas', checkpoint: null, local: { tela: 'capitulo' } }));
  // Continuar: salva o começo do ato seguinte e segue para ele (ou para o "Em breve", se ainda não existe).
  const seguir = botao(T.seguir, () => {
    salvarFim();
    void irPara(telaDaCampanha(), undefined, { duracao: 800 });
  }, { classe: 'btn-principal' });
  const el = h('div', { class: 'tela-fim-capitulo' },
    h('img', { class: 'fim-fundo', src: src(ASSETS.cena(ultima.fundoFim ?? 'cena-templo-porta')), alt: '', draggable: 'false' }),
    h('div', { class: 'fim-conteudo' },
      h('p', { class: 'fim-rotulo' }, `${T.fimDo} ${nomeAto(cap.numero)}`),
      h('h1', { class: 'fim-titulo' }, cap.titulo),
      c.ato >= 1 ? fimComHeroi(h('ul', { class: 'fim-resumo' }, ...resumo.map((l) => h('li', {}, l))))
        : h('ul', { class: 'fim-resumo' }, ...resumo.map((l) => h('li', {}, l))),
      seguir,
    ));
  return {
    el,
    aoEntrar() {
      // O save automático do fim (o mesmo do Continuar): quem sair por aqui retoma no ato seguinte.
      salvarFim();
      if (ultima.musicaFim === null) audio.pararMusica(1500);
      else audio.tocarMusica(ASSETS.musica(ultima.musicaFim ?? 'fullmun-02'), 2000);
      requestAnimationFrame(() => el.classList.add('entrou'));
      setTimeout(() => seguir.focus({ preventScroll: true }), 900);
    },
  };
}
