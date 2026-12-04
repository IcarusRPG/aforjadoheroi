# O par do herói (Fase 6G)

Gerado por `node scripts/converter-par.mjs`. Com herói, a **Nyme**; com heroína, o **Lino**. Cada frase que cita o par aparece nas
4 combinações: as duas do jogo (herói + Nyme, heroína + Lino) e as duas que o jogo não monta (só para conferir as flexões
separadas: `{a|b}` é do herói, `{par:x|y}` é do par). **REVISAR** = frase em que o herói e o par aparecem juntos, ou que teve
uma decisão à mão (a nota diz qual).

63 frases. 15 marcadas para revisar:

- src/data/capitulos/ato1.json · cenas[36].falas[0].texto: dito pelo par (lembrança no túnel): a flexão continua a do HERÓI
- src/data/capitulos/cap01.json · cenas[13].falas[4].texto: herói e par na mesma frase
- src/data/capitulos/cap02.json · cenas[4].falas[0].texto: dito pelo par: a flexão continua a do HERÓI
- src/data/capitulos/cap02.json · cenas[6].falas[6].texto: dito pelo par ao herói: a flexão é a do HERÓI (antes era sempre "bobo")
- src/data/capitulos/cap02.json · cenas[7].falas[3].texto: herói e par: masculino plural, certo para um par misto
- src/data/capitulos/cap02.json · cenas[7].falas[20].texto: herói e par na mesma frase
- src/data/capitulos/cap02.json · cenas[7].falas[21].texto: herói e par na mesma frase
- src/data/capitulos/cap02.json · cenas[7].falas[22].texto: herói e par na mesma frase
- src/data/capitulos/cap02.json · cenas[19].falas[0].texto: herói e par riem juntos: com o par do gênero oposto, "dois" está sempre certo (antes, com heroína e Nyme, pedia "duas")
- src/data/capitulos/cap02.json · cenas[20].falas[1].texto: quem fala é o par: a flexão é a DO PAR (Nyme: querida; Lino: querido). O pedido falava em flexão do herói; nas combinações do jogo dá o mesmo texto
- src/data/capitulos/cap02.json · cenas[25].falas[1].texto: herói e par: com o par do gênero oposto é sempre "dois" (heroína + Nyme, que o jogo não monta, pediria "duas")
- src/data/capitulos/cap02.json · cenas[25].falas[2].texto: herói e par: masculino plural, certo para um par misto
- src/data/capitulos/cap02.json · cenas[30].falas[11].texto: lembrança da fala do par: flexão DO PAR
- src/data/compendio.json · personagens[1].paragrafos[2].texto: quem se sente assim é o par: flexão DO PAR
- src/data/textos.json · introFullmun.frases[8]: "vocês dois": com o par do gênero oposto, sempre certo

## src/data/capitulos/ato1.json

- `resumo[1].texto`
  - herói + Nyme: Você quis voltar e lutar pela Nyme. Artho não deixou.
  - heroína + Lino: Você quis voltar e lutar pelo Lino. Artho não deixou.
- `cenas[1].escolhas[1].texto`
  - herói + Nyme: “Eu vou lutar! A Nyme…”
  - heroína + Lino: “Eu vou lutar! O Lino…”
- `cenas[3].falas[0].texto`
  - herói + Nyme: Eu vou lutar! A Nyme…
  - heroína + Lino: Eu vou lutar! O Lino…
- `cenas[3].falas[2].texto`
  - herói + Nyme: A Nyme escolheu proteger você. Não torne a escolha dela em vão.
  - heroína + Lino: O Lino escolheu proteger você. Não torne a escolha dele em vão.
- `cenas[36].falas[0].texto` **REVISAR** — dito pelo par (lembrança no túnel): a flexão continua a do HERÓI
  - herói + Nyme: Você sempre chega atrasado, Thaelion… mas sempre chega.
  - heroína + Lino: Você sempre chega atrasada, Liraen… mas sempre chega.

