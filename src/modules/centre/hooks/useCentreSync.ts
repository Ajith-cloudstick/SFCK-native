import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";

import { startSync, syncNow } from "@/common/sync/syncEngine";

import { useCentreDayStore } from "../store/centreDayStore";

// Loads the cached day, then keeps outbox and day in step with the server while the tabs are mounted
export function useCentreSync(userId: number | null, ccId: number | null) {
	useEffect(() => {
		if (!userId || !ccId) return;
		const store = useCentreDayStore.getState();
		void store.open(ccId);
		void store.loadWorkNatures(userId);
		// a new day starts at midnight whether or not there is signal, so check it on its own timer and when the app wakes
		const rollover = () => void useCentreDayStore.getState().rollover();
		const timer = setInterval(rollover, 30000);
		const appState = AppState.addEventListener("change", (status) => status === "active" && rollover());
		const stopSync = startSync({
			getUserId: () => userId,
			pull: () => useCentreDayStore.getState().pull(userId),
			onPushed: (pushed) => useCentreDayStore.getState().bake(pushed),
		});
		return () => {
			clearInterval(timer);
			appState.remove();
			stopSync();
		};
	}, [userId, ccId]);
}

// Spinner only for pulls the user started, not for the background interval
export function useSyncRefresh() {
	const [refreshing, setRefreshing] = useState(false);
	const onRefresh = useCallback(() => {
		setRefreshing(true);
		syncNow().finally(() => setRefreshing(false));
	}, []);
	return { refreshing, onRefresh };
}
