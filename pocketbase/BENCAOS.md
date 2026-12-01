# Bênçãos de Alétris: trocar o alcance para "por conta"

Hoje cada bênção vale **por jornada**: a lista fica no save, dentro do herói, em
`personagem.bencaosAletris`. Um herói novo pode descobrir tudo de novo, e o convidado perde tudo ao
fechar o jogo.

Para valer **por conta**, quando uma conta descobre uma bênção ela não acontece de novo em nenhum
herói daquela conta. A recompensa continua indo para o herói que estiver em jogo.

## 1. O que criar no PocketBase

Em **Collections → users → Edit collection → New field**:

| Campo | Tipo | Obrigatório | Valor padrão |
| --- | --- | --- | --- |
| `bencaos` | **JSON** | não | vazio (o jogo trata vazio como lista vazia) |

O conteúdo é uma lista de ids, por exemplo `["estrela", "konami", "1pv"]`. Os ids possíveis são:
`estrela`, `konami`, `circulos`, `tempestade`, `artho`, `alcapao`, `dado`, `paciencia`,
`meia-noite`, `nome`, `defesa` e `1pv`.

**Regras da coleção.** A regra de **Update** de `users` já precisa permitir que a pessoa edite o
próprio registro: `id = @request.auth.id`, como já acontece para o nome e a data de nascimento. Não é
preciso regra nova.

**Tamanho máximo.** Se o campo JSON pedir um limite, 2 KB sobram para os 12 ids.

## 2. O que mudar no código

Em `src/segredos/registro.ts`, troque:

```ts
export const ALCANCE_BENCAOS = 'jornada' as AlcanceBencaos;
```

por:

```ts
export const ALCANCE_BENCAOS = 'conta' as AlcanceBencaos;
```

O resto já está pronto:
- o jogo lê `bencaos` do registro da conta, em `paraUsuario` de `src/nuvem/real.ts`;
- a cada bênção nova, grava a lista inteira com `clienteNuvem().atualizar({ bencaos })`;
- se a rede falhar, a bênção fica só na jornada, e a próxima gravação manda a lista inteira de novo.

## 3. O que continua igual

- **Convidado e sem conta:** nesses casos o alcance "conta" não se aplica, e vale a lista da jornada.
- **Bônus:** os atributos, os PV e o resto ficam no herói (`personagem.bonusPermanentes`).
  A conta guarda só **quais** bênçãos já aconteceram.
- **Compêndio:** mostra as bênçãos da jornada (as que deram presente a este herói).
