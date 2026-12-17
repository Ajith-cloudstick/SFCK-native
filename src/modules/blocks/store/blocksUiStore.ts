import { create } from "zustand";

// Blocks / Other work are two list pages under one fixed toggle, so the toggle's height is shared here
// and the pages start just below it.
export const useBlocksUi = create<{ toolbarHeight: number }>(() => ({ toolbarHeight: 0 }));
