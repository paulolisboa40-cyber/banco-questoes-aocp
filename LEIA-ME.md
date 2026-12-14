# Banco de Questões AOCP · PM-PE e CBM-PE

App de estudo instalável no celular (Android e iPhone), sem loja de aplicativos.

## Como funciona a segurança
- Este repositório tem **só o app** (telas e visual). **Nenhuma questão e nenhuma chave ficam aqui.**
- As questões, os usuários e o desempenho ficam num banco de dados no **Supabase**. O servidor só entrega as questões depois de conferir uma chave de acesso válida.
- O desempenho de cada usuário fica salvo na nuvem, separado por chave. A pessoa entra em qualquer celular e continua de onde parou.

## Como instalar no celular
1. Abra o link do app no navegador do celular (Chrome no Android, Safari no iPhone).
2. Android: toque em **Instalar no celular** (ou menu ⋮ → Instalar app).
   iPhone: Compartilhar → **Adicionar à Tela de Início**.
3. Entre com a sua chave de acesso.

## Administração (no Supabase → SQL Editor)
- Criar acesso para uma pessoa: `select criar_usuario('Maria');` (a chave aparece no resultado; guarde e entregue).
- Tirar o acesso: `update usuarios set ativo = false where nome = 'Maria';`
- Adicionar ou corrigir questões: `select salvar_questoes('[{...},{...}]'::jsonb);` no formato:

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
