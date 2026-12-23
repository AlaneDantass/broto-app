import { createContext } from "react";
import type { Task } from "../types/database";

export interface PomodoroControls {
  start: (task: Task) => void;
  isWidgetVisible: boolean; // cronômetro minimizado na tela
}

export const PomodoroContext = createContext<PomodoroControls | undefined>(undefined);
