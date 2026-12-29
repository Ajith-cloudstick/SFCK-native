import { useEffect, useMemo, useRef } from "react";
import { PanResponder, Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue } from "react-native-reanimated";

import { sourcePosition, tripOffset, useTabsPager } from "@/common/components/layout/TabsPagerContext";
import { Icon } from "@/common/components/ui/Icon";
import { PagerSegmentedControl } from "@/common/components/ui/PagerSegmentedControl";
import { Text } from "@/common/components/ui/Text";
import { TextField } from "@/common/components/ui/TextField";
import { useT } from "@/common/i18n";
import { colors, sizes, spacing } from "@/common/theme/tokens";
import { useDayIndex } from "@/modules/centre/store/centreDayStore";
import type { DayIndex } from "@/modules/centre/utils/dayIndex";
import { timingFor } from "@/modules/centre/utils/duty";
import { CollectionEntrySheet } from "@/modules/collection/components/CollectionEntrySheet";
import { AskWorkersSheet } from "@/modules/workers/components/AskWorkersSheet";
import { SendWorkersSheet } from "@/modules/workers/components/SendWorkersSheet";

import { useAttendanceAccess } from "../hooks/useAttendanceAccess";
import { useSetHalfDay } from "../hooks/useSetHalfDay";
import { useAttendanceUi } from "../store/attendanceUiStore";
import { FILTERS, matches } from "../utils/filterWorkers";
import { HalfDaySheet } from "./HalfDaySheet";
import { ManualEntrySheet } from "./ManualEntrySheet";

// Pager pages: 0 Home · 1-3 Attendance (All / To mark / Present) · 4 Blocks · 5 Collection
export const ATTENDANCE_FIRST_PAGE = 1;
const ATTENDANCE_LAST_PAGE = ATTENDANCE_FIRST_PAGE + FILTERS.length - 1;
const HOME_PAGE = 0;
const BLOCKS_PAGE = ATTENDANCE_LAST_PAGE + 1;
const JUMP_DISTANCE = 50;

// Drawn once above the pager when a day is loaded: the fixed toolbar and the sheets all three list pages share
export function AttendanceChrome() {
	const index = useDayIndex();
	useEffect(() => {
		if (!index) useAttendanceUi.setState({ toolbarHeight: 0 });
	}, [index]);
	if (!index) return null;
	return (
		<>
			<AttendanceToolbar index={index} />
			<AttendanceSheets index={index} />
		</>
	);
}

function AttendanceToolbar({ index }: { index: DayIndex }) {
	const t = useT();
	const { position, selectedPage, goToPage, hold, trip, sources } = useTabsPager();
	const query = useAttendanceUi((s) => s.query);
	const width = useSharedValue(0);
	const tapperTiming = timingFor(index.day, "tapper");

	const counts = useMemo(
		() => FILTERS.map((filter) => index.markable.filter((w) => matches(index, w, filter)).length),
		[index],
	);
	const labels = [t("attendance.filterAll"), t("attendance.filterToMark"), t("attendance.filterPresent")].map((label, i) => `${label} ${counts[i] ?? 0}`);

	// The filter you chose stays highlighted while the toolbar slides away to Home or Blocks (it only follows the pager inside Attendance)
	const filterPosition = useSharedValue(position.get());
	useAnimatedReaction(
		() => (hold.get() ? -1 : position.get()),
		(p) => {
			if (p >= ATTENDANCE_FIRST_PAGE && p <= ATTENDANCE_LAST_PAGE) filterPosition.set(sourcePosition(p, sources.get()));
		},
	);
	const chosen = useRef(Math.min(Math.max(selectedPage - ATTENDANCE_FIRST_PAGE, 0), FILTERS.length - 1));
	if (selectedPage >= ATTENDANCE_FIRST_PAGE && selectedPage <= ATTENDANCE_LAST_PAGE) chosen.current = selectedPage - ATTENDANCE_FIRST_PAGE;

	// Stays put while swiping between the three lists; slides away with the page when you leave Attendance for Home or Blocks
	const slide = useAnimatedStyle(() => {
		const p = position.get();
		const w = width.get();
		const trips = tripOffset(1, p, hold.get(), trip.get());
		if (trips !== null) return { transform: [{ translateX: trips * w }] };
		const x = p < ATTENDANCE_FIRST_PAGE ? (ATTENDANCE_FIRST_PAGE - p) * w : p > ATTENDANCE_LAST_PAGE ? -(p - ATTENDANCE_LAST_PAGE) * w : 0;
		return { transform: [{ translateX: x }] };
	});

	const onLayout = (e: LayoutChangeEvent) => {
		width.set(e.nativeEvent.layout.width);
		useAttendanceUi.setState({ toolbarHeight: Math.round(e.nativeEvent.layout.height) });
	};

	// A swipe on the toolbar (not on the employee lists) goes straight to the neighbouring tab
	const go = useRef(goToPage);
	go.current = goToPage;
	const responder = useMemo(
		() =>
			PanResponder.create({
				onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
				onPanResponderTerminationRequest: () => false,
				onPanResponderRelease: (_e, g) => {
					if (g.dx <= -JUMP_DISTANCE) go.current(BLOCKS_PAGE);
					else if (g.dx >= JUMP_DISTANCE) go.current(HOME_PAGE);
				},
			}),
		[],
	);

	return (
		<Animated.View style={[styles.toolbar, slide]} onLayout={onLayout} {...responder.panHandlers}>
			<TextField
				icon="search"
				value={query}
				onChangeText={(text) => useAttendanceUi.setState({ query: text })}
				placeholder={t("attendance.searchPlaceholder")}
				autoCorrect={false}
				returnKeyType="search"
				clearButtonMode="while-editing"
				trailing={
					<Pressable onPress={() => useAttendanceUi.setState({ sheetOpen: true })} style={styles.trailing} accessibilityRole="button" accessibilityLabel={t("attendance.enterId")}>
						<Icon name="hash" color={colors.brand[700]} />
					</Pressable>
				}
			/>
			<PagerSegmentedControl
				labels={labels}
				position={filterPosition}
				firstPage={ATTENDANCE_FIRST_PAGE}
				selected={chosen.current}
				onSelect={(segment) => goToPage(ATTENDANCE_FIRST_PAGE + segment)}
			/>
			{tapperTiming ? (
				<View style={styles.meta}>
					<Icon name="clock" size="sm" color={colors.textSubtle} />
					<Text variant="caption" tone="subtle" tabular>
						{t("attendance.onTimeUntil", { time: tapperTiming.normal_until })}
					</Text>
				</View>
			) : null}
		</Animated.View>
	);
}

