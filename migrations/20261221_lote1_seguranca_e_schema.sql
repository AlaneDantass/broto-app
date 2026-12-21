-- Migration Lote 1 (Segurança, Schema, RLS, OAuth, MCP e Storage)
-- Idempotente: segura para reexecução em bancos existentes sem apagar dados do usuário.

-- ============================================================================
-- BLOCO 1.1: Schema faltante, triggers com search_path fixo e RLS de tabelas filhas
-- ============================================================================

-- 1.1.1 Colunas faltantes consolidadas
ALTER TABLE public.integracoes_google_agenda
  ADD COLUMN IF NOT EXISTS email_google TEXT;

ALTER TABLE public.configuracoes_usuario
  ADD COLUMN IF NOT EXISTS inicio_automatico_pausa_ativo BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS modo_preto_branco_ativo BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS fundo_pomodoro_tipo TEXT DEFAULT 'padrao',
  ADD COLUMN IF NOT EXISTS fundo_pomodoro_cor TEXT,
  ADD COLUMN IF NOT EXISTS tamanho_fonte TEXT DEFAULT 'normal';

ALTER TABLE public.blocos_do_dia
  ADD COLUMN IF NOT EXISTS concluido BOOLEAN DEFAULT FALSE;

-- Constraints CHECK idempotentes em configuracoes_usuario
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'configuracoes_fundo_pomodoro_tipo_check'
      AND conrelid = 'public.configuracoes_usuario'::regclass
  ) THEN
    ALTER TABLE public.configuracoes_usuario
      ADD CONSTRAINT configuracoes_fundo_pomodoro_tipo_check
      CHECK (fundo_pomodoro_tipo IN ('padrao', 'cor', 'imagem') OR fundo_pomodoro_tipo IS NULL);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'configuracoes_tamanho_fonte_check'
      AND conrelid = 'public.configuracoes_usuario'::regclass
  ) THEN
    ALTER TABLE public.configuracoes_usuario
      ADD CONSTRAINT configuracoes_tamanho_fonte_check
      CHECK (tamanho_fonte IN ('normal', 'grande', 'extra_grande') OR tamanho_fonte IS NULL);
  END IF;
END $$;

-- 1.1.2 Unificar handle_new_user() e fixar SET search_path = public nas funções trigger
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.perfis_usuario (id)
  VALUES (NEW.id)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.configuracoes_usuario (usuario_id)
  VALUES (NEW.id)
  ON CONFLICT (usuario_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.atualiza_timestamp_perfil()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.atualizado_em = NOW();
  RETURN NEW;
END;
$$;

-- 1.1.3 Reforçar WITH CHECK de INSERT/UPDATE em tabelas filhas validando posse do pai
-- tasks (bloco_id opcional)
DROP POLICY IF EXISTS "Users can insert their own tasks" ON public.tasks;
CREATE POLICY "Users can insert their own tasks"
  ON public.tasks FOR INSERT
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND (
      bloco_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.blocos b
        WHERE b.id = bloco_id AND b.usuario_id = (select auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "Users can update their own tasks" ON public.tasks;
CREATE POLICY "Users can update their own tasks"
  ON public.tasks FOR UPDATE
  USING ((select auth.uid()) = usuario_id)
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND (
      bloco_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.blocos b
        WHERE b.id = bloco_id AND b.usuario_id = (select auth.uid())
      )
    )
  );

-- checklist_items (task_id obrigatório)
DROP POLICY IF EXISTS "Users can insert their own checklist items" ON public.checklist_items;
CREATE POLICY "Users can insert their own checklist items"
  ON public.checklist_items FOR INSERT
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = task_id AND t.usuario_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users can update their own checklist items" ON public.checklist_items;
CREATE POLICY "Users can update their own checklist items"
  ON public.checklist_items FOR UPDATE
  USING ((select auth.uid()) = usuario_id)
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = task_id AND t.usuario_id = (select auth.uid())
    )
  );

-- anotacoes (bloco_id obrigatório)
DROP POLICY IF EXISTS "Users can insert their own anotacoes" ON public.anotacoes;
CREATE POLICY "Users can insert their own anotacoes"
  ON public.anotacoes FOR INSERT
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND EXISTS (
      SELECT 1 FROM public.blocos b
      WHERE b.id = bloco_id AND b.usuario_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users can update their own anotacoes" ON public.anotacoes;
CREATE POLICY "Users can update their own anotacoes"
  ON public.anotacoes FOR UPDATE
  USING ((select auth.uid()) = usuario_id)
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND EXISTS (
      SELECT 1 FROM public.blocos b
      WHERE b.id = bloco_id AND b.usuario_id = (select auth.uid())
    )
  );

