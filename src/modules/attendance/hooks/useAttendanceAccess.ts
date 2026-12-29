import { hasPermission, useAuthStore } from "@/modules/auth/store/authStore";
import { useIsPastDay } from "@/modules/centre/store/centreDayStore";
import type { DayIndex } from "@/modules/centre/utils/dayIndex";

// Who may do what on the Attendance screen: shared by the list pages and the sheets
export function useAttendanceAccess(index: DayIndex) {
	const session = useAuthStore((s) => s.session);
	const pastDay = useIsPastDay();
	const canAsk = hasPermission(session, "can_request_worker") && !pastDay;
	// senders bring workers from anywhere for any period; others who mark attendance bring one of their estate for today
	const canSendFull = hasPermission(session, "can_send_worker");
	const canSend = (canSendFull || hasPermission(session, "can_change_attendance")) && !pastDay;
	const requests = (index.day.worker_requests ?? []).filter((r) => r.status !== "cancelled");
	// workers sent here, and this centre's workers sent away, can be brought back
	const sentHere = index.day.workers.filter((w) => (w.moved_from != null || w.working_at != null) && !!w.move_id);
	// same rule as the web: today only, present for the normal shift, no double duty yet; half days are marked by whoever marks attendance
	const canDoubleDuty = hasPermission(session, "can_change_attendance") && !pastDay;
	return { canAsk, canSend, canSendFull, requests, sentHere, canDoubleDuty, canHalfDay: canDoubleDuty };
}
