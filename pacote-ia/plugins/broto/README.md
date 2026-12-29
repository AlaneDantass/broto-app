# Broto para Claude Code

Conecta o Claude Code aos seus projetos do Broto. O Broto mostra onde o projeto está, e o Claude Code constrói e marca o que terminou.

## Instalar

Precisa de uma conta no Broto e do Claude Code.

1. No Broto, abra Projetos e clique em "Conectar minha IA". Escolha Claude Code e gere o código.
2. Copie o comando que aparece e rode no terminal. Ele instala o pacote e conecta. É uma vez só por computador.
3. Abra o Claude Code na pasta do projeto e digite `/broto:continuar`.

O código vale 90 dias. Para trocar, gere outro no Broto e rode o comando novo.

O código fica guardado com as credenciais do Claude Code, no seu computador. Não coloque em arquivos do projeto.

Se você já conectou o Broto com `claude mcp add`, remova a conexão antiga para não ficar com duas: `claude mcp remove --scope user broto-projetos`.

## As skills

| Comando | Para quê |
|---|---|
| `/broto:continuar` | Ver onde o projeto está e seguir. As outras são chamadas por ela. |
| `/broto:fechar-escopo` | Decidir o que entra, com até 3 perguntas por vez. |
| `/broto:montar-plano` | Dividir em etapas e tarefas pequenas. |
| `/broto:construir-tarefa` | Construir e testar uma tarefa. |
| `/broto:conferir-e-corrigir` | Achar a causa de um erro ou revisar. |

## O que ele acessa

Só os projetos em andamento no Broto. Tarefas, agenda e rotina ficam de fora. Publicar o projeto continua com você.

## Créditos

Texto próprio, com ideias de [mattpocock/skills](https://github.com/mattpocock/skills) (Matt Pocock, licença MIT): perguntas em rodadas, tarefas que funcionam de ponta a ponta, teste antes do código e diagnóstico a partir de um erro que se repete.