-- links_bloco (bloco_id obrigatório)
DROP POLICY IF EXISTS "Users can insert their own links_bloco" ON public.links_bloco;
CREATE POLICY "Users can insert their own links_bloco"
  ON public.links_bloco FOR INSERT
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND EXISTS (
      SELECT 1 FROM public.blocos b
      WHERE b.id = bloco_id AND b.usuario_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users can update their own links_bloco" ON public.links_bloco;
CREATE POLICY "Users can update their own links_bloco"
  ON public.links_bloco FOR UPDATE
  USING ((select auth.uid()) = usuario_id)
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND EXISTS (
      SELECT 1 FROM public.blocos b
      WHERE b.id = bloco_id AND b.usuario_id = (select auth.uid())
    )
  );

-- blocos_do_dia (bloco_id obrigatório)
DROP POLICY IF EXISTS "Users can insert own blocos_do_dia" ON public.blocos_do_dia;
CREATE POLICY "Users can insert own blocos_do_dia"
  ON public.blocos_do_dia FOR INSERT
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND EXISTS (
      SELECT 1 FROM public.blocos b
      WHERE b.id = bloco_id AND b.usuario_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users can update own blocos_do_dia" ON public.blocos_do_dia;
CREATE POLICY "Users can update own blocos_do_dia"
  ON public.blocos_do_dia FOR UPDATE
  USING ((select auth.uid()) = usuario_id)
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND EXISTS (
      SELECT 1 FROM public.blocos b
      WHERE b.id = bloco_id AND b.usuario_id = (select auth.uid())
    )
  );

-- datas_importantes (bloco_id obrigatório)
DROP POLICY IF EXISTS "Users can insert own datas_importantes" ON public.datas_importantes;
CREATE POLICY "Users can insert own datas_importantes"
  ON public.datas_importantes FOR INSERT
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND EXISTS (
      SELECT 1 FROM public.blocos b
      WHERE b.id = bloco_id AND b.usuario_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users can update own datas_importantes" ON public.datas_importantes;
CREATE POLICY "Users can update own datas_importantes"
  ON public.datas_importantes FOR UPDATE
  USING ((select auth.uid()) = usuario_id)
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND EXISTS (
      SELECT 1 FROM public.blocos b
      WHERE b.id = bloco_id AND b.usuario_id = (select auth.uid())
    )
  );

-- desvios (origem_task_id opcional)
DROP POLICY IF EXISTS "Users can insert their own desvios" ON public.desvios;
CREATE POLICY "Users can insert their own desvios"
  ON public.desvios FOR INSERT
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND (
      origem_task_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.tasks t
        WHERE t.id = origem_task_id AND t.usuario_id = (select auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "Users can update their own desvios" ON public.desvios;
CREATE POLICY "Users can update their own desvios"
  ON public.desvios FOR UPDATE
  USING ((select auth.uid()) = usuario_id)
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND (
      origem_task_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.tasks t
        WHERE t.id = origem_task_id AND t.usuario_id = (select auth.uid())
      )
    )
  );

