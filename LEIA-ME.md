# Banco de Questões AOCP · PM-PE e CBM-PE

App de estudo instalável no celular (Android e iPhone), sem loja de aplicativos.

## Como funciona a segurança
- Este repositório tem **só o app** (telas e visual). **Nenhuma questão e nenhuma chave ficam aqui.**
- As questões, os usuários e o desempenho ficam num banco de dados no **Supabase**. O servidor só entrega as questões para quem entrou com email e senha e está com o acesso liberado.
- O desempenho de cada usuário fica salvo na nuvem, separado por aluno. A pessoa entra em qualquer celular e continua de onde parou.

## Como instalar no celular
1. Abra o link do app no navegador do celular (Chrome no Android, Safari no iPhone).
2. Android: toque em **Instalar no celular** (ou menu ⋮ → Instalar app).
   iPhone: Compartilhar → **Adicionar à Tela de Início**.
3. Entre com o seu email e senha.

## Vender e dar acesso
1. A pessoa compra e informa o **email**.
2. No app, entre com a sua conta de administrador e abra a aba **Alunos**. Digite o email, o nome e, se quiser, a data de vencimento. Toque em **Liberar acesso**.
3. Mande o link do app para o aluno e diga para tocar em **Primeiro acesso** e criar a senha com esse email.
4. Para tirar o acesso (por exemplo, se parou de pagar), toque em **Bloquear** na aba Alunos. Se o acesso tiver data de vencimento, ele para de funcionar sozinho nessa data.

Quem não estiver na lista não consegue criar senha nem ver questões. O aluno que esquecer a senha usa **Esqueci a senha** na tela de entrada.

## Adicionar questões (Supabase → SQL Editor)
`select salvar_questoes('[{...},{...}]'::jsonb);` no formato:

```json
{"id":"HPE51","disciplina":"História de Pernambuco","tema":"Assunto","nivel":"Fácil",
 "origem":"inedita","enunciado":"Texto da pergunta","alternativas":{"A":"...","B":"...","C":"...","D":"...","E":"..."},
 "gabarito":"C","comentario":"Explicação"}
```
`nivel`: Fácil, Intermediário ou Difícil. `origem`: `real` (com `"fonte"`) ou `inedita`. Certo ou Errado: `"alternativas":{"C":"Certo","E":"Errado"}`. O `id` não pode repetir.

## Recursos
- Escolha do concurso (PM-PE ou CBM-PE) com as disciplinas e o peso de cada edital.
- Treino por disciplina, nível e origem; refazer as erradas.
- Gráficos: acerto geral, por disciplina, por nível e evolução diária.
- Capa com ilustrações próprias de policial e bombeiro.
