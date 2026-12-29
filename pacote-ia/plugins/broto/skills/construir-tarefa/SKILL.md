---
name: construir-tarefa
description: Constrói e testa uma tarefa por vez de um projeto do Broto, marcando o avanço. Use ao fazer uma tarefa ou etapa que gera código em um projeto que está no Broto.
---

# Construir uma tarefa

Uma tarefa por vez. Só comece outra depois de testar e marcar esta.

## 1. Começar

1. Confira a pasta. Se ela tem arquivos de outro projeto, pergunte onde construir.
2. Chame `relatar_avanco` com `fazendo` e o `tarefa_id`. Em `resumo`, diga o que a pessoa vai ver quando terminar.
3. Se o modo de trabalho é fazer junto, combine com ela que parte é dela. Dê pistas antes da solução.

## 2. Construir

- Escreva o mínimo para esta tarefa funcionar. O que é de outra tarefa fica para ela.
- Siga o que já existe no projeto: nomes, pastas e bibliotecas.
- Biblioteca nova só se fizer falta. Diga em uma frase para que serve.
- Regra ou cálculo com resultado certo ou errado: escreva primeiro um teste que falha, depois o código que faz passar. O valor esperado vem do escopo, não do próprio código.
- Se houver tela, ela precisa funcionar com teclado, ter texto legível e caber no celular.

## 3. Testar

Teste do jeito que a pessoa usaria: rode o projeto, abra a página, clique e veja o resultado. Rode também os testes que já existem.

- Ler o código não é teste.
- Mudança na tela só conta como testada na **página real, aberta em um navegador**, olhando uma imagem dela. Página simulada em código não conta. Sem navegador, peça para a pessoa abrir, diga o que ela deve ver e deixe em `fazendo` até a resposta.
- Teste que vale repetir fica na pasta `testes/` do projeto. Arquivo de uma vez só você apaga no fim.
- Se falhar, use `broto:conferir-e-corrigir`.
- Se você não consegue testar uma parte, como som, câmera ou celular, teste o que der e peça para a pessoa conferir o resto, dizendo onde clicar e o que deve acontecer. Só marque `feito` depois da resposta dela.

## 4. Marcar

Chame `relatar_avanco` com `feito`, o `tarefa_id` e:
- `resumo`: o que passou a funcionar e a ideia principal por trás, em uma ou duas frases para iniciante.
- `como_testou`: o que você rodou ou abriu e o que apareceu. Se faltou testar algo, diga aqui.

Marque na hora, nunca várias de uma vez no fim. Se a pasta já usa git, faça um commit local por tarefa. Não envie para a internet.

Conte à pessoa o que já dá para ver e como abrir. Depois siga o campo `agora` com `broto:continuar`.