function AttendanceSheets({ index }: { index: DayIndex }) {
	const { canSendFull, sentHere } = useAttendanceAccess(index);
	const setHalfDay = useSetHalfDay();
	const sheetOpen = useAttendanceUi((s) => s.sheetOpen);
	const asking = useAttendanceUi((s) => s.asking);
	const bringing = useAttendanceUi((s) => s.bringing);
	const halfFor = useAttendanceUi((s) => s.halfFor);
	const collectFor = useAttendanceUi((s) => s.collectFor);
	const set = useAttendanceUi.setState;
	const halfCandidates = halfFor ? index.markable.filter((w) => w.id !== halfFor.id && index.attendance.get(w.id)?.status === "present") : [];

	return (
		<>
			<ManualEntrySheet visible={sheetOpen} onClose={() => set({ sheetOpen: false })} onCollect={(worker) => set({ sheetOpen: false, collectFor: worker })} />
			<HalfDaySheet
				key={`half-${halfFor?.id ?? "none"}`}
				worker={halfFor}
				record={halfFor ? index.attendance.get(halfFor.id) : undefined}
				candidates={halfCandidates}
				onClose={() => set({ halfFor: null })}
				onMark={(coveredBy) => {
					if (halfFor) void setHalfDay(halfFor, true, coveredBy).then((saved) => saved && set({ halfFor: null }));
				}}
				onFullDay={() => {
					if (halfFor) void setHalfDay(halfFor, false, null).then((saved) => saved && set({ halfFor: null }));
				}}
			/>
			<AskWorkersSheet visible={asking} estateId={index.day.centre.estate_id} onClose={() => set({ asking: false })} />
			<SendWorkersSheet
				visible={bringing}
				ccId={index.day.centre.id}
				ccName={index.day.centre.name}
				estateId={index.day.centre.estate_id}
				date={index.day.date}
				sentHere={canSendFull ? sentHere : []}
				todayOnly={!canSendFull}
				onClose={() => set({ bringing: false })}
			/>
			<CollectionEntrySheet
				key={`collect-${collectFor?.id ?? "none"}`}
				worker={collectFor}
				assignment={collectFor ? index.blockAssignment.get(collectFor.id) : undefined}
				scrapDrcPercent={index.day.scrap_drc_percent ?? 0}
				onClose={() => set({ collectFor: null })}
			/>
		</>
	);
}

const styles = StyleSheet.create({
	toolbar: { position: "absolute", top: 0, left: 0, right: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.md, gap: spacing.md, backgroundColor: colors.canvas },
	trailing: { width: sizes.touch, height: sizes.touch, alignItems: "center", justifyContent: "center", marginRight: -spacing.md },
	meta: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
});
