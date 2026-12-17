import { useRouter } from "expo-router";
import { useSyncExternalStore } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { Screen } from "@/common/components/layout/Screen";
import { SectionTitle } from "@/common/components/layout/SectionTitle";
import { Card } from "@/common/components/ui/Card";
import { ListRow } from "@/common/components/ui/ListRow";
import { Text } from "@/common/components/ui/Text";
import { useT } from "@/common/i18n";
import { useSyncSummary } from "@/common/sync/syncStore";
import { colors, radius, sizes, spacing } from "@/common/theme/tokens";
import { getAppUpdate, openUpdateSheet, subscribeAppUpdate, type AppUpdateState } from "@/common/utils/appUpdate";
import { useAuthStore } from "@/modules/auth/store/authStore";
import { CentreHeader } from "@/modules/centre/components/CentreHeader";
import { useCentreDayStore } from "@/modules/centre/store/centreDayStore";

// The App update row's second line: where the update stands
function updateSubtitle(u: AppUpdateState, t: ReturnType<typeof useT>): string {
	const params = { current: u.currentVersion, latest: u.latestVersion ?? "", percent: Math.round(u.progress * 100) };
	switch (u.status) {
		case "checking":
			return t("update.rowChecking");
		case "available":
			return u.latestVersion ? t("update.rowAvailable", params) : t("update.rowAvailableNoVersion");
		case "downloading":
			return t("update.rowDownloading", params);
		case "ready":
			return u.isNativeBuild ? t("update.rowReadyBuild") : t("update.rowReadyRestart");
		case "install":
			return u.latestVersion ? t("update.rowInstall", params) : t("update.rowInstallNoVersion");
		case "upToDate":
			return t("update.rowUpToDate", params);
		default:
			return t("update.rowIdle", params);
	}
}

export default function MorePage() {
	const t = useT();
	const update = useSyncExternalStore(subscribeAppUpdate, getAppUpdate);
	const hasUpdate = update.status === "available" || update.status === "downloading" || update.status === "ready" || update.status === "install";
	const router = useRouter();
	const session = useAuthStore((s) => s.session);
	const day = useCentreDayStore((s) => s.serverDay);
	const { pending, failed } = useSyncSummary();
	const manyCentres = (session?.scope.ccs.length ?? 0) > 1;

	return (
		<Screen header={<CentreHeader />}>
			<ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
				<SectionTitle title={t("more.context")} />
				<Card padded={false} style={styles.group}>
					<ListRow icon="user" title={session?.user.name ?? ""} subtitle={session?.user.role.name ?? ""} />
					<ListRow
						icon="map-pin"
						title={day?.centre.name ?? ""}
						subtitle={[day?.division?.name, day?.estate?.name].filter(Boolean).join(" · ")}
						onPress={manyCentres ? () => router.push("/choose-centre") : undefined}
						chevron={manyCentres}
						divider={false}
					/>
				</Card>

				<SectionTitle title={t("more.about")} />
				<Card padded={false} style={styles.group}>
					<ListRow icon="refresh-cw" title={t("sync.centre")} subtitle={failed > 0 ? t("sync.failedCount", { count: failed }) : pending > 0 ? t("sync.pending", { count: pending }) : t("sync.synced")} />
					<ListRow
						icon="download"
						title={t("update.title")}
						subtitle={updateSubtitle(update, t)}
						trailing={hasUpdate ? <View style={styles.dot} /> : null}
						chevron
						onPress={openUpdateSheet}
					/>
					<ListRow icon="info" title={t("more.version")} trailing={<Text variant="bodyStrong" tone="muted" tabular>{update.currentVersion}</Text>} divider={false} />
				</Card>

				<Text variant="caption" tone="subtle" align="center" style={styles.footer}>
					{`${t("appName")} · ${t("orgName")}`}
				</Text>
			</ScrollView>
		</Screen>
	);
}

const styles = StyleSheet.create({
	content: { padding: spacing.lg, paddingBottom: spacing.xxxl },
	group: { overflow: "hidden" },
	footer: { marginTop: spacing.xxl },
	dot: { width: sizes.statusDot, height: sizes.statusDot, borderRadius: radius.pill, backgroundColor: colors.brand[700] },
});
