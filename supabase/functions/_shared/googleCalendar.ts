import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_CALENDAR_API = "https://www.googleapis.com/calendar/v3";
const GOOGLE_EVENT_ID_REGEX = /^[a-zA-Z0-9_-]{1,1024}$/;

function validateGoogleEventId(googleEventId: string): string {
  if (!GOOGLE_EVENT_ID_REGEX.test(googleEventId)) {
    throw new Error("google_event_id inválido");
  }
  return encodeURIComponent(googleEventId);
}

export interface EventoBroto {
  id: string;
  titulo: string;
  data: string; // YYYY-MM-DD
  hora?: string | null; // HH:MM ou HH:MM:SS
  duracao_minutos?: number;
  cor?: string;
  google_event_id?: string | null;
  descricao?: string;
  local?: string;
  convidados?: string[];
  videoconferencia_ativa?: boolean;
  anexo_url?: string;
  disponibilidade?: "ocupado" | "livre";
  visibilidade?: "padrao" | "particular" | "publico";
  notificacao_minutos?: number;
}

/** Mapa simples de hex aproximado para colorId do Google Calendar (1-11). */
export function googleColorIdFromHex(hex?: string): string {
  if (!hex) return "1";
  const colorMap: Record<string, string> = {
    "#E76F51": "6", // Tomato
    "#2A9D8F": "2", // Sage
    "#457B9D": "9", // Blueberry
    "#8338EC": "3", // Grape
    "#F15BB5": "4", // Flamingo
  };
  return colorMap[hex.toUpperCase()] || colorMap[hex] || "1";
}

