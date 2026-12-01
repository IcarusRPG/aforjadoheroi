# Revisão de concordância de gênero

Gerado por `node scripts/revisar-genero.mjs`, que percorre `src/data/**/*.json` e as strings dos
`.ts`. Teste automático dos pares proibidos: `scripts/genero.test.mjs`, com a lista em
`scripts/genero-proibidos.json`.

**A regra.** `{a|b}` troca o trecho inteiro que muda com o gênero, não só a última palavra:
`{Bom menino|Boa menina}.`, `{o filho|a filha} de Liessa`, `{cansado e sozinho|cansada e sozinha}`.

## Resumo

| | Total |
|---|---|
| Textos lidos | 1504 |
| Flexões (lista 1) | 55 |
| Flexões com par proibido (ERRO) | 0 |
| Textos sem flexão com suspeita (lista 2) | 34 |
| — conferidos e OK | 33 |
| — **REVISAR** | 1 |
| **Correções feitas nesta revisão** | 9 |

## Correções feitas

- **scripts/gerar-ato1.py → src/data/capitulos/ato1.json (c1-02-silencio)**: “Bom {menino|menina}.” → “{Bom menino|Boa menina}.” (o adjetivo ficava no masculino)
- **src/data/caderno.json**: “Pronto pra quê, Artho?” → “{Pronto|Pronta} pra quê, Artho?” (é o próprio herói pensando)
- **src/data/capitulos/cap01.json**: ““Meus pés bastam, obrigado.”” → ““Meus pés bastam, {obrigado|obrigada}.”” (escolha falada pelo herói)
- **src/data/capitulos/cap02.json**: “Ficar parado e levantar as mãos” → “Ficar {parado|parada} e levantar as mãos” (escolha do herói)
- **src/data/capitulos/cap02.json**: “Vocês dois trabalham bem juntos.” → “{Vocês dois trabalham bem juntos|Vocês duas trabalham bem juntas}.” (o Artho fala do herói e da Nyme: com heroína, são duas)
- **src/data/textos.json (sonho)**: “O escolhido…” → “{O escolhido|A escolhida}…” (a voz do sonho fala do herói; o texto era fixo)
- **src/data/textos.json (prólogo)**: “"O escolhido…"” → “"{O escolhido|A escolhida}…"” (a mesma voz, no prólogo)
- **src/data/classes.json**: “Arcanista (Mago) (feminino)” → “Arcanista (Maga)” (nome da classe da heroína na revelação e nos cards)
- **src/data/conta.json**: “Você está jogando como convidado” → “Você está jogando no modo convidado” (fala do jogador, não do herói: forma neutra)

## REVISAR (sem flexão, possível masculino fixo; não alterados)

- **src/data/poderes-concedidos.json:137** — **REVISAR** · _Filho_
  - Filho das Águas

## Lista 1: cada flexão, nas duas versões

- **src/data/caderno.json:100**
  - herói: Salvei a Aylin de um porco azul. Atrasado de novo, mas valeu a pena.
  - heroína: Salvei a Aylin de um porco azul. Atrasada de novo, mas valeu a pena.
- **src/data/caderno.json:104**
  - herói: "Quando você estiver pronto." Pronto pra quê, Artho?
  - heroína: "Quando você estiver pronta." Pronta pra quê, Artho?
- **src/data/caderno.json:109**
  - herói: Sólem. Eu fui ouvido.
  - heroína: Sólem. Eu fui ouvida.
- **src/data/capitulos/ato1.json:200** (artho)
  - herói: Bom menino.
  - heroína: Boa menina.
- **src/data/capitulos/ato1.json:214** (artho)
  - herói: “Quando você estiver pronto”… Lembra? Você está, Thaelion. Mais do que imagina.
  - heroína: “Quando você estiver pronta”… Lembra? Você está, Liraen. Mais do que imagina.
- **src/data/capitulos/ato1.json:310**
  - herói: Você é pequeno. Liessa está ajoelhada na porta, de armadura, pronta para partir para Vön Bicken.
  - heroína: Você é pequena. Liessa está ajoelhada na porta, de armadura, pronta para partir para Vön Bicken.
- **src/data/capitulos/ato1.json:372**
  - herói: Você está no chão. A dor sobe pela perna. E, por um instante, você se vê, de pé, à sua frente, envolto em luz.
  - heroína: Você está no chão. A dor sobe pela perna. E, por um instante, você se vê, de pé, à sua frente, envolta em luz.
