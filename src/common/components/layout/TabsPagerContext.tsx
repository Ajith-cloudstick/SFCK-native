import { createContext, useContext } from "react";
import type { SharedValue } from "react-native-reanimated";

// What the pages and the fixed layers above them (like the Attendance toolbar) need from the tabs pager
export type TabsPagerContextValue = {
	/** Page index + progress into the next page, written by the pager on the UI thread */
	position: SharedValue<number>;
	/** The page the pager is on / heading to (changes when a swipe passes halfway) */
	selectedPage: number;
	goToPage: (page: number) => void;
	/** 1 while a tab switch is using stand-in pages: the fixed toolbars then keep the segment you chose instead of following the pager */
	hold: SharedValue<number>;
	/** The trip being animated while `hold` is 1: the slot the pager is parked on, the direction, and the tabs it leaves / reaches */
	trip: SharedValue<Trip>;
	/** Which page each pager slot is drawing right now (a slot can stand in for another page): the toolbars follow what is drawn */
	sources: SharedValue<number[]>;
};

export type Trip = { park: number; dir: number; fromTab: number; toTab: number };

/** How far (in page widths, 0 = in place) tab `tab`'s fixed toolbar is shifted during a stand-in trip; null when no trip is running */
export function tripOffset(tab: number, position: number, hold: number, trip: Trip): number | null {
	"worklet";
	if (!hold) return null;
	if (tab < Math.min(trip.fromTab, trip.toTab) || tab > Math.max(trip.fromTab, trip.toTab)) return 3; // a tab the trip doesn't pass stays out of sight
	return trip.park + Math.abs(tab - trip.fromTab) * trip.dir - position; // the tab sits on its own slot of the trip, one page per tab
}

/** The pager position expressed in the pages the slots are drawing (so a stand-in slot reads as the page it shows) */
export function sourcePosition(position: number, sources: number[]): number {
	"worklet";
	const lo = Math.floor(position);
	const a = sources[lo] ?? lo;
	const b = sources[lo + 1] ?? lo + 1;
	return a + (b - a) * (position - lo);
}

export const TabsPagerContext = createContext<TabsPagerContextValue | null>(null);

export function useTabsPager(): TabsPagerContextValue {
	const value = useContext(TabsPagerContext);
	if (!value) throw new Error("useTabsPager must be used inside the tabs layout");
	return value;
}
