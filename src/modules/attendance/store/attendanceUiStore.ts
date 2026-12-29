import { create } from "zustand";

import type { Worker } from "@/modules/centre/types/centreDay";

// Attendance is three swipeable list pages (All / To mark / Present) plus one fixed toolbar and one set of sheets,
// so what they share (the search text, which sheet is open, who it is for) lives here rather than in one component.
type AttendanceUi = {
	query: string;
	sheetOpen: boolean;
	asking: boolean;
	bringing: boolean;
	halfFor: Worker | null;
	collectFor: Worker | null;
	/** Height of the fixed toolbar, so the list pages start just below it */
	toolbarHeight: number;
};

export const useAttendanceUi = create<AttendanceUi>(() => ({
	query: "",
	sheetOpen: false,
	asking: false,
	bringing: false,
	halfFor: null,
	collectFor: null,
	toolbarHeight: 0,
}));