## src/data/capitulos/cap01.json

- `resumoFim[11].texto`
  - herói + Nyme: Você derrubou a Nyme com uma rasteira.
  - heroína + Lino: Você derrubou o Lino com uma rasteira.
- `resumoFim[12].texto`
  - herói + Nyme: Você venceu a Nyme no treino.
  - heroína + Lino: Você venceu o Lino no treino.
- `resumoFim[13].texto`
  - herói + Nyme: A Nyme venceu o treino.
  - heroína + Lino: O Lino venceu o treino.
- `resumoFim[18].texto`
  - herói + Nyme: A Nyme deu a vida pela vila.
  - heroína + Lino: O Lino deu a vida pela vila.
- `cenas[13].falas[4].texto` **REVISAR** — herói e par na mesma frase
  - herói + Nyme: Você tá todo sujo de lama… e sangrando! A Nyme vai brigar com você.
  - heroína + Lino: Você tá toda suja de lama… e sangrando! O Lino vai brigar com você.
- `cenas[13].falas[6].texto`
  - herói + Nyme: Mas mesmo assim, não vou deixar a Nyme ficar muito perto de você!
  - heroína + Lino: Mas mesmo assim, não vou deixar o Lino ficar muito perto de você!
- `cenas[62].falas[0].texto`
  - herói + Nyme: Obrigada de novo, Thaelion. E não esquece: a Nyme fica longe de você!
  - heroína + Lino: Obrigada de novo, Liraen. E não esquece: o Lino fica longe de você!

## src/data/capitulos/cap02.json

- `resumo[0].texto`
  - herói + Nyme: Você derrubou a Nyme com uma rasteira.
  - heroína + Lino: Você derrubou o Lino com uma rasteira.
- `resumo[1].texto`
  - herói + Nyme: Você venceu a Nyme no treino.
  - heroína + Lino: Você venceu o Lino no treino.
- `resumo[2].texto`
  - herói + Nyme: A Nyme venceu o treino.
  - heroína + Lino: O Lino venceu o treino.
- `resumo[8].texto`
  - herói + Nyme: A Nyme deu a vida pela vila.
  - heroína + Lino: O Lino deu a vida pela vila.
- `cenas[4].falas[0].texto` **REVISAR** — dito pelo par: a flexão continua a do HERÓI
  - herói + Nyme: Você está atrasado mais uma vez, Thaelion. Atrasado e desligado. Se eu não te conhecesse, diria que você está perdido.
  - heroína + Lino: Você está atrasada mais uma vez, Liraen. Atrasada e desligada. Se eu não te conhecesse, diria que você está perdida.
- `cenas[4].falas[1].texto`
  - herói + Nyme: Nyme. Sua amiga de longa data, um pouco mais alta que você, os cabelos entre o loiro e o castanho balançando ao vento. Ela aprendeu a lutar ao seu lado, com Bran e Liessa. Hoje é guarda de Füllmun; você escolheu os livros.
  - heroína + Lino: Lino. Seu amigo de longa data, um pouco mais alto que você, os cabelos entre o loiro e o castanho balançando ao vento. Ele aprendeu a lutar ao seu lado, com Bran e Liessa. Hoje é guarda do templo; você escolheu os livros.
- `cenas[4].falas[3].texto`
  - herói + Nyme: Nyme embainha a espada com um sorriso.
  - heroína + Lino: Lino embainha a espada com um sorriso.
- `cenas[6].falas[0].texto`
  - herói + Nyme: Num gesto rápido, você prende a Nyme no chão.
  - heroína + Lino: Num gesto rápido, você prende o Lino no chão.
- `cenas[6].falas[2].texto`
  - herói + Nyme: Por um instante, você fica olhando para ela. Os olhos claros arregalados de surpresa, cada traço como se tivesse sido desenhado com cuidado. O tempo parece parar.
  - heroína + Lino: Por um instante, você fica olhando para ele. Os olhos claros arregalados de surpresa, cada traço como se tivesse sido desenhado com cuidado. O tempo parece parar.
