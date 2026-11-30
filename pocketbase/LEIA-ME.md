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

- **`@request.auth.verified = true`:** só contas ativadas (pelo link do e-mail ou pelo Google)
  guardam saves.
- **`@request.body.user = @request.auth.id` no Create:** ninguém cria save em nome de outra conta.
- **`@request.body.user:isset = false || …` no Update:** ninguém "passa" o save para outra conta.
- **Índice único `(user, slot)`:** cada conta tem no máximo 3 saves, um por slot. O jogo atualiza o
  slot existente em vez de criar outro.
- **Cascade delete:** quando a conta é excluída, os saves vão junto.

## Contas (Fase 4C): o que ajustar no painel

### Ativação pelo link, não pelo código

O cadastro ativa a conta pelo **link de verificação** do e-mail, e não pelo código (OTP).

No PocketBase, um `authWithOTP` que ativa uma conta ainda não verificada **troca a senha por uma
aleatória**, para proteger contra quem cadastra o e-mail de outra pessoa antes dela. A pessoa criaria
a senha, ativaria a conta e depois não conseguiria entrar com ela.

O jogo usa `requestVerification` e `confirmVerification`, que não mexem na senha.

### Modelos de e-mail

Em **Settings → Mail settings**, troque o link do botão destes modelos (o texto já está em português):

| Modelo | Link do botão |
|---|---|
| **Verification** (ativação) | `{APP_URL}/#/confirmar-email/{TOKEN}` |
| **Password reset** | `{APP_URL}/#/redefinir-senha/{TOKEN}` |

Em **Settings → Application**, o **Application URL** é `https://game.icarusrpg.com.br/aforjadoheroi`.

**Sugestão de texto para a verificação:**
> Olá! Toque no botão para ativar sua conta de A Forja do Herói. Se não foi você, ignore este e-mail.

### OTP pode ser desligado

O jogo não usa o OTP. Desligar em **Collections → users → Options → OTP** diminui o que fica exposto,
mas não é obrigatório.

### Google

O OAuth2 do Google precisa ter como **Authorized redirect URI** (no Google Cloud) o endereço
`https://api.icarusrpg.com.br/api/oauth2-redirect`.

O jogo abre a janela do Google no próprio toque, então o Safari do iPhone não bloqueia.

### Regras da coleção `users` para revisar

- **`birthDate` é opcional no servidor.** A idade mínima (12 anos) só é conferida no jogo, e quem criar
  a conta direto pela API passa sem ela.
  - Para garantir no servidor, é preciso um hook (`pb_hooks`) que recuse `birthDate` vazia ou de menor
    no `create`.
  - Isso não vale para o Google: o cadastro dele é completado depois.
- **Update da própria conta:** confira se o campo `verified` não pode ser mudado pelo próprio usuário.
  No PocketBase ele já é protegido, mas vale olhar se nenhuma regra extra o liberou.
