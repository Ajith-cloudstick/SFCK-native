// `npm run update:preview` / `npm run update:prod`: publishes an over-the-air update that installed apps pick up from
// More -> App update (or the sheet that pops up after sign-in).
// `eas update` bundles on this machine, so the build env in eas.json would not apply on its own: the same profile's env is
// copied in here, otherwise phones could end up on a different setup than their build.
// Raise expo.version in app.json first: it is the number users see (app.config.js publishes it as releaseVersion).
// Extra arguments go to `eas update`, e.g. `npm run update:prod -- --message "Attendance fix"`.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

// npm runs scripts from the app root.
const ROOT = process.cwd();
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));

const [channel, ...rest] = process.argv.slice(2);
const profiles = readJson('eas.json').build;
const profile = Object.values(profiles).find((p) => p.channel === channel);
if (!profile) {
	const channels = [...new Set(Object.values(profiles).map((p) => p.channel).filter(Boolean))];
	console.error(`Usage: node scripts/publish-update.js <${channels.join('|')}> [eas update args]`);
	process.exit(1);
}

const { expo } = readJson('app.json');
const args = ['update', '--channel', channel, ...rest];
if (!rest.includes('--message') && !rest.includes('-m')) {
	args.push('--message', `v${expo.version}`);
}
// The env is set below from eas.json; naming the EAS environment just stops eas-cli from asking for one.
if (!rest.includes('--environment')) {
	args.push('--environment', channel);
}

console.log(`Publishing v${expo.version} to the "${channel}" channel (runtime ${expo.runtimeVersion})...`);
const child = spawn('eas', args, {
	stdio: 'inherit',
	shell: process.platform === 'win32',
	env: { ...process.env, ...profile.env },
});
child.on('exit', (code) => process.exit(code ?? 1));
