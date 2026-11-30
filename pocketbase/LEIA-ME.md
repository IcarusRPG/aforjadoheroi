# PocketBase da Forja do Herói

Servidor: `https://api.icarusrpg.com.br`. O jogo nunca guarda esse endereço no código. Ele vem de
`VITE_PB_URL`, em `.env.local` no seu computador e na variável do repositório `vars.VITE_PB_URL` no
GitHub Actions.

| Arquivo | Coleção | Para quê |
|---|---|---|
| `colecao-erros.json` | `erros` | registro de erros do jogo (já importada) |
| `colecao-saves.json` | `saves` | os 3 slots de save de cada conta (Fase 4C) |

## Importar a coleção `saves`

1. **Abra o painel** em `https://api.icarusrpg.com.br/_/` e entre como superusuário.
2. **Confira o id da coleção `users`:**
   - Em **Collections → users**, clique na engrenagem. O id aparece no topo do painel lateral.
   - Ele precisa ser `_pb_users_auth_` (o padrão do PocketBase).
   - Se for outro, abra `colecao-saves.json` num editor de texto e troque `_pb_users_auth_` pelo id
     que aparece no painel, no campo `"collectionId"`.
3. **Abra a importação:** **Settings → Import collections**.
4. **Carregue o arquivo:** clique em **Load from JSON file** e escolha `pocketbase/colecao-saves.json`,
   ou cole o conteúdo dele na caixa.
5. **Marque "Merge with the existing collections".** Isto é importante: o arquivo só tem a coleção
   `saves`. Sem a mesclagem, o PocketBase entende que as outras coleções (`users`, `erros`) devem ser
   **apagadas**.
6. **Revise o resumo:** ele deve mostrar só a coleção `saves` sendo **adicionada**, sem nada apagado
   nem alterado. Se aparecer qualquer exclusão, pare e cancele.
7. **Confirme a importação.**

## Conferir depois de importar

Em **Collections → saves**, confira:

- **Campos:**
  - `user`: relação com `users`, uma só, obrigatória, com **Cascade delete** ligado;
  - `slot`: seleção entre `auto`, `manual1` e `manual2`, obrigatória;
  - `meta`: json, obrigatório, até 16 KB;
  - `data`: json, obrigatório, até 512 KB;
  - `salvoEm`: data, obrigatória;
  - `created` e `updated`: datas automáticas.
- **Índice** (aba *Indexes*): `idx_saves_user_slot`, **único**, em `user` e `slot`.
- **Regras** (aba *API Rules*): todas exigem conta verificada e só deixam mexer nos próprios saves.

| Regra | Valor |
|---|---|
| List / View / Delete | `user = @request.auth.id && @request.auth.verified = true` |
| Create | `@request.auth.id != "" && @request.auth.verified = true && @request.body.user = @request.auth.id` |
| Update | `user = @request.auth.id && @request.auth.verified = true && (@request.body.user:isset = false \|\| @request.body.user = @request.auth.id)` |

## Por que cada regra

- **`@request.auth.verified = true`:** só contas ativadas (pelo código do e-mail ou pelo Google)
  guardam saves.
- **`@request.body.user = @request.auth.id` no Create:** ninguém cria save em nome de outra conta.
- **`@request.body.user:isset = false || …` no Update:** ninguém "passa" o save para outra conta.
- **Índice único `(user, slot)`:** cada conta tem no máximo 3 saves, um por slot. O jogo atualiza o
  slot existente em vez de criar outro.
- **Cascade delete:** quando a conta é excluída, os saves vão junto.
