import { forwardRef, useCallback, useImperativeHandle, useRef } from "react";
import { StyleSheet, View } from "react-native";
import PagerView from "react-native-pager-view";
import Animated, { useEvent, type SharedValue } from "react-native-reanimated";

// One native pager holds every tab page, so the page content swipes natively (UI thread) with no JS in the loop.
//  · `position` is page index + how far into the next page (1.5 = halfway from page 1 to 2). It is written only
//    from a worklet, never forwarded per frame to JS, and is what the tab bar indicator follows.
//  · React state and navigation happen only when the pager settles (`onSettled`) or picks a page (`onSelected`).
const AnimatedPager = Animated.createAnimatedComponent(PagerView);

export type TabsPagerHandle = { setPage: (index: number) => void; /** Move with no slide (the layout uses it to park the pager on a stand-in page before sliding) */ jumpTo: (index: number) => void };

type TabsPagerProps = {
	pages: React.ReactNode[];
	initialIndex: number;
	position: SharedValue<number>;
	/** The pager decided which page it is going to (passes the halfway point of a swipe) */
	onSelected: (index: number) => void;
	/** The pager stopped moving on this page */
	onSettled: (index: number) => void;
};

type ScrollEvent = { position: number; offset: number };

export const TabsPager = forwardRef<TabsPagerHandle, TabsPagerProps>(function TabsPager({ pages, initialIndex, position, onSelected, onSettled }, ref) {
	const pager = useRef<PagerView>(null);
	const selected = useRef(initialIndex);


	const handleScroll = useEvent<ScrollEvent>(
		(event) => {
			"worklet";
			position.set(event.position + event.offset);
		},
		["onPageScroll"],
	);

	useImperativeHandle(
		ref,
		() => ({
			setPage: (index) => pager.current?.setPage(index),
			jumpTo: (index) => {
				selected.current = index;
				position.set(index);
				pager.current?.setPageWithoutAnimation(index);
			},
		}),
		[position],
	);

	const handleSelected = useCallback(
		(e: { nativeEvent: { position: number } }) => {
			selected.current = e.nativeEvent.position;
			onSelected(e.nativeEvent.position);
		},
		[onSelected],
	);

	const handleState = useCallback(
		(e: { nativeEvent: { pageScrollState: "idle" | "dragging" | "settling" } }) => {
			if (e.nativeEvent.pageScrollState !== "idle") return;
			position.set(selected.current); // glue the indicator exactly onto the page it settled on
			onSettled(selected.current);
		},
		[position, onSettled],
	);

	return (
		<AnimatedPager
			ref={pager}
			style={styles.fill}
			initialPage={initialIndex}
			// every page stays mounted, so a swipe never has to build a screen mid-gesture
			offscreenPageLimit={pages.length - 1}
			overScrollMode="never"
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			onPageScroll={handleScroll as any}
			onPageSelected={handleSelected}
			onPageScrollStateChanged={handleState}
		>
			{pages.map((page, i) => (
				<View key={i} style={styles.fill} collapsable={false}>
					{page}
				</View>
			))}
		</AnimatedPager>
	);
});

const styles = StyleSheet.create({ fill: { flex: 1 } });
