import { forwardRef, useCallback, useImperativeHandle, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { SharedValue } from "react-native-reanimated";

import type { TabsPagerHandle } from "./TabsPager";

// Web preview: no native pager there, so show the chosen page (tapping the tab bar still works, swiping does not).
type TabsPagerProps = {
	pages: React.ReactNode[];
	initialIndex: number;
	position: SharedValue<number>;
	onSelected: (index: number) => void;
	onSettled: (index: number) => void;
};

export const TabsPager = forwardRef<TabsPagerHandle, TabsPagerProps>(function TabsPager({ pages, initialIndex, position, onSelected, onSettled }, ref) {
	const [current, setCurrent] = useState(initialIndex);

	const setPage = useCallback(
		(index: number) => {
			setCurrent(index);
			position.set(index);
			onSelected(index);
			onSettled(index);
		},
		[position, onSelected, onSettled],
	);
	useImperativeHandle(ref, () => ({ setPage, jumpTo: setPage }), [setPage]);

	return <View style={styles.fill}>{pages[current]}</View>;
});

const styles = StyleSheet.create({ fill: { flex: 1 } });