/** Converte um evento Broto para o payload da Google Calendar API. */
export function toGoogleEvent(evento: EventoBroto): Record<string, unknown> {
  const hasTime = Boolean(evento.hora && evento.hora.trim() !== "");
  const horaLimpa = hasTime ? evento.hora!.slice(0, 5) : null;

  const fullDescription = [
    evento.descricao?.trim(),
    evento.anexo_url?.trim() ? `Anexo Google Drive: ${evento.anexo_url.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const extraFields: Record<string, unknown> = {};
  if (fullDescription) extraFields.description = fullDescription;
  if (evento.local?.trim()) extraFields.location = evento.local.trim();
  if (evento.convidados && evento.convidados.length > 0) {
    extraFields.attendees = evento.convidados
      .map((email) => email.trim())
      .filter((email) => email.includes("@"))
      .map((email) => ({ email }));
  }
  if (evento.disponibilidade === "livre") {
    extraFields.transparency = "transparent";
  } else if (evento.disponibilidade === "ocupado") {
    extraFields.transparency = "opaque";
  }
  if (evento.visibilidade === "particular") {
    extraFields.visibility = "private";
  } else if (evento.visibilidade === "publico") {
    extraFields.visibility = "public";
  }
  if (typeof evento.notificacao_minutos === "number") {
    extraFields.reminders = {
      useDefault: false,
      overrides: [{ method: "popup", minutes: evento.notificacao_minutos }],
    };
  }
  if (evento.videoconferencia_ativa) {
    extraFields.conferenceData = {
      createRequest: {
        requestId: `${evento.id}_${Date.now()}`,
        conferenceSolutionKey: { type: "hangoutsMeet" },
      },
    };
  }

  if (hasTime && horaLimpa) {
    const startDateTime = `${evento.data}T${horaLimpa}:00`;
    const duracaoMin =
      evento.duracao_minutos && evento.duracao_minutos > 0 ? evento.duracao_minutos : 60;
    const endDate = new Date(`${evento.data}T${horaLimpa}:00`);
    endDate.setMinutes(endDate.getMinutes() + duracaoMin);
    const pad = (n: number) => String(n).padStart(2, "0");
    const endDateTime = `${endDate.getFullYear()}-${pad(endDate.getMonth() + 1)}-${pad(
      endDate.getDate()
    )}T${pad(endDate.getHours())}:${pad(endDate.getMinutes())}`;

    return {
      summary: evento.titulo,
      start: { dateTime: startDateTime, timeZone: "America/Sao_Paulo" },
      end: { dateTime: `${endDateTime}:00`, timeZone: "America/Sao_Paulo" },
      colorId: googleColorIdFromHex(evento.cor),
      ...extraFields,
      extendedProperties: {
        private: { broto_id: evento.id },
      },
    };
  }

  const nextDay = new Date(evento.data + "T12:00:00");
  nextDay.setDate(nextDay.getDate() + 1);
  const nextDayStr = nextDay.toISOString().slice(0, 10);

  return {
    summary: evento.titulo,
    start: { date: evento.data },
    end: { date: nextDayStr },
    colorId: googleColorIdFromHex(evento.cor),
    ...extraFields,
    extendedProperties: {
      private: { broto_id: evento.id },
    },
  };
}

/** Obtém um access_token válido do Google, renovando via refresh_token se necessário. */
export async function getValidAccessToken(
  supabase: SupabaseClient,
  usuarioId: string
): Promise<string> {
  const { data: integracao, error } = await supabase
    .from("integracoes_google_agenda")
    .select("access_token, refresh_token, token_expira_em")
    .eq("usuario_id", usuarioId)
    .eq("ativo", true)
    .single();

  if (error || !integracao) throw new Error("Integração Google não encontrada.");

  const expira = new Date(integracao.token_expira_em).getTime();
  const agora = Date.now();
  const margemMs = 5 * 60 * 1000;

  if (expira - agora > margemMs) {
    return integracao.access_token;
  }

  const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID") || "";
  const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET") || "";
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
    throw new Error("Credenciais OAuth do Google não configuradas no servidor.");
  }

  const refreshRes = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: integracao.refresh_token,
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
    }),
  });

  if (!refreshRes.ok) {
    const errBody = await refreshRes.text();
    console.error("Falha ao renovar token Google:", errBody);
    throw new Error("Falha ao renovar access_token do Google.");
  }

  const refreshData = await refreshRes.json();
  const newAccessToken = refreshData.access_token;
  const newExpiresIn = refreshData.expires_in || 3600;
  const newTokenExpiraEm = new Date(Date.now() + newExpiresIn * 1000).toISOString();

  await supabase
    .from("integracoes_google_agenda")
    .update({
      access_token: newAccessToken,
      token_expira_em: newTokenExpiraEm,
    })
    .eq("usuario_id", usuarioId);

  return newAccessToken;
}

export async function hasActiveGoogleIntegration(
  supabase: SupabaseClient,
  usuarioId: string
): Promise<boolean> {
  const { data } = await supabase
    .from("integracoes_google_agenda")
    .select("id")
    .eq("usuario_id", usuarioId)
    .eq("ativo", true)
    .maybeSingle();
  return Boolean(data?.id);
}

export async function syncCreateToGoogle(
  supabase: SupabaseClient,
  usuarioId: string,
  evento: EventoBroto
): Promise<{ google_event_id: string }> {
  const accessToken = await getValidAccessToken(supabase, usuarioId);
  const googleEvent = toGoogleEvent(evento);
  const querySuffix = evento.videoconferencia_ativa ? "?conferenceDataVersion=1" : "";

  const res = await fetch(`${GOOGLE_CALENDAR_API}/calendars/primary/events${querySuffix}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(googleEvent),
  });

  if (!res.ok) {
    const errBody = await res.text();
    console.error("Erro ao criar evento no Google:", errBody);
    throw new Error("Erro ao criar evento no Google Calendar");
  }

  const created = await res.json();
  const googleEventId = created.id as string;

  await supabase
    .from("eventos_calendario")
    .update({
      google_event_id: googleEventId,
      sincronizado_em: new Date().toISOString(),
    })
    .eq("id", evento.id)
    .eq("usuario_id", usuarioId);

  return { google_event_id: googleEventId };
}

