import { src } from '../core/assets';
import { aparenciaDoHeroi } from '../core/aparencia';
import { classePorId, nomeDaClasse } from '../core/classes';
import { getEstado } from '../core/estado';
import type { Genero } from '../core/assets';

const classeDe = (id: string | null, g: Genero) => {
  const c = classePorId(id);
  return c ? nomeDaClasse(c, g) : null;
};
import { racaPorId } from '../core/regras';
import { ATOS, nomeAto } from '../narrativa/capitulo';
import { irPara, type Tela } from '../core/telas';
import { textos } from '../core/textos';
import { botao, h } from '../core/ui';

/** Tela provisória depois do último ato pronto: "Ato II · Em breve". */
export function telaEmBreve(): Tela {
  const t = textos.emBreve;
  // O ato que vem a seguir (ex.: "Ato II"), com o título, se já tiver um.
  const atual = getEstado().campanha.ato;
  // Fase 8: o último ato pronto terminou (save no "fim" dele): "O Ato III está sendo forjado."
  const fimDoUltimo = getEstado().campanha.momento === 'fim' && !!ATOS[atual];
  const anterior = Object.values(ATOS).find((c) => c.proximoCapitulo.numero === atual);
  const capitulo = fimDoUltimo ? nomeAto(atual + 1) : atual > 0 ? nomeAto(atual) : t.capitulo;
  const tituloProx = fimDoUltimo ? '' : anterior ? anterior.proximoCapitulo.titulo : t.titulo;
  const p = getEstado().personagem;
  const heroi = p
    ? h('figure', { class: 'embreve-heroi' },
        h('img', { src: src(aparenciaDoHeroi(getEstado())!.retrato), alt: p.nome, draggable: 'false', 'data-retrato': aparenciaDoHeroi(getEstado())!.retrato }),
        h('figcaption', {}, h('span', { class: 'embreve-nome' }, p.nome),
          h('span', { class: 'embreve-raca' }, [racaPorId(p.raca)?.nome, classeDe(p.classe, p.genero)].filter(Boolean).join(' · '))))
    : null;
  const voltar = botao(t.voltar, () => void irPara('menu'), { classe: 'btn-principal' });
  const el = h('div', { class: 'tela-embreve' },
    h('div', { class: 'embreve-conteudo' },
      heroi,
      h('div', { class: 'embreve-texto' },
        h('p', { class: 'embreve-capitulo' }, capitulo),
        tituloProx ? h('h1', { class: 'embreve-titulo' }, tituloProx) : null,
        h('p', { class: 'embreve-breve' }, fimDoUltimo ? t.sendoForjado.replace('{ato}', nomeAto(atual + 1)) : t.emBreve),
        voltar,
      ),
    ),
  );
  return {
    el,
    aoEntrar() {
      requestAnimationFrame(() => el.classList.add('entrou'));
      setTimeout(() => voltar.focus({ preventScroll: true }), 600);
    },
  };
}
