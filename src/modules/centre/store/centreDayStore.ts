import { userMessage } from "@/common/services/httpClient";
import { useMemo } from "react";
import { create } from "zustand";

import { readCache, writeCache } from "@/common/db/cacheRepo";
import { useSyncStore } from "@/common/sync/syncStore";
import type { PushedItem } from "@/common/sync/types";
import { istDate } from "@/common/utils/ist";

import { getWorkNatures, pullCentreDay } from "../services/centreDayService";
import type { CentreDay } from "../types/centreDay";
import { applyItem, applyOutbox } from "../utils/applyOutbox";
import { buildDayIndex, type DayIndex } from "../utils/dayIndex";

const WORK_NATURES_KEY = "work-natures";

function versionKey(ccId: number, date: string): string {
	return `version:${ccId}:${date}`;
}

function dayKey(ccId: number, date: string): string {
	return `day:${ccId}:${date}`;
}

// The centre's standing set-up (workers, blocks, duty timings, stock), kept apart from any one day so a day the phone never
// loaded can still be started offline, however many days the phone has been out of signal
function rosterKey(ccId: number): string {
	return `roster:${ccId}`;
}

// Strips a pulled day down to its set-up: nothing marked, assigned or collected yet
function toRoster(day: CentreDay): CentreDay {
	return {
		...day,
		attendance: [],
		assignments: [],
		collections: [],
		worker_requests: [],
		blocks: day.blocks.map((b) => ({ ...b, tapper_present: false, assigned_to: null, assigned_name: null, assignment_id: null })),
		stock: day.stock ? { ...day.stock, usage: [], items: day.stock.items.map((i) => ({ ...i, used_today: 0 })) } : undefined,
	};
}

// The roster as the start of a new day. Moves of other days are dropped, because a worker's posting to another centre was
// only known for the day that was pulled
function rosterFor(roster: CentreDay, date: string): CentreDay {
	const workers = roster.workers
		.filter((w) => !w.moved_from || !w.moved_until || w.moved_until >= date)
		.map((w) => (w.working_until && w.working_until < date ? { ...w, working_at: null, working_until: null } : w));
	return { ...roster, date, workers };
}

type CentreDayState = {
	ccId: number | null;
	// null follows today's IST date; a past date is shown view only
	selectedDate: string | null;
	serverDay: CentreDay | null;
	source: "server" | "cache" | null;
	savedAt: string | null;
	loading: boolean;
	error: string | null;
	workNatures: string[];
	open: (ccId: number) => Promise<void>;
	selectDate: (date: string | null, userId: number) => Promise<void>;
	pull: (userId: number) => Promise<void>;
	rollover: () => Promise<void>;
	bake: (pushed: PushedItem[]) => Promise<void>;
	loadWorkNatures: (userId: number) => Promise<void>;
	reset: () => void;
};

const initial = { ccId: null, selectedDate: null, serverDay: null, source: null, savedAt: null, loading: false, error: null, workNatures: [] };

function viewDate(state: Pick<CentreDayState, "selectedDate">): string {
	return state.selectedDate ?? istDate();
}

