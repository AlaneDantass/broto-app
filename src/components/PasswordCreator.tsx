import React, { useId, useMemo, useState } from "react";
import { Check, Eye, EyeOff } from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";
import { BeePasswordScene } from "./BeePasswordScene";

type RuleId = "length" | "number" | "uppercase" | "symbol";

const RULE_ORDER: RuleId[] = ["length", "number", "uppercase", "symbol"];

const RULE_TESTS: Record<RuleId, (value: string) => boolean> = {
  length: (v) => v.length >= 8,
  number: (v) => /\d/.test(v),
  uppercase: (v) => /\p{Lu}/u.test(v),
  symbol: (v) => /[^\p{L}\p{N}\s]/u.test(v),
};

export const isPasswordValid = (value: string): boolean =>
  RULE_ORDER.every((rule) => RULE_TESTS[rule](value));

interface PasswordCreatorProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  compact?: boolean;
  invalid?: boolean;
  /** Id do texto de erro, somado à descrição da dica. */
  errorId?: string;
}

// A cor fica só nas barras: no texto ela não dá contraste em todos os temas.
const LEVEL_BARS = ["bg-error", "bg-error", "bg-[#C89B6E]", "bg-[#669646]", "bg-primary"];

export const PasswordCreator: React.FC<PasswordCreatorProps> = ({
  value,
  onChange,
  label,
  compact = false,
  invalid = false,
  errorId,
}) => {
  const { language } = useLanguage();
  const en = language === "en";
  const inputId = useId();
  const statusId = useId();
  const [visible, setVisible] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [highlighted, setHighlighted] = useState<RuleId | null>(null);
  const [sceneFailed, setSceneFailed] = useState(false);

  const met = useMemo(
    () => RULE_ORDER.filter((rule) => RULE_TESTS[rule](value)),
    [value]
  );
  const score = met.length;
  const hasValue = value.length > 0;
  const levelLabels = en
    ? ["Too weak", "Weak", "Fair", "Strong", "Very strong"]
    : ["Muito fraca", "Fraca", "Razoável", "Forte", "Muito forte"];
  const ruleLabels: Record<RuleId, string> = en
    ? {
        length: "8 or more characters",
        number: "A number",
        uppercase: "An uppercase letter",
        symbol: "A symbol",
      }
    : {
        length: "8 ou mais caracteres",
        number: "Um número",
        uppercase: "Uma letra maiúscula",
        symbol: "Um símbolo",
      };

  const ruleEffects: Record<RuleId, string> = en
    ? { length: "Wings", number: "Stripes", uppercase: "Antennae", symbol: "Sprout" }
    : { length: "Asas", number: "Listras", uppercase: "Antenas", symbol: "Broto" };

  const handleChange = (next: string) => {
    const newlyMet = RULE_ORDER.filter(
      (rule) => RULE_TESTS[rule](next) && !met.includes(rule)
    );
    if (newlyMet.length > 0) setHighlighted(newlyMet[newlyMet.length - 1]);
    onChange(next);
  };

  const barColor = LEVEL_BARS[score];
  return (
    <div className="space-y-3.5">
      {!compact && (
        <BeePasswordScene
          wings={met.includes("length")}
          stripes={met.includes("number")}
          antennae={met.includes("uppercase")}
          sprout={met.includes("symbol")}
          isFocused={isFocused}
          isVisible={visible}
          length={value.length}
          en={en}
          failed={sceneFailed}
          onFail={setSceneFailed}
        />
      )}

      <div>
        {label !== "" && (
          <label
            htmlFor={inputId}
            className="block text-label-md text-on-surface-variant mb-2"
          >
            {label || (en ? "Password" : "Senha")}
          </label>
        )}
        <div className="relative">
          <input
            id={inputId}
            type={visible ? "text" : "password"}
            value={value}
            onChange={(e) => handleChange(e.target.value)}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            required={!compact}
            autoComplete="new-password"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={invalid || undefined}
            aria-describedby={errorId ? `${statusId} ${errorId}` : statusId}
            className={`w-full min-h-[44px] pl-4 pr-12 py-2.5 bg-surface-container-low border rounded-xl text-on-surface placeholder-on-surface-variant transition-colors ${
              invalid ? "border-error focus:border-error" : "border-outline-variant focus:border-primary"
            }`}
            placeholder={en ? "Enter a password" : "Crie uma senha"}
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={
              visible
                ? en
                  ? "Hide password"
                  : "Ocultar senha"
                : en
                ? "Show password"
                : "Mostrar senha"
            }
            aria-pressed={visible}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors"
          >
            {visible ? (
              <EyeOff size={18} aria-hidden="true" />
            ) : (
              <Eye size={18} aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Medidor de força: 4 segmentos */}
        <div className="grid grid-cols-4 gap-1.5 mt-3" aria-hidden="true">
          {[0, 1, 2, 3].map((segment) => (
            <span
              key={segment}
              className={`h-1.5 rounded-full transition-colors duration-300 ${
                hasValue && segment < Math.max(score, 1)
                  ? barColor
                  : "bg-outline-variant/60"
              }`}
            />
          ))}
        </div>

        <p
          id={statusId}
          role="status"
          aria-live="polite"
          className="mt-2 text-label-sm text-on-surface-variant min-h-[1.25rem]"
        >
          {hasValue ? (
            <>
              {en ? "Strength" : "Força"}:{" "}
              <span className="font-semibold text-on-surface">
                {levelLabels[score]}
              </span>
            </>
          ) : sceneFailed ? (
            en ? "Meet each requirement below." : "Atenda cada requisito abaixo."
          ) : en ? (
            "Each requirement completes part of the bee."
          ) : (
            "Cada requisito completa uma parte da abelhinha."
          )}
        </p>
      </div>

      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {RULE_ORDER.map((rule) => {
          const ok = met.includes(rule);
          return (
            <li
              key={rule}
              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-body-sm transition-colors duration-300 ${
                ok && highlighted === rule
                  ? "bg-surface-container-high"
                  : ok
                  ? "bg-surface-container-low"
                  : "bg-transparent"
              } ${ok ? "text-on-surface" : "text-on-surface-variant"}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className={`w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${
                    ok
                      ? "bg-primary text-on-primary"
                      : "border border-outline-variant"
                  }`}
                >
                  {ok && <Check size={11} strokeWidth={3} />}
                </span>
                <span>{ruleLabels[rule]}</span>
              </span>
              {!compact && !sceneFailed && (
                <span className="text-label-xs text-on-surface-variant flex-shrink-0">
                  {ruleEffects[rule]}
                </span>
              )}
              <span className="sr-only">
                {ok ? (en ? "(met)" : "(atendido)") : en ? "(not met)" : "(pendente)"}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
