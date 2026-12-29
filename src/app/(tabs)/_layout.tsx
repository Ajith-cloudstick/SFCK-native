import { Redirect, usePathname, useRouter } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Extrapolation, interpolate, useDerivedValue, useSharedValue } from "react-native-reanimated";

import { TAB_ORDER, TabBar } from "@/common/components/layout/TabBar";
import { TabsPager, type TabsPagerHandle } from "@/common/components/layout/TabsPager";
import { usePageStandIn } from "@/common/components/layout/pageStandIn";
import { TabsPagerContext, type Trip } from "@/common/components/layout/TabsPagerContext";
import { colors } from "@/common/theme/tokens";
import { AttendanceChrome } from "@/modules/attendance/components/AttendanceChrome";
import { AttendanceFilterPage } from "@/modules/attendance/pages/AttendancePage";
import { useAuthStore } from "@/modules/auth/store/authStore";
import { BlocksChrome } from "@/modules/blocks/components/BlocksChrome";
import { BlocksPage } from "@/modules/blocks/pages/BlocksPage";
import { CentreHeader } from "@/modules/centre/components/CentreHeader";
import { useCentreSync } from "@/modules/centre/hooks/useCentreSync";
import { CollectionPage } from "@/modules/collection/pages/CollectionPage";
import { TodayPage } from "@/modules/today/pages/TodayPage";

// One pager, seven pages. Attendance is three of them (its All / To mark / Present lists), Blocks is two (Blocks / Other work), so swiping the employee list
// moves between the filters and carries straight on to the next tab at either end; no nested pager to fight over the swipe.
const PAGES = [
	<TodayPage key="today" />,
	<AttendanceFilterPage key="all" filter="all" />,
	<AttendanceFilterPage key="to_mark" filter="to_mark" />,
	<AttendanceFilterPage key="present" filter="present" />,
	<BlocksPage key="blocks" segment="blocks" />,
	<BlocksPage key="work" segment="work" />,
	<CollectionPage key="collection" />,
];
const SLOTS = PAGES.map((_, i) => <PageSlot key={i} index={i} />); // what the pager holds: each slot normally draws its own page
const PAGE_TAB = [0, 1, 1, 1, 2, 2, 3]; // which bottom tab each page belongs to
const TAB_FIRST_PAGE = [0, 1, 4, 6];
const TAB_LAST_PAGE = [0, 3, 5, 6];
const ATTENDANCE_TAB = 1;
const BLOCKS_TAB = 2;

// A page slot: draws its own page, or the page being left while a tab switch is using it as a stand-in
function PageSlot({ index }: { index: number }) {
	const source = usePageStandIn((s) => s.standIn[index]);
	return PAGES[source ?? index];
}

const indexOfPath = (path: string) => TAB_ORDER.indexOf((path.split("/").filter(Boolean).pop() ?? "") as (typeof TAB_ORDER)[number]);

