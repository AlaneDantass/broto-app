---
name: montar-plano
description: Divide um projeto do Broto em etapas e tarefas pequenas e envia para o Broto. Use quando o Broto espera o plano da IA, quando uma etapa ainda não tem tarefas ou quando a pessoa pede para refazer as tarefas.
---

# Montar o plano

## Qual ferramenta usar

- **Projeto sem etapas, e quem define é você:** `enviar_plano`.
- **Uma etapa que já existe:** `definir_tarefas`. As tarefas já feitas continuam.

## Dividir

Cada tarefa entrega uma coisa pequena que funciona **de ponta a ponta** e que a pessoa consegue ver ou testar.

- Bom: "Clicar em uma tecla toca uma nota".
- Ruim: "Criar as funções de áudio". Não dá para ver.

Regras:
1. A primeira tarefa da Construção abre algo na tela, mesmo que simples.
2. O que tem mais chance de não dar certo vem cedo. Se for uma dúvida técnica grande, vira uma etapa de teste no planejamento.
3. Uma tarefa só depende das que vêm antes.
4. O título diz o resultado, em palavras de iniciante.
5. Só entra o que está no escopo. Uma ideia sua fica como sugestão na conversa, fora do plano.
6. Etapa de decisão, como Escopo, vai sem tarefas. As perguntas ficam com `broto:fechar-escopo`.
7. Projeto pequeno pede plano pequeno: tire etapas que não ajudam este projeto. Se a Construção já vai com tarefas, a etapa Tarefas (`tarefas`) sai.

Use as etapas prontas do Broto pelo `id` quando servirem. Crie outra só se o projeto precisar. Se nada foi decidido ainda sobre o que entra na primeira versão, inclua a etapa Escopo (`alinhamento`).

## Mostrar e enviar

1. Mostre a lista: etapas em ordem, com as tarefas embaixo e uma frase do motivo.
2. Pergunte se algo está grande demais, faltando ou sobrando. **Espere o sim.** Ao dividir uma única etapa, se o modo de trabalho é você fazer e ela acompanhar, mostre e siga sem esperar.
3. Envie. Se o Broto recusar, corrija o ponto que ele citou e envie de novo.
4. Abra a skill da próxima etapa. Se for Escopo, é `broto:fechar-escopo`. Se for uma tarefa, é `broto:construir-tarefa`.
