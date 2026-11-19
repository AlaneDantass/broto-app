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
            return data as PerfilUsuario;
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
    setCachedData(cacheKey, typed);
    setPerfil(typed);
    return typed;
  };

  const updateAvatar = async (file: File) => {
    if (!user) return;

    const fileExt = file.name.split(".").pop();
    const filePath = `${user.id}-${Math.random()}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, file);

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
