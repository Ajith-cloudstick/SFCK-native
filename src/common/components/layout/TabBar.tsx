import { useRouter } from "expo-router";
import { useRef } from "react";
import { Animated, Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Reanimated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EdgeFade } from "@/common/components/layout/EdgeFade";
import { Icon, type IconName } from "@/common/components/ui/Icon";
import { Text } from "@/common/components/ui/Text";
import { usePressScale } from "@/common/hooks/usePressScale";
import { useT, type TranslationKey } from "@/common/i18n";
import { shadow } from "@/common/theme/shadows";
import { colors, fontFamily, radius, sizes, spacing } from "@/common/theme/tokens";

export const TAB_ORDER = ["today", "attendance", "blocks", "collection"] as const;

const tabMeta: Record<(typeof TAB_ORDER)[number], { icon: IconName; label: TranslationKey }> = {
	today: { icon: "home", label: "tabs.today" },
	attendance: { icon: "check-square", label: "tabs.attendance" },
	blocks: { icon: "grid", label: "tabs.blocks" },
	collection: { icon: "droplet", label: "tabs.collection" },
};

const INDICATOR_WIDTH = 28;
const INDICATOR_HEIGHT = 3;

// Space a scrolling tab screen must leave at the bottom so nothing hides under the floating bar
export function useTabBarSpace(): number {
	const insets = useSafeAreaInsets();
	return insets.bottom + sizes.tabFloatGap + sizes.tabBar + spacing.lg;
}

type TabProps = {
	icon: IconName;
	label: string;
	focused: boolean;
	onPress: () => void;
	onLayout: (e: LayoutChangeEvent) => void;
};

function Tab({ icon, label, focused, onPress, onLayout }: TabProps) {
	const press = usePressScale();

	return (
		<Pressable
			accessibilityRole="tab"
			accessibilityState={{ selected: focused }}
			accessibilityLabel={label}
			onPress={onPress}
			onPressIn={press.onPressIn}
			onPressOut={press.onPressOut}
			onLayout={onLayout}
			style={styles.tab}
		>
			<Animated.View style={[styles.tabInner, { transform: [{ scale: press.scale }] }]}>
				<Icon name={icon} color={focused ? colors.brand[700] : colors.textSubtle} />
				<Text variant="caption" style={[styles.label, focused ? styles.labelActive : null]} numberOfLines={1}>
					{label}
				</Text>
			</Animated.View>
		</Pressable>
	);
}

type TabBarProps = {
	/** Tab whose icon and label are highlighted: changes when a swipe passes halfway */
	active: number;
	/** Page index + progress into the next page, written by the pager; the indicator follows it every frame */
	position: SharedValue<number>;
	onSelect: (index: number) => void;
};

export function TabBar({ active, position, onSelect }: TabBarProps) {
	const t = useT();
	const router = useRouter();
	const insets = useSafeAreaInsets();
	const scanPress = usePressScale();

	// Centre of each tab, measured (the scan button sits between the tabs, so they are not evenly spaced)
	const centres = useSharedValue<number[]>([]);
	const measured = useRef<number[]>([]);
	const measure = (index: number) => (e: LayoutChangeEvent) => {
		const { x, width } = e.nativeEvent.layout;
		measured.current[index] = x + width / 2;
		if (measured.current.filter((c) => c !== undefined).length === TAB_ORDER.length) centres.set([...measured.current]);
	};

	const indicator = useAnimatedStyle(() => {
		const c = centres.get();
		if (c.length < TAB_ORDER.length) return { opacity: 0 };
		const x = interpolate(position.get(), [0, 1, 2, 3], c, Extrapolation.CLAMP);
		return { opacity: 1, transform: [{ translateX: x - INDICATOR_WIDTH / 2 }] };
	});

	const renderTab = (index: number) => {
		const name = TAB_ORDER[index];
		if (!name) return null;
		const meta = tabMeta[name];
		return <Tab key={name} icon={meta.icon} label={t(meta.label)} focused={active === index} onPress={() => onSelect(index)} onLayout={measure(index)} />;
	};

	return (
		<>
		<EdgeFade edge="bottom" height={insets.bottom + sizes.tabFloatGap + sizes.tabBar + FADE_REACH} />
		<View style={[styles.host, { bottom: insets.bottom + sizes.tabFloatGap }]} pointerEvents="box-none">
			<View style={styles.bar}>
				<Reanimated.View pointerEvents="none" style={[styles.indicator, indicator]} />
				{[0, 1].map(renderTab)}
				<Pressable
					onPress={() => router.push("/scan")}
					onPressIn={scanPress.onPressIn}
					onPressOut={scanPress.onPressOut}
					accessibilityRole="button"
					accessibilityLabel={t("tabs.scan")}
					style={styles.scanSlot}
				>
					<Animated.View style={[styles.scan, { transform: [{ scale: scanPress.scale }] }]}>
						<Icon name="maximize" color={colors.onBrand} />
					</Animated.View>
				</Pressable>
				{[2, 3].map(renderTab)}
			</View>
		</View>
		</>
	);
}

const FADE_REACH = 28; // how far the fade rises above the top of the dock

const styles = StyleSheet.create({
	host: { position: "absolute", left: spacing.lg, right: spacing.lg },
	bar: {
		height: sizes.tabBar,
		flexDirection: "row",
		alignItems: "center",
		paddingHorizontal: spacing.xs,
		borderRadius: radius.xl,
		backgroundColor: colors.surface,
		...shadow("lg"),
	},
	tab: { flex: 1, height: "100%", alignItems: "center", justifyContent: "center" },
	tabInner: { alignItems: "center", gap: spacing.xxs },
	label: { color: colors.textSubtle },
	labelActive: { color: colors.brand[700], fontFamily: fontFamily.semibold },
	indicator: {
		position: "absolute",
		left: 0,
		top: 0,
		width: INDICATOR_WIDTH,
		height: INDICATOR_HEIGHT,
		borderBottomLeftRadius: INDICATOR_HEIGHT,
		borderBottomRightRadius: INDICATOR_HEIGHT,
		backgroundColor: colors.brand[700],
	},
	scanSlot: { width: sizes.tabScan + spacing.lg, height: "100%", alignItems: "center", justifyContent: "center" },
	scan: {
		width: sizes.tabScan,
		height: sizes.tabScan,
		borderRadius: radius.pill,
		backgroundColor: colors.brand[700],
		alignItems: "center",
		justifyContent: "center",
	},
});