export default function TabsLayout() {
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const centreId = useAuthStore((s) => s.centreId);
	useCentreSync(userId, centreId);

	const router = useRouter();
	const pathname = usePathname();
	const lastAttendancePage = useRef(1); // coming back to Attendance lands on the filter you left it on
	const lastBlocksPage = useRef(4); // same for Blocks / Other work
	const pageOfTab = (tab: number) =>
		tab === ATTENDANCE_TAB ? lastAttendancePage.current : tab === BLOCKS_TAB ? lastBlocksPage.current : (TAB_FIRST_PAGE[tab] ?? 0);
	const initial = useRef(pageOfTab(Math.max(0, indexOfPath(pathname)))).current;

	const [selectedPage, setSelectedPage] = useState(initial);
	const position = useSharedValue(initial);
	const hold = useSharedValue(0);
	const trip = useSharedValue<Trip>({ park: 0, dir: 1, fromTab: 0, toTab: 0 });
	const sources = useSharedValue<number[]>(PAGES.map((_, i) => i));
	const standMap = useRef<Record<number, number>>({}); // slot -> the page it draws instead of its own, right now

	// Slots next to a tab you are not on draw the sub-page you left that tab on (not whichever one the swipe would meet first),
	// so swiping or tapping back always returns you to the same list.
	const applyStandIn = (tripSlots: Record<number, number> = {}) => {
		const map: Record<number, number> = {};
		const here = PAGE_TAB[shown.current];
		if (here !== ATTENDANCE_TAB) for (const slot of [TAB_FIRST_PAGE[ATTENDANCE_TAB], TAB_LAST_PAGE[ATTENDANCE_TAB]]) if (slot !== undefined && slot !== lastAttendancePage.current) map[slot] = lastAttendancePage.current;
		if (here !== BLOCKS_TAB) for (const slot of [TAB_FIRST_PAGE[BLOCKS_TAB], TAB_LAST_PAGE[BLOCKS_TAB]]) if (slot !== undefined && slot !== lastBlocksPage.current) map[slot] = lastBlocksPage.current;
		Object.assign(map, tripSlots);
		standMap.current = map;
		sources.set(PAGES.map((_, i) => map[i] ?? i));
		usePageStandIn.setState({ standIn: map });
	};
	const pager = useRef<TabsPagerHandle>(null);
	const shown = useRef(initial); // the page the pager last settled on
	const tapTarget = useRef<number | null>(null); // the page the user last asked for, while the pager is still sliding to it

	// The bottom bar's indicator stays on Attendance while its three lists swipe past
	// (during a stand-in trip it glides straight from the tab you leave to the tab you reach)
	const tabPosition = useDerivedValue(() => {
		if (hold.get()) {
			const t = trip.get();
			const progress = Math.min(Math.max((position.get() - t.park) * t.dir, 0), Math.abs(t.toTab - t.fromTab));
			return t.fromTab + Math.sign(t.toTab - t.fromTab) * progress;
		}
		return interpolate(position.get(), [0, 1, 3, 4, 5, 6], [0, 1, 1, 2, 2, 3], Extrapolation.CLAMP);
	});

	const goToPage = useCallback(
		(page: number) => {
			const from = tapTarget.current ?? shown.current;
			const fromTab = PAGE_TAB[from] ?? 0;
			const toTab = PAGE_TAB[page] ?? 0;
			tapTarget.current = page;
			setSelectedPage(page);
			// Inside one tab (its own All / To mark / Present or Blocks / Other work switch) the pages simply slide.
			// Between tabs the slide goes straight from the page you are on to the destination: the pager is parked next to the
			// destination, that slot draws the page you are leaving, and one page-wide slide does the rest.
			if (fromTab === toTab || Math.abs(page - from) === 1) {
				pager.current?.setPage(page);
				return;
			}
			// Page by page the slide would cross every list of the tabs in between: instead the pager is parked so that exactly one
			// page per tab separates the tab you leave from the one you reach, and each of those slots draws that tab's remembered page.
			const dir = toTab > fromTab ? 1 : -1;
			const hops = Math.abs(toTab - fromTab);
			const park = page - dir * hops;
			const slots: Record<number, number> = { [park]: from };
			for (let i = 1; i < hops; i++) slots[park + dir * i] = pageOfTab(fromTab + dir * i);
			trip.set({ park, dir, fromTab, toTab });
			hold.set(1);
			applyStandIn(slots);
			// let the stand-ins draw before the pager moves, so nothing flashes
			requestAnimationFrame(() =>
				requestAnimationFrame(() => {
					pager.current?.jumpTo(park);
					pager.current?.setPage(page);
				}),
			);
		},
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[hold, trip, sources],
	);

	const selectTab = useCallback(
		(tab: number) => {
			if (PAGE_TAB[tapTarget.current ?? shown.current] === tab) return;
			goToPage(pageOfTab(tab));
		},
		[goToPage],
	);

	// Page chosen by a swipe (passes halfway): only highlights change, nothing is built or navigated
	const onSelected = useCallback((page: number) => {
		if (tapTarget.current === null) setSelectedPage(standMap.current[page] ?? page);
	}, []);

	// The pager stopped: now (and only now) tell the router
	const onSettled = useCallback(
		(page: number) => {
			const wanted = tapTarget.current;
			// rapid taps: if the pager came to rest on an older page, go straight on to the newest one
			if (wanted !== null && wanted !== page) {
				pager.current?.setPage(wanted);
				return;
			}
			tapTarget.current = null;
			// swiped onto a slot that is standing in for the remembered sub-page: carry on from that real page
			const landed = standMap.current[page] ?? page;
			if (landed !== page) pager.current?.jumpTo(landed);
			hold.set(0);
			page = landed;
			shown.current = page;
			setSelectedPage(page);
			if (PAGE_TAB[page] === ATTENDANCE_TAB) lastAttendancePage.current = page;
			if (PAGE_TAB[page] === BLOCKS_TAB) lastBlocksPage.current = page;
			const name = TAB_ORDER[PAGE_TAB[page] ?? 0];
			applyStandIn();
			if (name && indexOfPath(pathname) !== PAGE_TAB[page]) router.navigate(`/${name}`);
		},
		[pathname, router],
	);

	useEffect(() => applyStandIn(), []); // eslint-disable-line react-hooks/exhaustive-deps

	// Something else navigated to a tab (for example a "pending item" on Home): bring the pager along
	useEffect(() => {
		const tab = indexOfPath(pathname);
		const current = PAGE_TAB[tapTarget.current ?? shown.current];
		if (tab >= 0 && tab !== current) goToPage(pageOfTab(tab));
	}, [pathname, goToPage]);

	const context = useMemo(() => ({ position, selectedPage, goToPage, hold, trip, sources }), [position, selectedPage, goToPage, hold, trip, sources]);

	if (!userId) return <Redirect href="/login" />;
	if (!centreId) return <Redirect href="/" />;

	return (
		<TabsPagerContext.Provider value={context}>
			<View style={styles.root}>
				<StatusBar style="light" />
				{/* One header for every tab, drawn once outside the pager: it never moves while the pages swipe */}
				<CentreHeader />
				<View style={styles.body}>
					<TabsPager ref={pager} pages={SLOTS} initialIndex={initial} position={position} onSelected={onSelected} onSettled={onSettled} />
					{/* Attendance's search + filter tabs: fixed over its three list pages */}
					<AttendanceChrome />
					<BlocksChrome />
					<TabBar active={PAGE_TAB[selectedPage] ?? 0} position={tabPosition} onSelect={selectTab} />
				</View>
				{/* The router still owns which tab is current (deep links, router.navigate); it draws nothing itself */}
				<View style={styles.hidden} pointerEvents="none">
					<Tabs screenOptions={{ headerShown: false }} tabBar={() => null}>
						<Tabs.Screen name="today" />
						<Tabs.Screen name="attendance" />
						<Tabs.Screen name="blocks" />
						<Tabs.Screen name="collection" />
					</Tabs>
				</View>
			</View>
		</TabsPagerContext.Provider>
	);
}

const styles = StyleSheet.create({
	root: { flex: 1, backgroundColor: colors.canvas },
	body: { flex: 1 },
	hidden: { position: "absolute", width: 0, height: 0, overflow: "hidden" },
});
