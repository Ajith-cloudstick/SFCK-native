import Constants from "expo-constants";
import { File, Paths } from "expo-file-system";
import * as IntentLauncher from "expo-intent-launcher";
import * as Updates from "expo-updates";
import { Linking, Platform } from "react-native";

// In-app updates. One store holds a single status; the update sheet and the More page both read it.
//  - A JavaScript-only change reaches installed apps over the air (expo-updates) on the build's channel.
//  - A new native build (higher runtimeVersion) is downloaded inside the app on Android, and opened in TestFlight on iPhone.
//  - In a store build (Google Play / App Store) a new build opens the store page and is never downloaded.

// --- Types ---
export type UpdateStatus = "idle" | "checking" | "upToDate" | "available" | "downloading" | "ready" | "install" | "error";

export type AppUpdateState = {
	status: UpdateStatus;
	progress: number;
	currentVersion: string;
	latestVersion: string | null;
	// Where a new native build comes from (APK link, TestFlight link or store link), when status is install
	installUrl: string | null;
	// A new native build, as opposed to an in-app update
	isNativeBuild: boolean;
	error: "check" | "download" | null;
	isSheetOpen: boolean;
	// Swiped away while an update waited: no more pop-ups this session; the More page still opens it
	isDismissed: boolean;
};

// Written by the build workflow next to the APK; always the newest build's
type LatestBuild = { version: string; runtimeVersion: string; android?: string; ios?: string };
// Store builds read one entry per platform: each store's review finishes on its own day
type StoreEntry = { version: string; runtimeVersion: string; url: string };
type LatestStore = { android?: StoreEntry; ios?: StoreEntry };

// --- Constants ---
const IS_STORE_BUILD = process.env.EXPO_PUBLIC_DISTRIBUTION === "store";
const RELEASES = "https://github.com/Ajith-cloudstick/SFCK-native/releases";
const LATEST_BUILD_URL = IS_STORE_BUILD ? `${RELEASES}/download/store/latest-store.json` : `${RELEASES}/latest/download/latest.json`;
// iPhone, when the build file has no TestFlight link: opens the TestFlight app, which lists the new build with Update
const TESTFLIGHT_APP_URL = "itms-beta://";
const FETCH_TIMEOUT_MS = 8000;
const APK_MIME = "application/vnd.android.package-archive";
// Android: let the package installer read the downloaded APK
const FLAG_GRANT_READ_URI_PERMISSION = 1;

// --- Helpers ---
// releaseVersion is set in app.config.js extra and published with each update, so the number is known before downloading
function versionOf(manifest: unknown): string | null {
	const m = manifest as { extra?: { expoClient?: { extra?: { releaseVersion?: string } } } } | undefined;
	return m?.extra?.expoClient?.extra?.releaseVersion ?? null;
}

// 1.0.10 > 1.0.9 > 1.0: compared part by part as numbers; missing parts count as 0
function compareVersions(a: string, b: string): number {
	const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
	const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
	for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
		const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
		if (diff !== 0) return diff;
	}
	return 0;
}

function runningVersion(): string {
	const embedded = (Constants.expoConfig?.extra as { releaseVersion?: string } | undefined)?.releaseVersion;
	return versionOf(Updates.manifest) ?? embedded ?? Constants.expoConfig?.version ?? "1.0.0";
}

// Only a strictly higher version is offered: the same version or an older one is never shown or downloaded
function isHigherThanRunning(version: string | null | undefined): version is string {
	return !!version && compareVersions(version, runningVersion()) > 0;
}

// A Play or App Store link is opened, never downloaded
function isStoreLink(url: string): boolean {
	return /^(market:|itms-apps:|https:\/\/(play\.google\.com|apps\.apple\.com))/.test(url);
}

