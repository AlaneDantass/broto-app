import React, { useEffect, useRef, useState } from "react";

const POSTER_SRC = "/img/login-poster.jpg";
const WEBM_SRC = "/media/login-bg.webm";
const MP4_SRC = "/media/login-bg.mp4";

/** Retorna true quando o vídeo NÃO deve ser carregado (telas pequenas ou reduced motion). */
const useStaticBackground = (): boolean => {
  const query = "(max-width: 767px), (prefers-reduced-motion: reduce)";
  const [isStatic, setIsStatic] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches
  );

  useEffect(() => {
    const mql = window.matchMedia(query);
    const update = () => setIsStatic(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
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
    // React nem sempre emite o atributo `muted`; garante autoplay em navegadores estritos.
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
