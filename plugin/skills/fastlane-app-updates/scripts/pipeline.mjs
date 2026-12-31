#!/usr/bin/env node
// Says where an app is on the way to the App Store, and what comes next. Changes nothing and prints no secrets.
//   node pipeline.mjs <app folder>          quick: reads files and opens the website's two pages
//   node pipeline.mjs <app folder> --full   also runs the app's checks, asks Expo who is signed in and asks Apple for the newest build
//   add --json for one JSON object; --selftest checks this file
// Exit code: 0 everything it can see is done, 1 something is left, 2 it could not run.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert';

const here = path.dirname(new URL(import.meta.url).pathname);
const LIMITS = { name: 30, subtitle: 30, keywords: 100, promotional_text: 170, description: 4000 };
// The same rules as the Fastfile's beta: nothing started here can reach the Keychain or the signing tools.
const NO_KEYCHAIN = '(version 1)(allow default)(deny process-exec (literal "/usr/bin/security") (literal "/usr/bin/codesign"))'
  + `(deny file* (subpath "${os.homedir()}/Library/Keychains") (subpath "/Library/Keychains"))`
  + '(deny mach-lookup (global-name "com.apple.SecurityServer") (global-name "com.apple.securityd.xpc"))';

const run = (cmd, args, cwd) => {
  const done = spawnSync('/usr/bin/sandbox-exec', ['-p', NO_KEYCHAIN, cmd, ...args], {
    cwd, encoding: 'utf8', timeout: 15 * 60 * 1000,
    env: { ...process.env, LC_ALL: 'en_US.UTF-8', EXPO_NO_KEYCHAIN: '1', FASTLANE_SKIP_UPDATE_CHECK: '1', FASTLANE_OPT_OUT_USAGE: '1', CI: '1' },
  });
  return { ok: done.status === 0, stdout: done.stdout || '', out: `${done.stdout || ''}${done.stderr || ''}`.replace(/\u001b\[[0-9;]*m/g, '') };
};

// Has the app's code changed since Expo's newest finished build? Says what changed, or '' when nothing did or nothing can tell.
// ponytail: counts every file outside fastlane/, docs/ and *.md, so a website-only change also asks for a build. Narrow the list if that gets noisy.
function changedSince(app, tools) {
  const list = tools.run('eas', ['build:list', '--platform', 'ios', '--status', 'finished', '--build-profile', 'production', '--limit', '1', '--json', '--non-interactive'], app);
  let commit; try { commit = JSON.parse(list.stdout)[0].gitCommitHash; } catch { return ''; }
  const only = ['--', '.', ':(exclude)fastlane', ':(exclude)docs', ':(exclude)*.md'];
  const since = commit ? tools.run('git', ['diff', '--name-only', commit, 'HEAD', ...only], app) : { ok: false };
  if (!since.ok) return ''; // No commit on the build, or git doesn't know it.
  const loose = tools.run('git', ['status', '--porcelain', ...only], app).stdout.split('\n').map((line) => line.slice(3));
  const files = [...new Set([...since.stdout.split('\n'), ...loose].filter(Boolean))];
  if (!files.length) return '';
  return `${files.length} ${files.length === 1 ? 'file' : 'files'} changed since the newest build (${files.slice(0, 3).join(', ')}${files.length > 3 ? ', ...' : ''}). Run "fastlane beta" when you want that on TestFlight. It uses one of the month's Expo builds`;
}
const opens = async (url) => { try { return (await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15000) })).ok; } catch { return false; } };