- `cenas[6].falas[3].texto`
  - herói + Nyme: Então a voz da Aylin ecoa na sua cabeça: “Mas mesmo assim, não vou deixar a Nyme ficar muito perto de você!”
  - heroína + Lino: Então a voz da Aylin ecoa na sua cabeça: “Mas mesmo assim, não vou deixar o Lino ficar muito perto de você!”
- `cenas[6].falas[4].texto`
  - herói + Nyme: Seu rosto esquenta. É o que basta: a Nyme gira o corpo e inverte as posições.
  - heroína + Lino: Seu rosto esquenta. É o que basta: o Lino gira o corpo e inverte as posições.
- `cenas[6].falas[5].texto`
  - herói + Nyme: A Nyme passa a perna por trás da sua e você vai ao chão, com ela por cima, sorrindo.
  - heroína + Lino: O Lino passa a perna por trás da sua e você vai ao chão, com ele por cima, sorrindo.
- `cenas[6].falas[6].texto` **REVISAR** — dito pelo par ao herói: a flexão é a do HERÓI (antes era sempre "bobo")
  - herói + Nyme: E agora, quem está com cara de bobo?
  - heroína + Lino: E agora, quem está com cara de boba?
- `cenas[7].falas[3].texto` **REVISAR** — herói e par: masculino plural, certo para um par misto
  - herói + Nyme: Vocês se levantam depressa, tentando parecer sérios.
  - heroína + Lino: Vocês se levantam depressa, tentando parecer sérios.
- `cenas[7].falas[12].texto`
  - herói + Nyme: Nyme arregala os olhos: “A Aylin? O que aconteceu com a Aylin?” A explicação fica para a biblioteca.
  - heroína + Lino: Lino arregala os olhos: “A Aylin? O que aconteceu com a Aylin?” A explicação fica para a biblioteca.
- `cenas[7].falas[20].texto` **REVISAR** — herói e par na mesma frase
  - herói + Nyme: Hoje você vai limpar a biblioteca. Mas não estará sozinho. Nyme vai com você.
  - heroína + Lino: Hoje você vai limpar a biblioteca. Mas não estará sozinha. Lino vai com você.
- `cenas[7].falas[21].texto` **REVISAR** — herói e par na mesma frase
  - herói + Nyme: Hoje você vai esfregar o piso do salão principal. Depois, a biblioteca. Mas não estará sozinho. Nyme vai com você.
  - heroína + Lino: Hoje você vai esfregar o piso do salão principal. Depois, a biblioteca. Mas não estará sozinha. Lino vai com você.
- `cenas[7].falas[22].texto` **REVISAR** — herói e par na mesma frase
  - herói + Nyme: Hoje você vai esfregar o salão principal, polir o altar de Sólem e, depois, limpar a biblioteca. Mas não estará sozinho. Nyme vai com você.
  - heroína + Lino: Hoje você vai esfregar o salão principal, polir o altar de Sólem e, depois, limpar a biblioteca. Mas não estará sozinha. Lino vai com você.
- `cenas[18].escolhas[0].texto`
  - herói + Nyme: Imitar a Aylin, mãos na cintura: “Mesmo sendo salva por você, não vou deixar a Nyme ficar muito perto de você!”
  - heroína + Lino: Imitar a Aylin, mãos na cintura: “Mesmo sendo salva por você, não vou deixar o Lino ficar muito perto de você!”
- `cenas[19].falas[0].texto` **REVISAR** — herói e par riem juntos: com o par do gênero oposto, "dois" está sempre certo (antes, com heroína e Nyme, pedia "duas")
  - herói + Nyme: Vocês dois riem alto, e o eco corre pelas estantes.
  - heroína + Lino: Vocês dois riem alto, e o eco corre pelas estantes.
