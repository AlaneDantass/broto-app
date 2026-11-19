import React, { useEffect, useRef, useState } from "react";

const POSTER_SRC = "/img/login-poster.jpg";
const WEBM_SRC = "/media/login-bg.webm";
const MP4_SRC = "/media/login-bg.mp4";

/** Retorna true quando o vídeo NÃO deve ser carregado (telas pequenas, reduced motion ou preferência sensorial). */
const useStaticBackground = (): boolean => {
  const query = "(max-width: 767px), (prefers-reduced-motion: reduce)";
  const computeStatic = () => {
    if (typeof window === "undefined") return true;
    const reducedAttr =
      document.documentElement.getAttribute("data-reduzir-animacoes") === "true";
    return reducedAttr || window.matchMedia(query).matches;
  };

  const [isStatic, setIsStatic] = useState(computeStatic);

  useEffect(() => {
    const mql = window.matchMedia(query);
    const update = () => setIsStatic(computeStatic());
    update();
    mql.addEventListener("change", update);

    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-reduzir-animacoes"],
    });

    return () => {
      mql.removeEventListener("change", update);
      observer.disconnect();
    };
  }, []);

  return isStatic;
};

/**
 * Fundo animado das telas de login e cadastro.
 * Camadas (de baixo para cima): poster → vídeo → overlay com blur.
 * Deve ser montado apenas nas rotas de autenticação (não no layout global).
 */
export const AuthVideoBackground: React.FC = () => {
  const isStatic = useStaticBackground();
  const [videoFailed, setVideoFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const showVideo = !isStatic && !videoFailed;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    video.play().catch(() => {
      // Autoplay bloqueado: o poster continua visível.
    });
  }, [showVideo]);

  return (
    <div className="auth-bg" aria-hidden="true">
      <div
        className="auth-bg-poster"
        style={{ backgroundImage: `url(${POSTER_SRC})` }}
      />
      {showVideo && (
        <video
          ref={videoRef}
          className="auth-bg-video"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster={POSTER_SRC}
          tabIndex={-1}
          disablePictureInPicture
          onError={() => setVideoFailed(true)}
        >
          <source src={WEBM_SRC} type="video/webm" />
          <source
            src={MP4_SRC}
            type="video/mp4"
            onError={() => setVideoFailed(true)}
          />
        </video>
      )}
      <div className="auth-bg-overlay" />
    </div>
  );
};
