// Dynamic Expo config on top of app.json.
module.exports = ({ config }) => {
	const expo = {
		...config,
		// One number to raise per release, expo.version: also published as extra.releaseVersion, which the app shows and compares.
		extra: { ...config.extra, releaseVersion: config.version },
	};
	// A Google Play build must not be able to install APKs: the install permission is only for direct (APK) builds.
	if (process.env.EXPO_PUBLIC_DISTRIBUTION === 'store') {
		expo.android = {
			...expo.android,
			permissions: (expo.android?.permissions ?? []).filter((p) => p !== 'android.permission.REQUEST_INSTALL_PACKAGES'),
			blockedPermissions: [...(expo.android?.blockedPermissions ?? []), 'android.permission.REQUEST_INSTALL_PACKAGES'],
		};
	}
	return expo;
};
