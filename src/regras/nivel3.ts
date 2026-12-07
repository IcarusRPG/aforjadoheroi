/**
 * Fase 6G · o nível 3 da Forja (regras do Núcleo de Icarus, Anexo A do prompt, com as regras do mundo do Adam
 * por cima: sem penalidade de armadura nem de escudo; armadura pesada sem a Destreza).
 *
 * Módulo puro (sem imports de runtime): os testes de unidade (scripts/nivel3.test.mjs) importam direto.
 * Os textos dos poderes, habilidades e magias são os do Núcleo; "Adaptação" diz como o jogo aplica.
 */

export type Atr = 'FOR' | 'DES' | 'CON' | 'INT' | 'SAB' | 'CAR';
export type MapaAtr = Record<Atr, number>;
export type IdClasse = 'guerreiro' | 'paladino' | 'ladino' | 'monge' | 'arcanista';
export type Selo = 'Combate' | 'Defesa' | 'Exploração' | 'Magia';
export type IdVoto = 'muralha' | 'mao-aberta' | 'sentenca';

export const NIVEL_DA_FORJA = 3;
export const BONUS_TREINO = 2;

/* ------------------------------------------------------------------ perícias */

/** As perícias novas da Fase 6G (as outras já existem em src/core/pericias.ts). Atributos combinados com o Adam. */
export const PERICIAS_NOVAS = {
  pontaria: { nome: 'Pontaria', atributo: 'DES' },
  prestidigitacao: { nome: 'Prestidigitação', atributo: 'DES' },
  cavalgar: { nome: 'Cavalgar', atributo: 'DES' },
  atuacao: { nome: 'Atuação', atributo: 'CAR' },
  nobreza: { nome: 'Nobreza', atributo: 'INT' },
  historia: { nome: 'História', atributo: 'INT' },
  navegacao: { nome: 'Navegação', atributo: 'SAB' },
  olfato: { nome: 'Olfato', atributo: 'SAB' },
  sobrevivencia: { nome: 'Sobrevivência', atributo: 'SAB' },
  concentracao: { nome: 'Concentração', atributo: 'CON' },
} as const satisfies Record<string, { nome: string; atributo: Atr }>;

/** Luta, Pontaria e Iniciativa: qualquer classe pode escolher, mesmo fora da lista (Núcleo). */
export const PERICIAS_LIVRES = ['luta', 'pontaria', 'iniciativa'];

/* ------------------------------------------------------------------ itens da Forja */

export type Espaco = 'corpo' | 'maoPrincipal' | 'maoSecundaria';
export interface Equipado { corpo: string | null; maoPrincipal: string | null; maoSecundaria: string | null }

export interface ItemForja {
  id: string;
  /** Nome no jogo. Relíquias: "Relíquia da Forja" (o tipo vem embaixo). */
  nome: string;
  /** Tipo (embaixo do nome): "Montante", "Armadura pesada"… */
  tipo: string;
  icone: string;
  categoria: 'reliquia' | 'peca';
  /** Linhas de números do detalhe (dano, crítico, Defesa, propriedades). */
  numeros: string[];
}

export const ITENS_FORJA: Record<string, ItemForja> = {
  'couraca-vigilia': { id: 'couraca-vigilia', nome: 'Couraça Abençoada da Vigília', tipo: 'Armadura pesada', icone: 'couraca-vigilia', categoria: 'peca', numeros: ['Defesa +6', 'Pesada: a Destreza não soma', 'Sem penalidade de armadura'] },
  'placas-aurora': { id: 'placas-aurora', nome: 'Placas Abençoadas da Aurora', tipo: 'Armadura pesada', icone: 'placas-aurora', categoria: 'peca', numeros: ['Defesa +6', 'Pesada: a Destreza não soma', 'Sem penalidade de armadura'] },
  'gibao-passo-leve': { id: 'gibao-passo-leve', nome: 'Gibão Abençoado do Passo Leve', tipo: 'Armadura leve', icone: 'gibao-passo-leve', categoria: 'peca', numeros: ['Defesa +2', 'Leve: soma a Destreza'] },
  'tunica-montanhas': { id: 'tunica-montanhas', nome: 'Túnica Abençoada das Montanhas', tipo: 'Túnica', icone: 'tunica-montanhas', categoria: 'peca', numeros: ['Defesa +1', 'Túnica: soma a Destreza e a Sabedoria (Defesa Interior)'] },
  'tunica-arcana': { id: 'tunica-arcana', nome: 'Túnica Arcana Abençoada', tipo: 'Túnica', icone: 'tunica-arcana', categoria: 'peca', numeros: ['Defesa +2', 'Túnica: soma a Destreza'] },
  'reliquia-montante': { id: 'reliquia-montante', nome: 'Relíquia da Forja', tipo: 'Montante', icone: 'reliquia-montante', categoria: 'reliquia', numeros: ['Dano 2d6 corte', 'Crítico 19/x2', 'Duas Mãos'] },
  'reliquia-espada': { id: 'reliquia-espada', nome: 'Relíquia da Forja', tipo: 'Espada longa', icone: 'reliquia-espada', categoria: 'reliquia', numeros: ['Dano 1d8 corte', 'Crítico 19/x2', 'Uma mão'] },
  'reliquia-escudo': { id: 'reliquia-escudo', nome: 'Relíquia da Forja', tipo: 'Escudo pesado', icone: 'reliquia-escudo', categoria: 'reliquia', numeros: ['Defesa +2', 'Sem penalidade de escudo'] },
  'reliquia-adaga-1': { id: 'reliquia-adaga-1', nome: 'Relíquia da Forja', tipo: 'Adaga', icone: 'reliquia-adaga-1', categoria: 'reliquia', numeros: ['Dano 1d4 perfuração', 'Crítico 19/x2', 'Leve, Ágil (Duas Armas)'] },
  'reliquia-adaga-2': { id: 'reliquia-adaga-2', nome: 'Relíquia da Forja', tipo: 'Adaga', icone: 'reliquia-adaga-2', categoria: 'reliquia', numeros: ['Dano 1d4 perfuração', 'Crítico 19/x2', 'Leve, Ágil (Duas Armas)'] },
  'reliquia-pulseira-1': { id: 'reliquia-pulseira-1', nome: 'Relíquia da Forja', tipo: 'Pulseira', icone: 'reliquia-pulseira-1', categoria: 'reliquia', numeros: ['Desarmado: 1d8 impacto (Punhos Disciplinados)', 'Crítico 20/x2', 'Leve, Ágil'] },
  'reliquia-pulseira-2': { id: 'reliquia-pulseira-2', nome: 'Relíquia da Forja', tipo: 'Pulseira', icone: 'reliquia-pulseira-2', categoria: 'reliquia', numeros: ['Desarmado: 1d8 impacto (Punhos Disciplinados)', 'Crítico 20/x2', 'Leve, Ágil'] },
  'reliquia-cajado': { id: 'reliquia-cajado', nome: 'Relíquia da Forja', tipo: 'Cajado (bordão e foco arcano)', icone: 'reliquia-cajado', categoria: 'reliquia', numeros: ['Dano 1d6 impacto', 'Crítico 20/x2', 'Duas Mãos, foco arcano'] },
};
export const TEXTO_RELIQUIA = 'Forjada pelos deuses para você. Quatro pedras dormem nela.';
export const TEXTO_PECA = 'Abençoada na Forja. Pode ser trocada no futuro.';
export const SELO_VINCULADA = 'Vinculada: não pode ser removida';
/** A mão secundária ocupada por uma arma de duas mãos (mostrada em cinza). */
export const OCUPADA = 'ocupada';

