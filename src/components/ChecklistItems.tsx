import React, { useState } from "react";
import { Trash2, Check, X, Edit2 } from "lucide-react";
import { useChecklistItems } from "../hooks/useChecklistItems";
import { useLanguage } from "../contexts/LanguageContext";

interface ChecklistItemsProps {
  taskId: string;
  showAddForm?: boolean;
}

export const ChecklistItems: React.FC<ChecklistItemsProps> = ({
  taskId,
  showAddForm = true,
}) => {
  const { t, language } = useLanguage();
  const { items, addItem, toggleItem, updateItem, deleteItem, getProgress } =
    useChecklistItems(taskId);
  const [newItemText, setNewItemText] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemText.trim()) return;

    try {
      await addItem(newItemText);
      setNewItemText("");
      setIsAdding(false);
    } catch (err) {
      console.error("Erro ao adicionar item:", err);
    }
  };

  const handleToggle = async (id: string) => {
    try {
      await toggleItem(id);
    } catch (err) {
      console.error("Erro ao toggle item:", err);
    }
  };

  const startEdit = (id: string, currentText: string) => {
    setEditingId(id);
    setEditingText(currentText);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingText("");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editingText.trim()) return;

    try {
      await updateItem(editingId, editingText);
      cancelEdit();
    } catch (err) {
      console.error("Erro ao editar item:", err);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteItem(id);
    } catch (err) {
      console.error("Erro ao deletar item:", err);
    }
  };

  if (items.length === 0 && !showAddForm) {
    return null;
  }

  const progress = getProgress();
  const completed = items.filter((i) => i.concluido).length;

  return (
    <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
      {/* Progress Bar */}
      {items.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-label-sm text-on-surface-variant">
              {t("task.checklist")}
            </span>
            <span className="text-label-xs text-on-surface-variant tabular-nums">
              {completed}/{items.length}
            </span>
          </div>
          <div className="h-2 bg-surface-container-high rounded-full overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Items List */}
      <div className="space-y-1.5">
        {items.map((item) => (
          <div key={item.id} className="flex items-center gap-1.5 group">
            <button
              type="button"
              onClick={() => handleToggle(item.id)}
              aria-pressed={item.concluido}
              aria-label={
                item.concluido
                  ? `${t("common.unmark")}: ${item.texto}`
                  : `${t("common.markComplete")}: ${item.texto}`
              }
              className="flex-shrink-0 w-7 h-7 -ml-1 inline-flex items-center justify-center rounded-md cursor-pointer hover:bg-surface-container-high transition-colors"
              title={
                item.concluido
                  ? language === "en"
                    ? "Unmark"
                    : "Desmarcar"
                  : language === "en"
                    ? "Mark complete"
                    : "Marcar concluído"
              }
            >
              {item.concluido ? (
                <div className="w-5 h-5 rounded border-2 border-primary bg-primary flex items-center justify-center">
                  <Check size={13} strokeWidth={3} className="text-white" aria-hidden="true" />
                </div>
              ) : (
                <div className="w-5 h-5 rounded border-2 border-outline" />
              )}
            </button>

            {editingId === item.id ? (
              <form onSubmit={handleSaveEdit} className="flex-1 flex items-center gap-1.5">
                <input
                  type="text"
                  value={editingText}
                  onChange={(e) => setEditingText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.preventDefault();
                      cancelEdit();
                    }
                  }}
                  aria-label={t("task.editItem")}
                  autoFocus
                  className="flex-1 px-2.5 py-1 bg-surface border border-primary rounded text-body-sm text-on-surface focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!editingText.trim()}
                  aria-label={t("task.saveItem")}
                  title={t("task.saveItem")}
                  className="w-8 h-8 inline-flex items-center justify-center text-primary hover:bg-primary-container rounded transition-colors disabled:opacity-50"
                >
                  <Check size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={cancelEdit}
                  aria-label={t("common.cancel")}
                  title={t("common.cancel")}
                  className="w-8 h-8 inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high rounded transition-colors"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </form>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => startEdit(item.id, item.texto)}
                  className={`flex-1 text-left text-body-sm py-1 px-1 rounded hover:bg-surface-container-high/60 transition-colors cursor-text ${
                    item.concluido
                      ? "line-through text-on-surface-variant"
                      : "text-on-surface"
                  }`}
                  title={t("task.editItem")}
                >
                  {item.texto}
                </button>
                <button
                  type="button"
                  onClick={() => startEdit(item.id, item.texto)}
                  className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-opacity w-7 h-7 inline-flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container-high rounded"
                  aria-label={`${t("task.editItem")}: ${item.texto}`}
                  title={t("task.editItem")}
                >
                  <Edit2 size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className="opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-opacity w-7 h-7 inline-flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-surface-container-high rounded"
                  aria-label={
                    language === "en"
                      ? `Delete item: ${item.texto}`
                      : `Deletar item: ${item.texto}`
                  }
                  title={language === "en" ? "Delete item" : "Deletar item"}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        ))}
      </div>

      {/* Add Item Form */}
      {showAddForm && (
        <div>
          {!isAdding ? (
            <button
              type="button"
              onClick={() => setIsAdding(true)}
              className="w-full px-3 py-2 text-label-sm text-on-surface-variant hover:bg-surface-container-high rounded-lg transition-colors text-left cursor-pointer"
            >
              {t("task.addChecklist")}
            </button>
          ) : (
            <form onSubmit={handleAddItem} className="flex gap-2">
              <input
                type="text"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                placeholder={t("task.newChecklistItem")}
                autoFocus
                className="flex-1 px-3 py-2 bg-surface border border-outline rounded text-body-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={!newItemText.trim()}
                aria-label={t("common.save")}
                className="w-9 h-9 inline-flex items-center justify-center text-primary hover:bg-primary-container rounded transition-colors disabled:opacity-50"
              >
                <Check size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsAdding(false);
                  setNewItemText("");
                }}
                aria-label={t("common.cancel")}
                className="w-9 h-9 inline-flex items-center justify-center text-on-surface-variant hover:bg-surface-container-high rounded transition-colors"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
