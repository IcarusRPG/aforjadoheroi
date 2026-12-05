# Grafia: Füllmun → Fülmun

Gerado na Fase 8. Todo texto visível passou a escrever **Fülmun** (um "l" só). Ids internos (`fullmun`, `fullmun-01.mp3`,
`chegou_fullmun`…), nomes de arquivo, chaves de save e nomes de música **não mudaram** (nenhum deles tinha o "ü").

Os scripts de conversão já aplicados (`scripts/converter-par.mjs`, `scripts/bencaos.test.mjs`) ficaram como estavam:
eles procuram o texto antigo e não rodam de novo.

## Textos visíveis (39 trocas)

| Arquivo | Linha | Trecho (já com a grafia nova) |
| --- | --- | --- |
| `src/data/caderno.json` | 119 | flag": "fim_capitulo_02" }, "texto": "Quem atacou Fülmun?" }, |
| `src/data/compendio.json` | 6 | texto": "Clérigo de Sólem e guardião do templo de Fülmun. Quando Bran e Liessa acolheram você, foi ele quem v |
| `src/data/compendio.json` | 12 | r:Meia-elfa\|Meio-elfo}", "papel": "{par:Guarda de Fülmun\|Guarda do templo}, {par:amiga\|amigo} de infância", |
| `src/data/compendio.json` | 14 | { "texto": "{par:Guarda de Fülmun\|Guarda do templo de Sólem} e {par:sua amiga\|seu amig |
| `src/data/compendio.json` | 22 | { "texto": "A meia-elfa mais teimosa de Fülmun. Irmãzinha {par:da\|do} {par}." }, |
| `src/data/compendio.json` | 41 | { "texto": "Plantador de abóboras de Fülmun. Gentil, apesar das presas." }, |
| `src/data/compendio.json` | 55 |  Hulda", "raca": "Araké", "papel": "A avó de toda Fülmun", |
| `src/data/compendio.json` | 57 | { "texto": "A avó de toda Fülmun. Ninguém lembra de quando ela não era velha." }, |
| `src/data/compendio.json` | 65 | { "texto": "Padeiro de Fülmun. Sempre com farinha no nariz." }, |
| `src/data/compendio.json` | 74 | gatilho": { "relacaoMin": 1 }, "texto": "Chegou a Fülmun antes de a maioria dos moradores nascer." }, |
| `src/data/compendio.json` | 95 | nas do tamanho de um gato, que roem a colheita de Fülmun.", |
| `src/data/creditos.json` | 24 | "obra": "Fülmun (duas faixas)", |
| `src/data/creditos.json` | 229 | "obra": "Mapas (Fülmun, templo, sonho)", |
| `src/data/textos.json` | 196 | "Em Fülmun, uma vila onde nada nunca acontecia, uma criança ado |
| `src/data/textos.json` | 455 | "carregando": "Fülmun…", |
| `src/data/textos.json` | 463 | "**Fülmun** é um vilarejo pequeno, cercado de campos e colinas |
| `src/data/textos.json` | 465 | "Além dos agricultores, **Fülmun** guarda talentos que muitas cidades invejariam: cur |
| `src/data/textos.json` | 467 | "Você não nasceu em **Fülmun**. Ainda bebê, foi {acolhido\|acolhida} por Bran e Li |
| `src/data/textos.json` | 469 | "Em **Fülmun**, você é conhecid{o\|a} por duas coisas: chegar semp |
| `src/data/textos.json` | 472 | "Os mais velhos de **Fülmun** cochicham que vocês nasceram um para o outro. Você |
| `src/data/textos.json` | 535 | "titulo": "Fülmun desperta", |
| `src/data/textos.json` | 564 | "menu": "Ajuda: tarefas de Fülmun" |
| `src/data/tutorial.json` | 49 | "gatilho": "Entrar no mapa de Fülmun", |
| `src/data/tutorial.json` | 79 | "gatilho": "Primeira vez no mapa de Fülmun", |
| `src/data/capitulos/cap01.json` | 5 | "lugar": "Fülmun", |
| `src/data/capitulos/cap01.json` | 316 | "texto": "Você para na soleira por um instante. Fülmun acorda sem pressa: casas de madeira e pedra, telhado |
| `src/data/capitulos/cap01.json` | 404 | tar e bater no peito, parecer o maior predador de Fülmun", |
| `src/data/capitulos/cap02.json` | 68 | "texto": "Ladrões? Invasores em Fülmun? Isso nunca aconteceu…", |
| `src/data/capitulos/cap02.json` | 141 | eu lado, com Bran e Liessa. Hoje é {par:guarda de Fülmun\|guarda do templo}; você escolheu os livros." |
| `src/data/capitulos/cap02.json` | 788 | o": "“Às vezes acho que sim… mas olhando a paz de Fülmun, como imaginar algo tão sangrento?”", |
| `src/data/dev/pontos.json` | 17 | ": "fullmun-inicio", "grupo": "prologo", "nome": "Fülmun · O início (o quarto)", "nivel": 1, |
| `src/data/dev/pontos.json` | 21 | d": "fullmun-grito", "grupo": "prologo", "nome": "Fülmun · O grito (Mirtilo e Aylin)", "nivel": 1, |
| `src/data/dev/pontos.json` | 25 | d": "fullmun-praca", "grupo": "prologo", "nome": "Fülmun · A praça (mapa)", "nivel": 1, |
| `src/data/dev/pontos.json` | 29 | id": "missao-hulda", "grupo": "prologo", "nome": "Fülmun · Missão da Vó Hulda (aceita)", "nivel": 1, |
| `src/data/dev/pontos.json` | 33 | id": "missao-osric", "grupo": "prologo", "nome": "Fülmun · Missão do Osric (aceita)", "nivel": 1, |
| `src/data/dev/pontos.json` | 37 | d": "missao-kobanu", "grupo": "prologo", "nome": "Fülmun · Missão do Kobanu (as ratazanas)", "nivel": 1, |
| `src/data/dev/pontos.json` | 41 | d": "missao-tobias", "grupo": "prologo", "nome": "Fülmun · Missão do Tobias (aceita)", "nivel": 1, |
| `src/data/dev/pontos.json` | 45 | ": "fullmun-subida", "grupo": "prologo", "nome": "Fülmun · A subida para o templo", "nivel": 1, |
| `src/data/mapas/fullmun.json` | 3 | "nome": "Fülmun", |

## Comentários, testes e documentação (90 trocas)

Não aparecem no jogo; trocados para manter uma grafia só.

| Arquivo | Linhas |
| --- | --- |
| `src/core/assets.ts` | 64 |
| `src/core/audio.ts` | 241 |
| `src/core/estado.ts` | 79, 172, 240 |
| `src/core/lugar.ts` | 4, 31 |
| `src/core/progresso.ts` | 212 |
| `src/core/saves.ts` | 32 |
| `src/narrativa/capitulo.ts` | 222, 235 |
| `src/screens/capitulo.ts` | 65 |
| `src/screens/fimCapitulo.ts` | 18 |
| `src/screens/introFullmun.ts` | 15, 16 |
| `src/screens/loading.ts` | 62 |
| `src/screens/mapa.ts` | 39, 102, 741, 744, 759, 844 |
| `src/screens/pausa.ts` | 56, 103 |
| `src/screens/saves.ts` | 37 |
| `src/screens/tutorial.ts` | 9, 37, 50, 51 |
| `src/segredos/bonus.ts` | 52 |
| `src/segredos/detectores/circulos.ts` | 9 |
| `src/styles/fase4.css` | 1, 193 |
| `src/styles/fase4d.css` | 2, 90 |
| `tests/capitulo01.spec.ts` | 160, 186, 390, 405 |
| `tests/ETIQUETAS.md` | 28 |
| `tests/fase4.spec.ts` | 4, 7, 114, 450 |
| `tests/fase4b.spec.ts` | 3, 39, 54, 228, 234, 284, 293, 475 |
| `tests/fase4c.spec.ts` | 57 |
| `tests/fase4d.spec.ts` | 4, 310, 347, 348, 369, 584, 588, 594, 628 |
| `tests/fase4e.spec.ts` | 207, 226 |
| `tests/fase4f.spec.ts` | 4, 7, 162, 165, 167 |
| `tests/fase5.spec.ts` | 4, 45, 48, 88, 106, 126 |
| `tests/fase5b.spec.ts` | 49 |
| `tests/fase5c.spec.ts` | 4, 63, 66, 89, 148 |
| `tests/fase6d.spec.ts` | 162, 447 |
| `tests/mobile-criacao.spec.ts` | 230, 235, 238 |
| `README.md` | 70, 75, 80 |
