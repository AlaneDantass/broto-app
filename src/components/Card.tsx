import React from "react";

interface CardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}

export const Card: React.FC<CardProps> = ({ children, className = "", onClick }) => (
  <div
    onClick={onClick}
    className={`bg-surface-container rounded-xl border border-outline-variant/70 p-4 md:p-6 md:shadow-sm md:hover:shadow-md transition-shadow ${
      onClick ? "cursor-pointer" : ""
    } ${className}`}
  >
    {children}
  </div>
);