- **src/data/capitulos/ato1.json:585**
  - herói: Por um instante, você se vê à sua frente, de pé, envolto em luz.
  - heroína: Por um instante, você se vê à sua frente, de pé, envolta em luz.
- **src/data/capitulos/ato1.json:702** (pensamento)
  - herói: Você sempre chega atrasado, Thaelion… mas sempre chega.
  - heroína: Você sempre chega atrasada, Liraen… mas sempre chega.
- **src/data/capitulos/ato1.json:937** (divindade)
  - herói: Eu sou Sólem. E você, Thaelion, foi ouvido.
  - heroína: Eu sou Sólem. E você, Liraen, foi ouvida.
- **src/data/capitulos/cap01.json:29**
  - herói: Você enfrentou o Mirtilo e acabou na lama, salvo pela corda de Gerulf.
  - heroína: Você enfrentou o Mirtilo e acabou na lama, salva pela corda de Gerulf.
- **src/data/capitulos/cap01.json:106**
  - herói: Você enfrentou o Mirtilo e acabou na lama, salvo pela corda de Gerulf.
  - heroína: Você enfrentou o Mirtilo e acabou na lama, salva pela corda de Gerulf.
- **src/data/capitulos/cap01.json:341**
  - herói: A voz grave de Artho ecoa na sua cabeça: “Por que você está atrasado?” Você quase se vê de joelhos, esfregando o piso do templo como castigo.
  - heroína: A voz grave de Artho ecoa na sua cabeça: “Por que você está atrasada?” Você quase se vê de joelhos, esfregando o piso do templo como castigo.
- **src/data/capitulos/cap01.json:353**
  - herói: Distraído, você tropeça, quase cai… e recupera o ritmo.
  - heroína: Distraída, você tropeça, quase cai… e recupera o ritmo.
- **src/data/capitulos/cap01.json:555**
  - herói: Você se levanta devagar, coberto de lama, e vai até a Aylin.
  - heroína: Você se levanta devagar, coberta de lama, e vai até a Aylin.
- **src/data/capitulos/cap01.json:571** (aylin)
  - herói: Você tá todo sujo de lama… e sangrando! A Nyme vai brigar com você.
  - heroína: Você tá toda suja de lama… e sangrando! A Nyme vai brigar com você.
- **src/data/capitulos/cap01.json:784**
  - herói: O suor escorre pelo rosto, mas a pressa passou. Sim, você está atrasado. Muito atrasado. Mas hoje você tem um bom motivo.
  - heroína: O suor escorre pelo rosto, mas a pressa passou. Sim, você está atrasada. Muito atrasada. Mas hoje você tem um bom motivo.
- **src/data/capitulos/cap01.json:844** (vo-hulda)
  - herói: Ai, menino… o vento de madrugada levou três peças do meu varal. Um lençol, um lenço… e a camisa do meu velho. Você acha pra mim?
  - heroína: Ai, menina… o vento de madrugada levou três peças do meu varal. Um lençol, um lenço… e a camisa do meu velho. Você acha pra mim?
- **src/data/capitulos/cap01.json:873** (vo-hulda)
  - herói: Um lençol, um lenço e a camisa, menino. O vento não leva longe, não.
  - heroína: Um lençol, um lenço e a camisa, menina. O vento não leva longe, não.
- **src/data/capitulos/cap01.json:913** (vo-hulda)
  - herói: Você é um bom menino. Ele ia gostar de você.
  - heroína: Você é uma boa menina. Ele ia gostar de você.
- **src/data/capitulos/cap01.json:1067** (osric)
  - herói: Thaelion! Atrasado de novo, não é? Se quiser, eu peso esse atraso pra você: duas horas, certinhas!
  - heroína: Liraen! Atrasada de novo, não é? Se quiser, eu peso esse atraso pra você: duas horas, certinhas!
- **src/data/capitulos/cap01.json:1271** (kobanu)
  - herói: Correndo como sempre, garoto! Cuidado pra não tropeçar nas minhas abóboras!
  - heroína: Correndo como sempre, garota! Cuidado pra não tropeçar nas minhas abóboras!
- **src/data/capitulos/cap01.json:1436** (kobanu)
  - herói: Você tentou, garoto. Isso conta.
  - heroína: Você tentou, garota. Isso conta.
