import { useSyncExternalStore } from "react";
import { ActivityIndicator, Platform, StyleSheet, View } from "react-native";

import { useT, type TranslationKey, type TranslationParams } from "@/common/i18n";
import { colors, radius, sizes, spacing } from "@/common/theme/tokens";
import {
	checkForUpdate,
	closeUpdateSheet,
	downloadUpdate,
	getAppUpdate,
	installApk,
	installNewBuild,
	IS_STORE_BUILD,
	restartApp,
	subscribeAppUpdate,
	type AppUpdateState,
} from "@/common/utils/appUpdate";

import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { Icon, type IconName } from "./Icon";
import { Text } from "./Text";

type Translate = (key: TranslationKey, params?: TranslationParams) => string;
type Content = { icon: IconName; success?: boolean; title: string; message: string };

// The words and icon for each status
function content(s: AppUpdateState, t: Translate): Content {
	const latest = s.latestVersion ? `v${s.latestVersion}` : "";
	const params = { latest: latest || "—", current: s.currentVersion };
	switch (s.status) {
		case "checking":
			return { icon: "refresh-cw", title: t("update.checkingTitle"), message: t("update.checkingBody", params) };
		case "available":
			return { icon: "download", title: t("update.availableTitle"), message: t("update.availableBody", params) };
		case "downloading":
			return { icon: "download", title: t("update.downloadingTitle", params), message: t("update.checkingBody", params) };
		case "ready":
			return s.isNativeBuild
				? { icon: "check-circle", success: true, title: t("update.readyBuildTitle"), message: t("update.readyBuildBody") }
				: { icon: "check-circle", success: true, title: t("update.readyTitle"), message: t("update.readyBody", params) };
		case "install": {
			const body = IS_STORE_BUILD ? (Platform.OS === "ios" ? "update.installBodyAppStore" : "update.installBodyPlay") : Platform.OS === "ios" ? "update.installBodyIos" : "update.installBodyAndroid";
			return { icon: "download", title: t("update.installTitle"), message: t(body, params) };
		}
		case "error":
			return { icon: "alert-circle", title: t(s.error === "download" ? "update.errorDownloadTitle" : "update.errorCheckTitle"), message: t("update.errorBody") };
		default:
			return { icon: "check-circle", success: true, title: t("update.upToDateTitle"), message: t("update.upToDateBody", params) };
	}
}

// The one button of the sheet
function Action({ s, t }: { s: AppUpdateState; t: Translate }) {
	switch (s.status) {
		case "available":
			return <Button label={t("update.download")} icon="download" onPress={() => void downloadUpdate()} fullWidth />;
		case "downloading":
			return <Button label={t("update.downloadingPercent", { percent: Math.round(s.progress * 100) })} onPress={() => undefined} loading fullWidth />;
		case "ready":
			return s.isNativeBuild ? <Button label={t("update.install")} icon="download" onPress={() => void installApk()} fullWidth /> : <Button label={t("update.restart")} icon="refresh-cw" onPress={restartApp} fullWidth />;
		case "install": {
			const label = IS_STORE_BUILD ? (Platform.OS === "ios" ? t("update.appStore") : t("update.googlePlay")) : Platform.OS === "ios" ? t("update.testflight") : t("update.download");
			return <Button label={label} icon="download" onPress={() => void installNewBuild()} fullWidth />;
		}
		case "error":
			return <Button label={t("update.tryAgain")} icon="refresh-cw" onPress={() => void (s.error === "download" ? (s.isNativeBuild ? installNewBuild() : downloadUpdate()) : checkForUpdate({ silent: false }))} fullWidth />;
		case "checking":
			return <Button label={t("update.close")} variant="secondary" onPress={closeUpdateSheet} fullWidth />;
		default:
			return <Button label={t("update.checkAgain")} icon="refresh-cw" variant="secondary" onPress={() => void checkForUpdate({ silent: false })} fullWidth />;
	}
}

// The in-app update sheet: pops up after sign-in when a newer version exists, and opens from More → App update
export function UpdateSheet() {
	const t = useT();
	const s = useSyncExternalStore(subscribeAppUpdate, getAppUpdate);
	const c = content(s, t);
	const percent = Math.round(s.progress * 100);
	return (
		<BottomSheet visible={s.isSheetOpen} onClose={closeUpdateSheet} title={t("update.title")} footer={<Action s={s} t={t} />}>
			<View style={styles.head}>
				<View style={[styles.badge, c.success ? styles.badgeSuccess : null]}>
					{s.status === "checking" ? <ActivityIndicator color={colors.brand[700]} /> : <Icon name={c.icon} size="lg" color={c.success ? colors.success.fg : s.status === "error" ? colors.danger.fg : colors.brand[700]} />}
				</View>
				<View style={styles.main}>
					<Text variant="subheading">{c.title}</Text>
					<Text variant="caption" tone="muted">
						{c.message}
					</Text>
				</View>
			</View>
			{s.status === "downloading" ? (
				<>
					<View style={styles.progressRow}>
						<View style={styles.track}>
							<View style={[styles.fill, { width: `${Math.max(percent, 2)}%` }]} />
						</View>
						<Text variant="bodyStrong" tone="brand" tabular style={styles.percent}>
							{`${percent}%`}
						</Text>
					</View>
					<View style={styles.warn}>
						<Icon name="alert-triangle" size="sm" color={colors.warning.fg} />
						<Text variant="caption" tone="warning" style={styles.main}>
							{t("update.warnBackground")}
						</Text>
					</View>
				</>
			) : null}
		</BottomSheet>
	);
}

const styles = StyleSheet.create({
	head: { flexDirection: "row", alignItems: "center", gap: spacing.lg, paddingVertical: spacing.md },
	main: { flex: 1, minWidth: 0, gap: spacing.xs },
	badge: { width: sizes.avatar + spacing.xs, height: sizes.avatar + spacing.xs, alignItems: "center", justifyContent: "center", borderRadius: radius.md, backgroundColor: colors.brand[50] },
	badgeSuccess: { backgroundColor: colors.success.bg },
	progressRow: { flexDirection: "row", alignItems: "center", gap: spacing.lg, marginTop: spacing.lg },
	track: { flex: 1, height: sizes.progress, borderRadius: radius.sm, backgroundColor: colors.border, overflow: "hidden" },
	fill: { height: "100%", borderRadius: radius.sm, backgroundColor: colors.brand[700] },
	percent: { minWidth: 40, textAlign: "right" },
	warn: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md, marginTop: spacing.xl, padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.warning.bg },
});
