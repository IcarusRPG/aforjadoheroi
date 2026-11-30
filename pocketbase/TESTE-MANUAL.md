# Roteiro de teste manual (servidor real)

Faça isto depois de importar a coleção `saves` e ajustar os e-mails (veja `LEIA-ME.md`), com o jogo
publicado em `https://game.icarusrpg.com.br/aforjadoheroi/`.

Use **um e-mail seu de verdade** (ou um alias, como `seuemail+teste1@...`). Marque cada item.

## Preparação

- [ ] **Modelos de e-mail:** em **Settings → Mail settings → Verification template**, o link do botão é
  `{APP_URL}/#/confirmar-email/{TOKEN}`.
- [ ] **Redefinição de senha:** em **Password reset template**, o link é `{APP_URL}/#/redefinir-senha/{TOKEN}`.
- [ ] **Application URL:** em **Settings → Application**, o valor é `https://game.icarusrpg.com.br/aforjadoheroi`.

## 1. Criar conta

1. [ ] Abra o jogo numa aba anônima. Depois do vídeo aparecem: **Criar conta**, **Entrar**,
   **Continuar com Google** e **Jogar como convidado**.
2. [ ] Em **Criar conta**, toque em enviar com tudo vazio: cada campo mostra a mensagem em português.
3. [ ] Uma data de nascimento de menos de 12 anos mostra "peça ajuda a um responsável".
   No painel do PocketBase, confira em **Collections → users** que **nenhuma conta** foi criada.
4. [ ] Crie a conta com dados válidos. O jogo mostra "Ative sua conta" e o botão **Reenviar e-mail**
   fica bloqueado por 60 s, com a contagem.
5. [ ] No painel, a conta aparece com **verified = false** e `birthDate` preenchida.
6. [ ] **"Já ativei"** antes de clicar no link mostra "Sua conta ainda não foi ativada".
7. [ ] **Abra o e-mail no celular** e toque no link.
   - A página diz "Conta ativada! Agora entre com seu e-mail e senha.".
   - O botão **Entrar** leva ao jogo, com a tela de Entrar aberta e o e-mail preenchido.
   - Abra o mesmo link de novo: "Este link expirou ou já foi usado.".
   - **Reenviar e-mail de ativação** manda outro link para o mesmo e-mail.
8. [ ] Volte à aba do jogo: ele entra sozinho (ou com **Já ativei**), mostra o toast
   "Conta criada! Boas-vindas, …" e o menu mostra "Olá, …".
9. [ ] **Confirme que a senha continua valendo.** Este é o motivo da troca do código pelo link: o código
   (OTP) do PocketBase sorteia uma senha nova ao ativar a conta.
   - Saia (**MENU → Conta → Sair**) e entre de novo com o e-mail e a senha que você escolheu.
   - Tem que funcionar.
10. [ ] No painel, a conta agora tem **verified = true**.

## 2. Entrar e senha

1. [ ] Senha errada: "E-mail ou senha incorretos." A mensagem não diz se o erro foi no e-mail ou na senha.
2. [ ] Crie uma segunda conta e **não ative**. Ao entrar com ela, aparece "Sua conta ainda não foi ativada".
   - O botão **Reenviar e-mail de ativação** manda o link de novo.
3. [ ] **Esqueci minha senha** com um e-mail que não existe: aparece a mesma mensagem neutra.
4. [ ] **Esqueci minha senha** com o seu e-mail: o e-mail chega.
   - Abra o link, crie a senha nova e entre com ela.
5. [ ] Abra o mesmo link de novo: "Este link expirou. Peça um novo."

## 3. Google

1. [ ] **No iPhone (Safari):** toque em **Continuar com Google**. A janela do Google abre (não é bloqueada).
2. [ ] Na primeira vez aparece "Complete seu cadastro".
   - Com menos de 12 anos, a conta some do painel na hora.
   - Repita com um adulto: o jogo entra.
3. [ ] No painel, a conta do Google tem **verified = true** e `birthDate` preenchida.

## 4. Convidado

1. [ ] **Jogar como convidado** mostra o aviso.
   - Depois dele, o menu não tem **Continuar** nem **Carregar**, e aparece o selo "Convidado".
2. [ ] Jogue até depois da criação do herói. **MENU → Salvar** oferece "Criar conta e salvar agora?".
3. [ ] Crie a conta por ali e ative pelo link.
   - O jogo continua de onde estava, com "Pronto! Sua jornada agora está salva.".
   - No painel, em **Collections → saves**, aparece o slot `auto` da conta nova.

## 5. Sincronização entre aparelhos

1. [ ] No celular, entre na conta e salve no **Manual 1**.
   - O card mostra a nuvem com ✓.
   - No painel, há um registro `manual1`.
2. [ ] No computador, entre na mesma conta. O Manual 1 aparece em **Carregar**.
3. [ ] **Modo avião:** no celular, salve no **Manual 2**.
   - O card mostra a nuvem riscada.
   - Desligue o modo avião: o ícone vira ✓ em até 1 minuto (ou na hora, ao voltar a conexão).
4. [ ] Com o jogo aberto nos dois aparelhos, salve um manual no computador e volte à aba do celular.
   - Aparece "Um save manual mais novo chegou de outro aparelho." com o botão **Ver**.
5. [ ] **Conflito:**
   - Desconecte o celular e salve no Manual 1.
   - No computador, salve outro jogo no Manual 1.
   - Reconecte o celular e reabra o jogo: aparece a tela "Saves diferentes", com os dois cards.
   - Escolha um. Em **MENU → Conta** aparece o outro em "Saves guardados", com **Desfazer**.

## 6. Conta

1. [ ] **Editar nome:** o menu passa a mostrar "Olá, nome novo".
2. [ ] **Trocar senha** com a senha atual errada mostra o erro.
   - Com a certa, a troca funciona e a sessão continua aberta.
3. [ ] **Excluir minha conta:** o botão só libera depois de digitar `EXCLUIR`.
   - No painel, somem a conta **e** os saves dela (cascade).

## 7. Regras de acesso (no painel ou com o navegador)

- [ ] Sem login, abra `https://api.icarusrpg.com.br/api/collections/saves/records`.
  - A lista vem **vazia** (o PocketBase devolve vazio quando a regra não deixa ver nada).
- [ ] Logado com a conta A, os saves da conta B não aparecem (teste com duas contas).
- [ ] Uma conta **não verificada** não consegue criar save. Teste pelo painel → **API preview**, ou
  confira a regra.

## 8. Privacidade

- [ ] `https://game.icarusrpg.com.br/aforjadoheroi/#/privacidade` abre direto, sem o vídeo e sem login.
- [ ] Revise o texto: está marcado com `TODO(Adam)` em `src/screens/entrada.ts`.
