import { useMemo, useRef } from "react";
import { PanResponder, StyleSheet, type LayoutChangeEvent } from "react-native";
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue } from "react-native-reanimated";

import { sourcePosition, tripOffset, useTabsPager } from "@/common/components/layout/TabsPagerContext";
import { PagerSegmentedControl } from "@/common/components/ui/PagerSegmentedControl";
import { useT } from "@/common/i18n";
import { colors, spacing } from "@/common/theme/tokens";
import { useDayIndex } from "@/modules/centre/store/centreDayStore";

import { useBlocksUi } from "../store/blocksUiStore";

// Pager pages: 3 Attendance (Present) · 4 Blocks · 5 Other work · 6 Collection
export const BLOCKS_FIRST_PAGE = 4;
const BLOCKS_LAST_PAGE = 5;
const JUMP_DISTANCE = 50;

// Drawn once above the pager: the Blocks | Other work toggle stays put while the two lists swipe past
export function BlocksChrome() {
	const index = useDayIndex();
	if (!index) return null;
	return <BlocksToolbar />;
}

function BlocksToolbar() {
	const t = useT();
	const { position, selectedPage, goToPage, hold, trip, sources } = useTabsPager();
	const width = useSharedValue(0);
	const labels = [t("blocks.segmentBlocks"), t("blocks.segmentWork")];

	// Keep the chosen segment while the toolbar slides away to Attendance or Collection
	const segmentPosition = useSharedValue(position.get());
	useAnimatedReaction(
		() => (hold.get() ? -1 : position.get()),
		(p) => {
			if (p >= BLOCKS_FIRST_PAGE && p <= BLOCKS_LAST_PAGE) segmentPosition.set(sourcePosition(p, sources.get()));
		},
	);
	const chosen = useRef(0);
	if (selectedPage >= BLOCKS_FIRST_PAGE && selectedPage <= BLOCKS_LAST_PAGE) chosen.current = selectedPage - BLOCKS_FIRST_PAGE;

	const slide = useAnimatedStyle(() => {
		const p = position.get();
		const w = width.get();
		const trips = tripOffset(2, p, hold.get(), trip.get());
		if (trips !== null) return { transform: [{ translateX: trips * w }] };
		const x = p < BLOCKS_FIRST_PAGE ? (BLOCKS_FIRST_PAGE - p) * w : p > BLOCKS_LAST_PAGE ? -(p - BLOCKS_LAST_PAGE) * w : 0;
		return { transform: [{ translateX: x }] };
	});

	const onLayout = (e: LayoutChangeEvent) => {
		width.set(e.nativeEvent.layout.width);
		useBlocksUi.setState({ toolbarHeight: Math.round(e.nativeEvent.layout.height) });
	};

	// A swipe on the toggle (not on the lists) goes to the neighbouring page
	const go = useRef(goToPage);
	go.current = goToPage;
	const responder = useMemo(
		() =>
			PanResponder.create({
				onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
				onPanResponderTerminationRequest: () => false,
				onPanResponderRelease: (_e, g) => {
					if (g.dx <= -JUMP_DISTANCE) go.current(Math.min(Math.max(selectedRef.current, BLOCKS_FIRST_PAGE) + 1, BLOCKS_LAST_PAGE + 1));
					else if (g.dx >= JUMP_DISTANCE) go.current(Math.max(selectedRef.current - 1, BLOCKS_FIRST_PAGE - 1));
				},
			}),
		[],
	);
	const selectedRef = useRef(selectedPage);
	selectedRef.current = selectedPage;

	return (
		<Animated.View style={[styles.toolbar, slide]} onLayout={onLayout} {...responder.panHandlers}>
			<PagerSegmentedControl labels={labels} position={segmentPosition} firstPage={BLOCKS_FIRST_PAGE} selected={chosen.current} onSelect={(segment) => goToPage(BLOCKS_FIRST_PAGE + segment)} />
		</Animated.View>
	);
}

const styles = StyleSheet.create({
	toolbar: { position: "absolute", top: 0, left: 0, right: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.md, backgroundColor: colors.canvas },
});
