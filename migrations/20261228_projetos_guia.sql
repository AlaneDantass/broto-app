-- Fase 2 do Broto: guia de projetos (documento "Desenvolvimento de Projetos", 09/11/2026).
-- Só acrescenta objetos novos. Não altera nem apaga dados existentes.

CREATE TABLE IF NOT EXISTS public.projetos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ideia_id UUID REFERENCES public.ideias_futuras(id) ON DELETE SET NULL,
  titulo TEXT NOT NULL CHECK (length(btrim(titulo)) BETWEEN 1 AND 300),
  descricao TEXT NOT NULL DEFAULT '',
  -- false = índice 0 (pode ser substituída); true = índice 1 (não pode).
  fixa BOOLEAN NOT NULL DEFAULT FALSE,
  estado TEXT NOT NULL DEFAULT 'fila' CHECK (
    estado IN ('fila', 'planejamento', 'hibernando', 'execucao', 'arquivado', 'publicado', 'encerrado')
  ),
  respostas JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(respostas) = 'object'),
  -- Perguntas, palpites, escopo detalhado, nota e guia do iniciante.
  descoberta JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(descoberta) = 'object'),
  entrou_na_fila_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- No máximo 1 projeto por vez em cada uma destas etapas.
CREATE UNIQUE INDEX IF NOT EXISTS projetos_uma_vaga_por_etapa
  ON public.projetos (usuario_id, estado)
  WHERE estado IN ('planejamento', 'hibernando', 'execucao', 'arquivado');

-- A mesma ideia não entra duas vezes no fluxo enquanto estiver aberta.
CREATE UNIQUE INDEX IF NOT EXISTS projetos_ideia_aberta_unica
  ON public.projetos (ideia_id)
  WHERE ideia_id IS NOT NULL AND estado NOT IN ('publicado', 'encerrado');

CREATE INDEX IF NOT EXISTS idx_projetos_usuario_fila
  ON public.projetos (usuario_id, entrou_na_fila_em);

ALTER TABLE public.projetos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own projetos" ON public.projetos;
CREATE POLICY "Users can view their own projetos" ON public.projetos
  FOR SELECT TO authenticated USING ((select auth.uid()) = usuario_id);

DROP POLICY IF EXISTS "Users can insert their own projetos" ON public.projetos;
CREATE POLICY "Users can insert their own projetos" ON public.projetos
  FOR INSERT TO authenticated WITH CHECK (
    (select auth.uid()) = usuario_id
    AND (ideia_id IS NULL OR EXISTS (
      SELECT 1 FROM public.ideias_futuras i
      WHERE i.id = ideia_id AND i.usuario_id = (select auth.uid())
    ))
  );

DROP POLICY IF EXISTS "Users can update their own projetos" ON public.projetos;
CREATE POLICY "Users can update their own projetos" ON public.projetos
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = usuario_id)
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND (ideia_id IS NULL OR EXISTS (
      SELECT 1 FROM public.ideias_futuras i
      WHERE i.id = ideia_id AND i.usuario_id = (select auth.uid())
    ))
  );

DROP POLICY IF EXISTS "Users can delete their own projetos" ON public.projetos;
CREATE POLICY "Users can delete their own projetos" ON public.projetos
  FOR DELETE TO authenticated USING ((select auth.uid()) = usuario_id);

-- Limite diário da ajuda de IA. Sem políticas: só a Edge Function (service_role) acessa.
CREATE TABLE IF NOT EXISTS public.guia_ia_usos (
  usuario_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dia DATE NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (usuario_id, dia)
);
ALTER TABLE public.guia_ia_usos ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.registrar_uso_guia_ia(p_usuario UUID, p_limite INTEGER)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  novo_total INTEGER;
BEGIN
  INSERT INTO public.guia_ia_usos AS u (usuario_id, dia, total)
  VALUES (p_usuario, (NOW() AT TIME ZONE 'America/Sao_Paulo')::date, 1)
  ON CONFLICT (usuario_id, dia) DO UPDATE SET total = u.total + 1
    WHERE u.total < p_limite
  RETURNING total INTO novo_total;
  RETURN novo_total IS NOT NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.registrar_uso_guia_ia(UUID, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_uso_guia_ia(UUID, INTEGER) TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'projetos'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.projetos;
  END IF;
END $$;
