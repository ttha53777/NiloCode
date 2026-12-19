import { createContext } from "react";
import type { ThreadLayout } from "./threadLayout";

export const ThreadPaneContext = createContext<{
  layout: ThreadLayout;
  canAdd: boolean;
  canArrange: boolean;
  compact: boolean;
  select: (key: string) => void;
  close: () => void;
  focus: () => void;
  arrange: (stacked: boolean) => void;
  add: (key: string) => void;
} | null>(null);