/* ------------------------------------------------------------------ armas (relíquias) */

export interface Arma {
  nome: string;
  qtd: number;
  lados: number;
  tipoDano: string;
  margem: number;
  mult: number;
  duasMaos: boolean;
  /** Leve ou Ágil: pode usar a Destreza no ataque. */
  agil: boolean;
  desarmado: boolean;
}
const arma = (nome: string, qtd: number, lados: number, tipoDano: string, margem: number, o: Partial<Arma> = {}): Arma =>
  ({ nome, qtd, lados, tipoDano, margem, mult: 2, duasMaos: false, agil: false, desarmado: false, ...o });

/* ------------------------------------------------------------------ poderes, habilidades e magias */

export type Requisito =
  | { atributo: Atr; valor: number }
  | { algumAtributo: Atr[]; valor: number }
  | { poder: string };

export interface Poder {
  id: string;
  nome: string;
  /** Custo em PM (null = sem custo). */
  custo: number | null;
  selo: Selo;
  texto: string;
  /** Como o jogo aplica (quando difere do texto do Núcleo). */
  adaptacao?: string;
  requisitos?: Requisito[];
}

export interface Habilidade { id: string; nome: string; nivel: number; resumo: string; texto: string }

export interface DadosClasse3 {
  id: IdClasse;
  pvBase: number;
  pvPorNivel: number;
  pmBase: number;
  pmPorNivel: number;
  pmAtributo: Atr | null;
  atributoChave: Atr;
  peca: { id: string; tipo: 'pesada' | 'leve' | 'tunica'; bonus: number };
  escudo: number;
  equipado: Equipado;
  armas: Arma[];
  pericias: { obrigatorias: string[]; escolhe: number; lista: string[]; sugestao: string[] };
  habilidades: Habilidade[];
  poderes: Poder[];
  /** Nomes das mãos no inventário (Monge: os pulsos). */
  maos?: { principal: string; secundaria: string };
}

const AUMENTO: Poder = {
  id: 'aumento-de-atributo', nome: 'Aumento de Atributo', custo: null, selo: 'Combate',
  texto: 'Você recebe +1 em um atributo. Você pode escolher este poder várias vezes, mas apenas uma vez por patamar para um mesmo atributo.',
  adaptacao: 'Escolhido uma vez aqui; você diz qual atributo.',
};

