import type { Worker } from "@/modules/centre/types/centreDay";
import type { DayIndex } from "@/modules/centre/utils/dayIndex";

import type { AttendanceFilter } from "../types/attendance";

export const FILTERS: AttendanceFilter[] = ["all", "to_mark", "present"];

export function matches(index: DayIndex, worker: Worker, filter: AttendanceFilter): boolean {
	const record = index.attendance.get(worker.id);
	if (filter === "to_mark") return !record;
	if (filter === "present") return record?.status === "present";
	return true;
}

export function matchesQuery(worker: Worker, query: string): boolean {
	const q = query.trim().toLowerCase();
	return !q || worker.name.toLowerCase().includes(q) || (worker.name_ml ?? "").includes(q) || worker.check_roll_no.toLowerCase().includes(q) || (worker.current_code ?? "").toLowerCase().includes(q);
}

// Workers sent to other centres are listed last, under "All" only
export function visibleWorkers(index: DayIndex, filter: AttendanceFilter, query: string): Worker[] {
	const listed = index.markable.filter((w) => matches(index, w, filter) && matchesQuery(w, query));
	return filter === "all" ? [...listed, ...index.away.filter((w) => matchesQuery(w, query))] : listed;
}
