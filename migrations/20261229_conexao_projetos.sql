-- Conexão do guia de projetos com a IA que a pessoa já usa (MCP).
-- Aplicar depois de 20261228_projetos_guia.sql e ANTES de publicar a função broto-mcp.
-- Só acrescenta. Tokens que já existem continuam com acesso completo.

ALTER TABLE public.broto_api_tokens
  ADD COLUMN IF NOT EXISTS escopo TEXT NOT NULL DEFAULT 'tudo'
  CHECK (escopo IN ('tudo', 'projetos'));

-- O que a IA conectada avisou sobre cada etapa. Só o MCP (service_role) escreve.
CREATE TABLE IF NOT EXISTS public.projeto_relatos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  projeto_id UUID NOT NULL REFERENCES public.projetos(id) ON DELETE CASCADE,
  etapa_id TEXT NOT NULL CHECK (length(etapa_id) BETWEEN 1 AND 60),
  -- Sem "feito": quem aprova é a pessoa.
  situacao TEXT NOT NULL CHECK (situacao IN ('fazendo', 'aval')),
  resumo TEXT NOT NULL CHECK (length(btrim(resumo)) BETWEEN 1 AND 600),
  link TEXT CHECK (length(link) <= 500),
  agente TEXT NOT NULL CHECK (length(agente) BETWEEN 1 AND 50),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_projeto_relatos_projeto
  ON public.projeto_relatos (projeto_id, criado_em DESC);

ALTER TABLE public.projeto_relatos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.projeto_relatos FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.projeto_relatos FROM authenticated;
GRANT SELECT ON public.projeto_relatos TO authenticated;

DROP POLICY IF EXISTS "Users can view their own projeto_relatos" ON public.projeto_relatos;
CREATE POLICY "Users can view their own projeto_relatos" ON public.projeto_relatos
  FOR SELECT TO authenticated USING ((select auth.uid()) = usuario_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'projeto_relatos'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.projeto_relatos;
  END IF;
END $$;
