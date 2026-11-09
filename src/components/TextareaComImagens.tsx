import React from "react";
import { X } from "lucide-react";
import { getImageFromClipboard, resizeImageFile } from "../utils/imagePaste";

interface TextareaComImagensProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  images: string[];
  onImagesChange: (images: string[]) => void;
  placeholder?: string;
  className?: string;
  rows?: number;
  disabled?: boolean;
  autoFocus?: boolean;
}

export const TextareaComImagens: React.FC<TextareaComImagensProps> = ({
  id,
  value,
  onChange,
  images,
  onImagesChange,
  placeholder,
  className,
  rows,
  disabled,
  autoFocus,
}) => {
  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const file = getImageFromClipboard(e.clipboardData);
    if (!file) return;

    e.preventDefault();
    const dataUrl = await resizeImageFile(file);
    onImagesChange([...images, dataUrl]);
  };

  const removeImage = (index: number) => {
    onImagesChange(images.filter((_, i) => i !== index));
  };

  return (
    <div>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onPaste={handlePaste}
        placeholder={placeholder}
        className={className}
        rows={rows}
        disabled={disabled}
        autoFocus={autoFocus}
      />
      {images.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-2">
          {images.map((src, i) => (
            <div key={i} className="relative group">
              <img
                src={src}
                alt={`Imagem anexada ${i + 1}`}
                className="w-16 h-16 object-cover rounded-lg border border-outline-variant"
              />
              <button
                type="button"
                aria-label={`Remover imagem ${i + 1}`}
                onClick={() => removeImage(i)}
                className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-error text-on-error flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
