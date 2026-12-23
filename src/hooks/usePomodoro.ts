import { useContext } from "react";
import { PomodoroContext } from "../contexts/pomodoroContext";

export const usePomodoro = () => {
  const context = useContext(PomodoroContext);
  if (!context) throw new Error("usePomodoro deve ser usado dentro de PomodoroProvider");
  return context;
};
