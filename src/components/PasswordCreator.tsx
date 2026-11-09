import React, { useId, useMemo, useState } from "react";
import { Check, Eye, EyeOff } from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";
import stage0 from "../assets/sprout/stage0-seed.webp";
import stage1 from "../assets/sprout/stage1-sprout.webp";
import stage2 from "../assets/sprout/stage2-leaves.webp";
import stage3 from "../assets/sprout/stage3-bud.webp";
import stage4 from "../assets/sprout/stage4-bloom.webp";
import stage5 from "../assets/sprout/stage5-shy.webp";

type RuleId = "number" | "uppercase" | "length" | "symbol";

const RULE_ORDER: RuleId[] = ["number", "uppercase", "length", "symbol"];

const RULE_TESTS: Record<RuleId, (value: string) => boolean> = {
  number: (v) => /\d/.test(v),
  uppercase: (v) => /\p{Lu}/u.test(v),
  length: (v) => v.length >= 8,
  symbol: (v) => /[^\p{L}\p{N}\s]/u.test(v),
};

const STAGES = [stage0, stage1, stage2, stage3, stage4, stage5];

export const isPasswordValid = (value: string): boolean =>
  RULE_ORDER.every((rule) => RULE_TESTS[rule](value));

interface PasswordCreatorProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
}

const LEVEL_STYLES = [
  { bar: "bg-error", text: "text-error" },
  { bar: "bg-error", text: "text-error" },
  { bar: "bg-orange-500", text: "text-orange-600" },
  { bar: "bg-amber-500", text: "text-amber-600" },
  { bar: "bg-emerald-500", text: "text-emerald-600" },
];

export const PasswordCreator: React.FC<PasswordCreatorProps> = ({
  value,
  onChange,
  label,
}) => {
  const { language } = useLanguage();
  const en = language === "en";
  const inputId = useId();
  const statusId = useId();
  const [visible, setVisible] = useState(false);
  const [highlighted, setHighlighted] = useState<RuleId | null>(null);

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
        number: "A number",
        uppercase: "An uppercase letter",
        length: "8 or more characters",
        symbol: "A symbol",
      }
    : {
        number: "Um número",
        uppercase: "Uma letra maiúscula",
        length: "8 ou mais caracteres",
        symbol: "Um símbolo",
      };

  // Estágio da brotinho: semente → broto → folhas → botão → flor
  let stageIndex = 0;
  if (hasValue) {
    stageIndex = score <= 1 ? 1 : score === 2 ? 2 : score === 3 ? 3 : 4;
  }
  // Ao revelar a senha, a flor se fecha timidamente (privacidade)
  if (visible && stageIndex === 4) stageIndex = 5;

  const handleChange = (next: string) => {
    const newlyMet = RULE_ORDER.filter(
      (rule) => RULE_TESTS[rule](next) && !met.includes(rule)
    );
    if (newlyMet.length > 0) setHighlighted(newlyMet[newlyMet.length - 1]);
    onChange(next);
  };

  const style = LEVEL_STYLES[score];
  const heroLabel = en
    ? [
        "A dormant seed in the soil",
        "A tiny sprout emerging",
        "A sprout with fresh leaves",
        "A plant with a closed bud",
        "A flower in full bloom",
        "A shy flower, petals closed",
      ][stageIndex]
    : [
        "Uma semente adormecida na terra",
        "Um pequeno broto surgindo",
        "Um broto com folhas novas",
        "Uma planta com botão fechado",
        "Uma flor em plena floração",
        "Uma flor tímida, pétalas fechadas",
      ][stageIndex];

  return (
    <div className="space-y-4">
      {/* Hero 3D — o broto cresce conforme a senha fica mais forte */}
      <div
        role="img"
        aria-label={heroLabel}
        className="relative w-full aspect-video rounded-2xl overflow-hidden bg-surface-container shadow-sm"
      >
        {STAGES.map((src, index) => (
          <img
            key={src}
            src={src}
            alt=""
            width={1920}
            height={1080}
            decoding="async"
            draggable={false}
            className={`absolute inset-0 w-full h-full object-cover transition-all duration-700 ease-out motion-reduce:transition-none ${
              index === stageIndex
                ? "opacity-100 scale-100"
                : "opacity-0 scale-[1.03]"
            }`}
          />
        ))}
      </div>

      <div>
        <label
          htmlFor={inputId}
          className="block text-label-md text-on-surface-variant mb-2"
        >
          {label || (en ? "Password" : "Senha")}
        </label>
        <div className="relative">
          <input
            id={inputId}
            type={visible ? "text" : "password"}
            value={value}
            onChange={(e) => handleChange(e.target.value)}
            required
            autoComplete="new-password"
            aria-describedby={statusId}
            className="w-full pl-4 pr-12 py-3 bg-surface-container-low border border-outline-variant focus:border-primary rounded-xl text-on-surface placeholder-on-surface-variant transition-colors"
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
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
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
              className={`h-1 rounded-full transition-colors duration-300 ${
                hasValue && segment < Math.max(score, 1)
                  ? style.bar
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
              {en ? "Strength" : "Força"}{" "}
              <span className={`font-semibold ${style.text}`}>
                {levelLabels[score]}
              </span>
            </>
          ) : en ? (
            "Your sprout grows stronger with your password."
          ) : (
            "Seu broto cresce conforme sua senha fica mais forte."
          )}
        </p>
      </div>

      <ul className="space-y-1">
        {RULE_ORDER.map((rule) => {
          const ok = met.includes(rule);
          return (
            <li
              key={rule}
              className={`flex items-center gap-2.5 px-2 py-1 rounded-lg text-body-sm transition-colors duration-500 ${
                ok && highlighted === rule
                  ? "bg-emerald-500/10"
                  : "bg-transparent"
              } ${ok ? "text-on-surface" : "text-on-surface-variant"}`}
            >
              <span
                aria-hidden="true"
                className={`w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${
                  ok
                    ? "bg-emerald-500 text-white"
                    : "border border-outline-variant"
                }`}
              >
                {ok && <Check size={11} strokeWidth={3} />}
              </span>
              <span>{ruleLabels[rule]}</span>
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
