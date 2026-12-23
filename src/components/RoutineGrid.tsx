import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useConfiguracoes } from "../hooks/useConfiguracoes";
import { useGoogleAgenda } from "../hooks/useGoogleAgenda";
import { useEventosCalendario } from "../hooks/useEventosCalendario";
import {
  Plus,
  X,
  Calendar,
  CheckCircle2,
  Check,
  Loader2,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Card } from "./Card";
import { RoutineCreationModal } from "./RoutineCreationModal";
import { useDialog } from "../hooks/useDialog";
import type { EventoRotina } from "../types/database";
import { useSensorial } from "../contexts/SensorialContext";
import {
  PASTEL_SWATCHES,
  PASTEL_GREEN_UNIFIED,
  getPastelStyle,
} from "../utils/pastelColors";

const COLORS = PASTEL_SWATCHES;

const DAYS_OF_WEEK = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

const SNAP_MINUTES = 15;
const SLOT_HEIGHT_PX = 58;

interface ResizeState {
  eventId: string;
  edge: "bottom" | "top";
  startY: number;
  initialStartMin: number;
  initialEndClockMin: number;
  currentStartMin: number;
  currentEndClockMin: number;
}

const formatDateYYYYMMDD = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const formatMinToTime = (totalMin: number) => {
  const normalized = ((totalMin % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

const formatWeekRange = (start: Date, end: Date) => {
  const startDay = start.getDate();
  const endDay = end.getDate();
  const startMonth = start.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
  const endMonth = end.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
  const startYear = start.getFullYear();
  const endYear = end.getFullYear();

  if (startYear !== endYear) {
    return `${startDay} de ${startMonth} de ${startYear} – ${endDay} de ${endMonth} de ${endYear}`;
  }
  if (startMonth !== endMonth) {
    return `${startDay} de ${startMonth} – ${endDay} de ${endMonth} de ${startYear}`;
  }
  return `${startDay} a ${endDay} de ${startMonth} de ${startYear}`;
};

// Helper para obter as tags da semana ativa, com fallback para formato legado no root na semana atual
const getWeekTags = (
  allTags: any,
  weekStartStr: string,
  isCurrentWeek: boolean
): Record<number, { nome: string; cor: string }> => {
  if (!allTags || typeof allTags !== "object") return {};
  if (allTags[weekStartStr] && typeof allTags[weekStartStr] === "object") {
    return allTags[weekStartStr];
  }
  // Se for a semana atual e existirem chaves legadas no root (0..6)
  if (isCurrentWeek) {
    const legacy: Record<number, { nome: string; cor: string }> = {};
    let foundLegacy = false;
    for (let i = 0; i < 7; i++) {
      if (allTags[i] && allTags[i].nome) {
        legacy[i] = allTags[i];
        foundLegacy = true;
      }
    }
    if (foundLegacy) return legacy;
  }
  return {};
};

export const RoutineGrid: React.FC = () => {
  const { config, updateConfig } = useConfiguracoes();
  const { poucasCoresAtivo } = useSensorial();
  const {
    integrado,
    emailGoogle,
    carregando: googleCarregando,
    conectando,
    conectar,
    callSync,
  } = useGoogleAgenda();
  const {
    eventos: eventosCalendario,
    createEvento,
    updateEvento,
    deleteEvento,
    pullFromGoogle,
  } = useEventosCalendario();
  
  const [weekOffset, setWeekOffset] = useState(0);
  const [editingDay, setEditingDay] = useState<number | null>(null);
  const [tagName, setTagName] = useState("");
  const [tagColor, setTagColor] = useState(COLORS[0]);
  // Célula que recebe o Tab na grade; as setas movem o foco entre as demais.
  const [activeCell, setActiveCell] = useState({ day: 0, idx: 0 });
  const tagDialogRef = useRef<HTMLDivElement>(null);
  useDialog(tagDialogRef, editingDay !== null, () => setEditingDay(null));

  const [isDragging, setIsDragging] = useState(false);
  const [selectionStart, setSelectionStart] = useState<{ day: number, min: number } | null>(null);
  const [selectionCurrent, setSelectionCurrent] = useState<{ day: number, min: number } | null>(null);
  
  const [editingEvent, setEditingEvent] = useState<Partial<EventoRotina> | null>(null);
  const [sincronizando, setSincronizando] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Estado de redimensionamento estilo Google Agenda (arrastar borda + efeito imã de 15 min)
  const [resizingEvent, setResizingEvent] = useState<ResizeState | null>(null);
  const resizingRef = useRef<ResizeState | null>(null);
  const justResizedRef = useRef<boolean>(false);

  // Minuto atual do dia para a linha em tempo real
  const [currentTimeMin, setCurrentTimeMin] = useState(() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  });

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTimeMin(now.getHours() * 60 + now.getMinutes());
    };
    updateTime();
    const intervalId = setInterval(updateTime, 60000);
    return () => clearInterval(intervalId);
  }, []);

  const syncingRoutineIdsRef = useRef<Set<string>>(new Set());

  const today = useMemo(() => new Date(), []);
  const todayDayIndex = today.getDay();

  // Início e fim da semana selecionada
  const selectedWeekStart = useMemo(() => {
    return new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - todayDayIndex + weekOffset * 7
    );
  }, [today, todayDayIndex, weekOffset]);

  const selectedWeekEnd = useMemo(() => {
    return new Date(
      selectedWeekStart.getFullYear(),
      selectedWeekStart.getMonth(),
      selectedWeekStart.getDate() + 6
    );
  }, [selectedWeekStart]);

  const selectedWeekStartStr = useMemo(
    () => formatDateYYYYMMDD(selectedWeekStart),
    [selectedWeekStart]
  );

  const getDateForDayIndex = useCallback(
    (dayIndex: number) => {
      return new Date(
        selectedWeekStart.getFullYear(),
        selectedWeekStart.getMonth(),
        selectedWeekStart.getDate() + dayIndex
      );
    },
    [selectedWeekStart]
  );

  const getDateStrForDayIndex = useCallback(
    (dayIndex: number) => {
      return formatDateYYYYMMDD(getDateForDayIndex(dayIndex));
    },
    [getDateForDayIndex]
  );

  // Sincroniza atividades manuais da semana selecionada que ainda não possuem google_event_id quando conectado
  const pushUnsyncedRoutineEvents = useCallback(async () => {
    if (!integrado || !config) return;
    const intervalMin = config.intervalo_rotina_minutos || 60;
    const allEvents = config.eventos_rotina_semanal || [];
    const unsynced = allEvents.filter(
      (e) =>
        e.semana_inicio === selectedWeekStartStr &&
        !e.google_event_id &&
        e.origem !== "google" &&
        !syncingRoutineIdsRef.current.has(e.id)
    );
    if (unsynced.length === 0) return;

    let updatedAny = false;
    const updatedList = [...allEvents];

    for (const ev of unsynced) {
      syncingRoutineIdsRef.current.add(ev.id);
      try {
        const res = await callSync({
          action: "create",
          evento: {
            id: ev.id,
            titulo: ev.titulo,
            data: getDateStrForDayIndex(ev.dia),
            hora: formatMinToTime(ev.inicio_minutos),
            duracao_minutos: ev.fim_minutos - ev.inicio_minutos + intervalMin,
            cor: ev.cor,
          },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.google_event_id) {
            const idx = updatedList.findIndex((item) => item.id === ev.id);
            if (idx !== -1) {
              updatedList[idx] = {
                ...updatedList[idx],
                google_event_id: data.google_event_id,
              };
              updatedAny = true;
            }
          }
        }
      } catch (err) {
        console.error("Erro ao sincronizar atividade da rotina com Google:", err);
      } finally {
        syncingRoutineIdsRef.current.delete(ev.id);
      }
    }

    if (updatedAny) {
      await updateConfig({ eventos_rotina_semanal: updatedList });
    }
  }, [integrado, config, selectedWeekStartStr, callSync, getDateStrForDayIndex, updateConfig]);

  useEffect(() => {
    if (integrado) {
      pushUnsyncedRoutineEvents();
    }
  }, [integrado, pushUnsyncedRoutineEvents]);

  const handleSyncGoogle = async () => {
    setSincronizando(true);
    try {
      await pullFromGoogle();
      await pushUnsyncedRoutineEvents();
    } catch (err) {
      console.error("Erro ao sincronizar com Google Agenda:", err);
    } finally {
      setSincronizando(false);
    }
  };

  const startHourStr = config?.horario_inicio_dia || "08:00";
  const endHourStr = config?.horario_fim_dia || "18:00";
  const interval = config?.intervalo_rotina_minutos || 60;

  const parseTime = (timeStr: string) => {
    const [h, m] = timeStr.split(":").map(Number);
    return h * 60 + m;
  };

  const startTimeMin = parseTime(startHourStr);
  let endTimeMin = parseTime(endHourStr);
  if (endTimeMin <= startTimeMin) endTimeMin += 24 * 60;

  const allRoutineEvents: EventoRotina[] = config?.eventos_rotina_semanal || [];
  const eventos: EventoRotina[] = allRoutineEvents.filter(
    (e) => e.semana_inicio === selectedWeekStartStr
  );

  // Ref com contexto atualizado para o listener de redimensionamento ("Soltou, tá salvo")
  const resizeContextRef = useRef({
    interval,
    startTimeMin,
    endTimeMin,
    allRoutineEvents,
    eventosCalendario,
    integrado,
    selectedWeekStartStr,
    updateConfig,
    updateEvento,
    callSync,
    getDateStrForDayIndex,
  });

  useEffect(() => {
    resizeContextRef.current = {
      interval,
      startTimeMin,
      endTimeMin,
      allRoutineEvents,
      eventosCalendario,
      integrado,
      selectedWeekStartStr,
      updateConfig,
      updateEvento,
      callSync,
      getDateStrForDayIndex,
    };
  });

  const isResizingActive = Boolean(resizingEvent);

  // Listeners globais para o arraste de redimensionamento com efeito imã de 15 em 15 minutos
  useEffect(() => {
    if (!isResizingActive) return;

    const handleGlobalMouseMove = (e: MouseEvent) => {
      const current = resizingRef.current;
      if (!current) return;

      const {
        interval: curInterval,
        startTimeMin: curStartMin,
        endTimeMin: curEndMin,
      } = resizeContextRef.current;

      // 2. O Arrastão: diferença em pixels entre onde o mouse está agora e onde começou
      const deltaY = e.clientY - current.startY;
      const rawDeltaMinutes = (deltaY / SLOT_HEIGHT_PX) * curInterval;

      // 3. O "Efeito Imã": saltos de 15 em 15 minutos para não quebrar o horário
      const snappedDeltaMinutes =
        Math.round(rawDeltaMinutes / SNAP_MINUTES) * SNAP_MINUTES;

      let newStartMin = current.initialStartMin;
      let newEndClockMin = current.initialEndClockMin;

      if (current.edge === "bottom") {
        newEndClockMin = current.initialEndClockMin + snappedDeltaMinutes;
        newEndClockMin = Math.max(
          current.initialStartMin + SNAP_MINUTES,
          newEndClockMin
        );
        newEndClockMin = Math.min(curEndMin, newEndClockMin);
      } else {
        newStartMin = current.initialStartMin + snappedDeltaMinutes;
        newStartMin = Math.min(
          current.initialEndClockMin - SNAP_MINUTES,
          newStartMin
        );
        newStartMin = Math.max(curStartMin, newStartMin);
      }

      if (
        newStartMin !== current.currentStartMin ||
        newEndClockMin !== current.currentEndClockMin
      ) {
        const nextState: ResizeState = {
          ...current,
          currentStartMin: newStartMin,
          currentEndClockMin: newEndClockMin,
        };
        resizingRef.current = nextState;
        setResizingEvent(nextState);
      }
    };

    // 4. O "Soltou, tá salvo": desliga o rastreador e salva no banco/Google Agenda
    const handleGlobalMouseUp = async () => {
      const finished = resizingRef.current;
      resizingRef.current = null;
      setResizingEvent(null);
      justResizedRef.current = true;
      setTimeout(() => {
        justResizedRef.current = false;
      }, 150);

      if (!finished) return;

      if (
        finished.currentStartMin === finished.initialStartMin &&
        finished.currentEndClockMin === finished.initialEndClockMin
      ) {
        return;
      }

      const {
        interval: curInterval,
        allRoutineEvents: curAllEvents,
        eventosCalendario: curCalEvents,
        integrado: curIntegrado,
        selectedWeekStartStr: curWeekStr,
        updateConfig: curUpdateConfig,
        updateEvento: curUpdateEvento,
        callSync: curCallSync,
        getDateStrForDayIndex: curGetDateStr,
      } = resizeContextRef.current;

      const newInicioMinutos = finished.currentStartMin;
      const newFimMinutos = finished.currentEndClockMin - curInterval;
      const duracaoMin = finished.currentEndClockMin - finished.currentStartMin;

      const existingRoutineEvent = curAllEvents.find(
        (ev) => ev.id === finished.eventId
      );

      if (existingRoutineEvent) {
        const updatedEvent: EventoRotina = {
          ...existingRoutineEvent,
          inicio_minutos: newInicioMinutos,
          fim_minutos: newFimMinutos,
        };
        const updatedAll = curAllEvents.map((ev) =>
          ev.id === updatedEvent.id ? updatedEvent : ev
        );

        try {
          await curUpdateConfig({ eventos_rotina_semanal: updatedAll });

          if (curIntegrado && updatedEvent.google_event_id) {
            const eventDateStr = curGetDateStr(updatedEvent.dia);
            const startTimeHHMM = formatMinToTime(updatedEvent.inicio_minutos);
            curCallSync({
              action: "update",
              evento: {
                id: updatedEvent.id,
                titulo: updatedEvent.titulo,
                data: eventDateStr,
                hora: startTimeHHMM,
                duracao_minutos: duracaoMin,
                cor: updatedEvent.cor,
                google_event_id: updatedEvent.google_event_id,
              },
            }).catch((err) =>
              console.error(
                "Erro ao atualizar horário da atividade no Google Agenda:",
                err
              )
            );
          }
        } catch (err) {
          console.error("Erro ao salvar novo horário da atividade:", err);
        }
      } else if (finished.eventId.startsWith("cal_")) {
        const calId = finished.eventId.replace(/^cal_/, "");
        const calEv = curCalEvents.find((e) => e.id === calId);
        if (calEv) {
          const dayIdx = DAYS_OF_WEEK.findIndex(
            (_, idx) => curGetDateStr(idx) === calEv.data
          );
          const promotedEvent: EventoRotina = {
            id: calEv.id,
            dia: dayIdx !== -1 ? dayIdx : 0,
            inicio_minutos: newInicioMinutos,
            fim_minutos: newFimMinutos,
            titulo: calEv.titulo,
            cor: calEv.cor && calEv.cor !== "#808080" ? calEv.cor : "#457B9D",
            semana_inicio: curWeekStr,
            google_event_id: calEv.google_event_id,
            origem: "google",
          };
          const updatedAll = [...curAllEvents, promotedEvent];
          try {
            await curUpdateConfig({ eventos_rotina_semanal: updatedAll });
            if (newInicioMinutos !== finished.initialStartMin) {
              await curUpdateEvento(calEv.id, {
                hora: formatMinToTime(newInicioMinutos),
              });
            }
            if (curIntegrado && calEv.google_event_id) {
              curCallSync({
                action: "update",
                evento: {
                  id: calEv.id,
                  titulo: calEv.titulo,
                  data: calEv.data,
                  hora: formatMinToTime(newInicioMinutos),
                  duracao_minutos: duracaoMin,
                  cor: promotedEvent.cor,
                  google_event_id: calEv.google_event_id,
                },
              }).catch((err) =>
                console.error(
                  "Erro ao atualizar duração no Google Agenda:",
                  err
                )
              );
            }
          } catch (err) {
            console.error(
              "Erro ao salvar evento sincronizado redimensionado:",
              err
            );
          }
        }
      }
    };

    window.addEventListener("mousemove", handleGlobalMouseMove);
    window.addEventListener("mouseup", handleGlobalMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleGlobalMouseMove);
      window.removeEventListener("mouseup", handleGlobalMouseUp);
    };
  }, [isResizingActive]);

  if (!config) return null;

  // Tags isoladas por semana
  const activeTags = getWeekTags(
    config.tags_rotina_semanal,
    selectedWeekStartStr,
    weekOffset === 0
  );

  const timeSlots: string[] = [];
  for (let current = startTimeMin; current < endTimeMin; current += interval) {
    const h = Math.floor((current % (24 * 60)) / 60);
    const m = current % 60;
    timeSlots.push(`${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`);
  }

  const handleSaveTag = async () => {
    if (editingDay === null) return;
    const rawAll = { ...(config.tags_rotina_semanal || {}) };
    const currentWeekTags = { ...activeTags };

    if (tagName.trim() === "") {
      delete currentWeekTags[editingDay];
    } else {
      currentWeekTags[editingDay] = { nome: tagName.trim(), cor: tagColor };
    }

    // Se existirem chaves legadas no root (0..6), limpamos para não sobrepor outras semanas
    for (let i = 0; i < 7; i++) {
      delete rawAll[i];
    }

    (rawAll as Record<string, unknown>)[selectedWeekStartStr] = currentWeekTags;

    try {
      await updateConfig({ tags_rotina_semanal: rawAll });
      setEditingDay(null);
    } catch (err) {
      console.error("Erro ao salvar palavra-chave:", err);
    }
  };

  const openTagEditor = (dayIndex: number) => {
    setEditingDay(dayIndex);
    const existing = activeTags[dayIndex];
    if (existing) {
      setTagName(existing.nome);
      setTagColor(existing.cor);
    } else {
      setTagName("");
      setTagColor(COLORS[0]);
    }
  };

  // 1. O Clique (O "Segura aqui"): inicia o modo de redimensionamento na borda
  const handleResizeStart = (
    evento: EventoRotina,
    edge: "bottom" | "top",
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    e.preventDefault();

    const initialStartMin = evento.inicio_minutos;
    const initialEndClockMin = evento.fim_minutos + interval;

    const initialState: ResizeState = {
      eventId: evento.id,
      edge,
      startY: e.clientY,
      initialStartMin,
      initialEndClockMin,
      currentStartMin: initialStartMin,
      currentEndClockMin: initialEndClockMin,
    };

    resizingRef.current = initialState;
    setResizingEvent(initialState);
  };

  const handleMouseDown = (day: number, min: number, e: React.MouseEvent) => {
    if (resizingRef.current) return;
    if (e.ctrlKey || e.metaKey) {
      setIsDragging(true);
      setSelectionStart({ day, min });
      setSelectionCurrent({ day, min });
    } else {
      setIsDragging(true);
      setSelectionStart({ day, min });
      setSelectionCurrent({ day, min });
    }
  };

  const handleMouseEnter = (day: number, min: number) => {
    if (isDragging && selectionStart) {
      if (day === selectionStart.day) {
        setSelectionCurrent({ day, min });
      }
    }
  };

  const openNewEvent = (day: number, start: number, end: number) => {
    setEditingEvent({
      dia: day,
      inicio_minutos: start,
      fim_minutos: end,
      titulo: "",
      cor: "#E76F51",
      categoria_rotina: "evento",
      repeticao: "nao_repete",
      disponibilidade: "ocupado",
      visibilidade: "padrao",
      notificacao_minutos: 30,
      lista_tarefa: "Minhas tarefas",
    });
  };

  const handleCellKeyDown = (day: number, idx: number, e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const min = startTimeMin + idx * interval;
      openNewEvent(day, min, min);
      return;
    }
    const moves: Record<string, [number, number]> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    const nextDay = day + move[0];
    const nextIdx = idx + move[1];
    const next = e.currentTarget
      .closest("[data-routine-grid]")
      ?.querySelector<HTMLElement>(`[data-cell="${nextDay}-${nextIdx}"]`);
    next?.focus();
  };

  const handleMouseUp = () => {
    if (isDragging && selectionStart && selectionCurrent) {
      setIsDragging(false);
      const start = Math.min(selectionStart.min, selectionCurrent.min);
      const end = Math.max(selectionStart.min, selectionCurrent.min);
      
      openNewEvent(selectionStart.day, start, end);
      
      setSelectionStart(null);
      setSelectionCurrent(null);
    }
  };

  const handleSaveEvent = async () => {
    if (!editingEvent || !editingEvent.titulo?.trim()) return;

    const categoria = editingEvent.categoria_rotina || "evento";

    // Caso seja um evento importado do calendário/Google (prefixo cal_)
    if (editingEvent.id?.startsWith("cal_")) {
      const calId = editingEvent.id.replace(/^cal_/, "");
      const calEv = eventosCalendario.find((e) => e.id === calId);
      const newInicio = editingEvent.inicio_minutos ?? startTimeMin;
      const newFim = editingEvent.fim_minutos ?? newInicio;
      const duracaoMin = Math.max(SNAP_MINUTES, newFim - newInicio + interval);

      try {
        await updateEvento(calId, {
          titulo: editingEvent.titulo.trim(),
          cor: editingEvent.cor || COLORS[0],
          hora: formatMinToTime(newInicio),
        });

        // Promove/atualiza também na rotina semanal para preservar a duração customizada
        const promoted: EventoRotina = {
          id: calId,
          dia: editingEvent.dia ?? 0,
          inicio_minutos: newInicio,
          fim_minutos: newFim,
          titulo: editingEvent.titulo.trim(),
          cor: editingEvent.cor || COLORS[0],
          semana_inicio: selectedWeekStartStr,
          google_event_id: calEv?.google_event_id,
          origem: "google",
          categoria_rotina: categoria,
          calendario_event_id: calId,
          convidados: editingEvent.convidados,
          videoconferencia_ativa: editingEvent.videoconferencia_ativa,
          meet_url: editingEvent.meet_url,
          local: editingEvent.local,
          descricao: editingEvent.descricao,
          anexo_url: editingEvent.anexo_url,
          repeticao: editingEvent.repeticao,
          prazo_data: editingEvent.prazo_data,
          lista_tarefa: editingEvent.lista_tarefa,
          disponibilidade: editingEvent.disponibilidade,
          visibilidade: editingEvent.visibilidade,
          notificacao_minutos: editingEvent.notificacao_minutos,
        };
        const existsIdx = allRoutineEvents.findIndex((e) => e.id === calId);
        const updatedAll =
          existsIdx !== -1
            ? allRoutineEvents.map((e) => (e.id === calId ? promoted : e))
            : [...allRoutineEvents, promoted];
        await updateConfig({ eventos_rotina_semanal: updatedAll });

        if (integrado && calEv?.google_event_id) {
          callSync({
            action: "update",
            evento: {
              id: calId,
              titulo: promoted.titulo,
              data: getDateStrForDayIndex(promoted.dia),
              hora: formatMinToTime(newInicio),
              duracao_minutos: duracaoMin,
              cor: promoted.cor,
              google_event_id: calEv.google_event_id,
              descricao: promoted.descricao,
              local: promoted.local,
              convidados: promoted.convidados,
              videoconferencia_ativa: promoted.videoconferencia_ativa,
              anexo_url: promoted.anexo_url,
              disponibilidade: promoted.disponibilidade,
              visibilidade: promoted.visibilidade,
              notificacao_minutos: promoted.notificacao_minutos,
            },
          }).catch((err) =>
            console.error("Erro ao sincronizar evento no Google Agenda:", err)
          );
        }

        setEditingEvent(null);
      } catch (err) {
        console.error("Erro ao atualizar evento sincronizado:", err);
      }
      return;
    }

    const isUpdate = Boolean(editingEvent.id);
    const startMin = editingEvent.inicio_minutos ?? startTimeMin;
    const endMin =
      editingEvent.fim_minutos !== undefined
        ? Math.max(startMin + SNAP_MINUTES - interval, editingEvent.fim_minutos)
        : startMin;

    const eventDateStr = getDateStrForDayIndex(editingEvent.dia ?? 0);
    const startTimeHHMM = formatMinToTime(startMin);
    let calendarioEventId = editingEvent.calendario_event_id;

    // Se a aba selecionada for "evento", além do Quadro de Rotina salva também no Calendário no dia selecionado
    if (categoria === "evento") {
      try {
        if (calendarioEventId) {
          await updateEvento(calendarioEventId, {
            titulo: editingEvent.titulo.trim(),
            data: eventDateStr,
            hora: startTimeHHMM,
            cor: editingEvent.cor || "#E76F51",
          });
        } else {
          const createdCal = await createEvento(
            {
              titulo: editingEvent.titulo.trim(),
              data: eventDateStr,
              hora: startTimeHHMM,
              cor: editingEvent.cor || "#E76F51",
              tipo: "Work Blocks",
              origem: "manual",
            },
            { skipGoogleSync: true }
          );
          if (createdCal?.id) {
            calendarioEventId = createdCal.id;
          }
        }
      } catch (calErr) {
        console.error("Erro ao salvar evento também no calendário:", calErr);
      }
    } else if (categoria === "tarefa" && calendarioEventId) {
      // Caso tenha sido alterado de Evento para Tarefa, remove do Calendário
      try {
        await deleteEvento(calendarioEventId);
        calendarioEventId = undefined;
      } catch (calErr) {
        console.error("Erro ao remover evento convertido em tarefa do calendário:", calErr);
      }
    }

    const savedEvent: EventoRotina = {
      id:
        editingEvent.id ||
        (typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : Math.random().toString(36).substring(2, 15)),
      dia: editingEvent.dia ?? 0,
      inicio_minutos: startMin,
      fim_minutos: endMin,
      titulo: editingEvent.titulo.trim(),
      cor: editingEvent.cor || COLORS[0],
      semana_inicio: selectedWeekStartStr,
      google_event_id: editingEvent.google_event_id,
      origem: editingEvent.origem || "manual",
      categoria_rotina: categoria,
      calendario_event_id: calendarioEventId,
      convidados: editingEvent.convidados,
      videoconferencia_ativa: editingEvent.videoconferencia_ativa,
      meet_url: editingEvent.meet_url,
      local: editingEvent.local,
      descricao: editingEvent.descricao,
      anexo_url: editingEvent.anexo_url,
      repeticao: editingEvent.repeticao,
      prazo_data: editingEvent.prazo_data,
      lista_tarefa: editingEvent.lista_tarefa,
      disponibilidade: editingEvent.disponibilidade,
      visibilidade: editingEvent.visibilidade,
      notificacao_minutos: editingEvent.notificacao_minutos,
    };

    let updatedAllEvents = [...allRoutineEvents];
    if (isUpdate) {
      updatedAllEvents = updatedAllEvents.map((e) => (e.id === savedEvent.id ? savedEvent : e));
    } else {
      updatedAllEvents.push(savedEvent);
    }

    try {
      await updateConfig({ eventos_rotina_semanal: updatedAllEvents });
      setEditingEvent(null);

      // Sincronizar automaticamente com Google Agenda se estiver conectado
      if (integrado) {
        const duracaoMin = savedEvent.fim_minutos - savedEvent.inicio_minutos + interval;

        if (isUpdate && savedEvent.google_event_id) {
          callSync({
            action: "update",
            evento: {
              id: savedEvent.calendario_event_id || savedEvent.id,
              titulo: savedEvent.titulo,
              data: eventDateStr,
              hora: startTimeHHMM,
              duracao_minutos: duracaoMin,
              cor: savedEvent.cor,
              google_event_id: savedEvent.google_event_id,
              descricao: savedEvent.descricao,
              local: savedEvent.local,
              convidados: savedEvent.convidados,
              videoconferencia_ativa: savedEvent.videoconferencia_ativa,
              anexo_url: savedEvent.anexo_url,
              disponibilidade: savedEvent.disponibilidade,
              visibilidade: savedEvent.visibilidade,
              notificacao_minutos: savedEvent.notificacao_minutos,
            },
          }).catch((syncErr) =>
            console.error("Erro ao atualizar atividade no Google Agenda:", syncErr)
          );
        } else if (!isUpdate) {
          syncingRoutineIdsRef.current.add(savedEvent.id);
          callSync({
            action: "create",
            evento: {
              id: savedEvent.calendario_event_id || savedEvent.id,
              titulo: savedEvent.titulo,
              data: eventDateStr,
              hora: startTimeHHMM,
              duracao_minutos: duracaoMin,
              cor: savedEvent.cor,
              descricao: savedEvent.descricao,
              local: savedEvent.local,
              convidados: savedEvent.convidados,
              videoconferencia_ativa: savedEvent.videoconferencia_ativa,
              anexo_url: savedEvent.anexo_url,
              disponibilidade: savedEvent.disponibilidade,
              visibilidade: savedEvent.visibilidade,
              notificacao_minutos: savedEvent.notificacao_minutos,
            },
          })
            .then(async (res) => {
              if (res.ok) {
                const data = await res.json();
                if (data.google_event_id) {
                  const updatedWithGoogleId = updatedAllEvents.map((e) =>
                    e.id === savedEvent.id
                      ? { ...e, google_event_id: data.google_event_id }
                      : e
                  );
                  await updateConfig({ eventos_rotina_semanal: updatedWithGoogleId });
                }
              }
            })
            .catch((syncErr) =>
              console.error("Erro ao criar atividade no Google Agenda:", syncErr)
            )
            .finally(() => {
              syncingRoutineIdsRef.current.delete(savedEvent.id);
            });
        }
      }
    } catch (err) {
      console.error("Erro ao salvar evento:", err);
      setSaveError("Não foi possível salvar esta alteração no momento. Tente novamente.");
    }
  };

  const handleDeleteEvent = async (id: string) => {
    if (id.startsWith("cal_")) {
      const calId = id.replace(/^cal_/, "");
      try {
        await deleteEvento(calId);
        setEditingEvent(null);
      } catch (err) {
        console.error("Erro ao remover evento sincronizado:", err);
      }
      return;
    }

    const eventToDelete = allRoutineEvents.find((e) => e.id === id);
    const updatedAllEvents = allRoutineEvents.filter((e) => e.id !== id);
    try {
      await updateConfig({ eventos_rotina_semanal: updatedAllEvents });
      if (eventToDelete?.calendario_event_id) {
        await deleteEvento(eventToDelete.calendario_event_id).catch((e) =>
          console.error("Erro ao remover evento correspondente do calendário:", e)
        );
      }
      setEditingEvent(null);

      if (integrado && eventToDelete?.google_event_id) {
        callSync({
          action: "delete",
          google_event_id: eventToDelete.google_event_id,
        }).catch((syncErr) =>
          console.error("Erro ao remover atividade do Google Agenda:", syncErr)
        );
      }
    } catch (err) {
      console.error("Erro ao remover evento:", err);
    }
  };

  const openEventEditor = (evento: EventoRotina, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingEvent(evento);
  };

  const getTop = (min: number) => ((min - startTimeMin) / interval) * SLOT_HEIGHT_PX;
  const getHeight = (start: number, end: number) =>
    ((end - start + interval) / interval) * SLOT_HEIGHT_PX;

  const renderSelectionForDay = (day: number) => {
    if (!selectionStart || !selectionCurrent || selectionStart.day !== day) return null;
    const start = Math.min(selectionStart.min, selectionCurrent.min);
    const end = Math.max(selectionStart.min, selectionCurrent.min);
    const endClock = end + interval;
    
    return (
      <div 
        className="absolute left-1 right-1 rounded-md px-2 py-1 pointer-events-none shadow-md flex flex-col justify-start overflow-hidden"
        style={{
          top: `${getTop(start)}px`,
          height: `${getHeight(start, end)}px`,
          backgroundColor: PASTEL_GREEN_UNIFIED.bg,
          border: `1.5px solid ${PASTEL_GREEN_UNIFIED.swatch}`,
          color: PASTEL_GREEN_UNIFIED.text,
          zIndex: 15
        }}
      >
        <span className="text-xs font-semibold leading-tight truncate">(Sem título)</span>
        <span className="text-[11px] opacity-90 leading-tight truncate">
          {formatMinToTime(start)} às {formatMinToTime(endClock)}
        </span>
      </div>
    );
  };

  return (
    <Card className="mt-8 flex-1 overflow-hidden flex flex-col">
      {saveError && (
        <div role="alert" className="mb-4 p-3 rounded-lg bg-error-container text-on-error-container text-body-sm flex items-center justify-between gap-2">
          <span>{saveError}</span>
          <button type="button" onClick={() => setSaveError(null)} className="text-xs underline">
            Fechar
          </button>
        </div>
      )}
      {/* Header com Título, Navegação de Semanas e Google Agenda */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <h2 className="text-headline-sm text-on-surface font-sans font-bold">Quadro de Rotina</h2>

          {/* Controles de Navegação de Semana */}
          <div className="flex items-center gap-2 bg-surface-variant/40 rounded-lg p-1 border border-outline-variant">
            <button
              type="button"
              onClick={() => setWeekOffset((prev) => prev - 1)}
              className="min-w-[32px] min-h-[32px] flex items-center justify-center hover:bg-surface-container-high rounded-lg text-on-surface-variant hover:text-on-surface transition-colors"
              title="Semana anterior"
              aria-label="Semana anterior"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <span className="text-label-sm font-medium text-on-surface px-1 min-w-[130px] sm:min-w-[170px] text-center select-none">
              {formatWeekRange(selectedWeekStart, selectedWeekEnd)}
            </span>
            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              disabled={weekOffset === 0}
              className={`min-h-[28px] px-2.5 py-0.5 text-label-sm font-semibold rounded-md transition-colors ${
                weekOffset === 0
                  ? "text-on-surface-variant/40 cursor-not-allowed"
                  : "bg-primary text-on-primary hover:bg-primary-container hover:text-on-primary-container shadow-xs"
              }`}
              title="Voltar para a semana atual"
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => setWeekOffset((prev) => prev + 1)}
              className="min-w-[32px] min-h-[32px] flex items-center justify-center hover:bg-surface-container-high rounded-lg text-on-surface-variant hover:text-on-surface transition-colors"
              title="Próxima semana"
              aria-label="Próxima semana"
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Botão de Integração com Google Agenda */}
        {integrado ? (
          <button
            type="button"
            onClick={handleSyncGoogle}
            disabled={sincronizando}
            title={
              emailGoogle
                ? `Conectado a ${emailGoogle}. Clique para sincronizar agora.`
                : "Clique para sincronizar atividades do Google Agenda"
            }
            className="self-start md:self-auto min-h-[38px] flex items-center gap-2 px-3.5 py-1.5 bg-surface-container hover:bg-surface-container-high border border-outline-variant text-on-surface rounded-lg text-label-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {sincronizando ? (
              <RefreshCw size={15} aria-hidden="true" className="animate-spin text-primary" />
            ) : (
              <CheckCircle2 size={15} aria-hidden="true" className="text-primary" />
            )}
            <span>
              {sincronizando ? "Sincronizando..." : "Google Agenda Conectado"}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={conectar}
            disabled={conectando || googleCarregando}
            className="self-start md:self-auto min-h-[38px] flex items-center gap-2 px-3.5 py-1.5 bg-surface-container hover:bg-surface-container-high border border-outline-variant text-on-surface rounded-lg text-label-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {conectando ? (
              <Loader2 size={15} aria-hidden="true" className="animate-spin text-primary" />
            ) : (
              <Calendar size={15} aria-hidden="true" className="text-primary" />
            )}
            <span>
              {conectando ? "Conectando..." : "Conectar ao Google Agenda"}
            </span>
          </button>
        )}
      </div>

      <div className="overflow-x-auto border border-outline-variant rounded-lg bg-surface relative select-none">
        <div className="min-w-[800px]">
          {/* Header row with Days and Tags */}
          <div className="flex border-b border-outline-variant bg-surface-container-low sticky top-0 z-10">
            <div className="w-16 flex-shrink-0 border-r border-outline-variant" /> 
            {DAYS_OF_WEEK.map((day, index) => {
              const tag = activeTags[index];
              const isToday = weekOffset === 0 && index === todayDayIndex;
              const dayDate = getDateForDayIndex(index);
              const dayNum = dayDate.getDate();

              return (
                <div key={index} className="flex-1 flex flex-col min-w-0 border-r border-outline-variant last:border-r-0 p-2 items-center justify-center">
                  <div className="flex items-center justify-center gap-1.5 mb-2">
                    <span className={`text-label-sm font-semibold text-center text-on-surface ${isToday ? "font-bold text-primary" : ""}`}>
                      {day} <span className="text-[11px] font-normal text-on-surface-variant">({dayNum})</span>
                    </span>
                    {isToday && (
                      <span
                        className="w-2 h-2 rounded-full bg-red-500 flex-shrink-0"
                        title="Dia atual"
                      />
                    )}
                  </div>
                  
                  {tag ? (() => {
                    const tagStyle = getPastelStyle(tag.cor, poucasCoresAtivo);
                    return (
                      <button
                        type="button"
                        onClick={() => openTagEditor(index)}
                        className="group cursor-pointer mx-auto max-w-full inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium truncate hover:brightness-95 transition-all border"
                        style={{ 
                          backgroundColor: tagStyle.bg,
                          borderColor: tagStyle.border,
                          color: tagStyle.text
                        }}
                        title="Editar foco do dia"
                      >
                        <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: tagStyle.swatch }} />
                        <span className="truncate">{tag.nome}</span>
                      </button>
                    );
                  })() : (
                    <button
                      type="button"
                      aria-label={`Adicionar foco de ${day}`}
                      onClick={() => openTagEditor(index)}
                      className="mx-auto flex items-center justify-center w-7 h-7 rounded-full border border-dashed border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary hover:bg-primary-container transition-all"
                      title="Adicionar foco do dia"
                    >
                      <Plus size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Time Grid Wrapper */}
          <div 
            data-routine-grid
            className="flex relative" 
            onMouseLeave={handleMouseUp} 
            onMouseUp={handleMouseUp}
          >
            {/* Time labels column */}
            <div className="w-16 flex-shrink-0 border-r border-outline-variant flex flex-col">
              {timeSlots.map((time, i) => (
                <div key={i} className="h-[58px] border-b border-outline-variant p-2 flex items-center justify-end">
                  <span className="text-[10px] font-medium text-on-surface-variant bg-surface px-1">{time}</span>
                </div>
              ))}
            </div>
            
            {/* Day columns */}
            {DAYS_OF_WEEK.map((_, dayIndex) => {
              const dateStr = getDateStrForDayIndex(dayIndex);
              const isToday = weekOffset === 0 && dayIndex === todayDayIndex;
              const manualDayEvents = eventos.filter((e) => e.dia === dayIndex);

              // Eventos com horário vindos do Google Agenda / Calendário na data correspondente
              const syncedDayEvents: EventoRotina[] = eventosCalendario
                .filter(
                  (ev) =>
                    ev.data === dateStr &&
                    ev.hora &&
                    ev.hora.trim() !== "" &&
                    !eventos.some(
                      (re) =>
                        (ev.google_event_id && re.google_event_id === ev.google_event_id) ||
                        re.calendario_event_id === ev.id ||
                        re.id === ev.id
                    )
                )
                .map((ev) => {
                  const startMin = parseTime(ev.hora!.slice(0, 5));
                  return {
                    id: `cal_${ev.id}`,
                    dia: dayIndex,
                    inicio_minutos: startMin,
                    fim_minutos: startMin,
                    titulo: ev.titulo,
                    cor: ev.cor && ev.cor !== "#808080" ? ev.cor : "#457B9D",
                    semana_inicio: selectedWeekStartStr,
                    google_event_id: ev.google_event_id,
                    origem: "google" as const,
                  };
                });

              const dayEvents = [...manualDayEvents, ...syncedDayEvents];

              // Posição da barra de tempo atual em tempo real (estilo Google Agenda)
              const currentLineTop = ((currentTimeMin - startTimeMin) / interval) * SLOT_HEIGHT_PX;
              const maxGridTop = timeSlots.length * SLOT_HEIGHT_PX;
              const showCurrentTimeLine =
                isToday && currentLineTop >= 0 && currentLineTop <= maxGridTop;
              
              return (
                <div key={dayIndex} className="flex-1 relative border-r border-outline-variant last:border-r-0">
                  {/* Grid Cells (Rows) */}
                  {timeSlots.map((_, timeIdx) => {
                    const cellTimeMin = startTimeMin + timeIdx * interval;
                    const isTabStop =
                      activeCell.day === dayIndex &&
                      Math.min(activeCell.idx, timeSlots.length - 1) === timeIdx;
                    return (
                      <div 
                        key={timeIdx} 
                        role="button"
                        tabIndex={isTabStop ? 0 : -1}
                        data-cell={`${dayIndex}-${timeIdx}`}
                        aria-label={`Criar item na rotina: ${DAYS_OF_WEEK[dayIndex]}, ${formatMinToTime(cellTimeMin)}. Use as setas para mudar de horário ou dia.`}
                        onFocus={() => setActiveCell({ day: dayIndex, idx: timeIdx })}
                        onKeyDown={(e) => handleCellKeyDown(dayIndex, timeIdx, e)}
                        className="h-[58px] border-b border-outline-variant hover:bg-surface-container-lowest transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                        onMouseDown={(e) => handleMouseDown(dayIndex, cellTimeMin, e)}
                        onMouseEnter={() => handleMouseEnter(dayIndex, cellTimeMin)}
                      />
                    );
                  })}

                  {/* Linha vermelha de tempo atual estilo Google Calendar */}
                  {showCurrentTimeLine && (
                    <div
                      className="absolute left-0 right-0 z-20 pointer-events-none flex items-center"
                      style={{ top: `${currentLineTop}px` }}
                    >
                      {/* Círculo indicador na borda esquerda */}
                      <div className="w-2.5 h-2.5 rounded-full bg-red-500 -ml-[5px] flex-shrink-0 shadow-sm" />
                      {/* Linha vermelha horizontal atravessando o dia */}
                      <div className="flex-1 h-[2px] bg-red-500 shadow-sm" />
                    </div>
                  )}

                  {/* Render Events */}
                  {dayEvents.map((evento) => {
                    const isThisResizing = resizingEvent?.eventId === evento.id;
                    const effectiveStartMin = isThisResizing
                      ? resizingEvent.currentStartMin
                      : evento.inicio_minutos;
                    const effectiveEndClockMin = isThisResizing
                      ? resizingEvent.currentEndClockMin
                      : evento.fim_minutos + interval;
                    const effectiveFimMinutos = effectiveEndClockMin - interval;

                    const top = getTop(effectiveStartMin);
                    const height = getHeight(effectiveStartMin, effectiveFimMinutos);
                    if (top < 0 || top > timeSlots.length * SLOT_HEIGHT_PX) return null;

                    const timeRangeText = `${formatMinToTime(effectiveStartMin)} às ${formatMinToTime(effectiveEndClockMin)}`;
                    const isCompact = height < 38;
                    const eventStyle = getPastelStyle(evento.cor, poucasCoresAtivo);
                    
                    return (
                      <div
                        key={evento.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`${evento.titulo}, ${DAYS_OF_WEEK[dayIndex]}, ${timeRangeText}`}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter" && e.key !== " ") return;
                          e.preventDefault();
                          setEditingEvent(evento);
                        }}
                        onClick={(e) => {
                          if (justResizedRef.current) {
                            e.stopPropagation();
                            return;
                          }
                          openEventEditor(evento, e);
                        }}
                        className={`group focus:outline-none focus-visible:ring-2 focus-visible:ring-primary absolute left-1 right-1 rounded-md px-2 py-1 cursor-pointer overflow-hidden shadow-xs select-none flex flex-col justify-start ${
                          isThisResizing
                            ? "ring-2 ring-on-surface/40 shadow-lg z-30 opacity-95"
                            : "hover:brightness-95 transition-all z-10"
                        }`}
                        style={{
                          top: `${top + 1}px`,
                          height: `${Math.max(height - 2, 14)}px`,
                          backgroundColor: eventStyle.bg,
                          border: `1px solid ${eventStyle.border}`,
                          borderLeft: `3.5px solid ${eventStyle.swatch}`,
                          color: eventStyle.text,
                        }}
                      >
                        {/* Borda superior para ajustar o horário de início */}
                        <div
                          onMouseDown={(e) => handleResizeStart(evento, "top", e)}
                          className="absolute top-0 left-0 right-0 h-2 cursor-ns-resize z-30"
                          title="Arraste para ajustar o horário de início (de 15 em 15 min)"
                        />

                        {/* Conteúdo da atividade: Título e Horário em tempo real */}
                        {isCompact ? (
                          <div className="flex items-center gap-1.5 truncate leading-none my-auto">
                            <span className="text-[11px] font-semibold truncate">
                              {evento.titulo}
                            </span>
                            <span className="text-[10px] opacity-85 flex-shrink-0">
                              {timeRangeText}
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-col min-w-0">
                            <span className="text-xs font-semibold leading-tight truncate">
                              {evento.titulo}
                            </span>
                            <span className="text-[11px] opacity-85 leading-tight truncate mt-0.5">
                              {timeRangeText}
                            </span>
                          </div>
                        )}

                        {/* Borda inferior ("Segura aqui") para esticar ou encolher a tarefa */}
                        <div
                          onMouseDown={(e) => handleResizeStart(evento, "bottom", e)}
                          className="absolute bottom-0 left-0 right-0 h-3 cursor-ns-resize z-30 flex items-end justify-center pb-0.5"
                          title="Segure e arraste para ajustar o horário de término (de 15 em 15 min)"
                        >
                          <div
                            className="w-7 h-1 rounded-full opacity-50 group-hover:opacity-90 transition-opacity"
                            style={{ backgroundColor: eventStyle.swatch }}
                          />
                        </div>
                      </div>
                    );
                  })}

                  {/* Render Selection */}
                  {renderSelectionForDay(dayIndex)}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tag Editor Modal */}
      {editingDay !== null && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 animate-in fade-in"
          onClick={() => setEditingDay(null)}
        >
          <div
            ref={tagDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="tag-editor-title"
            className="bg-surface rounded-xl shadow-xl p-6 w-full max-w-sm border border-outline-variant"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 id="tag-editor-title" className="text-headline-sm text-on-surface">
                Foco do dia - {DAYS_OF_WEEK[editingDay]}
              </h3>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setEditingDay(null)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            
            <div className="space-y-4">
              <div>
                <label htmlFor="tag-keyword-input" className="block text-label-sm text-on-surface-variant mb-1.5">
                  Palavra-chave (vazio para remover)
                </label>
                <input
                  id="tag-keyword-input"
                  type="text"
                  value={tagName}
                  onChange={e => setTagName(e.target.value)}
                  placeholder="Ex: Soft-Skills / Aria / IA eng..."
                  className="w-full min-h-[42px] px-3 py-2 bg-surface border border-outline rounded-lg text-body-md text-on-surface focus:border-primary focus:outline-none"
                  autoFocus
                />
              </div>

              <div>
                <span className="block text-label-sm text-on-surface-variant mb-2">Cor</span>
                <div className="flex flex-wrap gap-2">
                  {(poucasCoresAtivo ? [PASTEL_GREEN_UNIFIED.swatch] : COLORS).map((c, idx) => {
                    const swatchStyle = getPastelStyle(c, poucasCoresAtivo);
                    const isSelected = tagColor === c || poucasCoresAtivo;
                    return (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Cor pastel ${idx + 1}`}
                        aria-pressed={isSelected}
                        onClick={() => setTagColor(c)}
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform border ${
                          isSelected
                            ? "ring-2 ring-offset-2 ring-primary scale-110"
                            : "hover:scale-105"
                        }`}
                        style={{
                          backgroundColor: swatchStyle.bg,
                          borderColor: swatchStyle.swatch,
                          color: swatchStyle.text,
                        }}
                      >
                        {isSelected ? (
                          <Check size={14} aria-hidden="true" />
                        ) : (
                          <span
                            className="w-3.5 h-3.5 rounded-full"
                            style={{ backgroundColor: swatchStyle.swatch }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingDay(null)}
                  className="min-h-[40px] px-4 py-2 text-label-md text-on-surface bg-surface-container hover:bg-surface-container-high rounded-lg transition-colors font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSaveTag}
                  className="min-h-[40px] px-4 py-2 bg-primary text-on-primary text-label-md font-medium rounded-lg hover:bg-primary-container hover:text-on-primary-container transition-colors"
                >
                  Salvar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Routine Event / Task / Appointment Schedule Modal (Google Calendar Style) */}
      {editingEvent && (
        <RoutineCreationModal
          editingEvent={editingEvent}
          setEditingEvent={setEditingEvent}
          selectedDateObj={getDateForDayIndex(editingEvent.dia ?? 0)}
          startTimeMin={startTimeMin}
          interval={interval}
          snapMinutes={SNAP_MINUTES}
          formatMinToTime={formatMinToTime}
          parseTime={parseTime}
          onSave={handleSaveEvent}
          onDelete={handleDeleteEvent}
          emailGoogle={emailGoogle}
        />
      )}
    </Card>
  );
};