export const CLASSES3: Record<IdClasse, DadosClasse3> = {
  guerreiro: {
    id: 'guerreiro', pvBase: 20, pvPorNivel: 5, pmBase: 3, pmPorNivel: 3, pmAtributo: null, atributoChave: 'FOR',
    peca: { id: 'couraca-vigilia', tipo: 'pesada', bonus: 6 }, escudo: 0,
    equipado: { corpo: 'couraca-vigilia', maoPrincipal: 'reliquia-montante', maoSecundaria: OCUPADA },
    armas: [arma('Montante', 2, 6, 'corte', 19, { duasMaos: true })],
    pericias: {
      obrigatorias: ['fortitude', 'luta'], escolhe: 4,
      lista: ['adestramento', 'atletismo', 'audicao', 'barganha', 'cavalgar', 'concentracao', 'furtividade', 'historia', 'iniciativa', 'intimidacao', 'intuicao', 'navegacao', 'nobreza', 'olfato', 'reflexos', 'religiao', 'sobrevivencia', 'visao', 'vontade'],
      sugestao: ['atletismo', 'iniciativa', 'intimidacao', 'vontade'],
    },
    habilidades: [
      { id: 'recobrar-o-folego', nome: 'Recobrar o Fôlego', nivel: 1, resumo: 'Uma vez por combate, recupera 1d8 + nível + CON em PV.', texto: 'Uma vez por cena, como uma ação de movimento, você recupera 1d8 + seu nível de Guerreiro + sua Constituição em pontos de vida.' },
    ],
    poderes: [
      { id: 'golpe-pesado', nome: 'Golpe Pesado', custo: null, selo: 'Combate', texto: 'Quando ataca com uma arma de Duas Mãos, você soma o dobro do seu modificador de Força no dano.', requisitos: [{ atributo: 'FOR', valor: 1 }] },
      { id: 'golpe-devastador', nome: 'Golpe Devastador', custo: 2, selo: 'Combate', texto: 'Gaste 2 PM ao atacar com uma arma de Duas Mãos. Se acertar, causa dados de dano adicionais iguais ao seu nível dividido por 4 (arredondado para cima, mínimo 1), do mesmo tipo e tamanho dos dados da arma.', requisitos: [{ poder: 'golpe-pesado' }] },
      { id: 'quebra-guarda', nome: 'Quebra-Guarda', custo: 2, selo: 'Combate', texto: 'Gaste 2 PM ao atacar. O ataque ignora a RD do alvo e o bônus de escudo na Defesa dele.', adaptacao: 'Ignora a defesa extra do alvo (quando ele se defende).', requisitos: [{ poder: 'golpe-pesado' }] },
      { id: 'vigor-marcial', nome: 'Vigor Marcial', custo: null, selo: 'Defesa', texto: 'Seus pontos de vida totais aumentam em 1 por nível.', requisitos: [{ atributo: 'CON', valor: 1 }] },
      { id: 'estudo-do-inimigo', nome: 'Estudo do Inimigo', custo: null, selo: 'Combate', texto: 'Depois de atacar uma criatura, você recebe +1 nos testes de ataque contra ela até o fim da cena.', adaptacao: 'Até o fim do combate.', requisitos: [{ algumAtributo: ['INT', 'SAB'], valor: 1 }] },
      { id: 'iniciativa-veterana', nome: 'Iniciativa Veterana', custo: null, selo: 'Combate', texto: 'Você recebe +4 em Iniciativa.' },
      AUMENTO,
    ],
  },
  paladino: {
    id: 'paladino', pvBase: 18, pvPorNivel: 4, pmBase: 4, pmPorNivel: 4, pmAtributo: null, atributoChave: 'CAR',
    peca: { id: 'placas-aurora', tipo: 'pesada', bonus: 6 }, escudo: 2,
    equipado: { corpo: 'placas-aurora', maoPrincipal: 'reliquia-espada', maoSecundaria: 'reliquia-escudo' },
    armas: [arma('Espada longa', 1, 8, 'corte', 19)],
    pericias: {
      obrigatorias: ['luta', 'vontade'], escolhe: 3,
      lista: ['adestramento', 'atletismo', 'cavalgar', 'cura', 'diplomacia', 'fortitude', 'iniciativa', 'intimidacao', 'intuicao', 'nobreza', 'pontaria', 'religiao'],
      sugestao: ['religiao', 'fortitude', 'cura'],
    },
    habilidades: [
      { id: 'fe-jurada', nome: 'Fé Jurada', nivel: 1, resumo: 'Devoto da sua divindade: 2 Poderes Concedidos e a Palavra Empenhada.', texto: 'Você se torna devoto de uma divindade do Panteão, e a escolha é permanente. Ao contrário dos devotos comuns, você recebe dois dos três Poderes Concedidos da sua divindade, à sua escolha (o clérigo recebe os três), e deve seguir os Dogmas e Restrições dela. Além disso, você faz a Palavra Empenhada: você nunca ataca uma criatura rendida ou Indefesa que não represente ameaça, e nunca quebra uma promessa que fez de forma explícita. Se você agir contra um Dogma ou contra a Palavra Empenhada, a primeira vez você perde todos os seus PM por 1d4 dias. Na segunda vez, a divindade o abandona e você se torna um Anátema.' },
      { id: 'punicao-consagrada', nome: 'Punição Consagrada', nivel: 1, resumo: 'Ao acertar corpo a corpo, gaste PM: +1d6 de Essência por PM (máx. 1).', texto: 'Quando você acerta um ataque corpo a corpo, pode gastar PM e decidir depois do acerto: cada PM gasto causa +1d6 de dano de Essência (contra mortos-vivos, +1d8). O máximo de PM por ataque é 1 no 1º nível, 2 no 5º, 3 no 10º, 4 no 15º e 5 no 20º. Os PM são gastos mesmo que o ataque tenha sido contra um alvo imune à Essência.' },
      { id: 'toque-restaurador', nome: 'Toque Restaurador', nivel: 2, resumo: '2 PM: você recupera 1d8 + CAR em PV (uma vez por combate).', texto: 'Como ação padrão, você gasta 2 PM e toca uma criatura (inclusive você), que recupera 1d8 + Carisma PV (mínimo +1). A cura aumenta em +1d8 no 5º, 9º, 13º e 17º níveis (5d8 no 17º). Cada criatura só pode ser curada pelo seu Toque Restaurador uma vez por cena. Divino.' },
      { id: 'voto', nome: 'Voto', nivel: 3, resumo: 'Você jura um Voto que define o seu papel no grupo.', texto: 'Você jura um Voto que define o seu papel no grupo. A escolha é permanente. Cada Voto concede uma habilidade no 3º nível e mais uma no 9º e no 15º.' },
    ],
    poderes: [
      { id: 'folego-da-fe', nome: 'Fôlego da Fé', custo: 2, selo: 'Defesa', texto: 'Uma vez por cena, como ação de movimento, você gasta 2 PM e você mesmo recupera 1d8 + seu nível em PV. Este poder afeta somente você, nunca aliados.', adaptacao: 'Uma vez por combate.' },
      { id: 'fe-marcial', nome: 'Fé Marcial', custo: null, selo: 'Combate', texto: 'Você usa Carisma, em vez de Força, nos testes de ataque e nas rolagens de dano corpo a corpo com armas em que seja proficiente.', requisitos: [{ atributo: 'CAR', valor: 2 }] },
      { id: 'guarda-subita', nome: 'Guarda Súbita', custo: 2, selo: 'Defesa', texto: 'Quando é alvo de um ataque, você pode gastar 2 PM e a sua reação para receber +5 na Defesa contra esse ataque.', adaptacao: 'Reação: um botão aparece quando o ataque vai acertar.' },
      { id: 'alerta-consagrado', nome: 'Alerta Consagrado', custo: null, selo: 'Combate', texto: 'Você recebe +3 em Iniciativa e não pode ser Surpreendido (você ainda pode ser Desprevenido por outros efeitos).' },
      { id: 'presenca-de-cavaleiro', nome: 'Presença de Cavaleiro', custo: null, selo: 'Exploração', texto: 'Você recebe +2 em Diplomacia e Intimidação e se torna treinado em uma delas, à sua escolha, caso ainda não seja.' },
      AUMENTO,
    ],
  },
  ladino: {
    id: 'ladino', pvBase: 16, pvPorNivel: 4, pmBase: 4, pmPorNivel: 4, pmAtributo: null, atributoChave: 'DES',
    peca: { id: 'gibao-passo-leve', tipo: 'leve', bonus: 2 }, escudo: 0,
    equipado: { corpo: 'gibao-passo-leve', maoPrincipal: 'reliquia-adaga-1', maoSecundaria: 'reliquia-adaga-2' },
    armas: [arma('Adaga', 1, 4, 'perfuração', 19, { agil: true }), arma('Adaga', 1, 4, 'perfuração', 19, { agil: true })],
    pericias: {
      obrigatorias: ['furtividade', 'prestidigitacao'], escolhe: 8,
      lista: ['acrobacia', 'atletismo', 'atuacao', 'audicao', 'barganha', 'diplomacia', 'enganacao', 'iniciativa', 'intimidacao', 'intuicao', 'investigacao', 'luta', 'pontaria', 'reflexos', 'sobrevivencia', 'visao', 'vontade'],
      sugestao: ['acrobacia', 'audicao', 'enganacao', 'iniciativa', 'investigacao', 'luta', 'reflexos', 'visao'],
    },
    habilidades: [
      { id: 'ataque-furtivo', nome: 'Ataque Furtivo', nivel: 1, resumo: '+1d6 no 1º ataque da rodada contra alvo desprevenido ou impedido.', texto: 'O primeiro ataque que você faz em cada rodada causa dano extra de 1d6, do mesmo tipo da arma, se acertar e for um ataque corpo a corpo com uma arma Leve ou Ágil (ou um ataque à distância em alcance curto) contra um alvo desprevenido, flanqueado ou impedido (Agarrado, Caído, Cego, Enredado, Imóvel, Paralisado ou Pasmo). Os demais ataques da rodada não recebem o dano extra. O dano extra aumenta em 1d6 a cada 4 níveis (2d6 no 5º, 3d6 no 9º, 4d6 no 13º e 5d6 no 17º).' },
      { id: 'duas-armas', nome: 'Duas Armas', nivel: 1, resumo: 'Ataca com as duas adagas; as duas somam a Destreza no dano.', texto: 'Quando usa Agredir empunhando uma arma Leve ou Ágil em cada mão, você faz um ataque com cada uma, sem sofrer a penalidade geral de combate com duas armas. Nas duas, o Ladino soma a Destreza no dano (regra da mesa).' },
      { id: 'corpo-escorregadio', nome: 'Corpo Escorregadio', nivel: 3, resumo: 'Reflexos para metade do dano: passou, nada; falhou, metade.', texto: 'Quando você passa em um teste de Reflexos contra um efeito que causaria metade do dano, você não sofre dano algum. Se falhar, sofre apenas metade.' },
    ],
    poderes: [
      { id: 'finta', nome: 'Finta', custo: 1, selo: 'Combate', texto: 'Como uma ação padrão, você gasta 1 PM e faz um teste de Enganação oposto ao teste de Intuição do alvo. Se vencer, o alvo fica desprevenido contra o seu próximo ataque, até o fim do seu turno.', adaptacao: 'Desprevenido até o seu próximo ataque (no turno seguinte).' },
      { id: 'surpreender', nome: 'Surpreender', custo: null, selo: 'Combate', texto: 'Seus ataques contra criaturas que ainda não agiram no combate contam como ataques contra alvos desprevenidos.' },
      { id: 'golpe-certeiro', nome: 'Golpe Certeiro', custo: 2, selo: 'Combate', texto: 'Gaste 2 PM ao atacar. Você recebe +3 no teste de ataque.' },
      { id: 'passo-de-lado', nome: 'Passo de Lado', custo: 1, selo: 'Defesa', texto: 'Quando é alvo de um ataque corpo a corpo, você pode gastar 1 PM e a sua reação para receber +3 na Defesa contra esse ataque.', adaptacao: 'Reação: um botão aparece quando o ataque vai acertar.' },
      { id: 'arrombador', nome: 'Arrombador', custo: null, selo: 'Exploração', texto: 'Você recebe +5 em testes para abrir fechaduras e desarmar armadilhas.', adaptacao: 'Nos testes de abrir fechaduras e desarmar armadilhas da exploração.' },
      { id: 'olhos-atentos', nome: 'Olhos Atentos', custo: null, selo: 'Exploração', texto: 'Você recebe +2 em Visão, Audição e Investigação.' },
      AUMENTO,
    ],
  },
  monge: {
    id: 'monge', pvBase: 18, pvPorNivel: 4, pmBase: 4, pmPorNivel: 4, pmAtributo: 'SAB', atributoChave: 'SAB',
    peca: { id: 'tunica-montanhas', tipo: 'tunica', bonus: 1 }, escudo: 0,
    equipado: { corpo: 'tunica-montanhas', maoPrincipal: 'reliquia-pulseira-1', maoSecundaria: 'reliquia-pulseira-2' },
    armas: [arma('Punhos', 1, 8, 'impacto', 20, { agil: true, desarmado: true })],
    maos: { principal: 'Pulso direito', secundaria: 'Pulso esquerdo' },
    pericias: {
      obrigatorias: ['acrobacia', 'fortitude'], escolhe: 4,
      lista: ['atletismo', 'audicao', 'concentracao', 'cura', 'furtividade', 'iniciativa', 'intuicao', 'luta', 'pontaria', 'reflexos', 'religiao', 'visao', 'vontade'],
      sugestao: ['luta', 'reflexos', 'concentracao', 'vontade'],
    },
    habilidades: [
      { id: 'punhos-disciplinados', nome: 'Punhos Disciplinados', nivel: 1, resumo: 'Desarmado: 1d8 de impacto, 20/x2, Leve e Ágil (usa a Destreza).', texto: 'Seus ataques desarmados causam 1d8 de dano de Impacto, com crítico 20/x2, e contam como armas Leves e Ágeis (você pode usar Destreza no lugar de Força nos testes de ataque e de Luta com eles). O dano aumenta para 1d10 no 9º nível e para 1d12 no 17º nível.' },
      { id: 'restricao-de-equipamento', nome: 'Restrição de Equipamento', nivel: 1, resumo: 'Sem armas, armaduras nem escudos; só túnicas.', texto: 'O Monge não usa armas: ele só ataca desarmado (ou com os Braços Astrais). Ele também não usa armaduras nem escudos; só veste vestimentas comuns e túnicas. Vestimentas e túnicas não contam como armadura (regra geral das túnicas).' },
      { id: 'passo-ligeiro', nome: 'Passo Ligeiro', nivel: 2, resumo: 'Sem armadura, +3 m de deslocamento.', texto: 'Enquanto não estiver usando armadura, o seu deslocamento aumenta em 3 m.' },
      { id: 'rajada-de-golpes', nome: 'Rajada de Golpes', nivel: 3, resumo: '1 PM ao atacar: um ataque desarmado a mais (sem o atributo no dano).', texto: 'Gaste 1 PM ao Agredir desarmado. Você faz um ataque desarmado adicional. O ataque adicional não soma o modificador de atributo no dano.' },
      { id: 'defesa-interior', nome: 'Defesa Interior', nivel: 3, resumo: 'Sem armadura nem escudo, soma a Sabedoria na Defesa.', texto: 'Enquanto não estiver usando armadura nem escudo, você soma a sua Sabedoria na Defesa. Túnicas não contam como armadura, então o bônus de uma túnica soma com este.' },
    ],
    poderes: [
      { id: 'punho-de-ferro', nome: 'Punho de Ferro', custo: null, selo: 'Combate', texto: 'Seus ataques desarmados causam +2 de dano.' },
      { id: 'golpe-atordoante', nome: 'Golpe Atordoante', custo: 2, selo: 'Combate', texto: 'Gaste 2 PM ao acertar um ataque desarmado. O alvo faz um teste de Fortitude (CD = 10 + metade do nível + Sabedoria) ou fica Pasmo até o início do seu próximo turno.', adaptacao: 'Pasmo: o alvo perde o próximo turno.' },
      { id: 'chute-giratorio', nome: 'Chute Giratório', custo: 2, selo: 'Combate', texto: 'Como uma ação padrão, você gasta 2 PM e faz um ataque desarmado contra cada inimigo adjacente.', adaptacao: 'Contra todos os inimigos da batalha.' },
      { id: 'postura-defensiva', nome: 'Postura Defensiva', custo: 1, selo: 'Defesa', texto: 'Como uma ação de movimento, você gasta 1 PM. Até o início do seu próximo turno, você recebe +2 na Defesa.' },
      { id: 'reflexos-de-monge', nome: 'Reflexos de Monge', custo: null, selo: 'Defesa', texto: 'Você recebe +2 em Reflexos e Iniciativa.' },
      { id: 'mente-serena', nome: 'Mente Serena', custo: null, selo: 'Defesa', texto: 'Você recebe +2 em Vontade e em Concentração.' },
      AUMENTO,
    ],
  },
  arcanista: {
    id: 'arcanista', pvBase: 12, pvPorNivel: 4, pmBase: 5, pmPorNivel: 5, pmAtributo: 'INT', atributoChave: 'INT',
    peca: { id: 'tunica-arcana', tipo: 'tunica', bonus: 2 }, escudo: 0,
    equipado: { corpo: 'tunica-arcana', maoPrincipal: 'reliquia-cajado', maoSecundaria: OCUPADA },
    armas: [arma('Cajado', 1, 6, 'impacto', 20, { duasMaos: true })],
    pericias: {
      obrigatorias: ['misticismo', 'vontade'], escolhe: 4,
      lista: ['concentracao', 'diplomacia', 'enganacao', 'historia', 'iniciativa', 'intimidacao', 'intuicao', 'investigacao', 'luta', 'nobreza', 'pontaria', 'prestidigitacao', 'religiao'],
      sugestao: ['concentracao', 'historia', 'investigacao', 'religiao'],
    },
    habilidades: [
      { id: 'conjuracao-arcana', nome: 'Conjuração Arcana', nivel: 1, resumo: 'Lança magias gastando PM; CD = 10 + metade do nível + INT.', texto: 'Você lança magias gastando PM, como descrito na seção 17. A CD das suas magias é 10 + metade do seu nível + o seu atributo-chave. Você só lança magias de um nível quando atinge o nível de personagem indicado na tabela (1º, 5º, 9º, 13º e 17º para os níveis de magia 1 a 5).' },
      { id: 'foco-arcano', nome: 'Foco Arcano', nivel: 1, resumo: 'Precisa do foco em mãos: o cajado da Forja.', texto: 'Você precisa estar empunhando um foco arcano para lançar magias: um cetro, um livro, um orbe, uma varinha ou um bordão. O foco ocupa uma mão (o bordão ocupa as duas, como arma). Sem o foco em mãos, você não pode lançar magias. Sacar ou apanhar um foco é uma ação de movimento, e o Mago pode carregar um foco reserva. O foco pode ser destruído (pela manobra Quebrar ou por dano); sem foco, o Mago só volta a lançar magias ao empunhar outro.' },
      { id: 'grimorio-vivo', nome: 'Grimório Vivo', nivel: 1, resumo: 'Depois de uma noite de descanso, troca uma magia por outra.', texto: 'Ao fim de uma noite de descanso, você pode trocar uma magia que conhece por outra da lista arcana, de nível que possa lançar.' },
    ],
    poderes: [
      { id: 'saber-ampliado', nome: 'Saber Ampliado', custo: null, selo: 'Magia', texto: 'Você aprende 2 magias adicionais da sua lista, de níveis que possa lançar.', adaptacao: 'Libera +2 magias na tela seguinte (7 no total).' },
      { id: 'magia-potente', nome: 'Magia Potente', custo: 2, selo: 'Magia', texto: 'Ao lançar uma magia que causa dano, você pode gastar 2 PM para causar +1d6 de dano. Você só pode usar este poder uma vez por magia.' },
      { id: 'surto-arcano', nome: 'Surto Arcano', custo: null, selo: 'Magia', texto: 'Uma vez por cena, como ação livre, você recupera PM igual à metade do seu nível (arredondado para baixo) + o seu atributo-chave (mínimo 2).', adaptacao: 'Uma vez por combate, sem gastar o turno.' },
      { id: 'veu-de-mana', nome: 'Véu de Mana', custo: 2, selo: 'Defesa', texto: 'Quando é alvo de um ataque, você pode gastar 2 PM e a sua reação para receber +4 na Defesa contra esse ataque.', adaptacao: 'Reação: um botão aparece quando o ataque vai acertar.' },
      { id: 'fragilizar', nome: 'Fragilizar', custo: 1, selo: 'Magia', texto: 'Ao lançar uma magia que permite teste de resistência, você pode gastar 1 PM para impor –2 nesse teste ao alvo (ou a um alvo à sua escolha, se houver vários). Você só pode usar este poder uma vez por magia.' },
      { id: 'constituicao-arcana', nome: 'Constituição Arcana', custo: null, selo: 'Defesa', texto: 'Você recebe +1 PV por nível de Arcanista (retroativo) e +2 em Fortitude.' },
      AUMENTO,
    ],
  },
};