// The store app first; the store's web page when the store app is missing
async function openStoreLink(url: string): Promise<void> {
	try {
		await Linking.openURL(url);
	} catch {
		const web = url.replace("market://", "https://play.google.com/store/apps/").replace("itms-apps://", "https://");
		Linking.openURL(web).catch(() => set({ status: "error", error: "check" }));
	}
}

async function fetchJson<T>(url: string): Promise<T | null> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
	try {
		const res = await fetch(`${url}?t=${Date.now()}`, { signal: controller.signal });
		return res.ok ? ((await res.json()) as T) : null;
	} catch {
		return null;
	} finally {
		clearTimeout(timer);
	}
}

// The newest published build, or null when it can't be read
async function fetchLatestBuild(): Promise<LatestBuild | null> {
	if (!IS_STORE_BUILD) return fetchJson<LatestBuild>(LATEST_BUILD_URL);
	const store = await fetchJson<LatestStore>(LATEST_BUILD_URL);
	const entry = Platform.OS === "ios" ? store?.ios : store?.android;
	if (!entry) return null;
	return { version: entry.version, runtimeVersion: entry.runtimeVersion, [Platform.OS === "ios" ? "ios" : "android"]: entry.url };
}

// That build, when its version is higher than the one running: never an older or equal one, and never one on an older
// runtime (it would be a step back). Android installs its APK; iPhone opens TestFlight (its link, or the TestFlight app).
function newerBuild(latest: LatestBuild | null, sameRuntimeToo: boolean): { version: string; url: string } | null {
	if (!latest || !isHigherThanRunning(latest.version)) return null;
	const latestRuntime = Number(latest.runtimeVersion) || 0;
	const runtime = Number(Updates.runtimeVersion ?? 0) || 0;
	if (latestRuntime < runtime || (latestRuntime === runtime && !sameRuntimeToo)) return null;
	const url = Platform.OS === "ios" ? latest.ios || TESTFLIGHT_APP_URL : latest.android;
	return url ? { version: latest.version, url } : null;
}

// A newer in-app update for this install's runtime; null when there is none or Expo can't be reached
async function newerOta(): Promise<string | null> {
	if (!Updates.isEnabled) return null;
	try {
		const result = await Updates.checkForUpdateAsync();
		const version = result.isAvailable ? versionOf(result.manifest) : null;
		return isHigherThanRunning(version) ? version : null;
	} catch {
		return null;
	}
}

// --- State ---
let state: AppUpdateState = {
	// Always checks: even a build without in-app updates still learns of a newer build
	status: "idle",
	progress: 0,
	currentVersion: runningVersion(),
	latestVersion: null,
	installUrl: null,
	isNativeBuild: false,
	error: null,
	isSheetOpen: false,
	isDismissed: false,
};
const listeners = new Set<() => void>();
let apkFile: File | null = null;

function set(patch: Partial<AppUpdateState>) {
	state = { ...state, ...patch };
	listeners.forEach((l) => l());
}

// The native side reports download progress; mirrored here so the sheet and the More page read one store
if (Updates.isEnabled) {
	Updates.addUpdatesStateChangeListener(({ context }) => {
		if (state.status === "downloading" && context.isDownloading) set({ progress: context.downloadProgress ?? state.progress });
	});
}

