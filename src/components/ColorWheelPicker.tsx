import React, { useState, useEffect, useId } from "react";
import { Check } from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";

interface ColorWheelPickerProps {
  selectedColor: string;
  onColorChange: (color: string) => void;
  label?: string;
}

const DEFAULT_COLOR = "#669646"; // Verde Broto
const HEX_COLOR_REGEX = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

const normalizeFullHex = (raw: string): string => {
  const cleaned = raw.trim().startsWith("#") ? raw.trim() : `#${raw.trim()}`;
  if (/^#[0-9A-Fa-f]{6}$/.test(cleaned)) {
    return cleaned.toUpperCase();
  }
  if (/^#[0-9A-Fa-f]{3}$/.test(cleaned)) {
    const [, r, g, b] = cleaned.split("");
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return DEFAULT_COLOR;
};

export const ColorWheelPicker: React.FC<ColorWheelPickerProps> = ({
  selectedColor,
  onColorChange,
  label = "Cor",
}) => {
  const { t } = useLanguage();
  const [showCustom, setShowCustom] = useState(false);
  const [hexDraft, setHexDraft] = useState(() => normalizeFullHex(selectedColor));
  const [hexError, setHexError] = useState(false);

  const baseId = useId();
  const colorPickerId = `${baseId}-native-color`;
  const hexInputId = `${baseId}-hex-input`;

  // Ensure color is in valid 6-digit hex format for <input type="color">
  const hexColor = normalizeFullHex(selectedColor);

  useEffect(() => {
    setHexDraft(normalizeFullHex(selectedColor));
    setHexError(false);
  }, [selectedColor]);

  // Check if current color is the default
  const isDefault = hexColor.toLowerCase() === DEFAULT_COLOR.toLowerCase();

  const handleNativeColorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.toUpperCase();
    setHexDraft(val);
    setHexError(false);
    onColorChange(val);
  };

  const handleHexTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const formatted = raw.startsWith("#") ? raw : `#${raw.replace(/#/g, "")}`;
    setHexDraft(formatted);

    if (HEX_COLOR_REGEX.test(formatted)) {
      setHexError(false);
      onColorChange(normalizeFullHex(formatted));
    }
  };

  const handleHexTextBlur = () => {
    if (HEX_COLOR_REGEX.test(hexDraft)) {
      const normalized = normalizeFullHex(hexDraft);
      setHexDraft(normalized);
      setHexError(false);
      onColorChange(normalized);
    } else {
      setHexError(true);
    }
  };

  const handleDefaultClick = () => {
    onColorChange(DEFAULT_COLOR);
    setHexDraft(DEFAULT_COLOR);
    setHexError(false);
    setShowCustom(false);
  };

  return (
    <fieldset className="border-0 p-0 m-0">
      <legend className="block text-label-md text-on-surface-variant mb-3">
        {label}
      </legend>

      {/* Default color option */}
      <div className="space-y-2 mb-3">
        <button
          type="button"
          aria-pressed={isDefault && !showCustom}
          onClick={handleDefaultClick}
          className={`w-full min-h-[48px] flex items-center justify-between gap-3 px-3 py-2 rounded-lg border-2 transition-all focus-visible:ring-2 focus-visible:ring-primary ${
            isDefault && !showCustom
              ? "border-primary bg-surface-container-high"
              : "border-outline-variant hover:border-on-surface-variant"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-8 h-8 rounded-lg border border-black/15 shadow-sm flex-shrink-0 flex items-center justify-center"
              style={{ backgroundColor: DEFAULT_COLOR }}
            >
              {isDefault && !showCustom && (
                <Check size={16} aria-hidden="true" className="text-[#2f2a1d]" />
              )}
            </div>
            <span className="text-label-md text-on-surface">{t("color.default")}</span>
          </div>
          {isDefault && !showCustom && (
            <Check size={18} aria-hidden="true" className="text-primary flex-shrink-0" />
          )}
        </button>
      </div>

      {/* Custom color option */}
      <div className="border-t border-outline-variant pt-3">
        <button
          type="button"
          aria-expanded={showCustom}
          aria-pressed={!isDefault || showCustom}
          onClick={() => setShowCustom(!showCustom)}
          className={`w-full min-h-[48px] flex items-center justify-between gap-3 px-3 py-2 rounded-lg border-2 transition-all focus-visible:ring-2 focus-visible:ring-primary ${
            !isDefault || showCustom
              ? "border-primary bg-surface-container-high"
              : "border-outline-variant hover:border-on-surface-variant"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-8 h-8 rounded-lg border border-black/15 shadow-sm flex-shrink-0 flex items-center justify-center"
              style={{ backgroundColor: hexColor }}
            >
              {!isDefault && (
                <Check size={16} aria-hidden="true" className="text-on-surface drop-shadow-sm" />
              )}
            </div>
            <span className="text-label-md text-on-surface">{t("color.custom")}</span>
          </div>
          {!isDefault && (
            <Check size={18} aria-hidden="true" className="text-primary flex-shrink-0" />
          )}
        </button>

        {showCustom && (
          <div className="space-y-3 p-3 mt-3 bg-surface-container-low rounded-lg border border-outline-variant">
            <div>
              <label
                htmlFor={colorPickerId}
                className="block text-label-sm text-on-surface-variant mb-1.5"
              >
                {t("color.custom")}
              </label>
              <input
                id={colorPickerId}
                type="color"
                value={hexColor}
                onChange={handleNativeColorChange}
                className="w-full h-12 rounded-lg cursor-pointer border border-outline-variant p-1 bg-surface"
              />
            </div>

            <div>
              <label
                htmlFor={hexInputId}
                className="block text-label-sm text-on-surface-variant mb-1.5"
              >
                {t("color.hexCode")}
              </label>
              <input
                id={hexInputId}
                type="text"
                value={hexDraft}
                onChange={handleHexTextChange}
                onBlur={handleHexTextBlur}
                placeholder="#669646"
                aria-invalid={hexError}
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                className={`w-full min-h-[42px] px-3 py-2 bg-surface-container border rounded-lg text-on-surface text-label-sm font-sans tabular-nums transition-colors ${
                  hexError
                    ? "border-error focus:border-error"
                    : "border-outline-variant focus:border-primary"
                }`}
                maxLength={7}
              />
              {hexError && (
                <p role="alert" className="mt-1 text-xs text-error">
                  Use o formato hexadecimal válido (ex: #669646).
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowCustom(false)}
              className="w-full min-h-[42px] px-3 py-2 bg-primary text-on-primary text-label-sm rounded-lg hover:bg-primary-container hover:text-on-primary-container transition-colors font-medium"
            >
              {t("color.done")}
            </button>
          </div>
        )}
      </div>
    </fieldset>
  );
};