export const VOTOS: Record<IdVoto, { id: IdVoto; nome: string; habilidade: Poder }> = {
  muralha: { id: 'muralha', nome: 'Voto da Muralha', habilidade: { id: 'interpor-se', nome: 'Interpor-se', custo: 1, selo: 'Defesa', texto: 'Quando um aliado adjacente a você é alvo de um ataque, você pode gastar 1 PM e a sua reação para se tornar o alvo do ataque no lugar dele. Você precisa conseguir ver o aliado e o atacante.', adaptacao: 'Funciona quando houver aliado na batalha. Sem aliado: "sem efeito agora".' } },
  'mao-aberta': { id: 'mao-aberta', nome: 'Voto da Mão Aberta', habilidade: { id: 'maos-abertas', nome: 'Mãos Abertas', custo: null, selo: 'Defesa', texto: 'O Toque Restaurador custa 1 PM, em vez de 2.' } },
  sentenca: { id: 'sentenca', nome: 'Voto da Sentença', habilidade: { id: 'olhar-do-juiz', nome: 'Olhar do Juiz', custo: 1, selo: 'Combate', texto: 'Como ação de movimento, você gasta 1 PM e sentencia uma criatura que veja em alcance curto, até o fim da cena ou até sentenciar outra (uma por vez). Contra a sua sentenciada, você recebe +1 nos testes de ataque e o limite de PM da Punição Consagrada aumenta em +1.', adaptacao: 'Até o fim do combate.' } },
};

