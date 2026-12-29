import { useCallback, useMemo } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";

import { Screen } from "@/common/components/layout/Screen";
import { ScrollFadeList } from "@/common/components/layout/ScrollFadeList";
import { useTabBarSpace } from "@/common/components/layout/TabBar";
import { Button } from "@/common/components/ui/Button";
import { EmptyState } from "@/common/components/ui/EmptyState";
import { useT } from "@/common/i18n";
import { borderWidth, colors, sizes, spacing } from "@/common/theme/tokens";
import { DayGate } from "@/modules/centre/components/DayGate";
import { useSyncRefresh } from "@/modules/centre/hooks/useCentreSync";
import type { Worker } from "@/modules/centre/types/centreDay";
import type { DayIndex } from "@/modules/centre/utils/dayIndex";
import { WorkerRequestCard } from "@/modules/workers/components/WorkerRequestCard";
import { useWorkerRequest } from "@/modules/workers/hooks/useWorkerRequest";

import { WorkerRow } from "../components/WorkerRow";
import { useAttendanceAccess } from "../hooks/useAttendanceAccess";
import { useMarkWorker, useRequestDoubleDuty } from "../hooks/useMarkWorker";
import { useAttendanceUi } from "../store/attendanceUiStore";
import type { AttendanceFilter } from "../types/attendance";
import { visibleWorkers } from "../utils/filterWorkers";

export function AttendanceFilterPage({ filter }: { filter: AttendanceFilter }) {
	return (
		<Screen>
			<DayGate>{(index) => <AttendanceList index={index} filter={filter} />}</DayGate>
		</Screen>
	);
}

function AttendanceList({ index, filter }: { index: DayIndex; filter: AttendanceFilter }) {
	const t = useT();
	const markWorker = useMarkWorker();
	const requestDoubleDuty = useRequestDoubleDuty();
	const bottomSpace = useTabBarSpace();
	const refresh = useSyncRefresh();
	const query = useAttendanceUi((s) => s.query);
	const toolbarHeight = useAttendanceUi((s) => s.toolbarHeight);
	const { cancel } = useWorkerRequest();
	const { canAsk, canSend, requests, canDoubleDuty, canHalfDay } = useAttendanceAccess(index);

	const visible = useMemo(() => visibleWorkers(index, filter, query), [index, filter, query]);

	const openHalfDay = useCallback((worker: Worker) => useAttendanceUi.setState({ halfFor: worker }), []);
	const onPress = useCallback(
		(worker: Worker) => {
			if (canDoubleDuty && !worker.working_at && index.attendance.get(worker.id)?.status === "present" && !index.doubleDuty.has(worker.id)) {
				requestDoubleDuty(worker);
				return;
			}
			void markWorker(worker);
		},
		[canDoubleDuty, index, markWorker, requestDoubleDuty],
	);
	const renderItem = useCallback(
		({ item }: { item: Worker }) => <WorkerRow worker={item} record={index.attendance.get(item.id)} doubleDuty={index.doubleDuty.get(item.id)} onPress={onPress} onHalfDay={canHalfDay ? openHalfDay : undefined} />,
		[index, onPress, canHalfDay, openHalfDay],
	);

	return (
		<View style={styles.flex}>
			{/* the fixed toolbar (AttendanceChrome) floats over this strip; the employee list starts below it */}
			<View style={{ height: toolbarHeight }} />
			<ScrollFadeList
				fadeColor={colors.surface}
				showsVerticalScrollIndicator={false}
				data={visible}
				keyExtractor={(item) => String(item.id)}
				renderItem={renderItem}
				ItemSeparatorComponent={Separator}
				keyboardShouldPersistTaps="handled"
				keyboardDismissMode="on-drag"
				initialNumToRender={16}
				windowSize={7}
				style={styles.list}
				ListHeaderComponent={
					canAsk || canSend || requests.length > 0 ? (
						<View style={styles.workers}>
							{canAsk || canSend ? (
								<View style={styles.workerActions}>
									{canAsk ? <Button label={t("workers.ask")} icon="users" variant="secondary" size="sm" onPress={() => useAttendanceUi.setState({ asking: true })} style={styles.flex} /> : null}
									{canSend ? <Button label={t("workers.bring")} icon="user-plus" variant="secondary" size="sm" onPress={() => useAttendanceUi.setState({ bringing: true })} style={styles.flex} /> : null}
								</View>
							) : null}
							{requests.map((r) => (
								<WorkerRequestCard key={r.client_uuid ?? r.id} request={r} onCancel={canAsk ? (req) => void cancel(req) : undefined} />
							))}
						</View>
					) : undefined
				}
				contentContainerStyle={[styles.listContent, { paddingBottom: bottomSpace }]}
				refreshControl={<RefreshControl {...refresh} colors={[colors.brand[700]]} tintColor={colors.brand[700]} />}
				ListEmptyComponent={<EmptyState icon="users" title={t("attendance.emptyTitle")} body={t("attendance.emptyBody")} />}
			/>
		</View>
	);
}

function Separator() {
	return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
	flex: { flex: 1 },
	list: { flex: 1, backgroundColor: colors.surface, borderTopWidth: borderWidth.hairline, borderTopColor: colors.border },
	listContent: { flexGrow: 1 },
	workers: { padding: spacing.lg, gap: spacing.sm, borderBottomWidth: borderWidth.hairline, borderBottomColor: colors.border },
	workerActions: { flexDirection: "row", gap: spacing.sm },
	separator: { height: borderWidth.hairline, backgroundColor: colors.border, marginLeft: spacing.lg + sizes.rowMark + spacing.md },
});