- **src/data/capitulos/cap01.json:1751** (dagna)
  - herói: Pés não cortam, menino. Um dia você vai precisar de mais que uma bicuda.
  - heroína: Pés não cortam, menina. Um dia você vai precisar de mais que uma bicuda.
- **src/data/capitulos/cap01.json:1781**
  - herói: “Meus pés bastam, obrigado.”
  - heroína: “Meus pés bastam, obrigada.”
- **src/data/capitulos/cap02.json:76**
  - herói: Ficar parado e levantar as mãos
  - heroína: Ficar parada e levantar as mãos
- **src/data/capitulos/cap02.json:137** (nyme)
  - herói: Você está atrasado mais uma vez, Thaelion. Atrasado e desligado. Se eu não te conhecesse, diria que você está perdido.
  - heroína: Você está atrasada mais uma vez, Liraen. Atrasada e desligada. Se eu não te conhecesse, diria que você está perdida.
- **src/data/capitulos/cap02.json:165**
  - herói: “Eu sempre atrasado e você sempre confiante. Vamos lá.”
  - heroína: “Eu sempre atrasada e você sempre confiante. Vamos lá.”
- **src/data/capitulos/cap02.json:269** (artho)
  - herói: Além de atrasado, fazendo bagunça na frente do Templo de Sólem?
  - heroína: Além de atrasada, fazendo bagunça na frente do Templo de Sólem?
- **src/data/capitulos/cap02.json:422** (artho)
  - herói: Hoje você vai limpar a biblioteca. Mas não estará sozinho. Nyme vai com você.
  - heroína: Hoje você vai limpar a biblioteca. Mas não estará sozinha. Nyme vai com você.
- **src/data/capitulos/cap02.json:432** (artho)
  - herói: Hoje você vai esfregar o piso do salão principal. Depois, a biblioteca. Mas não estará sozinho. Nyme vai com você.
  - heroína: Hoje você vai esfregar o piso do salão principal. Depois, a biblioteca. Mas não estará sozinha. Nyme vai com você.
- **src/data/capitulos/cap02.json:442** (artho)
  - herói: Hoje você vai esfregar o salão principal, polir o altar de Sólem e, depois, limpar a biblioteca. Mas não estará sozinho. Nyme vai com você.
  - heroína: Hoje você vai esfregar o salão principal, polir o altar de Sólem e, depois, limpar a biblioteca. Mas não estará sozinha. Nyme vai com você.
- **src/data/capitulos/cap02.json:648** (nyme)
  - herói: Viu? Eu disse que você ainda não estava pronto pra mim.
  - heroína: Viu? Eu disse que você ainda não estava pronta pra mim.
- **src/data/capitulos/cap02.json:744**
  - herói: Ficar vermelho e mudar de assunto
  - heroína: Ficar vermelha e mudar de assunto
- **src/data/capitulos/cap02.json:841** (artho)
  - herói: Vocês dois trabalham bem juntos.
  - heroína: Vocês duas trabalham bem juntas.
- **src/data/capitulos/cap02.json:873**
  - herói: Você olha para o chão, pensativo. Os dedos do sonho apontados para você. O porco azul. A coragem de hoje cedo.
  - heroína: Você olha para o chão, pensativa. Os dedos do sonho apontados para você. O porco azul. A coragem de hoje cedo.
- **src/data/capitulos/cap02.json:966** (heroi)
  - herói: Então…? Eu estou pronto.
  - heroína: Então…? Eu estou pronta.
- **src/data/capitulos/cap02.json:973** (artho)
  - herói: Quando você estiver pronto, Thaelion.
  - heroína: Quando você estiver pronta, Liraen.
- **src/data/capitulos/cap02.json:985**
  - herói: “Eu ESTOU pronto!”
  - heroína: “Eu ESTOU pronta!”
- **src/data/textos.json:100**
  - herói: Forje o seu herói
  - heroína: Forje a sua heroína
- **src/data/textos.json:134**
  - herói: Nome do herói
  - heroína: Nome da heroína
- **src/data/textos.json:152**
  - herói: Seu herói está pronto
  - heroína: Sua heroína está pronta
- **src/data/textos.json:153**
  - herói: Confirmar herói
  - heroína: Confirmar heroína
- **src/data/textos.json:198**
  - herói: Mãos divinas apontando. Uma voz que começa a dizer… "O escolhido…"
  - heroína: Mãos divinas apontando. Uma voz que começa a dizer… "A escolhida…"
