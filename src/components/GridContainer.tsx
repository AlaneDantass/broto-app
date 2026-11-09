import React from "react";

interface GridContainerProps {
  children: React.ReactNode;
  className?: string;
}

export const GridContainer: React.FC<GridContainerProps> = ({
  children,
  className = ""
}) => {
  return (
    <div
      className={`bg-transparent border-0 p-0 shadow-none md:bg-grid-container md:rounded-lg md:border md:border-outline-variant md:p-6 md:shadow-sm ${className}`}
    >
      {children}
    </div>
  );
};