export interface Aprimoramento { custo: number; texto: string; efeito: string }
export interface Magia {
  id: string;
  nome: string;
  custo: number;
  escola: string;
  execucao: string;
  alcance: string;
  alvo: string;
  duracao: string;
  resistencia?: string;
  texto: string;
  aprimoramentos: Aprimoramento[];
  /** Como o jogo aplica. */
  adaptacao: string;
  selo: Selo;
}

export const MAGIAS: Magia[] = [
  { id: 'misseis-magicos', nome: 'Mísseis Mágicos', custo: 1, escola: 'Evocação', execucao: 'padrão', alcance: 'médio', alvo: 'até 3 criaturas', duracao: 'instantânea', selo: 'Magia',
    texto: 'Três dardos de mana disparam de suas mãos e acertam automaticamente, sem teste de ataque. Cada dardo causa 1d4+1 de dano de essência. Você divide os dardos entre os alvos como quiser.',
    aprimoramentos: [{ custo: 1, texto: '+1 dardo.', efeito: 'dardo' }], adaptacao: 'Os dardos atingem o alvo escolhido.' },
  { id: 'cone-de-chamas', nome: 'Cone de Chamas', custo: 1, escola: 'Evocação', execucao: 'padrão', alcance: 'cone de 4,5 m', alvo: 'criaturas na área', duracao: 'instantânea', resistencia: 'Reflexos reduz à metade', selo: 'Magia',
    texto: 'Um leque de chamas jorra de sua mão e causa 2d6 de dano de fogo.',
    aprimoramentos: [{ custo: 1, texto: '+1d6 de dano.', efeito: 'dado' }, { custo: 2, texto: 'As criaturas que falharem no teste ficam Em Chamas.', efeito: 'chamas' }],
    adaptacao: 'Cone: até 3 inimigos. Em Chamas: 1d6 de fogo no começo do turno do alvo, que gasta o turno para se apagar.' },
  { id: 'pulso-de-mana', nome: 'Pulso de Mana', custo: 1, escola: 'Evocação', execucao: 'padrão', alcance: 'curto', alvo: '1 criatura', duracao: 'instantânea', resistencia: 'Fortitude reduz à metade', selo: 'Magia',
    texto: 'Um soco de força atinge o alvo, causando 2d6 de dano de impacto e empurrando-o 3 m para longe de você. Se passar no teste, o alvo sofre metade do dano e não é empurrado.',
    aprimoramentos: [{ custo: 1, texto: '+1d6 de dano.', efeito: 'dado' }, { custo: 2, texto: 'Se o alvo falhar no teste, também fica Caído.', efeito: 'caido' }],
    adaptacao: 'O empurrão não se aplica em batalha.' },
  { id: 'golpe-espiritual', nome: 'Golpe Espiritual', custo: 1, escola: 'Espiritual', execucao: 'padrão', alcance: 'curto', alvo: '1 criatura', duracao: 'instantânea', resistencia: 'Vontade reduz à metade', selo: 'Magia',
    texto: 'Uma lança de energia espiritual atravessa o corpo do alvo e fere sua alma, causando 3d6 de dano de essência. Contra criaturas incorpóreas e espíritos, causa +1d6.',
    aprimoramentos: [{ custo: 1, texto: '+1d6 de dano.', efeito: 'dado' }], adaptacao: 'Contra espíritos (marcados nos dados do inimigo), +1d6.' },
  { id: 'armadura-arcana', nome: 'Armadura Arcana', custo: 1, escola: 'Abjuração', execucao: 'padrão', alcance: 'pessoal', alvo: 'você', duracao: 'cena', selo: 'Defesa',
    texto: 'Uma película de mana envolve seu corpo e lhe dá +4 na Defesa. Esse bônus não se acumula com outros bônus de Defesa de magias.',
    aprimoramentos: [{ custo: 1, texto: 'Muda o alcance para toque e o alvo para 1 criatura.', efeito: 'toque' }], adaptacao: 'Até o fim do combate. O aprimoramento só importa com aliados.' },
  { id: 'escudo-arcano', nome: 'Escudo Arcano', custo: 1, escola: 'Abjuração', execucao: 'reação', alcance: 'pessoal', alvo: 'você', duracao: 'instantânea', selo: 'Defesa',
    texto: 'Quando for alvo de um ataque ou de Mísseis Mágicos, uma barreira surge diante de você: +5 na Defesa contra esse ataque. Além disso, você fica imune a Mísseis Mágicos até o início do seu próximo turno.',
    aprimoramentos: [], adaptacao: 'Reação: um botão aparece quando o ataque vai acertar.' },
  { id: 'sono', nome: 'Sono', custo: 1, escola: 'Encantamento', execucao: 'padrão', alcance: 'curto', alvo: '1 criatura', duracao: 'cena', resistencia: 'Vontade anula', selo: 'Magia',
    texto: 'O alvo cai em sono profundo e fica Inconsciente. Ele acorda se sofrer dano ou se alguém gastar uma ação padrão para sacudi-lo. Não afeta criaturas imunes a efeitos mentais.',
    aprimoramentos: [{ custo: 2, texto: 'Afeta +1 criatura, que deve estar a até 3 m do alvo original.', efeito: 'alvo' }], adaptacao: 'Inconsciente: perde os turnos até sofrer dano.' },
  { id: 'teia', nome: 'Teia', custo: 1, escola: 'Convocação', execucao: 'padrão', alcance: 'médio', alvo: 'cubo de 6 m', duracao: 'cena', resistencia: 'Reflexos anula', selo: 'Magia',
    texto: 'Fios resistentes preenchem a área. Criaturas que falharem no teste ficam Enredadas. Uma criatura Enredada pode gastar uma ação padrão e passar em um teste de Força ou Acrobacia (CD da magia) para se livrar. A teia é altamente inflamável: qualquer fogo que a toque a incendeia por inteiro de uma vez, destruindo-a em 1 rodada e causando 2d6 de dano de fogo a quem estiver nela.',
    aprimoramentos: [{ custo: 2, texto: 'Criaturas que falharem no teste por 5 ou mais também ficam Imóveis.', efeito: 'imovel' }],
    adaptacao: 'Área: até 3 inimigos. Enredado: o alvo gasta o turno tentando se livrar.' },
  { id: 'raio-debilitante', nome: 'Raio Debilitante', custo: 1, escola: 'Necromancia', execucao: 'padrão', alcance: 'curto', alvo: '1 criatura', duracao: 'cena', resistencia: 'Fortitude anula', selo: 'Magia',
    texto: 'Um raio cinzento drena a força do alvo, que fica Fraco pela duração.',
    aprimoramentos: [{ custo: 2, texto: 'Muda a condição para Debilitado.', efeito: 'debilitado' }, { custo: 1, texto: '+1 alvo.', efeito: 'alvo' }],
    adaptacao: 'Fraco: −2 nos ataques do alvo; Debilitado: −5. Até o fim do combate.' },
  { id: 'luz', nome: 'Luz', custo: 1, escola: 'Evocação', execucao: 'padrão', alcance: 'toque', alvo: '1 objeto', duracao: 'cena', resistencia: '— (Vontade anula, só no aprimoramento)', selo: 'Exploração',
    texto: 'O objeto emite luz forte num raio de 9 m e penumbra por mais 9 m.',
    aprimoramentos: [{ custo: 1, texto: 'A luz vira um clarão. Uma criatura à sua escolha em alcance curto fica Ofuscada por 1 rodada (Vontade anula).', efeito: 'clarao' }],
    adaptacao: 'Na exploração, um círculo de luz em volta do herói nas cenas escuras, durante a cena. Em batalha, só o clarão (Ofuscado: −2 nos ataques por 1 rodada).' },
];
export const magiaPorId = (id: string) => MAGIAS.find((m) => m.id === id) ?? null;
export const MAGIAS_INICIAIS = 5;

