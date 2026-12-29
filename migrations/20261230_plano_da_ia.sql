-- A IA conectada define etapas e tarefas, e marca o que concluiu.
-- Aplicar depois de 20261229_conexao_projetos.sql e ANTES de publicar broto-mcp e a tela.
-- Só acrescenta. Quem não mudar nada continua com as etapas montadas pelo Broto.

ALTER TABLE public.configuracoes_usuario
  ADD COLUMN IF NOT EXISTS etapas_definidas_por TEXT NOT NULL DEFAULT 'broto'
  CHECK (etapas_definidas_por IN ('broto', 'ia'));

ALTER TABLE public.projeto_relatos
  -- Vazio = o aviso é da etapa inteira.
  ADD COLUMN IF NOT EXISTS tarefa_id TEXT CHECK (length(tarefa_id) BETWEEN 1 AND 60),
  -- Como a IA conferiu o que diz ter feito.
  ADD COLUMN IF NOT EXISTS teste TEXT CHECK (length(teste) <= 400);

ALTER TABLE public.projeto_relatos DROP CONSTRAINT IF EXISTS projeto_relatos_situacao_check;
ALTER TABLE public.projeto_relatos ADD CONSTRAINT projeto_relatos_situacao_check
  CHECK (situacao IN ('fazendo', 'aval', 'feito'));
-- Publicar continua com a pessoa, e "feito" sempre diz como foi conferido.
ALTER TABLE public.projeto_relatos DROP CONSTRAINT IF EXISTS projeto_relatos_feito_check;
ALTER TABLE public.projeto_relatos ADD CONSTRAINT projeto_relatos_feito_check
  CHECK (situacao <> 'feito' OR (length(btrim(coalesce(teste, ''))) > 0 AND (etapa_id <> 'fechamento' OR tarefa_id IS NOT NULL)));
