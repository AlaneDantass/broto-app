-- Migration: Tokens pessoais de API para o servidor MCP do Broto
-- Permite que cada usuário conecte agentes de IA (Antigravity, Claude, Cursor)
-- exclusivamente aos próprios dados, sem acesso administrativo ao Supabase.

CREATE TABLE IF NOT EXISTS public.broto_api_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL DEFAULT 'Antigravity',
  token_hash TEXT NOT NULL UNIQUE,
  token_prefixo TEXT NOT NULL,
  ultimo_uso_em TIMESTAMP WITH TIME ZONE,
  revogado_em TIMESTAMP WITH TIME ZONE,
  criado_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_broto_api_tokens_usuario_ativos
  ON public.broto_api_tokens(usuario_id)
  WHERE revogado_em IS NULL;

CREATE INDEX IF NOT EXISTS idx_broto_api_tokens_hash_ativos
  ON public.broto_api_tokens(token_hash)
  WHERE revogado_em IS NULL;

ALTER TABLE public.broto_api_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own broto_api_tokens"
  ON public.broto_api_tokens FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = usuario_id);

CREATE POLICY "Users can insert their own broto_api_tokens"
  ON public.broto_api_tokens FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = usuario_id);

CREATE POLICY "Users can update their own broto_api_tokens"
  ON public.broto_api_tokens FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = usuario_id)
  WITH CHECK ((select auth.uid()) = usuario_id);

CREATE POLICY "Users can delete their own broto_api_tokens"
  ON public.broto_api_tokens FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = usuario_id);
