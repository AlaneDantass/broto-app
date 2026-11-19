import React, { useState, useEffect } from "react";
import { Trash2, Edit2, Check, X, Plus } from "lucide-react";
import { Modal } from "./Modal";
import { ConfirmModal } from "./ConfirmModal";
import type { EventoCalendario } from "../types/database";
import { useLanguage } from "../contexts/LanguageContext";
import { useSensorial } from "../contexts/SensorialContext";
import { getPastelStyle } from "../utils/pastelColors";

interface EventoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: Omit<EventoCalendario, "id" | "usuario_id" | "criado_em">) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  initialData?: Partial<EventoCalendario>;
  loading?: boolean;
}

interface ColorPreset {
  id: string;
  color: string;
  label: string;
}

const LOCAL_STORAGE_KEY = "broto_calendar_presets";

export const EventoModal: React.FC<EventoModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  onDelete,
  initialData,
  loading = false,
}) => {
  const { t, language } = useLanguage();
  const { poucasCoresAtivo } = useSensorial();

  // Event form state
  const [titulo, setTitulo] = useState("");
  const [data, setData] = useState("");
  const [hora, setHora] = useState("");
  const [cor, setCor] = useState("#E76F51");

  // Presets state
  const [presets, setPresets] = useState<ColorPreset[]>(() => {
    const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as ColorPreset[];
        return parsed.map((p) =>
          p.color.toUpperCase() === "#F15BB5" ? { ...p, color: "#577E44" } : p
        );
      } catch (e) {
        console.error(e);
      }
    }
    // Default presets
    return [
      { id: "1", color: "#E76F51", label: language === "en" ? "Exams" : "Provas" },
      { id: "2", color: "#2A9D8F", label: language === "en" ? "Work" : "Trabalhos" },
      { id: "3", color: "#457B9D", label: language === "en" ? "Studies" : "Estudos" },
      { id: "4", color: "#8338EC", label: language === "en" ? "Leisure" : "Lazer" },
      { id: "5", color: "#577E44", label: language === "en" ? "Personal" : "Pessoal" }
    ];
  });

  // Presets editing state
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [editingPresetColor, setEditingPresetColor] = useState("");
  const [editingPresetLabel, setEditingPresetLabel] = useState("");

  // New preset state
  const [isAddingPreset, setIsAddingPreset] = useState(false);
  const [newPresetColor, setNewPresetColor] = useState("#3A86C8");
  const [newPresetLabel, setNewPresetLabel] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [presetToDelete, setPresetToDelete] = useState<string | null>(null);
  const [isDeleteEventOpen, setIsDeleteEventOpen] = useState(false);

  useEffect(() => {
    if (initialData) {
      setTitulo(initialData.titulo || "");
      setData(initialData.data || "");
      // Format time from DB (ex: "14:00:00") to time input (ex: "14:00")
      setHora(initialData.hora ? initialData.hora.slice(0, 5) : "");
      setCor(initialData.cor || "#E76F51");
    } else {
      setTitulo("");
      setData("");
      setHora("");
      setCor("#E76F51");
    }
  }, [initialData, isOpen]);

  // Save presets to localStorage
  const savePresetsToStorage = (updated: ColorPreset[]) => {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
    setPresets(updated);
  };

  const handleCreatePreset = () => {
    if (!newPresetLabel.trim()) return;
    const newPreset: ColorPreset = {
      id: Math.random().toString(36).substring(7),
      color: newPresetColor,
      label: newPresetLabel.trim(),
    };
    const updated = [...presets, newPreset];
    savePresetsToStorage(updated);
    setIsAddingPreset(false);
    setNewPresetLabel("");
  };

  const handleSavePreset = (id: string) => {
    if (!editingPresetLabel.trim()) return;
    const updated = presets.map((p) =>
      p.id === id
        ? { ...p, color: editingPresetColor, label: editingPresetLabel.trim() }
        : p
    );
    savePresetsToStorage(updated);
    setEditingPresetId(null);
  };

  const handleDeletePreset = (id: string) => {
    setPresetToDelete(id);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo.trim() || !data) return;

    setSubmitting(true);
    try {
      await onSubmit({
        titulo: titulo.trim(),
        data,
        hora: hora || undefined,
        cor,
        tipo: "Work Blocks", // Fallback for postgres checked tipo constraint
        origem: "manual",   // Eventos criados pelo usuário são sempre manuais
      } as any);
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEvent = () => {
    if (initialData?.id && onDelete) {
      setIsDeleteEventOpen(true);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialData?.id ? t("calendar.editEvent") : t("calendar.newEvent")}
    >
      <div className="w-full max-w-md max-h-[70vh] overflow-y-auto pr-1">
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Título */}
          <div>
            <label className="block text-label-md text-on-surface-variant mb-2">
              {t("calendar.eventTitle")}
            </label>
            <input
              type="text"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              required
              disabled={submitting}
              className="w-full px-4 py-2 bg-surface border border-outline rounded-lg text-body-md text-on-surface placeholder-on-surface-variant focus:outline-none focus:border-primary"
              placeholder={language === "en" ? "Event title" : "Ex: Reunião de equipe"}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* Data */}
            <div>
              <label className="block text-label-md text-on-surface-variant mb-2">
                {t("calendar.eventDate")}
              </label>
              <input
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
                required
                disabled={submitting}
                className="w-full px-4 py-2 bg-surface border border-outline rounded-lg text-body-md text-on-surface focus:outline-none focus:border-primary"
              />
            </div>

            {/* Horário */}
            <div>
              <label className="block text-label-md text-on-surface-variant mb-2">
                {t("calendar.eventTime")}
              </label>
              <input
                type="time"
                value={hora}
                onChange={(e) => setHora(e.target.value)}
                disabled={submitting}
                className="w-full px-4 py-2 bg-surface border border-outline rounded-lg text-body-md text-on-surface focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          {/* Seção de Cores e Classificações */}
          <div className="space-y-3 pt-2">
            <label className="block text-label-md text-on-surface-variant">
              {t("calendar.eventColor")}
            </label>

            {/* Presets List */}
            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {presets.map((preset) => {
                const isEditing = editingPresetId === preset.id;
                const isSelected = cor.toLowerCase() === preset.color.toLowerCase();
                return (
                  <div
                    key={preset.id}
                    className="flex items-center justify-between gap-2 p-1.5 bg-surface-container rounded-lg border border-outline-variant"
                  >
                    {isEditing ? (
                      <div className="flex flex-1 items-center gap-2">
                        <input
                          type="color"
                          value={editingPresetColor}
                          onChange={(e) => setEditingPresetColor(e.target.value)}
                          className="w-8 h-8 rounded cursor-pointer border border-outline-variant p-0"
                        />
                        <input
                          type="text"
                          value={editingPresetLabel}
                          onChange={(e) => setEditingPresetLabel(e.target.value)}
                          className="flex-1 min-w-0 px-2 py-1 text-body-sm bg-surface border border-outline rounded focus:outline-none"
                          placeholder={t("calendar.presetLabelPlaceholder")}
                        />
                        <button
                          type="button"
                          onClick={() => handleSavePreset(preset.id)}
                          className="p-1 text-primary hover:bg-primary-container rounded flex-shrink-0"
                        >
                          <Check size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPresetId(null)}
                          className="p-1 text-on-surface-variant hover:bg-surface-container-high rounded flex-shrink-0"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setCor(preset.color)}
                          className={`flex items-center gap-2.5 flex-1 text-left py-1 ${
                            isSelected ? "font-semibold" : ""
                          }`}
                        >
                          <span
                            className="w-6 h-6 rounded-full flex items-center justify-center text-on-surface border border-black/15 flex-shrink-0"
                            style={{ backgroundColor: getPastelStyle(preset.color, poucasCoresAtivo).swatch }}
                          >
                            {isSelected && <Check size={14} aria-hidden="true" />}
                          </span>
                          <span className="text-body-sm text-on-surface truncate">
                            {preset.label}
                          </span>
                        </button>
                        <div className="flex gap-1 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPresetId(preset.id);
                              setEditingPresetColor(preset.color);
                              setEditingPresetLabel(preset.label);
                            }}
                            aria-label={`${t("calendar.editPreset")} ${preset.label}`}
                            className="min-w-[32px] min-h-[32px] flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high rounded-lg transition-colors"
                            title={t("calendar.editPreset")}
                          >
                            <Edit2 size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePreset(preset.id)}
                            aria-label={`${t("calendar.deletePresetConfirm")} ${preset.label}`}
                            className="min-w-[32px] min-h-[32px] flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-error-container/30 rounded-lg transition-colors"
                            title={t("calendar.deletePresetConfirm")}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Novo preset Form */}
            {isAddingPreset ? (
              <div className="flex items-center gap-2 p-1.5 bg-surface-container rounded-lg border border-outline-variant">
                <input
                  type="color"
                  aria-label={t("calendar.customColor")}
                  value={newPresetColor}
                  onChange={(e) => setNewPresetColor(e.target.value)}
                  className="w-8 h-8 rounded cursor-pointer border border-outline-variant p-0"
                />
                <input
                  type="text"
                  value={newPresetLabel}
                  onChange={(e) => setNewPresetLabel(e.target.value)}
                  className="flex-1 min-w-0 px-2 py-1 text-body-sm bg-surface border border-outline rounded focus:outline-none"
                  placeholder={t("calendar.presetLabelPlaceholder")}
                  autoFocus
                />
                <button
                  type="button"
                  aria-label="Confirmar nova classificação"
                  onClick={handleCreatePreset}
                  disabled={!newPresetLabel.trim()}
                  className="min-w-[32px] min-h-[32px] flex items-center justify-center text-primary hover:bg-primary-container rounded-lg flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Check size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Cancelar"
                  onClick={() => setIsAddingPreset(false)}
                  className="min-w-[32px] min-h-[32px] flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high rounded-lg flex-shrink-0"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsAddingPreset(true);
                  setNewPresetColor("#457B9D");
                  setNewPresetLabel("");
                }}
                className="w-full min-h-[38px] py-1.5 px-3 border border-dashed border-outline hover:bg-surface-container-low rounded-lg text-label-sm text-on-surface-variant transition-colors flex items-center justify-center gap-1.5"
              >
                <Plus size={14} aria-hidden="true" />
                {t("calendar.addPreset")}
              </button>
            )}

            {/* Cor customizada livre (Círculo Cromático/Intensidade/Saturação) */}
            <div className="flex items-center justify-between gap-4 p-2.5 bg-surface-container rounded-lg border border-outline-variant">
              <label htmlFor="evento-custom-color" className="text-body-sm text-on-surface font-medium cursor-pointer">
                {t("calendar.customColor")}
              </label>
              <input
                id="evento-custom-color"
                type="color"
                value={cor}
                onChange={(e) => setCor(e.target.value)}
                className="w-10 h-8 rounded cursor-pointer border border-outline-variant p-0 bg-transparent"
              />
            </div>
          </div>

          {/* Botões */}
          <div className="flex gap-3 pt-4 border-t border-outline-variant">
            {initialData?.id && onDelete && (
              <button
                type="button"
                onClick={handleDeleteEvent}
                disabled={submitting || loading}
                className="min-h-[42px] px-4 py-2 border border-error text-error rounded-lg text-label-md font-medium hover:bg-error-container/30 transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Trash2 size={16} aria-hidden="true" />
                {language === "en" ? "Delete" : "Deletar"}
              </button>
            )}
            <div className="flex-1 flex gap-2 justify-end">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting || loading}
                className="min-h-[42px] px-4 py-2 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-lg text-label-md font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {t("inbox.cancel")}
              </button>
              <button
                type="submit"
                disabled={submitting || loading || !titulo.trim() || !data}
                className="min-h-[42px] px-4 py-2 bg-primary text-on-primary rounded-lg text-label-md font-medium hover:bg-primary-container hover:text-on-primary-container transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? t("task.saving") : language === "en" ? "Save" : "Salvar"}
              </button>
            </div>
          </div>
        </form>
      </div>

      <ConfirmModal
        isOpen={Boolean(presetToDelete)}
        onClose={() => setPresetToDelete(null)}
        onConfirm={() => {
          if (!presetToDelete) return;
          const updated = presets.filter((p) => p.id !== presetToDelete);
          savePresetsToStorage(updated);
          if (cor === presets.find((p) => p.id === presetToDelete)?.color) {
            setCor(updated[0]?.color || "#577E44");
          }
          setPresetToDelete(null);
        }}
        title={language === "en" ? "Remove classification?" : "Remover classificação?"}
        message={
          language === "en"
            ? "Existing events keep their color, only this quick shortcut is removed."
            : "Os eventos existentes mantêm a cor; apenas este atalho de classificação será removido."
        }
        confirmLabel={language === "en" ? "Remove" : "Remover"}
        isDanger
      />

      <ConfirmModal
        isOpen={isDeleteEventOpen}
        onClose={() => setIsDeleteEventOpen(false)}
        onConfirm={async () => {
          if (!initialData?.id || !onDelete) return;
          setSubmitting(true);
          try {
            await onDelete(initialData.id);
            setIsDeleteEventOpen(false);
            onClose();
          } finally {
            setSubmitting(false);
          }
        }}
        title={language === "en" ? "Delete event?" : "Deletar evento?"}
        message={
          language === "en"
            ? "This action cannot be undone."
            : "Esta ação não pode ser desfeita."
        }
        confirmLabel={language === "en" ? "Delete" : "Deletar"}
        isDanger
      />
    </Modal>
  );
};