// --- API ---
export function subscribeAppUpdate(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function getAppUpdate(): AppUpdateState {
	return state;
}

// Offers a newer native build (status install) and pops the sheet on a background check
function offerBuild(build: { version: string; url: string }, silent: boolean) {
	set({ status: "install", latestVersion: build.version, installUrl: build.url, isNativeBuild: true });
	if (silent && !state.isDismissed) set({ isSheetOpen: true });
}

// silent: the startup/foreground check: opens the sheet only when there is something to download.
// Any newer release is found, however it was published:
//   1. a build on a newer runtime (in-app updates can't reach this install), then
//   2. an in-app update for this runtime, then
//   3. a newer build on this same runtime that no in-app update carried.
export async function checkForUpdate({ silent }: { silent: boolean }): Promise<void> {
	if (state.status === "checking" || state.status === "downloading" || state.status === "ready") return;
	set({ status: "checking", error: null });
	try {
		const latest = await fetchLatestBuild();
		const newRuntimeBuild = newerBuild(latest, false);
		if (newRuntimeBuild) {
			offerBuild(newRuntimeBuild, silent);
			return;
		}
		const otaVersion = await newerOta();
		if (otaVersion) {
			set({ status: "available", latestVersion: otaVersion, isNativeBuild: false });
			if (silent && !state.isDismissed) set({ isSheetOpen: true });
			return;
		}
		const sameRuntimeBuild = newerBuild(latest, true);
		if (sameRuntimeBuild) {
			offerBuild(sameRuntimeBuild, silent);
			return;
		}
		set({ status: "upToDate", latestVersion: null });
	} catch {
		// A failed background check (offline, server down) stays quiet; a manual one shows the error
		set({ status: silent ? "idle" : "error", error: silent ? null : "check" });
	}
}

export async function downloadUpdate(): Promise<void> {
	if (!Updates.isEnabled || state.status === "downloading") return;
	set({ status: "downloading", progress: 0, error: null });
	try {
		const result = await Updates.fetchUpdateAsync();
		if (!result.isNew) {
			set({ status: "upToDate", progress: 0 });
			return;
		}
		// Pops the sheet back up with Restart, even if it was swiped away during the download
		set({ status: "ready", progress: 1, latestVersion: versionOf(result.manifest) ?? state.latestVersion, isSheetOpen: true });
	} catch {
		set({ status: "error", error: "download", progress: 0, isSheetOpen: true });
	}
}

// Android: downloads the APK inside the app with progress, then the sheet offers Install. iPhone: opens TestFlight (Apple
// doesn't let an app install builds itself). A store link is opened on both, never downloaded.
export async function installNewBuild(): Promise<void> {
	const url = state.installUrl;
	if (!url || state.status === "downloading") return;
	if (Platform.OS !== "android" || isStoreLink(url)) {
		await openStoreLink(url);
		return;
	}
	set({ status: "downloading", progress: 0, error: null });
	try {
		const destination = new File(Paths.cache, `sfck-${state.latestVersion ?? "latest"}.apk`);
		if (destination.exists) destination.delete();
		const task = File.createDownloadTask(url, destination, {
			onProgress: ({ bytesWritten, totalBytes }) => {
				if (totalBytes > 0) set({ progress: bytesWritten / totalBytes });
			},
		});
		const file = await task.downloadAsync();
		if (!file) throw new Error("Download cancelled");
		apkFile = file;
		// Pops the sheet back up with Install, even if it was swiped away during the download
		set({ status: "ready", progress: 1, isSheetOpen: true });
	} catch {
		set({ status: "error", error: "download", progress: 0, isSheetOpen: true });
	}
}

// Android shows its own "Update this app?" confirmation; the app's data is kept
export async function installApk(): Promise<void> {
	if (!apkFile) return;
	try {
		await IntentLauncher.startActivityAsync("android.intent.action.VIEW", { data: apkFile.contentUri, flags: FLAG_GRANT_READ_URI_PERMISSION, type: APK_MIME });
	} catch {
		set({ status: "error", error: "download", isSheetOpen: true });
	}
}

export function restartApp(): void {
	Updates.reloadAsync().catch(() => set({ status: "error", error: "download" }));
}

// From the More page: opens the sheet and refreshes the status when nothing is in progress
export function openUpdateSheet(): void {
	set({ isSheetOpen: true });
	if (state.status === "idle" || state.status === "upToDate" || state.status === "error") void checkForUpdate({ silent: false });
}

export function closeUpdateSheet(): void {
	set({ isSheetOpen: false, isDismissed: state.isDismissed || state.status === "available" || state.status === "install" });
}

export { IS_STORE_BUILD };