export async function syncUpdateToGoogle(
  supabase: SupabaseClient,
  usuarioId: string,
  evento: EventoBroto
): Promise<void> {
  if (!evento.google_event_id) {
    throw new Error("google_event_id ausente");
  }
  const safeEventId = validateGoogleEventId(evento.google_event_id);
  const accessToken = await getValidAccessToken(supabase, usuarioId);
  const googleEvent = toGoogleEvent(evento);

  const res = await fetch(
    `${GOOGLE_CALENDAR_API}/calendars/primary/events/${safeEventId}`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(googleEvent),
    }
  );

  if (!res.ok) {
    const errBody = await res.text();
    console.error("Erro ao atualizar evento no Google:", errBody);
    throw new Error("Erro ao atualizar evento no Google Calendar");
  }

  await supabase
    .from("eventos_calendario")
    .update({ sincronizado_em: new Date().toISOString() })
    .eq("id", evento.id)
    .eq("usuario_id", usuarioId);
}

export async function syncDeleteToGoogle(
  supabase: SupabaseClient,
  usuarioId: string,
  googleEventId: string
): Promise<void> {
  if (!googleEventId) throw new Error("google_event_id ausente");
  const safeEventId = validateGoogleEventId(googleEventId);
  const accessToken = await getValidAccessToken(supabase, usuarioId);

  const res = await fetch(
    `${GOOGLE_CALENDAR_API}/calendars/primary/events/${safeEventId}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!res.ok && res.status !== 404) {
    const errBody = await res.text();
    console.error("Erro ao deletar evento no Google:", errBody);
    throw new Error("Erro ao deletar evento no Google Calendar");
  }
}

export async function pullFromGoogle(
  supabase: SupabaseClient,
  usuarioId: string
): Promise<{ importados: number; total_google: number }> {
  const accessToken = await getValidAccessToken(supabase, usuarioId);

  const timeMin = new Date();
  timeMin.setDate(timeMin.getDate() - 60);
  const timeMax = new Date();
  timeMax.setFullYear(timeMax.getFullYear() + 1);

  const listUrl = new URL(`${GOOGLE_CALENDAR_API}/calendars/primary/events`);
  listUrl.searchParams.set("timeMin", timeMin.toISOString());
  listUrl.searchParams.set("timeMax", timeMax.toISOString());
  listUrl.searchParams.set("singleEvents", "true");
  listUrl.searchParams.set("orderBy", "startTime");
  listUrl.searchParams.set("maxResults", "250");

  const listRes = await fetch(listUrl.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!listRes.ok) {
    const errBody = await listRes.text();
    console.error("Erro ao listar eventos do Google:", errBody);
    throw new Error("Erro ao listar eventos do Google Calendar");
  }

  const listData = await listRes.json();
  const googleEvents = listData.items || [];

  const { data: eventosExistentes } = await supabase
    .from("eventos_calendario")
    .select("google_event_id")
    .eq("usuario_id", usuarioId)
    .not("google_event_id", "is", null);

  const idsExistentes = new Set(
    (eventosExistentes || []).map((e: { google_event_id: string }) => e.google_event_id)
  );

  const novos = googleEvents.filter(
    (ge: { id: string; extendedProperties?: { private?: { broto_id?: string } } }) => {
      const brotoId = ge.extendedProperties?.private?.broto_id;
      if (brotoId) return false;
      if (idsExistentes.has(ge.id)) return false;
      return true;
    }
  );

  let importados = 0;
  for (const ge of novos) {
    const isDateTime = Boolean(ge.start?.dateTime);
    const dataStr = isDateTime ? ge.start.dateTime.slice(0, 10) : ge.start?.date;
    const horaStr = isDateTime && ge.start?.dateTime ? ge.start.dateTime.slice(11, 16) : undefined;

    if (!dataStr) continue;

    const { error: insertError } = await supabase.from("eventos_calendario").insert({
      usuario_id: usuarioId,
      titulo: ge.summary || "(Sem título)",
      data: dataStr,
      hora: horaStr || null,
      cor: "#808080",
      tipo: "Work Blocks",
      origem: "manual",
      google_event_id: ge.id,
      sincronizado_em: new Date().toISOString(),
    });

    if (!insertError) importados++;
  }

  return { importados, total_google: googleEvents.length };
}
