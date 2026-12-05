# Balanceamento das batalhas do Ato II (Fase 8)

Simulação: `node scripts/simular-ato2.mjs` (1000 batalhas por classe e por cenário; `--n 5000` para mais).

## Como a simulação funciona

- **Herói:** nível 3 de cada classe. Usa os atributos padrão do MODO DEV (atributo-chave 3, CON 2, mais um atributo 1, sem bônus de raça) e as escolhas sugeridas da Fase 6G (`escolhasPadrao`). Começa com os PV e PM cheios, sem itens (salvo onde a tabela diz).
- **Regras:** as mesmas do motor (`src/regras/nivel3.ts` e `src/screens/batalha.ts`):
  - **Escudo da Sentinela:** bloqueia o primeiro golpe que acertaria.
  - **Emboscada:** o herói age primeiro e a Sentinela fica com −2 na Defesa na 1ª rodada.
  - **Golpe Esmagador:** acontece a cada 2 turnos do Kusarikku e dá +2 de dano. Depois dele, o Kusarikku fica com −4 na Defesa até o próximo turno dele.
  - **Arqueiros:** o herói age primeiro.
  - **Sopro de Fogo:** no turno 3 e depois a cada 3 turnos. Causa 3d6 de dano, e Reflexos CD 14 reduz à metade.
  - **Crítico do Bashmu:** de 18 a 20.
  - **Fúria:** com menos da metade dos PV, o inimigo ganha +2 de dano.
  - **Fingir desequilíbrio:** teste contra CD 13. No sucesso, o próximo ataque do inimigo tem −5, e o do herói ganha +5 com a margem de crítico aumentada em 2. Na falha, o inimigo ganha +2.
  - **Reações:** valem a Fase 6G e o Escudo Arcano.
- **Política simples de cada classe:**
  - **Guerreiro:** Recobrar o Fôlego com 40% dos PV. Golpe Devastador enquanto tiver 4 PM ou mais.
  - **Paladino:** Fôlego da Fé e Toque Restaurador com 40% dos PV. Punição Consagrada guardando 2 PM.
  - **Monge:** Golpe Atordoante enquanto tiver PM.
  - **Arcanista:** Armadura Arcana no 1º turno. Depois, Mísseis Mágicos (com Magia Potente se tiver 3 PM), e o cajado quando os PM acabam.
  - **Ladino:** ataca com as duas adagas. O Ataque Furtivo entra quando o alvo ainda não agiu (Surpreender).
- **Contra o Bashmu:** a simulação testa duas políticas, "só atacar" e "fingir quando ele não está exposto, atacar quando está", e usa a melhor de cada classe.
- **Itens dos resgates** (Unguento 2d4 e 2 Pães de 1d6):
  - **Na luta:** usados com 25% dos PV.
  - **Na cadeia:** usados no menu, entre a Batalha 3 e a 4.

## Ajustes (só PV e bônus de ataque dos inimigos)

| Inimigo | PV (antes → depois) | Ataque (antes → depois) | Resto igual |
| --- | --- | --- | --- |
| Sentinela Ka'Ruun | 18 → **18** | Lança +5 → **+4** | Def 13, 1d8+2, Escudo |
| Kusarikku | 32 → **21** | Machado +6 → **+4** | Def 14, 1d12+3, Golpe Esmagador |
| Lahmu | 14 → **12** | Arco +5 → **+4** | Def 13, 1d8+1 |
| Lahamu | 14 → **12** | Arco +5 → **+4** | Def 13, 1d8+1 |
| Bashmu | 45 → **24** | Falcione +7 → **+3** | Def 15, 2d6+3, crítico 18–20, Sopro 3d6, Fúria +2 |

Com a ficha original (tabela 7.1), as taxas médias eram:

| Batalha | Taxa média |
| --- | --- |
| Sentinela | 93% |
| Kusarikku | 67% |
| Arqueiros | 83% |
| Bashmu | 32% |
| Cadeia 2→3→4 | 7% |

O Bashmu precisou do maior corte. Quase todo o perigo dele vem do Sopro, do crítico 18–20 e da Fúria (+2 de dano), e nenhum desses entra no ajuste permitido.

## Tabela final por classe (1000 batalhas cada)

| Classe | PV/PM/Def/Ataque | Sentinela | Sentinela (emboscada) | Kusarikku | Arqueiros | Bashmu (só ataca) | Bashmu (com finta) | Bashmu (melhor política) | Bashmu (melhor + itens na luta) | Cadeia 2→3→4 | Cadeia com itens |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| guerreiro | 36/9/16/+6 | 99% | 100% | 98% | 100% | 93% | 64% | 90% (ataque) | 90% | 73% | 83% |
| paladino | 32/12/18/+6 | 99% | 99% | 95% | 99% | 81% | 64% | 80% (ataque) | 77% | 53% | 67% |
| ladino | 30/12/15/+6 | 90% | 94% | 69% | 82% | 35% | 7% | 36% (ataque) | 33% | 3% | 5% |
| monge | 32/15/15/+4 | 87% | 89% | 74% | 72% | 44% | 14% | 44% (ataque) | 37% | 2% | 7% |
| arcanista | 26/18/13/+1 | 99% | 100% | 94% | 99% | 88% | 40% | 87% (ataque) | 85% | 9% | 10% |
| **média** | | **95%** | 96% | **86%** | **90%** | 68% | 38% | **67%** | 64% | 28% | 34% |

As metas eram ~95%, ~85%, ~90% e ~70% (Bashmu sem itens). As médias batem nelas, nesta mesma ordem.

## O que a simulação mostra (para decidir)

1. **A diferença entre as classes é grande.**
   - O ladino (2 × 1d4, sem atributo no dano) e o monge (Luta +4 com os atributos padrão) ficam bem abaixo da média.
   - Isso só muda com as regras do herói, que eu não mexi.
2. **"Fingir desequilíbrio" não compensa com estes heróis.** Nenhuma classe vence mais fingindo:
   - A Enganação fica em +1 a +4 contra CD 13, ou seja, 40–60% de acerto.
   - Fingir gasta a ação, e a falha dá +2 ao Bashmu.
   - Para o comando valer a pena: baixar a CD para 10, ou não gastar a ação inteira (por exemplo, ação de movimento).
3. **Os itens dos resgates curam pouco dentro da luta.**
   - O Unguento cura 2d4 e cada Pão 1d6, contra golpes de ~10. Usar um item custa a ação e piora o resultado na luta (64% contra 67%).
   - Eles só ajudam usados **entre** as batalhas, no menu: a cadeia sobe de 28% para 34%.
   - Por isso, a meta "~85% com itens" não fecha sem mudar os itens ou o Bashmu.
4. **A cadeia 2→3→4 é dura (28%).** Os PV e os PM não voltam:
   - O arcanista chega ao Bashmu sem PM (9%).
   - O ladino e o monge chegam com poucos PV.
   - **Proteção que já existe:** o checkpoint guarda os PV e PM do começo de cada batalha, e o Continuar recomeça a luta. Para não travar num game over sem saída (por exemplo, chegar ao Bashmu com 3 PV), o Continuar devolve **no mínimo a metade dos PV máximos**, a mesma regra da fase lateral do Ato I.
   - **Se precisar de mais:**
     - recuperar uma parte dos PV/PM entre as batalhas 3 e 4;
     - ou dar mais curas nos resgates.
