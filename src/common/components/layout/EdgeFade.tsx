import { StyleSheet, View } from "react-native";

import { colors } from "@/common/theme/tokens";

// Content scrolling towards the header or the dock fades into the page background instead of being cut hard.
// Stacked strips of the background colour make a smooth ramp on iOS and Android with no extra native library.
const STEPS = 18;

type EdgeFadeProps = {
	edge: "top" | "bottom";
	height: number;
	/** Opacity at the very edge (1 = fully hides what is behind) */
	strength?: number;
	/** Colour of whatever the fade melts into (defaults to the page background) */
	color?: string;
};

export function EdgeFade({ edge, height, strength = 0.97, color = colors.canvas }: EdgeFadeProps) {
	// strips run from the edge inwards: strongest at the edge, clear at the far side
	const strips = Array.from({ length: STEPS }, (_, i) => Math.pow((STEPS - i) / STEPS, 1.7) * strength);
	return (
		<View pointerEvents="none" style={[styles.fade, edge === "top" ? styles.top : styles.bottom, { height }]}>
			{(edge === "top" ? strips : strips.reverse()).map((opacity, i) => (
				<View key={i} style={{ flex: 1, backgroundColor: color, opacity }} />
			))}
		</View>
	);
}

const styles = StyleSheet.create({
	fade: { position: "absolute", left: 0, right: 0 },
	top: { top: 0 },
	bottom: { bottom: 0 },
});
