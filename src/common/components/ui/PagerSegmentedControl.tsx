import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from "react-native-reanimated";

import { shadow } from "@/common/theme/shadows";
import { colors, radius, sizes, spacing } from "@/common/theme/tokens";

import { Text } from "./Text";

type PagerSegmentedControlProps = {
	labels: string[];
	/** Pager position (page index + progress) and the page the first segment stands for: the white thumb follows the finger */
	position: SharedValue<number>;
	firstPage: number;
	/** Segment whose label is highlighted (changes when a swipe passes halfway) */
	selected: number;
	onSelect: (segment: number) => void;
};

// Same look as SegmentedControl, but driven by a pager so the thumb glides with the swipe instead of jumping
export function PagerSegmentedControl({ labels, position, firstPage, selected, onSelect }: PagerSegmentedControlProps) {
	const [trackWidth, setTrackWidth] = useState(0);
	const count = labels.length;
	const segmentWidth = trackWidth > 0 ? (trackWidth - spacing.xs * 2 - spacing.xs * (count - 1)) / count : 0;

	const thumb = useAnimatedStyle(() => {
		const p = interpolate(position.get() - firstPage, [0, count - 1], [0, count - 1], Extrapolation.CLAMP);
		return { transform: [{ translateX: p * (segmentWidth + spacing.xs) }] };
	});

	return (
		<View style={styles.track} accessibilityRole="tablist" onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}>
			{segmentWidth > 0 ? <Animated.View pointerEvents="none" style={[styles.thumb, { width: segmentWidth }, thumb]} /> : null}
			{labels.map((label, i) => (
				<Pressable
					key={i}
					accessibilityRole="tab"
					accessibilityState={{ selected: selected === i }}
					onPress={() => onSelect(i)}
					hitSlop={{ top: spacing.xs, bottom: spacing.xs }}
					style={styles.segment}
				>
					<Text variant="bodyStrong" tone={selected === i ? "brand" : "muted"} numberOfLines={1}>
						{label}
					</Text>
				</Pressable>
			))}
		</View>
	);
}

const styles = StyleSheet.create({
	track: { flexDirection: "row", padding: spacing.xs, borderRadius: radius.md, backgroundColor: colors.border, gap: spacing.xs },
	thumb: { position: "absolute", left: spacing.xs, top: spacing.xs, bottom: spacing.xs, borderRadius: radius.sm, backgroundColor: colors.surface, ...shadow("sm") },
	segment: { flex: 1, minHeight: sizes.control - spacing.sm, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, paddingHorizontal: spacing.sm },
});
