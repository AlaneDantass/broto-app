import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
import type { PerfilUsuario } from "../types/database";
import {
  dedupFetch,
  getCachedData,
  setCachedData,
  subscribeCacheKey,
} from "../utils/hookCache";

export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
export const ALLOWED_AVATAR_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

// Campos salvos enquanto uma busca do perfil está no ar, por chave de cache.
// A resposta dessa busca pode ser anterior à gravação e não deve desfazê-la.
const savedDuringFetch = new Map<string, Partial<PerfilUsuario>>();

export function usePerfil() {
  const { user } = useAuth();
  const cacheKey = user ? `perfil:${user.id}` : null;

  const [perfil, setPerfil] = useState<PerfilUsuario | null>(() =>
    cacheKey ? getCachedData<PerfilUsuario>(cacheKey) ?? null : null
  );
  const [loading, setLoading] = useState<boolean>(() =>
    cacheKey ? getCachedData<PerfilUsuario>(cacheKey) === undefined : false
  );
  const [error, setError] = useState<string | null>(null);

  const fetchPerfil = useCallback(
    async (force = false) => {
      if (!user || !cacheKey) return;
      try {
        if (getCachedData<PerfilUsuario>(cacheKey) === undefined) {
          setLoading(true);
        }
        setError(null);

        const result = await dedupFetch<PerfilUsuario>(
          cacheKey,
          async () => {
            savedDuringFetch.set(cacheKey, {});
            const { data, error: fetchError } = await supabase
              .from("perfis_usuario")
              .select("*")
              .eq("id", user.id)
              .single();

            if (fetchError) {
              if (fetchError.code === "PGRST116") {
                const { data: newData, error: insertError } = await supabase
                  .from("perfis_usuario")
                  .insert([{ id: user.id }])
                  .select()
                  .single();

                if (insertError) throw insertError;
                return newData as PerfilUsuario;
              }
              throw fetchError;
            }
            return { ...(data as PerfilUsuario), ...savedDuringFetch.get(cacheKey) };
          },
          { force, staleTimeMs: 30_000 }
        );

        setPerfil(result);
      } catch (err: unknown) {
        console.error("Erro ao buscar perfil:", err);
        setError(
          err instanceof Error
            ? err.message
            : "Erro desconhecido ao buscar perfil"
        );
      } finally {
        setLoading(false);
      }
    },
    [user, cacheKey]
  );

  useEffect(() => {
    if (!user || !cacheKey) {
      setPerfil(null);
      setLoading(false);
      return;
    }

    const cached = getCachedData<PerfilUsuario>(cacheKey);
    if (cached) {
      setPerfil(cached);
      setLoading(false);
    }

    fetchPerfil();

    const unsub = subscribeCacheKey(cacheKey, () => {
      const updated = getCachedData<PerfilUsuario>(cacheKey);
      if (updated) setPerfil(updated);
    });

    return () => {
      unsub();
    };
  }, [user, cacheKey, fetchPerfil]);

  const updatePerfil = async (updates: Partial<PerfilUsuario>) => {
    if (!user || !cacheKey) return;

    const { data, error: updateErr } = await supabase
      .from("perfis_usuario")
      .update(updates)
      .eq("id", user.id)
      .select()
      .single();

    if (updateErr) throw updateErr;
    const typed = data as PerfilUsuario;

    // A resposta traz a linha inteira. Só os campos enviados são aplicados, para
    // uma resposta atrasada não trazer de volta o valor antigo dos outros.
    const saved = Object.fromEntries(
      [...Object.keys(updates), "atualizado_em"].map((key) => [key, typed[key as keyof PerfilUsuario]])
    ) as Partial<PerfilUsuario>;
    const pending = savedDuringFetch.get(cacheKey);
    if (pending) Object.assign(pending, saved);

    const current = getCachedData<PerfilUsuario>(cacheKey);
    const next = current ? { ...current, ...saved } : typed;
    setCachedData(cacheKey, next);
    setPerfil(next);
    return next;
  };

  const updateAvatar = async (file: File) => {
    if (!user) return;

    const ext = ALLOWED_AVATAR_MIME_EXT[file.type];
    if (!ext) {
      throw new Error(
        "Formato de imagem não permitido. Use JPEG, PNG, WebP ou GIF."
      );
    }

    if (file.size > MAX_AVATAR_BYTES) {
      throw new Error(`A imagem deve ter no máximo ${MAX_AVATAR_BYTES / 1024 / 1024} MB.`);
    }

    const filePath = `${user.id}/${crypto.randomUUID()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, file, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      throw uploadError;
    }

    const { data } = supabase.storage
      .from("avatars")
      .getPublicUrl(filePath);

    await updatePerfil({ avatar_url: data.publicUrl });
    return data.publicUrl;
  };

  return {
    perfil,
    loading,
    error,
    updatePerfil,
    updateAvatar,
    refetch: () => fetchPerfil(true),
  };
}
