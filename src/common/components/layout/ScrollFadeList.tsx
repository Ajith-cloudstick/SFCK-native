import { FlatList, StyleSheet, View, type FlatListProps } from "react-native";
import Animated, { Extrapolation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from "react-native-reanimated";

import { colors } from "@/common/theme/tokens";

import { EdgeFade } from "./EdgeFade";

// A FlatList whose top edge fades out the content that scrolls up under whatever sits above it.
// The fade only shows once the list has actually scrolled, so a list at rest looks exactly as before.
const AnimatedFlatList = Animated.createAnimatedComponent(FlatList) as unknown as typeof FlatList;

const FADE_HEIGHT = 22;
const FADE_AFTER = 28; // scroll distance over which the fade comes in

type ScrollFadeListProps<T> = FlatListProps<T> & {
	/** Background the fade melts into: the page colour by default; a list on a white surface passes that */
	fadeColor?: string;
};

export function ScrollFadeList<T>({ fadeColor = colors.canvas, ...props }: ScrollFadeListProps<T>) {
	const offset = useSharedValue(0);
	const onScroll = useAnimatedScrollHandler((e) => {
		offset.set(e.contentOffset.y);
	});
	const fade = useAnimatedStyle(() => ({ opacity: interpolate(offset.get(), [0, FADE_AFTER], [0, 1], Extrapolation.CLAMP) }));

	return (
		<View style={styles.fill}>
			<AnimatedFlatList {...props} onScroll={onScroll} scrollEventThrottle={16} />
			<Animated.View pointerEvents="none" style={[styles.fade, fade]}>
				<EdgeFade edge="top" height={FADE_HEIGHT} strength={1} color={fadeColor} />
			</Animated.View>
		</View>
	);
}

const styles = StyleSheet.create({
	fill: { flex: 1 },
	fade: { position: "absolute", top: 0, left: 0, right: 0, height: FADE_HEIGHT },
});