- `cenas[20].falas[1].texto` **REVISAR** — quem fala é o par: a flexão é a DO PAR (Nyme: querida; Lino: querido). O pedido falava em flexão do herói; nas combinações do jogo dá o mesmo texto
  - herói + Nyme: Sabe, Thaelion… eu gosto da sua presença perto de mim. Eu me sinto… querida e segura.
  - heroína + Lino: Sabe, Liraen… eu gosto da sua presença perto de mim. Eu me sinto… querido e seguro.
- `cenas[22].falas[0].texto`
  - herói + Nyme: A Nyme puxa um livro grosso da prateleira, ainda envergonhada.
  - heroína + Lino: O Lino puxa um livro grosso da prateleira, ainda envergonhado.
- `cenas[23].falas[0].texto`
  - herói + Nyme: A Nyme te olha de um jeito estranho.
  - heroína + Lino: O Lino te olha de um jeito estranho.
- `cenas[25].falas[1].texto` **REVISAR** — herói e par: com o par do gênero oposto é sempre "dois" (heroína + Nyme, que o jogo não monta, pediria "duas")
  - herói + Nyme: Vocês dois trabalham bem juntos.
  - heroína + Lino: Vocês dois trabalham bem juntos.
- `cenas[25].falas[2].texto` **REVISAR** — herói e par: masculino plural, certo para um par misto
  - herói + Nyme: Os dois ficam vermelhos e fingem espanar o mesmo livro.
  - heroína + Lino: Os dois ficam vermelhos e fingem espanar o mesmo livro.
- `cenas[25].falas[3].texto`
  - herói + Nyme: E nem reclamou. Tô impressionada.
  - heroína + Lino: E nem reclamou. Tô impressionado.
- `cenas[27].falas[0].texto`
  - herói + Nyme: A Nyme sorri, orgulhosa da sua coragem. Mas algo no ar fica mais denso. Ela decide deixar vocês dois a sós.
  - heroína + Lino: O Lino sorri, orgulhoso da sua coragem. Mas algo no ar fica mais denso. Ele decide deixar vocês dois a sós.
- `cenas[27].falas[1].texto`
  - herói + Nyme: Ela te abraça e te dá um beijo no rosto.
  - heroína + Lino: Ele te abraça e te dá um beijo no rosto.
- `cenas[27].falas[3].texto`
  - herói + Nyme: Ela sai pela porta.
  - heroína + Lino: Ele sai pela porta.
- `cenas[28].falas[0].texto`
  - herói + Nyme: Artho observa a Nyme sair, em silêncio, como se esperasse exatamente por isso. Quando volta a olhar para você, o olhar é sério, quase pesaroso.
  - heroína + Lino: Artho observa o Lino sair, em silêncio, como se esperasse exatamente por isso. Quando volta a olhar para você, o olhar é sério, quase pesaroso.
- `cenas[30].falas[1].texto`
  - herói + Nyme: No fim do salão, a Nyme já está na porta do templo, a espada firme na mão.
  - heroína + Lino: No fim do salão, o Lino já está na porta do templo, a espada firme na mão.
- `cenas[30].falas[2].texto`
  - herói + Nyme: Ela se vira para trás e olha para vocês, como quem diz: eu cuido disso.
  - heroína + Lino: Ele se vira para trás e olha para vocês, como quem diz: eu cuido disso.
- `cenas[30].falas[7].texto`
  - herói + Nyme: A espada da Nyme escorrega dos dedos dela…
  - heroína + Lino: A espada do Lino escorrega dos dedos dele…
- `cenas[30].falas[9].texto`
  - herói + Nyme: Ela se vira uma última vez para vocês, os lábios entreabertos, como se quisesse dizer alguma coisa. As palavras nunca saem.
  - heroína + Lino: Ele se vira uma última vez para vocês, os lábios entreabertos, como se quisesse dizer alguma coisa. As palavras nunca saem.
