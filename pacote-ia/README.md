# Pacote do Broto

Conecta a sua IA aos seus projetos do Broto. Hoje funciona com o Claude Code.

Para instalar, abra o Broto, entre em Projetos, clique em "Conectar minha IA" e rode o comando que aparece. Detalhes em [plugins/broto](plugins/broto/README.md).

## Testes

`node testes/instalar.mjs bash "$PWD"` instala o pacote em uma pasta separada e confere a conexão com um Broto simulado. Em Actions, "Instalar em cada sistema" faz o mesmo no Windows, no Mac e no Linux.
