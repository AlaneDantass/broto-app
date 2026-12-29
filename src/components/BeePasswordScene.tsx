import React, { useEffect, useRef, useState } from "react";

// Peças 512x512 da abelhinha. Somadas com "lighter", os pesos de cada grupo dão 1.
// Os nomes com "_m" são as versões com as mãos nos olhos.
const PIECES = import.meta.glob<string>("../assets/abelhinha/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});

const SIZE = 512;
const FADE_MS = 220;

type Weights = Record<string, number>;

export interface BeeParts {
  wings: boolean;
  stripes: boolean;
  antennae: boolean;
  sprout: boolean;
}

interface BeePasswordSceneProps extends BeeParts {
  isFocused: boolean;
  isVisible: boolean;
  length: number;
  en: boolean;
  failed: boolean;
  onFail: (failed: boolean) => void;
}

function targetWeights(
  { wings, stripes, antennae, sprout }: BeeParts,
  isVisible: boolean,
  isFocused: boolean,
  length: number
): Weights {
  const hands = isVisible ? "_m" : "";
  const weights: Weights = {
    [`corpo${hands}`]: 1,
    [`asa${Number(wings)}${hands}`]: 1,
    [`lis${Number(stripes)}${hands}`]: 1,
    [`ant${Number(antennae)}${hands}`]: 1,
    [`bro${Number(sprout)}${hands}`]: 1,
  };
  if (!isVisible) {
    const complete = wings && stripes && antennae && sprout;
    const look = Math.round(Math.min(length / 14, 1) * 4);
    weights[complete ? "olho_f" : isFocused ? `olho_${look}` : "olho_r"] = 1;
  }
  return weights;
}

const prefersStill = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
  document.documentElement.getAttribute("data-reduzir-animacoes") === "true";

export const BeePasswordScene: React.FC<BeePasswordSceneProps> = ({
  wings,
  stripes,
  antennae,
  sprout,
  isFocused,
  isVisible,
  length,
  en,
  failed,
  onFail,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawnRef = useRef<Weights>({});
  const [images, setImages] = useState<Record<string, HTMLImageElement> | null>(null);

  useEffect(() => {
    let alive = true;
    const loading: Record<string, HTMLImageElement> = {};
    const decoded = Object.entries(PIECES).map(([path, url]) => {
      const image = new Image();
      loading[path.slice(path.lastIndexOf("/") + 1, -".webp".length)] = image;
      image.src = url;
      return image.decode();
    });
    Promise.all(decoded).then(
      () => {
        if (alive) setImages(loading);
      },
      (error: unknown) => {
        if (!alive) return;
        console.warn("Abelhinha: uma imagem não carregou.", error);
        onFail(true);
      }
    );
    return () => {
      alive = false;
      Object.values(loading).forEach((image) => image.removeAttribute("src"));
    };
  }, [onFail]);

  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (!images || !context) return;

    const from = drawnRef.current;
    const to = targetWeights(
      { wings, stripes, antennae, sprout },
      isVisible,
      isFocused,
      length
    );
    const keys = Object.keys({ ...from, ...to });
    if (keys.every((key) => from[key] === to[key])) return;

    const paint = (progress: number) => {
      const eased = progress * progress * (3 - 2 * progress);
      const weights: Weights = {};
      context.globalCompositeOperation = "source-over";
      context.clearRect(0, 0, SIZE, SIZE);
      context.globalCompositeOperation = "lighter";
      for (const key of keys) {
        const weight = (from[key] ?? 0) * (1 - eased) + (to[key] ?? 0) * eased;
        if (weight <= 0) continue;
        weights[key] = weight;
        context.globalAlpha = weight;
        context.drawImage(images[key], 0, 0);
      }
      drawnRef.current = weights;
    };

    // A primeira pintura e o modo de movimento reduzido trocam sem transição.
    if (Object.keys(from).length === 0 || prefersStill()) {
      paint(1);
      return;
    }

    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const progress = Math.min(Math.max((now - start) / FADE_MS, 0), 1);
      paint(progress);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [images, wings, stripes, antennae, sprout, isVisible, isFocused, length]);

  const ready = [
    wings && (en ? "wings" : "asas"),
    stripes && (en ? "stripes" : "listras"),
    antennae && (en ? "antennae" : "antenas"),
    sprout && (en ? "sprout" : "broto"),
  ].filter((part): part is string => Boolean(part));
  const count = ready.length;

  // Sem as imagens, os textos falam só da senha: não há abelhinha na tela.
  const status = failed
    ? isVisible
      ? en
        ? "The password is visible"
        : "A senha está visível"
      : count === 4
      ? en
        ? "All requirements met"
        : "Todos os requisitos atendidos"
      : en
      ? "Requirements met"
      : "Requisitos atendidos"
    : isVisible
    ? en
      ? "Eyes covered: the password is visible"
      : "Olhos cobertos: a senha está visível"
    : count === 4
    ? en
      ? "Bee complete"
      : "Abelhinha completa"
    : count > 0
    ? `${en ? "Ready" : "Prontas"}: ${ready.join(", ")}`
    : en
    ? "Bee waiting for your password"
    : "Abelhinha esperando a senha";

  const sceneLabel = failed
    ? en
      ? `Password requirements, ${count} of 4 met`
      : `Requisitos da senha, ${count} de 4 atendidos`
    : en
    ? `Password bee, ${count} of 4 parts ready${isVisible ? ", eyes covered because the password is visible" : ""}`
    : `Abelhinha da senha, ${count} de 4 partes prontas${isVisible ? ", olhos cobertos porque a senha está visível" : ""}`;

  return (
    <div
      role="img"
      aria-label={sceneLabel}
      className="relative w-full rounded-2xl overflow-hidden bg-surface-container-low border border-outline-variant/80 shadow-sm select-none"
    >
      {!failed && (
        <div className="relative h-[172px] overflow-hidden">
          <div className="absolute left-1/2 -bottom-[62px] -ml-[113px] w-[226px] h-[226px] rounded-full bg-primary-container [[data-poucas-cores=true]_&]:bg-surface-container-high" />
          <canvas
            ref={canvasRef}
            width={SIZE}
            height={SIZE}
            className="absolute left-1/2 bottom-0 -ml-24 w-48 h-48"
          />
        </div>
      )}
      <div className={`relative flex items-center justify-between gap-2 px-4 pt-[9px] pb-2.5 text-label-sm font-medium text-on-surface-variant ${failed ? "" : "border-t border-outline-variant/80"}`}>
        <span className="min-w-0">{status}</span>
        <span className="tabular-nums flex-shrink-0">{count}/4</span>
      </div>
    </div>
  );
};
