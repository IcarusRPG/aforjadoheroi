# A Forja do Herói · notas para o Claude Code

Jogo em Vite + TypeScript + Phaser, publicado no GitHub Pages (https://game.icarusrpg.com.br/aforjadoheroi/).

## Regras do projeto

- Só faça commit com tudo passando: `npm run build`, `npm run test:unit` e `npm run test:mobile`.
- Assets novos são **copiados** para o repositório (nunca movidos da pasta de origem).
- Mobile primeiro: alvos de toque de 44 px, `100dvh`, testes nos 5 viewports do `playwright.config.ts`.
- Textos do jogo e dos relatórios em português.
- O repositório é público: nada de lista de segredos, e-mails ou chaves no código. E-mails do MODO DEV vêm de
  `VITE_DEV_EMAILS` (variável do repositório no GitHub, lida no build).

## Aparência do herói

Tudo o que mostra o herói (busto, chibi, sprite lateral, batalha, retrato) passa por
`aparenciaDoHeroi(estado)` em `src/core/aparencia.ts`: roupa comum antes da Forja, da classe depois
(campo `roupa` do personagem no save). Não monte caminhos de busto ou sprite do herói em outro lugar.

## MODO DEV · pontos de início

**Todo ponto novo do jogo (parte, cena, mapa ou batalha) entra em `src/data/dev/pontos.json`**, no grupo
certo, com as flags e o estado de campanha que aquele ponto precisa. A tela do MODO DEV lê só esse arquivo;
um ponto que não está lá não pode ser testado direto. Ao criar um ponto, rode o teste do MODO DEV
(`tests/fase6e.spec.ts`).
