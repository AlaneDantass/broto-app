import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { IMAGE_MARKDOWN_REGEX } from "../utils/imagePaste";
import { useLanguage } from "../contexts/LanguageContext";

interface DescricaoTextoProps {
  texto?: string | null;
  className?: string;
}

/** Exibe um texto salvo por um TextareaComImagens, renderizando as imagens coladas com zoom acessível. */
export const DescricaoTexto: React.FC<DescricaoTextoProps> = ({ texto, className }) => {
  const { t } = useLanguage();
  const [zoomedSrc, setZoomedSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!zoomedSrc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomedSrc(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zoomedSrc]);

  if (!texto) return null;

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;

  const regex = new RegExp(IMAGE_MARKDOWN_REGEX.source, "g");
  let match: RegExpExecArray | null;

  while ((match = regex.exec(texto)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <span key={key++} className="whitespace-pre-wrap">
          {texto.slice(lastIndex, match.index)}
        </span>
      );
    }
    const imgSrc = match[1];
    parts.push(
      <button
        key={key++}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setZoomedSrc(imgSrc);
        }}
        aria-label={t("common.zoomImage")}
        title={t("common.zoomImage")}
        className="block my-2 rounded-lg overflow-hidden cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-primary"
      >
        <img
          src={imgSrc}
          alt="Imagem anexa"
          className="max-w-full rounded-lg block hover:opacity-95 transition-opacity"
        />
      </button>
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < texto.length) {
    parts.push(
      <span key={key++} className="whitespace-pre-wrap">
        {texto.slice(lastIndex)}
      </span>
    );
  }

  return (
    <>
      <div className={className}>{parts}</div>

      {zoomedSrc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("common.zoomImage")}
          className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setZoomedSrc(null);
          }}
        >
          <button
            type="button"
            onClick={() => setZoomedSrc(null)}
            aria-label={t("common.closeImage")}
            className="fixed top-4 right-4 w-11 h-11 rounded-full bg-surface text-on-surface flex items-center justify-center shadow-lg hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            <X size={20} aria-hidden="true" />
          </button>
          <img
            src={zoomedSrc}
            alt="Imagem ampliada"
            className="max-w-full max-h-[85vh] rounded-xl shadow-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
};