export const useCentreDayStore = create<CentreDayState>((set, get) => ({
	...initial,
	open: async (ccId) => {
		if (get().ccId !== ccId) set({ ...initial, ccId, loading: true });
		const date = viewDate(get());
		const cached = await readCache<CentreDay>(dayKey(ccId, date)).catch(() => null);
		let value = cached?.value ?? null;
		let savedAt = cached?.updatedAt ?? null;
		if (cached && get().selectedDate === null) void writeCache(rosterKey(ccId), toRoster(cached.value)).catch(() => undefined);
		// no day saved for today: start it from the roster, so attendance, blocks and collection work with no signal
		if (!value && get().selectedDate === null) {
			const roster = await readCache<CentreDay>(rosterKey(ccId)).catch(() => null);
			if (roster) {
				value = rosterFor(roster.value, date);
				savedAt = roster.updatedAt;
			}
		}
		if (get().ccId !== ccId || viewDate(get()) !== date) return;
		const current = get().serverDay;
		if (get().source === "server" && current?.date === date) return;
		set({ serverDay: value, savedAt, source: value ? "cache" : null, loading: !value });
	},
	selectDate: async (date, userId) => {
		const next = date === null || date >= istDate() ? null : date;
		const ccId = get().ccId;
		if (!ccId || next === get().selectedDate) return;
		set({ selectedDate: next, serverDay: null, source: null, savedAt: null, error: null, loading: true });
		await get().open(ccId);
		await get()
			.pull(userId)
			.catch(() => undefined);
	},
	pull: async (userId) => {
		const ccId = get().ccId;
		if (!ccId) return;
		const date = viewDate(get());
		// the date moved on (the phone stayed open past midnight, or came back after days): switch to today's day first
		if (get().serverDay?.date !== date) await get().open(ccId);
		if (!get().serverDay) set({ loading: true });
		try {
			const held = get().serverDay?.date === date ? await readCache<string>(versionKey(ccId, date)).catch(() => null) : null;
			const { data } = await pullCentreDay(userId, ccId, date, held?.value);
			if (get().ccId !== ccId || viewDate(get()) !== date) return;
			if (!data.changed || !data.day) {
				set({ source: "server", savedAt: new Date().toISOString(), loading: false, error: null });
				return;
			}
			const day = data.day;
			const savedAt = await writeCache(dayKey(ccId, day.date), day).catch(() => new Date().toISOString());
			if (get().selectedDate === null) await writeCache(rosterKey(ccId), toRoster(day)).catch(() => undefined);
			await writeCache(versionKey(ccId, day.date), data.version).catch(() => undefined);
			set({ serverDay: day, source: "server", savedAt, loading: false, error: null });
		} catch (error) {
			set({ loading: false, error: userMessage(error) });
			throw error;
		}
	},
	// Needs no signal: when today is a new date from the one on screen, open today's day from the cache or roster
	rollover: async () => {
		const { ccId, selectedDate, serverDay } = get();
		if (!ccId || selectedDate !== null || !serverDay || serverDay.date === istDate()) return;
		await get().open(ccId);
	},
	bake: async (pushed) => {
		const { serverDay, ccId } = get();
		if (!serverDay || !ccId) return;
		const next = pushed.reduce((day, p) => applyItem(day, p.item, p.id), serverDay);
		set({ serverDay: next });
		await writeCache(dayKey(ccId, next.date), next).catch(() => undefined);
	},
	loadWorkNatures: async (userId) => {
		const cached = await readCache<string[]>(WORK_NATURES_KEY).catch(() => null);
		if (cached && get().workNatures.length === 0) set({ workNatures: cached.value });
		try {
			const { data } = await getWorkNatures(userId);
			set({ workNatures: data });
			await writeCache(WORK_NATURES_KEY, data);
		} catch {
			// Cached list stays in use while offline
		}
	},
	reset: () => set(initial),
}));

// Past days are view only: the server records marks, assignments and collections against today
export function isPastDay(): boolean {
	const selected = useCentreDayStore.getState().selectedDate;
	return selected !== null && selected < istDate();
}

export function useIsPastDay(): boolean {
	const selected = useCentreDayStore((s) => s.selectedDate);
	return selected !== null && selected < istDate();
}

// Server day with every pending outbox action applied on top
export function currentDay(): CentreDay | null {
	const serverDay = useCentreDayStore.getState().serverDay;
	return serverDay ? applyOutbox(serverDay, useSyncStore.getState().items) : null;
}

export function useCentreDay(): CentreDay | null {
	const serverDay = useCentreDayStore((s) => s.serverDay);
	const items = useSyncStore((s) => s.items);
	return useMemo(() => (serverDay ? applyOutbox(serverDay, items) : null), [serverDay, items]);
}

export function useDayIndex(): DayIndex | null {
	const day = useCentreDay();
	return useMemo(() => (day ? buildDayIndex(day) : null), [day]);
}
