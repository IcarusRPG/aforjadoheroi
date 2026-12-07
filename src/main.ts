import '@fontsource/cinzel/400.css';
import { telaModoDev } from './screens/modoDev';
import '@fontsource/cinzel/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/kalam/400.css';
import '@fontsource/kalam/700.css';
import './styles/base.css';
import './styles/telas.css';
import './styles/criacao.css';
import './styles/sonho.css';
import './styles/capitulo.css';
import './styles/batalha.css';
import './styles/fase4.css';
import './styles/saves.css';
import './styles/fase4d.css';
import './styles/fase4f.css';
import './styles/caderno.css';
import './styles/fase5.css';
import './styles/fase5b.css';
import './styles/fase5c.css';
import './styles/fase6.css';
import './styles/fase6-forja.css';
import './styles/paisagem.css';
import './styles/conta.css';
import './styles/fase6c.css';
import './styles/fase6d.css';
import './styles/fase6e.css';
import './styles/fase6g.css';
import './styles/fase8.css';
import './styles/fase8a-vozes.css';
import './styles/fase8-combate.css';
import './styles/fase8-ruas.css';
import './styles/fase8b.css';

import { instalarProtecoes } from './core/carregar';
import { definirConstrutorLocal, iniciarEstado, marcarAnimacoes } from './core/estado';
import { localDoJogo } from './core/lugar';
import { irPara, registrarTela } from './core/telas';
import { telaCriacao } from './screens/criacao';
import { telaEmBreve } from './screens/emBreve';
import { telaIntro } from './screens/intro';
import { telaLoading } from './screens/loading';
import { telaMenu } from './screens/menu';
import { telaPrologo } from './screens/prologo';
import { telaSonho } from './screens/sonho';
import { telaDespertar } from './screens/despertar';
import { telaCapitulo } from './screens/capitulo';
import { telaBatalha } from './screens/batalha';
import { telaFimCapitulo } from './screens/fimCapitulo';
import { telaGameOver } from './screens/gameOver';
import { telaMapa } from './screens/mapa';
import { telaIntroFullmun } from './screens/introFullmun';
import { telaLateral } from './screens/lateral';
import { telaRuas } from './screens/ruas';
import { telaSalao } from './screens/salao';
import { rotaDeConta, telaContaLink, telaEntrada, telaPrivacidade } from './screens/entrada';
import { verificarSessaoAoAbrir } from './screens/conta';
import { iniciarConta } from './nuvem/conta';
import { iniciarSegredos } from './segredos/ligar';

// Antes de tudo: pedaço que não veio depois de um deploy, erros não tratados e service workers antigos.
instalarProtecoes();

marcarAnimacoes();
registrarTela('loading', telaLoading);
registrarTela('intro', telaIntro);
registrarTela('menu', telaMenu);
registrarTela('criacao', telaCriacao);
registrarTela('prologo', telaPrologo);
registrarTela('sonho', telaSonho);
registrarTela('despertar', telaDespertar);
registrarTela('capitulo', telaCapitulo);
registrarTela('batalha', telaBatalha);
registrarTela('fimCapitulo', telaFimCapitulo);
registrarTela('gameOver', telaGameOver);
registrarTela('emBreve', telaEmBreve);
registrarTela('mapa', telaMapa);
registrarTela('introFullmun', telaIntroFullmun);
registrarTela('lateral', telaLateral);
registrarTela('ruas', telaRuas);
registrarTela('salao', telaSalao);
registrarTela('modoDev', telaModoDev);
registrarTela('entrada', telaEntrada);
registrarTela('privacidade', telaPrivacidade);
registrarTela('contaLink', telaContaLink);

// Saves: o nome do lugar no card vem dos capítulos e mapas; depois migra o save antigo e abre o mais recente.
definirConstrutorLocal(localDoJogo);
// Fase 4C: a conta escolhe onde ficam os saves (nuvem, convidado) antes de abrir o save mais recente.
iniciarConta();
iniciarEstado();
// Fase 6D: os segredos de Alétris (só escutam; nada muda no jogo normal).
iniciarSegredos();

// A página de privacidade e os links do e-mail abrem direto, sem o carregamento do jogo.
const rota = rotaDeConta();
if (rota?.nome === 'privacidade') void irPara('privacidade', undefined, { som: false, duracao: 0 });
else if (rota?.nome === 'contaLink') void irPara('contaLink', { tipo: rota.tipo, token: rota.token }, { som: false, duracao: 0 });
else void irPara('loading', undefined, { som: false, duracao: 0 });
void verificarSessaoAoAbrir();

// Só no `npm run dev`: acesso ao áudio pelo console para testes.
if (import.meta.env.DEV) {
  void import('./core/audio').then(({ audio }) => Object.assign(window, { __audio: audio, __irPara: irPara }));
}
