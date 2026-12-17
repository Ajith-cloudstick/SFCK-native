import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, StyleSheet, useWindowDimensions, View } from "react-native";

// The logo draws itself on, then the splash fades away to the app.
//   · rings, lettering and the SFCK banner: one clockwise sweep (starting lower-left)
//   · cane and leaves: wipe up from the ground with a small springy rise
// Everything is built from plain views (ground-coloured covers over the logo), so no extra native library is needed.

const GROUND = "#F6FAF3"; // same as the native splash background (app.json), so the hand-off is seamless
const LOGO = require("../../../../assets/images/logo.png");

// Geometry of the emblem in its own 760 x 834 space: rings centre at (379, 390); the cane lives inside a 222px circle.
const EMBLEM_W = 760;
const EMBLEM_H = 834;
const CX = 379;
const CY = 390;
const R_IN = 222;
const START_DEG = 228;

const SWEEP_MS = 900;
const CANE_DELAY_MS = 200;
const CANE_MS = 550;
const ZOOM_MS = 1800;
const HOLD_MS = 450;
const FADE_MS = 450;

export function SplashOverlay() {
	const { width: screenW } = useWindowDimensions();
	const [done, setDone] = useState(false);

	const sweep = useRef(new Animated.Value(0)).current;
	const cane = useRef(new Animated.Value(0)).current;
	const zoom = useRef(new Animated.Value(0)).current;
	const fade = useRef(new Animated.Value(1)).current;

	useEffect(() => {
		const anim = Animated.sequence([
			Animated.parallel([
				Animated.timing(sweep, { toValue: 1, duration: SWEEP_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
				Animated.timing(cane, { toValue: 1, duration: CANE_MS, delay: CANE_DELAY_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
				Animated.timing(zoom, { toValue: 1, duration: ZOOM_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
			]),
			Animated.delay(HOLD_MS),
			Animated.timing(fade, { toValue: 0, duration: FADE_MS, useNativeDriver: true }),
		]);
		anim.start(() => setDone(true));
		return () => anim.stop();
	}, [sweep, cane, zoom, fade]);

	const g = useMemo(() => {
		const k = Math.min(screenW * 0.66, 340) / EMBLEM_W;
		const w = EMBLEM_W * k;
		const h = EMBLEM_H * k;
		const r = R_IN * k;
		const d = Math.ceil(2 * Math.hypot(w, h)); // sweep wrapper: big enough to cover the logo from its centre
		return { w, h, r, cx: CX * k, cy: CY * k, d };
	}, [screenW]);

	if (done) return null;

	// Two half-turns: first the right half (0–180°), then the left (180–360°).
	const rightDeg = sweep.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["0deg", "180deg", "180deg"] });
	const leftDeg = sweep.interpolate({ inputRange: [0, 0.5, 1], outputRange: ["0deg", "0deg", "180deg"] });
	const caneUp = cane.interpolate({ inputRange: [0, 1], outputRange: [0, -g.r * 2] });
	const caneScale = cane.interpolate({ inputRange: [0, 0.8, 1], outputRange: [0.92, 1.03, 1] });
	const markScale = zoom.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1.01] });
	const half = g.d / 2;

	return (
		<Animated.View pointerEvents="none" style={[styles.overlay, { opacity: fade }]}>
			<Animated.View style={{ width: g.w, height: g.h, transform: [{ scale: markScale }] }}>
				{/* the finished logo, hidden under the covers until they pass */}
				<Image source={LOGO} resizeMode="contain" style={{ width: g.w, height: g.h }} />

				{/* rings, lettering, banner: clockwise sweep */}
				<View
					style={{
						position: "absolute",
						left: g.cx - half,
						top: g.cy - half,
						width: g.d,
						height: g.d,
						transform: [{ rotate: `${START_DEG}deg` }],
					}}
				>
					<View style={[styles.clip, { left: half, width: half, height: g.d }]}>
						<Animated.View
							style={[styles.cover, { left: 0, top: -half, width: g.d, height: g.d * 2, transformOrigin: `0px ${g.d}px`, transform: [{ rotate: rightDeg }] }]}
						/>
					</View>
					<View style={[styles.clip, { left: 0, width: half, height: g.d }]}>
						<Animated.View
							style={[styles.cover, { left: -half, top: -half, width: g.d, height: g.d * 2, transformOrigin: `${g.d}px ${g.d}px`, transform: [{ rotate: leftDeg }] }]}
						/>
					</View>
				</View>

				{/* cane and leaves: rise from the ground inside the inner ring */}
				<Animated.View
					style={[
						styles.caneClip,
						{ left: g.cx - g.r, top: g.cy - g.r, width: g.r * 2, height: g.r * 2, borderRadius: g.r, transform: [{ scale: caneScale }] },
					]}
				>
					<Image source={LOGO} resizeMode="contain" style={{ position: "absolute", left: -(g.cx - g.r), top: -(g.cy - g.r), width: g.w, height: g.h }} />
					<Animated.View style={[styles.cover, { left: 0, top: 0, width: g.r * 2, height: g.r * 2, transform: [{ translateY: caneUp }] }]} />
				</Animated.View>
			</Animated.View>
		</Animated.View>
	);
}

const styles = StyleSheet.create({
	overlay: { ...StyleSheet.absoluteFill, backgroundColor: GROUND, alignItems: "center", justifyContent: "center", zIndex: 999 },
	clip: { position: "absolute", top: 0, overflow: "hidden" },
	cover: { position: "absolute", backgroundColor: GROUND },
	caneClip: { position: "absolute", overflow: "hidden" },
});