- `cenas[30].falas[10].texto`
  - herói + Nyme: E então ela tomba.
  - heroína + Lino: E então ele tomba.
- `cenas[30].falas[11].texto` **REVISAR** — lembrança da fala do par: flexão DO PAR
  - herói + Nyme: Eu me sinto querida e segura.
  - heroína + Lino: Eu me sinto querido e seguro.

## src/data/compendio.json

- `personagens[1].nome`
  - herói + Nyme: Nyme
  - heroína + Lino: Lino
- `personagens[1].raca`
  - herói + Nyme: Meia-elfa
  - heroína + Lino: Meio-elfo
- `personagens[1].papel`
  - herói + Nyme: Guarda de Füllmun, amiga de infância
  - heroína + Lino: Guarda do templo, amigo de infância
- `personagens[1].paragrafos[0].texto`
  - herói + Nyme: Guarda de Füllmun e sua amiga de infância. Aprendeu a lutar ao seu lado, com Bran e Liessa.
  - heroína + Lino: Guarda do templo de Sólem e seu amigo de infância. Aprendeu a lutar ao seu lado, com Bran e Liessa. Ninguém na vila maneja uma espada curta como ele.
- `personagens[1].paragrafos[1].texto`
  - herói + Nyme: Irmã mais velha da Aylin. Nunca admite uma derrota, nem caída de costas no chão.
  - heroína + Lino: Irmão mais velho da Aylin. Nunca admite uma derrota, nem caído de costas no chão.
- `personagens[1].paragrafos[2].texto` **REVISAR** — quem se sente assim é o par: flexão DO PAR
  - herói + Nyme: Disse que se sente querida e segura perto de você. Disse isso uma vez só.
  - heroína + Lino: Disse que se sente querido e seguro perto de você. Disse isso uma vez só.
- `personagens[2].papel`
  - herói + Nyme: Irmãzinha da Nyme
  - heroína + Lino: Irmãzinha do Lino
- `personagens[2].paragrafos[0].texto`
  - herói + Nyme: A meia-elfa mais teimosa de Füllmun. Irmãzinha da Nyme.
  - heroína + Lino: A meia-elfa mais teimosa de Füllmun. Irmãzinha do Lino.
- `personagens[2].paragrafos[1].texto`
  - herói + Nyme: Jura que não vai deixar a Nyme chegar perto de você. Ninguém sabe bem por quê.
  - heroína + Lino: Jura que não vai deixar o Lino chegar perto de você. Ninguém sabe bem por quê.

## src/data/npcs.json

- `par.nome`
  - herói + Nyme: Nyme
  - heroína + Lino: Lino

## src/data/textos.json

- `introFullmun.frases[8]` **REVISAR** — "vocês dois": com o par do gênero oposto, sempre certo
  - herói + Nyme: E há **Nyme**. Meia-elfa, guarda da vila, sua melhor amiga desde que vocês dois aprenderam a segurar uma espada.
  - heroína + Lino: E há **Lino**. Meio-elfo, guarda do templo, seu melhor amigo desde que vocês dois aprenderam a segurar uma espada.

## src/data/tutorial.json

- `[18].gatilho`
  - herói + Nyme: Primeiro turno no treino com a Nyme
  - heroína + Lino: Primeiro turno no treino com o Lino
- `[18].texto`
  - herói + Nyme: Rasteira é uma manobra: sua Luta contra a Fortitude dela. Se ela cair, o treino acaba.
  - heroína + Lino: Rasteira é uma manobra: sua Luta contra a Fortitude dele. Se ele cair, o treino acaba.
- `[19].gatilho`
  - herói + Nyme: A Nyme se defende no treino
  - heroína + Lino: O Lino se defende no treino
- `[19].texto`
  - herói + Nyme: Ela está se defendendo. A Rasteira não olha a Defesa…
  - heroína + Lino: Ele está se defendendo. A Rasteira não olha a Defesa…

