import { createContext } from "react";
import type { Task } from "../types/database";

export interface PomodoroControls {
  start: (task: Task) => void;
}

export const PomodoroContext = createContext<PomodoroControls | undefined>(undefined);