- **src/data/textos.json:220**
  - herói: Você aprendeu, mesmo ferido.
  - heroína: Você aprendeu, mesmo ferida.
- **src/data/textos.json:261**
  - herói: O escolhido…
  - heroína: A escolhida…
- **src/data/textos.json:298**
  - herói: Você está atrasado. De novo.
  - heroína: Você está atrasada. De novo.
- **src/data/textos.json:422**
  - herói: Atrasado
  - heroína: Atrasada
- **src/data/textos.json:423**
  - herói: Muito atrasado
  - heroína: Muito atrasada
- **src/data/textos.json:424**
  - herói: Atrasadíssimo
  - heroína: Atrasadíssima
- **src/data/textos.json:467**
  - herói: Você não nasceu em **Füllmun**. Ainda bebê, foi acolhido por Bran e Liessa, guardas da vila, que lhe deram um lar e um nome: **Thaelion**.
  - heroína: Você não nasceu em **Füllmun**. Ainda bebê, foi acolhida por Bran e Liessa, guardas da vila, que lhe deram um lar e um nome: **Liraen**.
- **src/data/textos.json:469**
  - herói: Em **Füllmun**, você é conhecido por duas coisas: chegar sempre atrasado… e fazer perguntas demais.
  - heroína: Em **Füllmun**, você é conhecida por duas coisas: chegar sempre atrasada… e fazer perguntas demais.
- **src/data/textos.json:477**
  - herói: Mesmo atrasado, você nunca deixa de saudar o sol de **Sólem**.
  - heroína: Mesmo atrasada, você nunca deixa de saudar o sol de **Sólem**.
- **src/data/textos.json:551**
  - herói: Cada tarefa concluída **custa tempo**. Você já está atrasado, e Artho vai perceber. Ajudar a vila ou chegar mais cedo: a escolha é sua.
  - heroína: Cada tarefa concluída **custa tempo**. Você já está atrasada, e Artho vai perceber. Ajudar a vila ou chegar mais cedo: a escolha é sua.
- **src/screens/fimCapitulo.ts:70**
  - herói: Você aprendeu o caminho dos símbolos, mesmo ferido.
  - heroína: Você aprendeu o caminho dos símbolos, mesmo ferida.

## Lista 2: textos sem flexão já conferidos (OK)

- **src/data/caderno.json:106** — OK: fala do Artho · _Sozinho_
  - Artho me deu uma tocha e trancou o alçapão. Ele ficou lá em cima. Sozinho.
- **src/data/caderno.json:108** — OK: as tochas · _sozinhas_
  - A tocha apagou. Eu continuei. As tochas acenderam sozinhas, como se alguém soubesse que eu viria.
- **src/data/capitulos/ato1.json:266** — OK: o musgo · _velho_
  - Os degraus terminam num túnel úmido. Cheiro de terra e de musgo velho. A tocha estala na sua mão.
- **src/data/capitulos/ato1.json:436** (pensamento) — OK: os deuses · _Você reconhece todos_
  - Sólem, Justar, Ardor, Expiria, Eternus, Mentis, Irae. Você reconhece todos.
- **src/data/capitulos/ato1.json:714** — OK: o sol · _sozinho_
  - No fim do corredor, uma porta imensa, entalhada com padrões sagrados. No centro, um sol dourado brilha sozinho, como se esperasse por você.
- **src/data/capitulos/cap01.json:33** — OK: "a salvo" é invariável · _está a salvo_
  - A Aylin está a salvo.
- **src/data/capitulos/cap01.json:37** — OK: "algo" · _Você notou algo_
  - Você notou algo estranho no trinco do chiqueiro.
- **src/data/capitulos/cap01.json:117** — OK: "a salvo" é invariável · _está a salvo_
  - A Aylin está a salvo.
- **src/data/capitulos/cap01.json:122** — OK: "algo" · _Você notou algo_
  - Você notou algo estranho no trinco do chiqueiro.
- **src/data/capitulos/cap01.json:460** — OK: a cor · _vivo_
  - O Mirtilo não recua. Os pelos das costas se eriçam, os olhos acendem em vermelho vivo e o vapor escapa do focinho.
- **src/data/capitulos/cap01.json:463** — OK: o Mirtilo · _está furioso_
  - Agora ele está furioso.