// Who does a step: "you" only the user can; "claude" an agent may; "ask" an agent runs it only when the user asks in their own message.
export async function look(app, { full = false, tools = { run, opens } } = {}) {
  const read = (file) => { try { return fs.readFileSync(path.join(app, file), 'utf8'); } catch { return ''; } };
  const brand = JSON.parse(read('brand.json') || '{}');
  const steps = [];
  // Setup happens once per app. The rest repeats for every version.
  const SETUP = ['setup', 'key', 'expo', 'record', 'groups', 'project', 'website'];
  const step = (id, title, who, state, detail) => steps.push({ id, phase: SETUP.includes(id) ? 'setup' : 'release', title, who, state, detail });

  const fastfile = read('fastlane/Fastfile');
  const same = fastfile && fastfile === fs.readFileSync(path.join(here, '../assets/Fastfile'), 'utf8');
  step('setup', 'fastlane is set up', 'claude', same ? 'done' : 'todo',
    fastfile ? (same ? '' : 'fastlane/Fastfile differs from the skill\'s copy') : 'Set it up with the fastlane-app-updates skill');

  const env = (() => { try { return fs.readFileSync(path.join(os.homedir(), '.appstoreconnect/fastlane.env'), 'utf8'); } catch { return ''; } })();
  const key = (env.match(/^APP_STORE_CONNECT_API_KEY_[A-Z_]+=.+$/gm) || []).length === 3;
  step('key', 'App Store Connect key', 'you', key ? 'done' : 'todo', key ? '' : 'Fill in ~/.appstoreconnect/fastlane.env (steps in README.md)');

  if (full) {
    const who = tools.run('eas', ['whoami'], app);
    const name = who.out.trim().split('\n').filter((line) => /^[\w.@-]+$/.test(line.trim())).pop();
    step('expo', 'Signed in to Expo', 'you', who.ok && name ? 'done' : 'todo', who.ok && name ? name.trim() : 'Run "eas login" in your terminal');
    const checks = tools.run('npm', ['run', 'verify'], app);
    step('verify', 'The app\'s own checks pass', 'claude', checks.ok ? 'done' : 'todo', checks.ok ? '' : checks.out.trim().split('\n').slice(-3).join(' | '));
  }

  let build = { state: 'unknown', detail: 'Run with --full to ask Apple' };
  if (full && same && key) {
    const apple = tools.run('fastlane', ['check'], app);
    // Read only fastlane's own error line: on a failure it also prints the Fastfile's lines, which hold the other messages.
    const error = (apple.out.match(/^\[!\] (.*)$/m) || [])[1] || apple.out.trim().split('\n').pop();
    if (apple.ok) {
      step('record', 'App record in App Store Connect', 'you', 'done', '');
      build = { state: 'done', detail: (apple.out.match(/Latest upload[^\n]*/i) || [''])[0].replace(/^.*?Latest/, 'Latest') };
    } else if (/no build in TestFlight yet/i.test(error)) {
      step('record', 'App record in App Store Connect', 'you', 'done', '');
      build = { state: 'todo', detail: '' };
    } else if (/could ?n[o']t find (an )?app/i.test(error)) {
      step('record', 'App record in App Store Connect', 'you', 'todo', `Create it for ${brand.identifier} at appstoreconnect.apple.com`);
      build = { state: 'todo', detail: 'Needs the app record first' };
    } else {
      step('record', 'App record in App Store Connect', 'you', 'unknown', error);
    }
  }
  const apple = build.state === 'done'; // A build Apple accepted was signed with the group.
  if (build.state === 'done' && brand.easProjectId) {
    const changed = changedSince(app, tools);
    if (changed) build = { state: 'todo', detail: changed };
  }
  if (/"expo-widgets"/.test(read('package.json'))) step('groups', 'App Group for the widget', 'you', build.state === 'unknown' ? 'unknown' : apple ? 'done' : 'todo',
    apple ? '' : `At developer.apple.com, Identifiers: create the group group.${brand.identifier}, then tick it under App Groups, Configure on ${brand.identifier} and ${brand.identifier}.ExpoWidgetsTarget`);
  step('project', 'Expo project ID in brand.json', 'ask', brand.easProjectId ? 'done' : 'todo',
    brand.easProjectId ? '' : 'The first "fastlane beta" creates the project and prints the ID for easProjectId');
  step('build', 'A build of the newest code in TestFlight', 'ask', build.state, build.detail || (build.state === 'todo' ? 'Run "fastlane beta". It uses one of the month\'s Expo builds' : ''));

  const problems = []; // A missing file is fine: fastlane leaves that field alone.
  if (!Object.keys(LIMITS).some((field) => read(`fastlane/metadata/en-US/${field}.txt`).trim())) problems.push('No text in fastlane/metadata/en-US');
  for (const [field, limit] of Object.entries(LIMITS)) {
    const text = read(`fastlane/metadata/en-US/${field}.txt`).trim();
    if (text.length > limit) problems.push(`${field}.txt has ${text.length} characters, Apple allows ${limit}`);
    else if (/\[[^\]]+\]/.test(text)) problems.push(`${field}.txt has a blank to fill in`);
  }
  step('text', 'Store text', 'claude', problems.length ? 'todo' : 'done', problems.join('; '));

  const list = (dir, ext) => { try { return fs.readdirSync(path.join(app, dir)).filter((file) => ext.test(file)); } catch { return []; } };
  const pictures = list('fastlane/screenshots/en-US', /\.(png|jpe?g)$/i), captures = list('fastlane/captures', /\.(png|jpe?g)$/i);
  step('pictures', 'App Store pictures', pictures.length || captures.length ? 'claude' : 'you', pictures.length ? 'done' : 'todo',
    pictures.length ? `${pictures.length} pictures` : captures.length ? 'Run "fastlane shots"' : 'Put iPhone screenshots in fastlane/captures, in the order of captions.txt');

  const site = String(brand.siteUrl || '');
  const dead = [];
  if (site) for (const page of ['support', 'privacy']) if (!(await tools.opens(`${site}/${page}`))) dead.push(`${site}/${page} doesn't open`);
  step('website', 'Website with support and privacy pages', 'you', site && !dead.length ? 'done' : 'todo', site ? dead.join('; ') : 'Publish the website and set siteUrl in brand.json');

  step('readiness', 'App Store readiness', 'claude', 'unknown', 'Use app-store-readiness to check the app, listing, screenshots and Apple draft without uploading. See the verdict and blockers in chat.');
  step('page', 'Store page filled in', 'ask', 'unknown', 'Review the readiness findings first. Only run "fastlane page" for an explicitly requested full listing replacement. Verify the draft afterwards.');
  step('submit', 'Sent to App Review', 'you', 'unknown', 'First release: submit it in App Store Connect. Later ones: fastlane release notes:"..."');

  steps.sort((a, b) => (a.phase === 'setup' ? 0 : 1) - (b.phase === 'setup' ? 0 : 1)); // Stable, so each phase keeps its order.
  const next = steps.find((s) => s.state === 'todo') || steps.find((s) => s.state === 'unknown' && !['build', 'groups'].includes(s.id));
  return { app: brand.identifier || path.basename(app), name: brand.name || '', full, steps, next: next ? next.id : null };
}