-- eventos_calendario (bloco_id opcional)
DROP POLICY IF EXISTS "Users can insert their own eventos_calendario" ON public.eventos_calendario;
CREATE POLICY "Users can insert their own eventos_calendario"
  ON public.eventos_calendario FOR INSERT
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND (
      bloco_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.blocos b
        WHERE b.id = bloco_id AND b.usuario_id = (select auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "Users can update their own eventos_calendario" ON public.eventos_calendario;
CREATE POLICY "Users can update their own eventos_calendario"
  ON public.eventos_calendario FOR UPDATE
  USING ((select auth.uid()) = usuario_id)
  WITH CHECK (
    (select auth.uid()) = usuario_id
    AND (
      bloco_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.blocos b
        WHERE b.id = bloco_id AND b.usuario_id = (select auth.uid())
      )
    )
  );

-- ============================================================================
-- BLOCO 1.2: Google OAuth state, proteção de tokens e RPC de status
-- ============================================================================

-- 1.2.1 Tabela de nonces OAuth de uso único (acesso exclusivo via service_role)
CREATE TABLE IF NOT EXISTS public.oauth_states (
  nonce TEXT PRIMARY KEY,
  usuario_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_oauth_states_expires_at
  ON public.oauth_states(expires_at);

ALTER TABLE public.oauth_states ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.oauth_states FROM PUBLIC, anon, authenticated;

-- 1.2.2 Remover integracoes_google_agenda do Realtime de forma idempotente
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'integracoes_google_agenda'
  ) THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE public.integracoes_google_agenda;
  END IF;
END $$;

-- 1.2.3 Revogar acesso direto do cliente aos tokens em integracoes_google_agenda
DROP POLICY IF EXISTS "Users can view their own integracoes_google_agenda" ON public.integracoes_google_agenda;
DROP POLICY IF EXISTS "Users can insert their own integracoes_google_agenda" ON public.integracoes_google_agenda;
DROP POLICY IF EXISTS "Users can update their own integracoes_google_agenda" ON public.integracoes_google_agenda;
DROP POLICY IF EXISTS "Users can delete their own integracoes_google_agenda" ON public.integracoes_google_agenda;

REVOKE ALL ON TABLE public.integracoes_google_agenda FROM PUBLIC, anon, authenticated;

-- 1.2.4 RPC segura para leitura apenas de metadados da integração Google Agenda
CREATE OR REPLACE FUNCTION public.get_my_google_agenda_status()
RETURNS TABLE (
  id UUID,
  usuario_id UUID,
  email_google TEXT,
  calendario_google_id TEXT,
  conectado_em TIMESTAMPTZ,
  ativo BOOLEAN
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    i.id,
    i.usuario_id,
    i.email_google,
    i.calendario_google_id,
    i.conectado_em,
    i.ativo
  FROM public.integracoes_google_agenda i
  WHERE i.usuario_id = auth.uid()
    AND i.ativo = true
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_my_google_agenda_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_google_agenda_status() TO authenticated;

-- ============================================================================
-- BLOCO 1.3: Expiração e revogação irreversível em broto_api_tokens (MCP)
-- ============================================================================

ALTER TABLE public.broto_api_tokens
  ADD COLUMN IF NOT EXISTS expira_em TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '90 days');

UPDATE public.broto_api_tokens
SET expira_em = NOW() + INTERVAL '90 days'
WHERE expira_em IS NULL
  AND revogado_em IS NULL;

-- Impede UPDATE livre pelo cliente (evita reativação de tokens revogados ou extensão de expiração)
DROP POLICY IF EXISTS "Users can update their own broto_api_tokens" ON public.broto_api_tokens;
REVOKE UPDATE ON TABLE public.broto_api_tokens FROM anon, authenticated;

-- Revogação irreversível via RPC
CREATE OR REPLACE FUNCTION public.revoke_broto_api_token(p_token_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated INTEGER;
BEGIN
  UPDATE public.broto_api_tokens
  SET revogado_em = NOW()
  WHERE id = p_token_id
    AND usuario_id = auth.uid()
    AND revogado_em IS NULL;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_broto_api_token(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_broto_api_token(UUID) TO authenticated;

-- ============================================================================
-- BLOCO 1.4: Hardening do bucket avatars (limites, MIME e isolamento por pasta)
-- ============================================================================

UPDATE storage.buckets
SET
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
WHERE id = 'avatars';

DROP POLICY IF EXISTS "Usuários podem fazer upload de avatares" ON storage.objects;
CREATE POLICY "Usuários podem fazer upload de avatares"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'avatars'
  AND (storage.foldername(name))[1] = (select auth.uid())::text
);

DROP POLICY IF EXISTS "Usuários podem atualizar seus avatares" ON storage.objects;
CREATE POLICY "Usuários podem atualizar seus avatares"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'avatars'
  AND owner = (select auth.uid())
  AND (storage.foldername(name))[1] = (select auth.uid())::text
)
WITH CHECK (
  bucket_id = 'avatars'
  AND owner = (select auth.uid())
  AND (storage.foldername(name))[1] = (select auth.uid())::text
);

DROP POLICY IF EXISTS "Usuários podem deletar seus avatares" ON storage.objects;
CREATE POLICY "Usuários podem deletar seus avatares"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'avatars'
  AND owner = (select auth.uid())
  AND (storage.foldername(name))[1] = (select auth.uid())::text
);
