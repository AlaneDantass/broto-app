import React, { useEffect, useState } from "react";
import type { Bloco } from "../types/database";
import { Modal } from "./Modal";
import { CustomSelect } from "./CustomSelect";
import { useLanguage } from "../contexts/LanguageContext";
import { ColorWheelPicker } from "./ColorWheelPicker";
import { TextareaComImagens } from "./TextareaComImagens";
import { extractImagesFromText, buildTextWithImages } from "../utils/imagePaste";

interface BlocoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (bloco: Omit<Bloco, "id" | "usuario_id" | "criado_em" | "atualizado_em">) => Promise<void>;
  initialBloco?: Partial<Bloco>;
  loading?: boolean;
}

const CATEGORIES = ["Learning", "Career", "Personal", "Leisure"];

export const BlocoModal: React.FC<BlocoModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialBloco,
  loading = false,
}) => {
  const { t } = useLanguage();
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [descricaoImagens, setDescricaoImagens] = useState<string[]>([]);
  const [categoria, setCategoria] = useState<string>("Learning");
  const [barColor, setBarColor] = useState<string>("#669646");
  const [metaLabel, setMetaLabel] = useState("");
  const [metaTotal, setMetaTotal] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialBloco) {
      setNome(initialBloco.nome || "");
      const { cleanText, images } = extractImagesFromText(initialBloco.descricao);
      setDescricao(cleanText);
      setDescricaoImagens(images);
      setCategoria(initialBloco.categoria || "Learning");
      setBarColor((initialBloco.icone as string) || "#669646");
      setMetaLabel(initialBloco.meta_label || "");
      setMetaTotal(initialBloco.meta_total?.toString() || "");
    } else {
      resetForm();
    }
  }, [initialBloco, isOpen]);

  const resetForm = () => {
    setNome("");
    setDescricao("");
    setDescricaoImagens([]);
    setCategoria("Learning");
    setBarColor("#669646");
    setMetaLabel("");
    setMetaTotal("");
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!nome.trim()) {
      setError("Nome do bloco é obrigatório");
      return;
    }

    try {
      await onSubmit({
        nome: nome.trim(),
        descricao: buildTextWithImages(descricao, descricaoImagens),
        categoria,
        icone: barColor,
        meta_label: metaLabel.trim() || "",
        meta_total: metaTotal ? parseInt(metaTotal) : 0,
        meta_atual: initialBloco?.meta_atual || 0,
        ativo: initialBloco ? initialBloco.ativo : true,
        ordem: initialBloco?.ordem || 0,
      } as any);
      resetForm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("error.savingBloco"));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className="w-full max-w-md">
        <h2 className="text-headline-md font-sans font-bold text-on-surface mb-6">
          {initialBloco?.id ? t("block.editTitle") : t("block.createTitle")}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Color wheel picker */}
          <ColorWheelPicker
            selectedColor={barColor}
            onColorChange={setBarColor}
            label={t("block.icon")}
          />

          {/* Nome */}
          <div>
            <label htmlFor="bloco-nome" className="block text-label-md text-on-surface-variant mb-2">
              {t("block.name")}
            </label>
            <input
              id="bloco-nome"
              type="text"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              required
              className="w-full min-h-[42px] px-4 py-2 bg-surface-container-low border border-outline-variant rounded-lg text-on-surface placeholder-on-surface-variant focus:border-primary transition-colors"
              placeholder={t("block.namePlaceholder")}
            />
          </div>

          {/* Descrição */}
          <div>
            <label htmlFor="bloco-descricao" className="block text-label-md text-on-surface-variant mb-2">
              {t("block.desc")}
            </label>
            <TextareaComImagens
              id="bloco-descricao"
              value={descricao}
              onChange={setDescricao}
              images={descricaoImagens}
              onImagesChange={setDescricaoImagens}
              className="w-full px-4 py-2 bg-surface-container-low border border-outline-variant rounded-lg text-on-surface placeholder-on-surface-variant focus:border-primary transition-colors resize-y min-h-[80px]"
              placeholder={t("block.descPlaceholder")}
            />
          </div>

          {/* Categoria */}
          <div>
            <label htmlFor="bloco-categoria" className="block text-label-md text-on-surface-variant mb-2">
              {t("block.category")}
            </label>
            <CustomSelect
              id="bloco-categoria"
              value={categoria}
              onChange={(val) => setCategoria(val)}
              options={CATEGORIES.map(cat => ({
                value: cat,
                label: t(`block.cat${cat}`) || cat
              }))}
            />
          </div>

          {/* Meta */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="bloco-meta-label" className="block text-label-md text-on-surface-variant mb-2">
                {t("block.metaLabel")}
              </label>
              <input
                id="bloco-meta-label"
                type="text"
                value={metaLabel}
                onChange={(e) => setMetaLabel(e.target.value)}
                className="w-full min-h-[42px] px-4 py-2 bg-surface-container-low border border-outline-variant rounded-lg text-on-surface placeholder-on-surface-variant focus:border-primary transition-colors"
                placeholder={t("block.metaLabelPlaceholder")}
              />
            </div>
            <div>
              <label htmlFor="bloco-meta-total" className="block text-label-md text-on-surface-variant mb-2">
                {t("block.metaTotal")}
              </label>
              <input
                id="bloco-meta-total"
                type="number"
                value={metaTotal}
                onChange={(e) => setMetaTotal(e.target.value)}
                className="w-full min-h-[42px] px-4 py-2 bg-surface-container-low border border-outline-variant rounded-lg text-on-surface placeholder-on-surface-variant focus:border-primary transition-colors"
                placeholder="0"
                min="0"
              />
            </div>
          </div>

          {/* Error */}
          {error && (
            <div role="alert" className="p-3 bg-error-container border border-error rounded-lg">
              <p className="text-body-sm text-on-error-container">{error}</p>
            </div>
          )}

          {/* Buttons */}
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[42px] px-4 py-2 bg-surface-container text-on-surface rounded-lg hover:bg-surface-container-high transition-colors font-medium"
            >
              {t("inbox.cancel")}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 min-h-[42px] px-4 py-2 bg-primary text-on-primary rounded-lg hover:bg-primary-container hover:text-on-primary-container transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? t("block.saving") : t("block.save")}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
};
