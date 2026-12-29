import { Stack } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";

import { AppProviders } from "@/common/components/layout/AppProviders";
import { UpdateSheet } from "@/common/components/ui/UpdateSheet";
import { colors } from "@/common/theme/tokens";
import { checkForUpdate } from "@/common/utils/appUpdate";
import { useAuthStore } from "@/modules/auth/store/authStore";

// Coming back to the app re-checks for an update at most this often
const UPDATE_RECHECK_MS = 5 * 60 * 1000;

export default function RootLayout() {
	const hydrated = useAuthStore((s) => s.hydrated);
	const signedIn = useAuthStore((s) => !!s.session);

	useEffect(() => {
		useAuthStore.getState().hydrate().catch(() => useAuthStore.setState({ hydrated: true }));
	}, []);

	// Checked once someone is signed in (a fresh login or a restored session), never on the login screen
	useEffect(() => {
		if (!hydrated || !signedIn) return;
		let lastCheck = Date.now();
		void checkForUpdate({ silent: true });
		const sub = AppState.addEventListener("change", (next) => {
			if (next === "active" && Date.now() - lastCheck > UPDATE_RECHECK_MS) {
				lastCheck = Date.now();
				void checkForUpdate({ silent: true });
			}
		});
		return () => sub.remove();
	}, [hydrated, signedIn]);

	return (
		<AppProviders ready={hydrated}>
			<Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
				<Stack.Screen name="index" />
				<Stack.Screen name="login" options={{ animation: "fade" }} />
				<Stack.Screen name="choose-centre" />
				<Stack.Screen name="no-access" />
				<Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
				<Stack.Screen name="stock" />
				<Stack.Screen name="worker-requests" />
				<Stack.Screen name="wages" />
				<Stack.Screen name="reports" />
				<Stack.Screen name="scan" options={{ animation: "slide_from_bottom", contentStyle: { backgroundColor: colors.camera } }} />
			</Stack>
			<UpdateSheet />
		</AppProviders>
	);
}