function selftest() {
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'pipeline-'));
  const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(app, file)), { recursive: true }); fs.writeFileSync(path.join(app, file), text); };
  let built = '';
  const fake = (check) => ({ opens: async () => true, run: (cmd, args, cwd) => cmd === 'fastlane' ? check : cmd === 'git' ? run(cmd, args, cwd)
    : { ok: true, out: cmd === 'eas' ? 'someone\n' : '', stdout: args[0] === 'build:list' ? JSON.stringify([{ gitCommitHash: built }]) : '' } });
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: app, encoding: 'utf8' }).trim();
  const state = (report, id) => report.steps.find((s) => s.id === id).state;
  return (async () => {
    put('brand.json', '{"identifier":"com.example.app"}');
    let report = await look(app);
    assert.equal(report.next, 'setup'); assert.equal(state(report, 'text'), 'todo');
    assert.deepEqual(report.steps.map((s) => s.phase), [...Array(4).fill('setup'), ...Array(6).fill('release')]); assert.equal(state(report, 'build'), 'unknown');
    assert.deepEqual(report.steps.slice(-4).map((s) => s.id), ['pictures', 'readiness', 'page', 'submit']);
    assert.equal(state(report, 'readiness'), 'unknown');
    put('package.json', '{"dependencies":{"expo-widgets":"1"}}');
    const groups = (await look(app)).steps.find((s) => s.id === 'groups');
    assert.equal(groups.phase, 'setup'); assert.match(groups.detail, /group\.com\.example\.app, .*com\.example\.app\.ExpoWidgetsTarget/);
    put('fastlane/Fastfile', fs.readFileSync(path.join(here, '../assets/Fastfile'), 'utf8'));
    for (const field of Object.keys(LIMITS)) put(`fastlane/metadata/en-US/${field}.txt`, 'Words');
    put('fastlane/metadata/en-US/subtitle.txt', 'x'.repeat(31));
    report = await look(app);
    assert.equal(state(report, 'setup'), 'done'); assert.match(report.steps.find((s) => s.id === 'text').detail, /31 characters/);
    if (state(report, 'key') === 'done') { // The three Apple answers, with a stand-in for fastlane.
      report = await look(app, { full: true, tools: fake({ ok: false, out: '25: UI.user_error!("The key works, but there\'s no build in TestFlight yet.")\n[!] Could not find an app on App Store Connect with app_identifier: com.example.app' }) });
      assert.equal(state(report, 'record'), 'todo'); assert.equal(report.next, 'record');
      report = await look(app, { full: true, tools: fake({ ok: false, out: "[!] The key works, but there's no build in TestFlight yet." }) });
      assert.equal(state(report, 'record'), 'done'); assert.equal(state(report, 'build'), 'todo'); assert.equal(state(report, 'groups'), 'todo');
      put('brand.json', '{"identifier":"com.example.app","easProjectId":"abc","siteUrl":"https://example.invalid"}');
      put('fastlane/metadata/en-US/subtitle.txt', 'Short'); put('fastlane/screenshots/en-US/1.png', '');
      report = await look(app, { full: true, tools: fake({ ok: true, out: 'Latest upload for live-version 1.0.0 is build: 4' }) });
      assert.deepEqual(report.steps.filter((s) => s.state === 'todo'), []); assert.equal(report.next, 'readiness');
      // Newer code than the build: real git, with a stand-in for Expo's answer.
      const latest = { ok: true, out: 'Latest upload for live-version 1.0.0 is build: 4' };
      git('init', '-q'); put('app.ts', 'one'); git('add', '-A'); git('commit', '-qm', 'one'); built = git('rev-parse', 'HEAD');
      assert.equal(state(await look(app, { full: true, tools: fake(latest) }), 'build'), 'done');
      put('fastlane/metadata/en-US/name.txt', 'New name'); put('README.md', 'notes'); git('add', '-A'); git('commit', '-qm', 'text only');
      assert.equal(state(await look(app, { full: true, tools: fake(latest) }), 'build'), 'done');
      put('app.ts', 'two');
      report = await look(app, { full: true, tools: fake(latest) });
      assert.equal(state(report, 'build'), 'todo'); assert.match(report.steps.find((s) => s.id === 'build').detail, /^1 file changed .*app\.ts/); assert.equal(report.next, 'build');
      built = '0000000000000000000000000000000000000000';
      assert.equal(state(await look(app, { full: true, tools: fake(latest) }), 'build'), 'done');
    }
    fs.rmSync(app, { recursive: true });
    console.log('PASS pipeline.mjs');
  })();
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const args = process.argv.slice(2), folder = args.find((arg) => !arg.startsWith('--'));
  if (args.includes('--selftest')) await selftest();
  else if (!folder || !fs.existsSync(path.join(folder, 'brand.json'))) { console.error('Usage: node pipeline.mjs <app folder with brand.json> [--full] [--json]'); process.exit(2); }
  else {
    const report = await look(path.resolve(folder), { full: args.includes('--full') });
    if (args.includes('--json')) console.log(JSON.stringify(report));
    else {
      console.log(`${report.name || report.app} (${report.app})`);
      const mark = { done: 'DONE', todo: 'TODO', unknown: '  ? ' };
      for (const [phase, heading] of [['setup', 'Setup, once for this app'], ['release', 'Each release']]) {
        console.log(`\n${heading}`);
        for (const s of report.steps.filter((x) => x.phase === phase)) console.log(`  ${mark[s.state]}  ${s.title.padEnd(40)} ${s.who.padEnd(7)}${s.detail ? ` ${s.detail}` : ''}`);
      }
      console.log('');
      console.log(report.next ? `Next: ${report.steps.find((s) => s.id === report.next).title}` : 'Nothing left that this can see.');
    }
    process.exit(report.steps.some((s) => s.state === 'todo') ? 1 : 0);
  }
}
