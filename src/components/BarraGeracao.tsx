import React, { useEffect, useState } from "react";
import type { Avanco } from "../utils/ajudaIA";

interface BarraGeracaoProps {
  /** O que está sendo gerado, por exemplo "Organizando seu escopo". */
  titulo: string;
  avanco: Avanco;
}

/** Progresso medido pelas partes da resposta que já chegaram, e não por tempo. */
export const BarraGeracao: React.FC<BarraGeracaoProps> = ({ titulo, avanco }) => {
  const [segundos, setSegundos] = useState(0);

  useEffect(() => {
    const inicio = Date.now();
    const id = setInterval(() => setSegundos(Math.floor((Date.now() - inicio) / 1000)), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="w-full max-w-xl space-y-2 text-on-surface">
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-label-lg font-medium">{titulo}</span>
        <span className="text-label-lg font-medium tabular-nums">{avanco.percentual}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={titulo}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={avanco.percentual}
        className="h-3 overflow-hidden rounded-full border border-outline bg-surface-container-lowest"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
          style={{ width: `${avanco.percentual}%` }}
        />
      </div>
      <p className="flex justify-between gap-4 text-body-sm text-on-surface-variant">
        <span aria-live="polite">{avanco.etapa}</span>
        <span className="tabular-nums whitespace-nowrap">{segundos} s</span>
      </p>
      <p className="text-label-sm text-on-surface-variant">Costuma levar menos de 20 segundos. O limite é 45.</p>
    </div>
  );
};