/* ------------------------------------------------------------------ as escolhas e a ficha */

export interface EscolhasNivel3 {
  /** Perícias escolhidas (as obrigatórias e as já treinadas não entram aqui). */
  pericias: string[];
  /** Poderes de classe (2). */
  poderes: string[];
  /** Aumento de Atributo: o atributo escolhido. */
  atributo?: Atr | null;
  /** Presença de Cavaleiro: a perícia treinada. */
  presenca?: 'diplomacia' | 'intimidacao' | null;
  voto?: IdVoto | null;
  magias?: string[];
}

export interface BaseFicha {
  classe: IdClasse;
  nivel: number;
  /** Atributos de antes (criação + bênçãos de Alétris). */
  atributos: MapaAtr;
  /** PM extra da raça (Ayoran: +1, fixo). */
  pmRaca: number;
  /** PV extra da raça por nível (nenhuma raça jogável tem hoje). */
  pvRacaPorNivel?: number;
  /** Perícia treinada pela origem (id). */
  periciaOrigem?: string | null;
  /** Bônus permanentes das bênçãos de Alétris. */
  bonus: { pv: number; pm: number; defesa: number };
  escolhas: EscolhasNivel3 | null;
}

export const classe3 = (id: string | null | undefined): DadosClasse3 | null => (id && id in CLASSES3 ? CLASSES3[id as IdClasse] : null);
export const tem = (e: EscolhasNivel3 | null | undefined, poder: string) => !!e?.poderes.includes(poder);

/** Atributos com o Aumento de Atributo do nível 3. */
export function atributosNivel(base: MapaAtr, e: EscolhasNivel3 | null | undefined): MapaAtr {
  const a = { ...base };
  if (e?.atributo && tem(e, 'aumento-de-atributo')) a[e.atributo] += 1;
  return a;
}

/** PV máximos: base + (nível − 1) × por nível + nível × CON + raça + poderes + bênçãos. */
export function pvNivel(b: BaseFicha): number {
  const c = CLASSES3[b.classe];
  const a = atributosNivel(b.atributos, b.escolhas);
  let pv = c.pvBase + (b.nivel - 1) * c.pvPorNivel + b.nivel * a.CON + (b.pvRacaPorNivel ?? 0) * b.nivel;
  if (tem(b.escolhas, 'vigor-marcial')) pv += b.nivel;
  if (tem(b.escolhas, 'constituicao-arcana')) pv += b.nivel;
  return pv + b.bonus.pv;
}

/** PM máximos: base + (nível − 1) × por nível + atributo (Monge SAB, Arcanista INT) + raça + bênçãos. */
export function pmNivel(b: BaseFicha): number {
  const c = CLASSES3[b.classe];
  const a = atributosNivel(b.atributos, b.escolhas);
  return c.pmBase + (b.nivel - 1) * c.pmPorNivel + (c.pmAtributo ? a[c.pmAtributo] : 0) + b.pmRaca + b.bonus.pm;
}

/**
 * Defesa sem penalidade de armadura nem de escudo (regra do mundo do Adam):
 * - pesada: 10 + armadura + escudo, sem a Destreza;
 * - leve, túnica ou nada: 10 + Destreza + peça (+ Sabedoria no Monge, Defesa Interior).
 */
export function defesaNivel(b: BaseFicha, extra = 0): number {
  const c = CLASSES3[b.classe];
  const a = atributosNivel(b.atributos, b.escolhas);
  const base = c.peca.tipo === 'pesada'
    ? 10 + c.peca.bonus + c.escudo
    : 10 + a.DES + c.peca.bonus + (b.classe === 'monge' ? a.SAB : 0);
  return base + b.bonus.defesa + extra;
}

