---
name: conferir-e-corrigir
description: Encontra a causa de um erro ou revisa o que foi construído em um projeto do Broto. Use quando algo falhar, quando a pessoa pedir um ajuste no Broto ou na etapa Revisão de um projeto do Broto.
---

# Conferir e corrigir

**Regra de teste, em tudo aqui:** mudança na tela só conta como testada na **página real, aberta em um navegador**, olhando uma imagem dela. Página simulada em código não conta. Sem navegador, peça para a pessoa abrir, diga o que ela deve ver e deixe em `fazendo` até a resposta.

## Quando algo falha

1. **Repita o erro.** Ache um comando ou uma sequência de cliques que mostra o problema toda vez. Sem isso, não mude código: diga o que tentou e peça à pessoa o que falta.
2. **Reduza.** Tire o que não influencia até sobrar o menor caso que ainda falha.
3. **Ache a causa.** Liste as causas possíveis, da mais provável para a menos, e teste uma por vez.
4. **Corrija a causa**, não o sintoma. Se der, deixe um teste que falhava e agora passa.
5. **Repita o passo 1** e confira que o resto continua funcionando. Apague o que criou só para investigar.

Depois de 3 tentativas sem resultado, pare. Diga o que já descartou e faça uma pergunta.

Conte assim: o que aconteceu, por quê e o que mudou. Esconda senhas e chaves ao mostrar mensagens de erro.

## Quando a pessoa pediu um ajuste

1. Leia `ajuste_pedido` e diga o que entendeu, em uma frase.
2. Marque `fazendo` na etapa. Se houver tarefa ligada ao pedido, use o `tarefa_id` dela.
3. Ajuste e teste do jeito que a pessoa usaria, incluindo o que já funcionava. Só então marque `feito`. Em `resumo`, responda ao pedido dela.

## Na etapa Revisão

Marque `fazendo` e confira duas coisas, separadas:

1. **Faz o que foi combinado?** Compare com o escopo, item por item, usando o projeto de verdade. Anote o que falta e o que sobrou.
2. **Está bem feito?** Teste campo vazio, valor estranho e uso só com teclado. Procure chave ou senha no código, erro no console e trecho repetido.

Corrija o que quebra o uso ou expõe dados. Mostre o resto em uma lista curta, do mais importante para o menos, e deixe ela escolher.

Marque `feito` quando os itens do escopo funcionarem. Em `como_testou`, diga o que conferiu e o que ficou sem conferir. Depois siga o campo `agora` com `broto:continuar`.
