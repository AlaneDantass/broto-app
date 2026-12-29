import React from "react";

// Símbolo oficial do Broto: o mesmo arquivo do ícone da aba e do app instalado.
export const Logo: React.FC<React.ImgHTMLAttributes<HTMLImageElement>> = (props) => (
  <img src="/favicon.svg" alt="" width={64} height={64} {...props} />
);