/** Perícias treinadas, com a origem do treino. */
export function treinadas(b: Pick<BaseFicha, 'classe' | 'periciaOrigem' | 'escolhas'>): Map<string, 'classe' | 'origem' | 'escolha' | 'poder'> {
  const c = CLASSES3[b.classe];
  const m = new Map<string, 'classe' | 'origem' | 'escolha' | 'poder'>();
  for (const id of c.pericias.obrigatorias) m.set(id, 'classe');
  if (b.periciaOrigem && !m.has(b.periciaOrigem)) m.set(b.periciaOrigem, 'origem');
  for (const id of b.escolhas?.pericias ?? []) if (!m.has(id)) m.set(id, 'escolha');
  if (tem(b.escolhas, 'presenca-de-cavaleiro') && b.escolhas?.presenca && !m.has(b.escolhas.presenca)) m.set(b.escolhas.presenca, 'poder');
  return m;
}

/** Bônus dos poderes nas perícias (somam depois do atributo). */
export function bonusPoderesPericia(e: EscolhasNivel3 | null | undefined, pericia: string): number {
  if (!e) return 0;
  let n = 0;
  const se = (poder: string, lista: string[], v: number) => { if (tem(e, poder) && lista.includes(pericia)) n += v; };
  se('iniciativa-veterana', ['iniciativa'], 4);
  se('alerta-consagrado', ['iniciativa'], 3);
  se('presenca-de-cavaleiro', ['diplomacia', 'intimidacao'], 2);
  se('olhos-atentos', ['visao', 'audicao', 'investigacao'], 2);
  se('reflexos-de-monge', ['reflexos', 'iniciativa'], 2);
  se('mente-serena', ['vontade', 'concentracao'], 2);
  se('constituicao-arcana', ['fortitude'], 2);
  return n;
}

/**
 * Bônus de uma perícia no nível: metade do nível (para baixo) + atributo + treino (+2, se treinada) + os
 * poderes. A origem (+2), a raça e as bênçãos somam fora daqui (src/core/pericias.ts).
 */
export function periciaNivel(b: BaseFicha, pericia: string, atributo: Atr): { metade: number; atributo: number; treino: number; poderes: number } {
  const a = atributosNivel(b.atributos, b.escolhas);
  return {
    metade: Math.floor(b.nivel / 2),
    atributo: a[atributo],
    treino: treinadas(b).has(pericia) ? BONUS_TREINO : 0,
    poderes: bonusPoderesPericia(b.escolhas, pericia),
  };
}

/* ------------------------------------------------------------------ pré-requisitos e validação */

const NOME_ATR: Record<Atr, string> = { FOR: 'Força', DES: 'Destreza', CON: 'Constituição', INT: 'Inteligência', SAB: 'Sabedoria', CAR: 'Carisma' };

/** null = pode escolher; senão o motivo ("Exige Força 1"). Considera as escolhas desta mesma tela. */
export function bloqueio(classe: IdClasse, poder: string, base: MapaAtr, escolhidos: string[], atributo: Atr | null): string | null {
  const p = CLASSES3[classe].poderes.find((x) => x.id === poder);
  if (!p) return 'Poder desconhecido';
  const e: EscolhasNivel3 = { pericias: [], poderes: escolhidos.filter((x) => x !== poder), atributo };
  const a = atributosNivel(base, e);
  for (const r of p.requisitos ?? []) {
    if ('atributo' in r && a[r.atributo] < r.valor) return `Exige ${NOME_ATR[r.atributo]} ${r.valor}`;
    if ('algumAtributo' in r && !r.algumAtributo.some((x) => a[x] >= r.valor)) return `Exige ${r.algumAtributo.map((x) => `${NOME_ATR[x]} ${r.valor}`).join(' ou ')}`;
    if ('poder' in r && !e.poderes.includes(r.poder)) return `Exige ${CLASSES3[classe].poderes.find((x) => x.id === r.poder)?.nome ?? r.poder}`;
  }
  return null;
}

export const PODERES_DE_CLASSE = 2;
/** Quantas magias o Arcanista escolhe (Saber Ampliado: +2). */
export const quantasMagias = (e: Pick<EscolhasNivel3, 'poderes'>) => MAGIAS_INICIAIS + (e.poderes.includes('saber-ampliado') ? 2 : 0);

/** Sugestão de perícias, sem as já treinadas (troca por outras da lista, na ordem). */
export function sugestaoPericias(classe: IdClasse, periciaOrigem: string | null): string[] {
  const c = CLASSES3[classe];
  const travadas = new Set([...c.pericias.obrigatorias, ...(periciaOrigem ? [periciaOrigem] : [])]);
  const sug = c.pericias.sugestao.filter((x) => !travadas.has(x));
  for (const x of c.pericias.lista) {
    if (sug.length >= c.pericias.escolhe) break;
    if (!travadas.has(x) && !sug.includes(x)) sug.push(x);
  }
  return sug.slice(0, c.pericias.escolhe);
}

/** Perícias que podem ser escolhidas: a lista da classe + Luta, Pontaria e Iniciativa. */
export function periciasEscolhiveis(classe: IdClasse): string[] {
  const l = [...CLASSES3[classe].pericias.lista];
  for (const x of PERICIAS_LIVRES) if (!l.includes(x)) l.push(x);
  return l;
}

/** Valida as escolhas (null = ok; senão o motivo). */
export function validar(classe: IdClasse, base: MapaAtr, periciaOrigem: string | null, e: EscolhasNivel3): string | null {
  const c = CLASSES3[classe];
  const travadas = new Set([...c.pericias.obrigatorias, ...(periciaOrigem ? [periciaOrigem] : [])]);
  if (e.pericias.length !== c.pericias.escolhe) return `Escolha ${c.pericias.escolhe} perícias`;
  if (e.pericias.some((x) => travadas.has(x) || !periciasEscolhiveis(classe).includes(x))) return 'Perícia inválida';
  if (new Set(e.pericias).size !== e.pericias.length) return 'Perícia repetida';
  if (e.poderes.length !== PODERES_DE_CLASSE || new Set(e.poderes).size !== e.poderes.length) return `Escolha ${PODERES_DE_CLASSE} poderes`;
  for (const p of e.poderes) { const b = bloqueio(classe, p, base, e.poderes, e.atributo ?? null); if (b) return b; }
  if (e.poderes.includes('aumento-de-atributo') && !e.atributo) return 'Escolha o atributo';
  if (e.poderes.includes('presenca-de-cavaleiro') && !e.presenca) return 'Escolha a perícia da Presença de Cavaleiro';
  if (classe === 'paladino' && !e.voto) return 'Escolha o Voto';
  if (classe === 'arcanista' && (e.magias?.length ?? 0) !== quantasMagias(e)) return `Escolha ${quantasMagias(e)} magias`;
  return null;
}

/** Escolhas automáticas válidas (a sugestão de perícias, os 2 primeiros poderes possíveis…): MODO DEV e testes. */
export function escolhasPadrao(classe: IdClasse, base: MapaAtr, periciaOrigem: string | null): EscolhasNivel3 {
  const c = CLASSES3[classe];
  const poderes: string[] = [];
  for (const p of c.poderes) {
    if (poderes.length >= PODERES_DE_CLASSE) break;
    if (p.id === 'aumento-de-atributo' || p.id === 'presenca-de-cavaleiro') continue;
    if (!bloqueio(classe, p.id, base, poderes, null)) poderes.push(p.id);
  }
  const e: EscolhasNivel3 = { pericias: sugestaoPericias(classe, periciaOrigem), poderes, atributo: null, presenca: null, voto: classe === 'paladino' ? 'sentenca' : null };
  if (classe === 'arcanista') e.magias = MAGIAS.slice(0, quantasMagias(e)).map((m) => m.id);
  return e;
}