- **src/data/capitulos/cap01.json:770** — OK: um NPC (ele) · _fica em silêncio_
  - Ele olha em volta, desconfiado, e fica em silêncio.
- **src/data/capitulos/cap01.json:1027** — OK: "pelo" é preposição · _Você sobe pelo_
  - Você sobe pelo barril e alcança a camisa.
- **src/data/capitulos/cap01.json:1310** — OK: o Kobanu · _fica em silêncio_
  - Kobanu fica em silêncio e baixa o chapéu.
- **src/data/capitulos/cap02.json:225** — OK: "perto" é advérbio · _ficar muito perto_
  - Então a voz da Aylin ecoa na sua cabeça: “Mas mesmo assim, não vou deixar a Nyme ficar muito perto de você!”
- **src/data/capitulos/cap02.json:266** — OK: o Artho · _velho_
  - O velho Artho está ali, a barba grisalha descendo pelo peito, apoiado no cajado.
- **src/data/capitulos/cap02.json:664** — OK: piada: o herói finge ser o Artho · _sou o Artho_
  - “Claro. E eu sou o Artho.” (rindo)
- **src/data/capitulos/cap02.json:695** — OK: "perto" é advérbio · _ficar muito perto_
  - Imitar a Aylin, mãos na cintura: “Mesmo sendo salva por você, não vou deixar a Nyme ficar muito perto de você!”
- **src/data/capitulos/cap02.json:788** — OK: "algo" · _tão sangrento_
  - “Às vezes acho que sim… mas olhando a paz de Füllmun, como imaginar algo tão sangrento?”
- **src/data/capitulos/cap02.json:934** — OK: "algo"; e "vocês dois" são o herói e o Artho (masculino correto) · _fica mais denso_
  - A Nyme sorri, orgulhosa da sua coragem. Mas algo no ar fica mais denso. Ela decide deixar vocês dois a sós.
- **src/data/capitulos/cap02.json:1006** — OK: o herói e o Artho: "nenhum dos dois" vale nos dois gêneros · _Você e Artho_
  - Você e Artho se olham. Nenhum dos dois diz nada. Vocês correm.
- **src/data/conta.json:114** — OK: interjeição · _Pronto_
  - Pronto! Sua jornada agora está salva.
- **src/data/conta.json:125** — OK: o save · _fica guardado_
  - Este aparelho e a nuvem têm saves diferentes. Escolha qual fica em cada slot. O outro fica guardado por 7 dias (MENU → Conta → Desfazer).
- **src/data/conta.json:170** — OK: interjeição · _Pronto_
  - Pronto: o save guardado voltou.
- **src/data/conta.json:171** — OK: corrigido para a forma neutra · _Você está jogando_
  - Você está jogando no modo convidado: seu progresso não é salvo. Crie uma conta para salvar sua jornada e continuar de qualquer aparelho.
- **src/data/poderes-concedidos.json:97** — OK: "empunhando" é gerúndio · _você estiver empunhando_
  - Você pode gastar uma ação de movimento e 1 PM. Seus aliados adjacentes recebem +1 na Defesa, ou +2 se você estiver empunhando um escudo (inclusive o Escudo Acoplado). Este poder é sustentado: para mantê-lo, você deve gastar 1 PM no início de cada um de seus turnos. Se não pagar, ou se ficar inconsciente, o efeito termina.
- **src/data/textos.json:74** — OK: interjeição · _Pronto_
  - Pronto: as dicas vão aparecer de novo.
- **src/data/textos.json:343** — OK: o Mirtilo · _está furioso_
  - Ele está furioso demais.
- **src/data/textos.json:468** — OK: o Artho · _velho_
  - Hoje eles servem longe, na cidade de Vön Bicken. Quem cuida de você é **Artho**, o velho clérigo do Templo de **Sólem**. Avô de consideração, mestre de verdade.
- **src/data/textos.json:547** — OK: a tarefa · _pronta_
  - Tarefa pronta para entregar. Volte e fale com a pessoa.
- **src/data/tutorial.json:80** — OK: o jogo · _sozinho_
  - O jogo salva sozinho, mas você também tem 2 espaços de save manual no menu.
- **src/data/tutorial.json:116** — OK: a Nyme; gerúndio · _está se defendendo_
  - Ela está se defendendo. A Rasteira não olha a Defesa…
- **src/screens/lateral.ts:557** — OK: "impulso" é substantivo · _Você toma impulso_
  - Você toma impulso para pular o buraco.
