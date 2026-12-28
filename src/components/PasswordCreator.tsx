import React, { useId, useMemo, useState } from "react";
import { Check, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { useLanguage } from "../contexts/LanguageContext";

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

interface TurtlePasswordSceneProps {
  hasLength: boolean;
  hasNumber: boolean;
  hasUppercase: boolean;
  hasSymbol: boolean;
  isFocused: boolean;
  isVisible: boolean;
  charProgress: number;
  score: number;
  en: boolean;
  ariaLabel: string;
}

/**
 * Efeito Turtle Password (#c-turtle-password):
 * Tartaruga botânica 3D clay que acompanha a digitação, esconde os olhos quando a senha
 * está visível e constrói seu casco em etapas (domo → relevos → escudos → tachas douradas).
 */
const TurtlePasswordScene: React.FC<TurtlePasswordSceneProps> = ({
  hasLength,
  hasNumber,
  hasUppercase,
  hasSymbol,
  isFocused,
  isVisible,
  charProgress,
  score,
  en,
  ariaLabel,
}) => {
  const uid = useId().replace(/:/g, "");
  // Acompanha o cursor horizontalmente enquanto o usuário digita
  const eyeOffsetX = isVisible ? 0 : isFocused ? -2 + charProgress * 4.5 : 0;
  const eyeOffsetY = isVisible ? 0 : isFocused ? 1.2 : 0;
  const headShiftX = isVisible ? -18 : isFocused ? 2 : 0;
  const headShiftY = isVisible ? 5 : 0;
  const domeScaleY = hasLength ? 1 : 0.72;
  const domeTranslateY = hasLength ? 0 : 14;

  const stageStatusText = useMemo(() => {
    if (isVisible) {
      return en ? "Privacy mode — eyes tucked away" : "Modo privado — olhinhos escondidos";
    }
    if (score === 0) {
      return en ? "Shell waiting to grow" : "Casco esperando crescer";
    }
    if (score === 1) {
      return en ? "Stage 1: Shell dome rising" : "Nível 1: Domo do casco subindo";
    }
    if (score === 2) {
      return en ? "Stage 2: Dorsal knobs formed" : "Nível 2: Relevos dorsais criados";
    }
    if (score === 3) {
      return en ? "Stage 3: Rim shields locked" : "Nível 3: Escudos da borda ativos";
    }
    return en ? "Stage 4: Golden studs & bloom!" : "Nível 4: Tachas douradas completas!";
  }, [en, isVisible, score]);

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className="relative w-full rounded-2xl overflow-hidden bg-surface-container-low border border-outline-variant/80 shadow-sm px-3 pt-3 pb-2.5 select-none"
    >
      {/* Brilho sutil de conclusão */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
          score === 4 && !isVisible ? "opacity-100" : "opacity-0"
        }`}
        style={{
          background:
            "radial-gradient(circle at 50% 42%, rgba(87, 126, 68, 0.14), transparent 70%)",
        }}
      />

      <svg
        viewBox="0 0 320 156"
        className="w-full h-32 sm:h-36 mx-auto block overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`clay-bg-${uid}`} cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor="#f3f6ef" />
            <stop offset="100%" stopColor="#e5ebe0" />
          </radialGradient>

          <linearGradient id={`clay-skin-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#9ec285" />
            <stop offset="65%" stopColor="#77a05d" />
            <stop offset="100%" stopColor="#587c42" />
          </linearGradient>

          <linearGradient id={`clay-belly-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ebe4cf" />
            <stop offset="100%" stopColor="#cbbfa0" />
          </linearGradient>

          <radialGradient id={`clay-shell-${uid}`} cx="40%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#7ea762" />
            <stop offset="55%" stopColor="#577e44" />
            <stop offset="100%" stopColor="#375b32" />
          </radialGradient>

          <linearGradient id={`clay-rim-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#658852" />
            <stop offset="100%" stopColor="#3e5932" />
          </linearGradient>

          <radialGradient id={`clay-gold-${uid}`} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fff2be" />
            <stop offset="45%" stopColor="#e6b84d" />
            <stop offset="100%" stopColor="#a9791d" />
          </radialGradient>

          <filter id={`soft-shadow-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#2b3a21" floodOpacity="0.18" />
          </filter>
        </defs>

        {/* Chão botânico */}
        <ellipse cx="160" cy="134" rx="108" ry="13" fill="var(--color-primary-container)" opacity="0.55" />
        <ellipse cx="160" cy="133" rx="88" ry="8" fill="#577e44" opacity="0.14" />

        {/* Pequenos elementos decorativos de jardim */}
        <g opacity="0.75">
          <path d="M52 132 C49 124, 42 121, 38 124 C42 128, 46 132, 52 132 Z" fill="#89b876" />
          <path d="M53 132 C55 122, 62 119, 65 123 C61 128, 57 132, 53 132 Z" fill="#669646" />
          <path d="M268 131 C265 124, 259 122, 256 125 C259 129, 263 131, 268 131 Z" fill="#89b876" />
        </g>

        {/* Cauda */}
        <path
          d="M90 116 C75 117, 68 113, 66 109 C74 109, 82 110, 92 110 Z"
          fill={`url(#clay-skin-${uid})`}
          style={{
            transform: isVisible ? "translateX(6px)" : "translateX(0px)",
            transition: "transform 420ms cubic-bezier(0.34, 1.56, 0.64, 1)",
          }}
        />

        {/* Patas traseira e dianteira (estilo clay arredondado) */}
        <g filter={`url(#soft-shadow-${uid})`}>
          <rect x="104" y="109" width="24" height="23" rx="11" fill={`url(#clay-skin-${uid})`} />
          <rect x="184" y="109" width="24" height="23" rx="11" fill={`url(#clay-skin-${uid})`} />
          {/* Dedinhos clay */}
          <circle cx="110" cy="130" r="2.6" fill="#dce5cf" />
          <circle cx="117" cy="131" r="2.6" fill="#dce5cf" />
          <circle cx="196" cy="131" r="2.6" fill="#dce5cf" />
          <circle cx="203" cy="130" r="2.6" fill="#dce5cf" />
        </g>

        {/* Cabeça e pescoço reativos (acompanham o texto e recolhem quando visible=true) */}
        <g
          style={{
            transform: `translate(${headShiftX}px, ${headShiftY}px)`,
            transition: "transform 450ms cubic-bezier(0.34, 1.56, 0.64, 1)",
          }}
        >
          {/* Pescoço */}
          <path
            d="M198 96 C214 96, 224 89, 229 80 L236 94 C228 106, 214 112, 196 112 Z"
            fill={`url(#clay-skin-${uid})`}
          />
          {/* Cabeça clay */}
          <ellipse
            cx="242"
            cy="82"
            rx="24"
            ry="20"
            fill={`url(#clay-skin-${uid})`}
            filter={`url(#soft-shadow-${uid})`}
          />
          {/* Brilho clay na testa */}
          <ellipse cx="236" cy="70" rx="10" ry="4.5" fill="#ffffff" opacity="0.26" />
          {/* Bochecha suave */}
          <ellipse cx="250" cy="88" rx="5.5" ry="3" fill="#b7cda3" opacity="0.65" />

          {/* Olhos (abertos e seguindo digitação OU fechados com privacidade) */}
          {isVisible ? (
            <g stroke="#2e4224" strokeWidth="2.5" strokeLinecap="round" fill="none">
              <path d="M233 78 Q238 83 243 78" />
              <path d="M248 78 Q253 83 258 78" />
            </g>
          ) : (
            <g>
              {/* Esclera */}
              <circle cx="238" cy="78" r="5.5" fill="#ffffff" />
              <circle cx="253" cy="78" r="5" fill="#ffffff" />
              {/* Pupilas acompanham a digitação */}
              <circle
                cx={238 + eyeOffsetX}
                cy={78 + eyeOffsetY}
                r="2.8"
                fill="#1c2717"
                style={{ transition: "cx 140ms ease-out, cy 140ms ease-out" }}
              />
              <circle
                cx={253 + eyeOffsetX}
                cy={78 + eyeOffsetY}
                r="2.6"
                fill="#1c2717"
                style={{ transition: "cx 140ms ease-out, cy 140ms ease-out" }}
              />
              {/* Reflexo nos olhos */}
              <circle cx={239 + eyeOffsetX * 0.6} cy={76.8 + eyeOffsetY * 0.6} r="1" fill="#ffffff" />
              <circle cx={254 + eyeOffsetX * 0.6} cy={76.8 + eyeOffsetY * 0.6} r="0.9" fill="#ffffff" />
            </g>
          )}

          {/* Sorriso calmo */}
          <path
            d={
              score >= 3 && !isVisible
                ? "M246 90 Q253 95 259 89"
                : "M247 90 Q252 92.5 257 90"
            }
            fill="none"
            stroke="#2e4224"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </g>

        {/* Plastrão (barriga clay) */}
        <path
          d="M95 111 Q156 123 216 111 Q211 119 156 122 Q101 119 95 111 Z"
          fill={`url(#clay-belly-${uid})`}
        />

        {/* Grupo do Casco 3D Clay (cresce em 4 camadas conforme as regras) */}
        <g filter={`url(#soft-shadow-${uid})`}>
          {/* Camada 1: Domo principal do casco (eleva quando length >= 8) */}
          <g
            style={{
              transformOrigin: "155px 112px",
              transform: `translateY(${domeTranslateY}px) scaleY(${domeScaleY})`,
              transition: "transform 520ms cubic-bezier(0.34, 1.56, 0.64, 1)",
            }}
          >
            <path
              d="M92 108 C92 56, 125 36, 156 36 C188 36, 219 56, 219 108 Z"
              fill={`url(#clay-shell-${uid})`}
            />
            {/* Brilho clay no topo do domo */}
            <ellipse
              cx="144"
              cy="56"
              rx="34"
              ry="13"
              fill="#ffffff"
              opacity={hasLength ? "0.22" : "0.1"}
              transform="rotate(-10 144 56)"
            />
            {/* Placas botânicas hexagonais internas */}
            <g
              stroke="#2e4224"
              strokeWidth="2"
              strokeLinejoin="round"
              fill="none"
              opacity={hasLength ? "0.45" : "0.18"}
              style={{ transition: "opacity 350ms ease" }}
            >
              <polygon points="156,48 176,60 176,82 156,94 136,82 136,60" />
              <line x1="156" y1="36" x2="156" y2="48" />
              <line x1="136" y1="60" x2="106" y2="70" />
              <line x1="176" y1="60" x2="205" y2="70" />
              <line x1="136" y1="82" x2="112" y2="102" />
              <line x1="176" y1="82" x2="198" y2="102" />
            </g>
          </g>

          {/* Camada 2: Relevos Dorsais / Shell Knobs (ativados por Número) */}
          <g
            style={{
              transformOrigin: "156px 65px",
              transform: hasNumber ? "scale(1)" : "scale(0)",
              opacity: hasNumber ? 1 : 0,
              transition: "transform 480ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 250ms ease",
            }}
          >
            <ellipse cx="131" cy="54" rx="10" ry="7" fill="#739c57" stroke="#375b32" strokeWidth="1.5" />
            <ellipse cx="156" cy="40" rx="12" ry="8" fill="#82ac64" stroke="#375b32" strokeWidth="1.5" />
            <ellipse cx="181" cy="54" rx="10" ry="7" fill="#739c57" stroke="#375b32" strokeWidth="1.5" />
            <ellipse cx="156" cy="37" rx="5" ry="2.2" fill="#ffffff" opacity="0.35" />
          </g>

          {/* Camada 3: Escudos de Borda / Rim Spikes (ativados por Letra Maiúscula) */}
          <g
            style={{
              transformOrigin: "156px 104px",
              transform: hasUppercase ? "scale(1)" : "scale(0.65)",
              opacity: hasUppercase ? 1 : 0,
              transition: "transform 500ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 280ms ease",
            }}
          >
            {[
              "M87 104 L97 92 L106 105 Z",
              "M106 105 L117 91 L127 105 Z",
              "M127 105 L139 90 L150 106 Z",
              "M150 106 L162 90 L173 106 Z",
              "M173 106 L185 91 L195 105 Z",
              "M195 105 L206 92 L222 104 Z",
            ].map((d, idx) => (
              <path
                key={idx}
                d={d}
                fill="#4a6c3a"
                stroke="#2e4224"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            ))}
          </g>

          {/* Borda principal do casco clay */}
          <path
            d="M88 108 Q156 118 223 108 Q224 100 216 99 Q156 108 94 99 Q86 100 88 108 Z"
            fill={`url(#clay-rim-${uid})`}
          />

          {/* Camada 4: Tachas Douradas & Broto Protetor / Gold Studs (ativados por Símbolo) */}
          <g
            style={{
              transformOrigin: "156px 76px",
              transform: hasSymbol ? "scale(1)" : "scale(0)",
              opacity: hasSymbol ? 1 : 0,
              transition: "transform 520ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 280ms ease",
            }}
          >
            {[
              { cx: 118, cy: 84, r: 4.8 },
              { cx: 140, cy: 71, r: 5.5 },
              { cx: 156, cy: 60, r: 6 },
              { cx: 172, cy: 71, r: 5.5 },
              { cx: 194, cy: 84, r: 4.8 },
            ].map((stud, idx) => (
              <g key={idx}>
                <circle
                  cx={stud.cx}
                  cy={stud.cy}
                  r={stud.r}
                  fill={`url(#clay-gold-${uid})`}
                  stroke="#7f5710"
                  strokeWidth="1.2"
                />
                <circle
                  cx={stud.cx - stud.r * 0.28}
                  cy={stud.cy - stud.r * 0.28}
                  r={stud.r * 0.28}
                  fill="#ffffff"
                  opacity="0.75"
                />
              </g>
            ))}

            {/* Pequeno broto nascendo no topo do casco */}
            <path
              d="M156 32 C156 22, 155 16, 157 12"
              fill="none"
              stroke="#375b32"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M156 22 C148 21, 144 16, 144 11 C150 11, 155 15, 156 22 Z"
              fill="#669646"
            />
            <path
              d="M156 18 C164 18, 169 13, 170 7 C163 7, 157 11, 156 18 Z"
              fill="#89b876"
            />
          </g>
        </g>
      </svg>

      {/* Legenda discreta da construção do casco */}
      <div className="mt-1 flex items-center justify-between gap-2 px-1">
        <span className="inline-flex items-center gap-1.5 text-label-sm text-on-surface-variant font-medium truncate">
          <ShieldCheck
            size={14}
            aria-hidden="true"
            className={score === 4 ? "text-primary flex-shrink-0" : "text-on-surface-variant flex-shrink-0"}
          />
          <span className="truncate">{stageStatusText}</span>
        </span>
        <span className="text-label-sm font-medium text-on-surface-variant tabular-nums flex-shrink-0">
          {score}/4
        </span>
      </div>
    </div>
  );
};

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

  const met = useMemo(
    () => RULE_ORDER.filter((rule) => RULE_TESTS[rule](value)),
    [value]
  );
  const score = met.length;
  const hasValue = value.length > 0;
  const hasLength = met.includes("length");
  const hasNumber = met.includes("number");
  const hasUppercase = met.includes("uppercase");
  const hasSymbol = met.includes("symbol");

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
    ? {
        length: "Shell dome",
        number: "Dorsal knobs",
        uppercase: "Rim shields",
        symbol: "Gold studs",
      }
    : {
        length: "Domo",
        number: "Relevos",
        uppercase: "Escudos",
        symbol: "Tachas",
      };

  const handleChange = (next: string) => {
    const newlyMet = RULE_ORDER.filter(
      (rule) => RULE_TESTS[rule](next) && !met.includes(rule)
    );
    if (newlyMet.length > 0) setHighlighted(newlyMet[newlyMet.length - 1]);
    onChange(next);
  };

  const barColor = LEVEL_BARS[score];
  const heroLabel = en
    ? `Interactive password strength tortoise, ${score} of 4 shell protections active${visible ? ", eyes hidden for privacy" : ""}`
    : `Tartaruga interativa de força da senha, ${score} de 4 proteções no casco ativas${visible ? ", olhos recolhidos por privacidade" : ""}`;

  return (
    <div className="space-y-3.5">
      {!compact && (
        <TurtlePasswordScene
          hasLength={hasLength}
          hasNumber={hasNumber}
          hasUppercase={hasUppercase}
          hasSymbol={hasSymbol}
          isFocused={isFocused}
          isVisible={visible}
          charProgress={Math.min(value.length / 16, 1)}
          score={score}
          en={en}
          ariaLabel={heroLabel}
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
          ) : en ? (
            "Each requirement strengthens the turtle shell."
          ) : (
            "Cada requisito fortalece o casco da tartaruga."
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
                <span className="truncate">{ruleLabels[rule]}</span>
              </span>
              {!compact && (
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