/* ------------------------------------------------------------------ ataque (relíquia) */

export interface PerfilAtaque {
  /** Atributo do teste de ataque. */
  atributo: Atr;
  /** Atributo somado no dano (FOR; Fé Marcial: CAR; o Ladino: DES). */
  danoBase: Atr;
  /** Modificador somado no dano (Golpe Pesado: o dobro da Força). */
  danoAtributo: number;
  armas: Arma[];
  /** Dano fixo extra por golpe (Punho de Ferro: +2). */
  danoExtra: number;
}

/** Como o herói ataca com a relíquia no nível 3. */
/**
 * Fase 8B (regra do Adam): o atributo da perícia Luta. O Ladino usa a Destreza no lugar da Força no teste
 * de ataque corpo a corpo e no dano, antes e depois da Forja; as outras classes, a Força.
 */
export const atributoLuta = (classe: string | null | undefined): Atr => (classe === 'ladino' ? 'DES' : 'FOR');

export function perfilAtaque(b: Pick<BaseFicha, 'classe' | 'atributos' | 'escolhas'>): PerfilAtaque {
  const c = CLASSES3[b.classe];
  const a = atributosNivel(b.atributos, b.escolhas);
  const armas = c.armas;
  const agil = armas.every((x) => x.agil);
  const ladino = b.classe === 'ladino';
  let atributo: Atr = ladino ? 'DES' : agil && a.DES > a.FOR ? 'DES' : 'FOR';
  if (tem(b.escolhas, 'fe-marcial')) atributo = 'CAR';
  // O dano soma a Força (Fé Marcial: o Carisma; o Ladino: a Destreza; nas outras armas Ágeis, só o teste
  // de ataque troca).
  const danoBase: Atr = tem(b.escolhas, 'fe-marcial') ? 'CAR' : ladino ? 'DES' : 'FOR';
  let danoAtributo = a[danoBase];
  if (tem(b.escolhas, 'golpe-pesado') && armas[0].duasMaos && danoBase === 'FOR') danoAtributo = 2 * a.FOR;
  return { atributo, danoBase, danoAtributo, armas, danoExtra: tem(b.escolhas, 'punho-de-ferro') && armas[0].desarmado ? 2 : 0 };
}

/** O crítico acontece na margem (19 ou 20 natural); 1 natural erra sempre. */
export function resolverAtaque(d20: number, bonus: number, defesa: number, margem: number): { acerto: boolean; critico: boolean; total: number } {
  const total = d20 + bonus;
  const acerto = d20 !== 1 && (d20 === 20 || total >= defesa);
  return { acerto, critico: acerto && d20 >= margem, total };
}

/**
 * Dano de um golpe: dados da arma + atributo (não no golpe extra) + extras; no crítico, o total × o multiplicador
 * da arma (como a Bicuda de antes da Forja).
 * `dados` são os dados já rolados.
 */
export function danoGolpe(o: { dados: number[]; atributo: number; somaAtributo: boolean; extra: number; critico: boolean; mult?: number }): number {
  const dados = o.dados.reduce((s, x) => s + x, 0);
  const base = Math.max(1, dados + (o.somaAtributo ? o.atributo : 0) + o.extra);
  return o.critico ? base * (o.mult ?? 2) : base;
}

/** Golpe Devastador: dados extras = nível ÷ 4, para cima, mínimo 1. */
export const dadosDevastador = (nivel: number) => Math.max(1, Math.ceil(nivel / 4));
/** Ataque Furtivo: 1d6 (+1d6 a cada 4 níveis a partir do 5º). */
export const dadosFurtivo = (nivel: number) => 1 + Math.floor((nivel - 1) / 4);
/** Punição Consagrada: máximo de PM por ataque (1 no 1º; Olhar do Juiz contra a sentenciada: +1). */
export const limitePunicao = (nivel: number, sentenciada: boolean) => (nivel >= 20 ? 5 : nivel >= 15 ? 4 : nivel >= 10 ? 3 : nivel >= 5 ? 2 : 1) + (sentenciada ? 1 : 0);
/** Toque Restaurador: dados de cura (1d8, +1d8 no 5º, 9º, 13º e 17º). */
export const dadosToque = (nivel: number) => 1 + [5, 9, 13, 17].filter((n) => nivel >= n).length;
export const custoToque = (voto: IdVoto | null | undefined) => (voto === 'mao-aberta' ? 1 : 2);
/** CD das magias do Arcanista e do Golpe Atordoante: 10 + metade do nível + atributo. */
export const cdDe = (nivel: number, atributo: number) => 10 + Math.floor(nivel / 2) + atributo;
/** Surto Arcano: metade do nível (para baixo) + atributo-chave, mínimo 2. */
export const pmSurto = (nivel: number, chave: number) => Math.max(2, Math.floor(nivel / 2) + chave);
/** Recobrar o Fôlego: 1d8 + nível + CON. */
export const curaFolego = (d8: number, nivel: number, con: number) => d8 + nivel + con;
/** Fôlego da Fé: 1d8 + nível. */
export const curaFolegoFe = (d8: number, nivel: number) => d8 + nivel;
/** Toque Restaurador: dados + Carisma, mínimo 1. */
export const curaToque = (dados: number[], car: number) => Math.max(1, dados.reduce((s, x) => s + x, 0) + car);

/** Bônus de Defesa das reações (contra um ataque). */
export const REACOES: Record<string, { nome: string; custo: number; defesa: number; magia?: boolean }> = {
  'guarda-subita': { nome: 'Guarda Súbita', custo: 2, defesa: 5 },
  'passo-de-lado': { nome: 'Passo de Lado', custo: 1, defesa: 3 },
  'veu-de-mana': { nome: 'Véu de Mana', custo: 2, defesa: 4 },
  'escudo-arcano': { nome: 'Escudo Arcano', custo: 1, defesa: 5, magia: true },
};

/** As reações que o herói tem (poderes e a magia Escudo Arcano). */
export function reacoesDo(e: EscolhasNivel3 | null | undefined): string[] {
  if (!e) return [];
  return Object.keys(REACOES).filter((id) => (REACOES[id].magia ? e.magias?.includes(id) : e.poderes.includes(id)));
}

/** Dano de uma magia: os dados (com os aprimoramentos de +1d6 e a Magia Potente) e a resistência (metade). */
export function danoMagia(dados: number[], passouResistencia: boolean, reduzMetade: boolean): number {
  const total = dados.reduce((s, x) => s + x, 0);
  return passouResistencia && reduzMetade ? Math.floor(total / 2) : total;
}
/** Dano dos Mísseis Mágicos: cada dardo 1d4+1. */
export const danoMisseis = (d4s: number[]) => d4s.reduce((s, x) => s + x + 1, 0);

/** Penalidade nos ataques do inimigo pela condição (Fraco −2, Debilitado −5, Ofuscado −2). */
export function penalidadeAtaque(cond: { fraco?: boolean; debilitado?: boolean; ofuscado?: boolean }): number {
  return (cond.debilitado ? -5 : cond.fraco ? -2 : 0) + (cond.ofuscado ? -2 : 0);
}

/** O texto do Caderno ao chegar no nível 3. */
export const anotacaoForja = (classe: string, divindade: string) =>
  `Eu vi os deuses forjarem algo para mim. Saí de lá diferente. Nível 3. ${classe} de ${divindade}.`;
