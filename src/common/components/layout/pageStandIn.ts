import { create } from "zustand";

// During a tab switch that would slide past other pages, the pager is parked on the page next to the destination
// and that slot shows the page you are leaving instead (`standIn[slot] = page to draw`), so the slide is one page wide.
export const usePageStandIn = create<{ standIn: Record<number, number> }>(() => ({ standIn: {} }));
