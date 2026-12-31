// Runs both workflow scripts with stand-in agents. Starts nothing real. Usage: node test.mjs [folder with the scripts]
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const folder = process.argv[2] ?? fileURLToPath(new URL('.', import.meta.url))

// Bundled and optional skills requested by the two workflows.
const INSTALLED = `app-idea-research app-design-genre app-habit-loops apple-in-app-purchase expo-liquid-glass frontend-design web-design-guidelines
app-first-users app-icon cwb-ship-coach cwb-local-first cwb-ai-image-flow cwb-monetization cwb-onboarding cwb-mobile-ui cwb-app-launch theming
baseline-ui fixing-metadata fixing-accessibility fixing-motion-performance swiftui-specialist app-resizability
expo:expo-overview expo:expo-project-structure expo:expo-router expo:expo-native-ui expo:expo-ui expo:expo-design-system expo:expo-animation expo:expo-data-fetching expo:expo-examples
react-native-app-design:rn-screens react-native-app-design:rn-flows react-native-app-design:rn-review react-native-best-practices:react-native-best-practices
hzblj-skills:reanimated-core hzblj-skills:lists ui-haptics:haptics-sound apple-design:apple-design shipcheck:shipcheck
galascribe-apple-system-features:apple-system-features hzblj-skills:nextjs-routing hzblj-skills:css-animations hzblj-skills:performance design:accessibility-review`.split(/\s+/)

const plan = {
  journey: ['open', 'tap'], features: [], server: false,
  owners: { main: ['modules/Today.tsx'], edges: ['modules/Welcome.tsx', 'modules/Settings.tsx'], website: ['app/index.web.tsx', 'website.css', 'public/'] },
}
// One plan for each web kind, with everything that could let phone-app text slip in: a server, features, a mascot, a look and a note
const extras = { widgets: [{ name: 'TodayWidget', kind: 'widget', sizes: ['systemSmall'], shows: '', tap: '' }], journey: ['open', 'tap'], features: ['purchases'], server: true, genre: 'Quiet', look: 'Loud', notes: { feel: 'Slow' }, art: [{ file: 'public/art/mascot/idle.png', shows: 'a teapot' }] }
const WEB = {
  web: { ...extras, kind: 'web', owners: { main: ['app/app/page.tsx', 'components/Today.tsx'], edges: ['app/app/settings/', 'app/error.tsx', 'app/not-found.tsx'], website: ['app/page.tsx', 'app/support/', 'app/privacy/', 'public/og/'] } },
  site: { ...extras, kind: 'site', owners: { main: ['app/page.tsx', 'components/Hero.tsx'], edges: ['app/about/', 'app/error.tsx', 'app/not-found.tsx'], website: ['app/support/', 'app/privacy/', 'app/sitemap.ts', 'app/robots.ts'] } },
}
const RESEARCH = { findings: [], sources: [], unavailable: ['x'], notice: 'n' }

async function run(script, args, answer = () => undefined) {
  if (typeof args === 'object') args = { skill: '/x/idea-to-app', ...args }
  const given = args.plan ?? WEB[args.kind] ?? plan
  const source = readFileSync(`${folder}/${script}`, 'utf8')
  assert.ok(!/Date\.now|Math\.random|new Date\(\)/.test(source), `${script} uses a call that workflows forbid`)
  const calls = [], logs = [], phases = []
  const agent = async (prompt, options) => {
    calls.push({ prompt, ...options })
    const custom = answer(options.label)
    if (custom !== undefined) return custom
    if (options.label === 'plan') return given
    if (script === 'brief.js') return RESEARCH
    if (options.label === 'fix') return { verifyExitCode: 0, fixed: [], rejected: [], untested: [] }
    if (options.label.endsWith('review')) return { findings: [{ file: 'a', severity: 'must', problem: 'p', fix: 'f' }] }
    if (options.label === 'art') return { files: given.kind in WEB ? ['app/icon.png', 'public/art/mascot/idle.png', 'art/source/icon-1.png'] : ['assets/icon.png', 'assets/adaptive.png'], notes: [] }
    return { files: given.owners[options.label] ?? [], notes: [] }
  }
  const parallel = (jobs) => Promise.all(jobs.map((job) => job().catch(() => null)))
  const body = new (async () => {}).constructor('agent', 'parallel', 'pipeline', 'phase', 'log', 'args', `${source.replace('export const meta', 'const meta')}\n`)
  const result = await body(agent, parallel, null, (p) => phases.push(p), (l) => logs.push(l), args)
  const declared = [...source.matchAll(/\{ title: '([^']+)'/g)].map((m) => m[1])
  assert.ok(phases.every((p) => declared.includes(p)), `${script}: a phase isn't in meta`)
  assert.ok(calls.every((c) => phases.includes(c.phase) && c.schema?.required.every((k) => k in c.schema.properties)), `${script}: bad phase or schema`)
  return { result, calls, logs }
}
const used = (calls) => calls.flatMap((c) => [...c.prompt.matchAll(/Load first with the Skill tool: (.+)\.$/gm)].flatMap((m) => m[1].split(', ')))
const app = { idea: 'a tea timer', dir: '/tmp/app' }
const build = { dir: '/tmp/app', plan, skill: '/x/idea-to-app' }

const checks = {
  async 'brief: four agents, and it returns the plan, notices and gaps'() {
    const { result, calls } = await run('brief.js', app)
    assert.deepEqual(calls.map((c) => c.label), ['market', 'apps', 'web', 'plan'])
    assert.ok(calls.slice(0, 3).every((c) => c.schema.required.includes('unavailable') && c.schema.required.includes('sources')))
    assert.deepEqual([result.ok, result.plan, result.notices, result.unavailable.length], [true, { ...plan, kind: 'ios' }, ['n'], 3])
  },
  async 'brief: the website scout studies Framer in its own tab, and its colours reach the plan'() {
    for (const [kind, category] of [['ios', 'apps'], ['web', 'saas'], ['site', 'the category that fits']]) {
      const { calls } = await run('brief.js', { ...app, kind })
      const scout = calls.find((c) => c.label === 'web').prompt
      for (const rule of ['framer.com/marketplace/templates/categories/', category, 'tabs_create', 'tabs_close', 'preview_start', 'wait 5 seconds', 'getComputedStyle', String.raw`/, 0\)$|transparent/`, 'Never press Buy']) assert.ok(scout.includes(rule), `${kind}: ${rule}`)
      assert.ok(/colour schemes the website scout read from Framer/.test(calls.at(-1).prompt) && /never one template's exact set/.test(calls.at(-1).prompt), kind)
    }
  },
  async 'brief: a dead researcher is named, and the plan is told'() {
    const { result, calls, logs } = await run('brief.js', app, (l) => (l === 'apps' ? null : undefined))
    assert.deepEqual(result.failed, ['apps'])
    assert.ok(logs.some((l) => l.includes('apps')) && calls.at(-1).prompt.includes('NO RESULT'))
  },
  async 'brief: no plan is not a success'() {
    const { result } = await run('brief.js', app, (l) => (l === 'plan' ? null : undefined))
    assert.deepEqual([result.ok, result.failed], [false, ['plan']])
  },
  async 'palette: share the approved colours and stop stale or malformed plans before drawing'() {
    const { palette } = JSON.parse(readFileSync(new URL('../starter/brand.json', import.meta.url), 'utf8'))
    const planner = (await run('brief.js', app)).calls.at(-1)
    assert.ok(planner.schema.required.includes('palettes') && !/0E9F6E|F7F8F6|D97706/i.test(planner.prompt))
    const schema = planner.schema.properties.palettes
    assert.deepEqual([schema.minItems, schema.maxItems], [5, 5])
    assert.match(planner.prompt, /palette.test.mjs --options/)
    for (const mode of ['light', 'dark']) assert.deepEqual(new Set(schema.items.properties[mode].required), new Set(Object.keys(palette[mode])))
    const approved = { ...plan, genre: 'Quiet', look: 'Quiet', palette }
    const { calls } = await run('build.js', { ...build, plan: approved })
    assert.ok(calls.every(c => c.prompt.includes(JSON.stringify(palette))))
    const prompt = label => calls.find(c => c.label === label).prompt
    assert.match(prompt('foundation'), /tests\/palette.test.mjs/)
    assert.match(prompt('design review'), /4\.5:1/)
    for (const change of [{ look: 'Loud' }, { palette: { light: palette.light } }, { palette: { ...palette, other: 'unexpected' } },
      { palette: { ...palette, dark: { ...palette.dark, text: 'red' } } }]) {
      await assert.rejects(run('build.js', { ...build, plan: { ...approved, ...change } }, () => assert.fail('started')), /plan\.palette/)
    }
  },
  async 'palette: only the selected option reaches the team, independently of the look'() {
    const { palette } = JSON.parse(readFileSync(new URL('../starter/brand.json', import.meta.url), 'utf8'))
    const palettes = ['#345622','#882255','#632253','#345378','#883712'].map((accent, i) => ({
      name: 'Option ' + i, reason: 'Tea', light: { ...palette.light, accent }, dark: { ...palette.dark, background: '#10101' + i },
    }))
    const brief = { ...plan, genre: 'Quiet', look: 'Loud', palettes }
    for (const [i, { light, dark }] of palettes.entries()) {
      const { calls } = await run('build.js', { ...build, plan: { ...brief, paletteChoice: i + 1 } })
      assert.ok(calls.every(c => c.prompt.includes(JSON.stringify({ light, dark })) && c.prompt.includes('Loud look')))
      assert.ok(calls.every(c => !c.prompt.includes(palettes[(i + 1) % 5].light.accent)))
    }
    for (const invalid of [undefined, 0, 6, '2', true, 1.5]) {
      await assert.rejects(run('build.js', { ...build, plan: { ...brief, paletteChoice: invalid } }, () => assert.fail('started')), /plan.paletteChoice/)
    }
    await assert.rejects(run('build.js', { ...build, plan: { ...brief, palettes: palettes.slice(1), paletteChoice: 1 } }), /five choices/)
  },
  async 'build: nine agents in order'() {
    const { result, calls } = await run('build.js', build)
    assert.deepEqual(calls.map((c) => c.label), ['foundation', 'art', 'main', 'edges', 'website', 'feel', 'design review', 'risk review', 'fix'])
    assert.ok(calls.length <= 9 && result.ok && result.findings === 2)
    assert.deepEqual(calls.filter((c) => /advisor tool, call it at most once/.test(c.prompt)).map((c) => c.label), ['foundation', 'art', 'main', 'edges', 'website', 'fix'])
  },
  async 'build: every agent gets the no-Keychain, no-Simulator, no-push rules'() {
    const all = [...(await run('brief.js', app)).calls, ...(await run('build.js', build)).calls]
    assert.ok(all.every((c) => /Keychain/.test(c.prompt) && /Simulator/.test(c.prompt)))
    assert.ok((await run('build.js', build)).calls.every((c) => /No git commit, push/.test(c.prompt)))
    assert.ok((await run('build.js', { ...build, plan: { ...build.plan, look: 'Loud' } })).calls.every((c) => /The user chose the Loud look/.test(c.prompt)))
    await assert.rejects(run('build.js', { ...build, plan: { ...build.plan, look: 'Neon' } }), /plan.look/)
    const tiers = Object.fromEntries([...(await run('brief.js', app)).calls, ...(await run('build.js', { ...build, plan: { ...build.plan, models: { main: 'inherit', fix: 'opus' } } })).calls].map((c) => [c.label, c.model]))
    assert.deepEqual([tiers.market, tiers.plan, tiers.foundation, tiers.art, tiers.main, tiers.fix, tiers['design review']], ['sonnet', undefined, undefined, 'sonnet', undefined, 'opus', undefined])
    await assert.rejects(run('build.js', { ...build, plan: { ...build.plan, models: { main: 'gpt' } } }), /models.main/)
    const noted = (await run('build.js', { ...build, plan: { ...build.plan, notes: { art: 'No cats' } } })).calls.filter((c) => /No cats/.test(c.prompt))
    assert.ok(noted.length === 1 && noted[0].label === 'art' && noted[0].prompt.indexOf('No cats') < noted[0].prompt.indexOf('No git commit, push'))
  },
  async 'widgets: a phone app gets a fourth builder that owns every widget file'() {
    const widgets = [{ name: 'TodayWidget', kind: 'widget', sizes: ['systemSmall', 'accessoryCircular'], shows: 'the tea left', tap: 'Today' }, { name: 'BrewActivity', kind: 'activity', sizes: [], shows: 'time left', tap: 'Brew' }]
    const make = (w, answer) => run('build.js', { dir: '/tmp/app', plan: { ...plan, widgets: w } }, answer)
    const prompt = (calls, label) => calls.find((c) => c.label === label).prompt
    const { result, calls } = await make(widgets, (l) => (l === 'widgets' ? { files: ['modules/TodayWidget.ios.tsx', 'widget.plugin.js'], notes: [] } : undefined))
    assert.deepEqual([result.ok, result.strays, calls.length], [true, [], 10])
    assert.deepEqual(calls.filter((c) => c.phase === 'Screens').map((c) => c.label), ['main', 'edges', 'website', 'widgets'])
    for (const file of ['modules/TodayWidget.ios.tsx', 'modules/BrewActivity.ios.tsx', 'modules/glance.ts', 'widget.plugin.js']) assert.ok(prompt(calls, 'widgets').includes(file) && prompt(calls, 'foundation').includes(file) && prompt(calls, 'risk review').includes(file), file)
    assert.ok(prompt(calls, 'main').includes('Start, update and end the Live Activity') && prompt(calls, 'main').includes('Three others') && prompt(calls, 'art').includes('assets/widget/'))
    for (const rule of ['eight hours', 'getInstances()', 'timerInterval', 'An activity has no button']) assert.ok(prompt(calls, 'widgets').includes(rule), rule)
    assert.ok(/Live Activity end/.test(prompt(calls, 'risk review')))
    assert.ok(!/Live Activity end/.test(prompt((await make([widgets[0]])).calls, 'risk review')))
    assert.ok(calls.every((c) => !/undefined|\[object/.test(c.prompt)))
    const none = (await run('build.js', build)).calls
    assert.ok(none.length === 9 && none.every((c) => !/widget/i.test(c.prompt)))
    assert.deepEqual((await make(widgets, (l) => (l === 'widgets' ? null : undefined))).result.failed, ['widgets'])
    let started = 0
    for (const bad of [{ name: '../x' }, { name: 'today' }, { sizes: [] }, { sizes: ['systemHuge'] }, { kind: 'clock' }, { kind: 'activity' }]) await assert.rejects(make([{ ...widgets[0], ...bad }], () => { started++ }), /plan.widgets/)
    await assert.rejects(make([widgets[0], widgets[0]], () => { started++ }), /unique/)
    await assert.rejects(run('build.js', { dir: '/tmp/app', plan: { ...plan, widgets, owners: { ...plan.owners, edges: ['modules/glance.ts'] } } }, () => { started++ }), /belongs to both/)
    assert.equal(started, 0)
    const planner = (await run('brief.js', app)).calls.at(-1)
    assert.ok(planner.schema.required.includes('widgets') && planner.schema.properties.widgets.minItems === 1 && /Cover all six sizes/.test(planner.prompt) && /only when all three are true/.test(planner.prompt) && /can't start by itself/.test(planner.prompt))
  },
  async 'widgets: they can be added to a finished app by one agent'() {
    const widgets = [{ name: 'TodayWidget', kind: 'widget', sizes: ['systemSmall'], shows: 'x', tap: 'y' }]
    const add = (code, w = widgets) => run('build.js', { dir: '/tmp/app', only: 'widgets', plan: { ...plan, widgets: w } }, () => (code === null ? null : { files: [], notes: [], verifyExitCode: code }))
    const { result, calls } = await add(0)
    assert.ok(result.ok && calls.length === 1 && calls[0].label === 'widgets' && /npm run verify/.test(calls[0].prompt) && /expo install expo-widgets/.test(calls[0].prompt) && /Design every size/.test(calls[0].prompt) && /already has widgets, keep every one/.test(calls[0].prompt) && /Keychain/.test(calls[0].prompt) && /Work only in \/tmp\/app\. Read AGENTS/.test(calls[0].prompt) && !/undefined/.test(calls[0].prompt))
    assert.deepEqual([(await add(1)).result.ok, (await add(null)).result.ok, (await add(null)).result.failed], [false, false, ['widgets']])
    await assert.rejects(add(0, []), /needs an ios plan/)
  },
  async 'speed: motion starts while the website is still being made, and only then'() {
    const seen = []; let done; const site = new Promise((r) => { done = r })
    const source = readFileSync(`${folder}/build.js`, 'utf8').replace('export const meta', 'const meta')
    const agent = async (prompt, { label }) => {
      seen.push(label)
      if (label === 'website') { await site; seen.push('website done') }
      if (label === 'feel') { assert.ok(!seen.includes('website done') && /never change these files: app\/index\.web\.tsx/.test(prompt) && /note of main/.test(prompt)); done() }
      if (label === 'fix') { assert.ok(/note of website/.test(prompt)); return { verifyExitCode: 0, fixed: [], rejected: [], untested: [] } }
      return label.endsWith('review') ? { findings: [] } : { files: label === 'art' ? ['assets/icon.png', 'assets/adaptive.png'] : label === 'feel' ? ['website.css'] : [], notes: [`note of ${label}`] }
    }
    const result = await new (async () => {}).constructor('agent', 'parallel', 'phase', 'log', 'args', source)(agent, (jobs) => Promise.all(jobs.map((j) => j())), () => {}, () => {}, build)
    assert.ok(result.ok && seen.indexOf('feel') > seen.indexOf('edges') && seen.indexOf('design review') > seen.indexOf('website done'))
    assert.deepEqual(result.strays, ['feel changed website.css while its builder was working on it'])
  },
  async 'speed: only the motion builder and the reviewers get no second opinion'() {
    const { calls } = await run('build.js', build)
    assert.deepEqual(calls.filter((c) => /advisor tool, don't call it/.test(c.prompt)).map((c) => c.label), ['feel', 'design review', 'risk review'])
    assert.ok((await run('brief.js', app)).calls.every((c) => /advisor tool, call it at most once/.test(c.prompt)))
  },
  async 'look: what was seen on the screens goes to one fixer'() {
    const seen = [{ file: 'modules/Today.tsx', severity: 'must', problem: 'the title is cut off', fix: 'wrap it' }]
    const again = (args, answer) => run('build.js', { ...build, only: 'fix', ...args }, answer)
    const { result, calls } = await again({ seen })
    assert.ok(result.ok && calls.length === 1 && calls[0].label === 'fix' && /the title is cut off/.test(calls[0].prompt) && /Keychain/.test(calls[0].prompt))
    assert.equal((await again({ seen }, () => null)).result.ok, false)
    await assert.rejects(again({ seen: [] }), /needs seen/)
  },
  async 'build: builders are told only their own files'() {
    const { calls } = await run('build.js', build)
    const own = (label) => calls.find((c) => c.label === label).prompt.match(/Change only these files:\n([\s\S]+?)\nThese pictures/)[1].split('\n')
    for (const who of ['main', 'edges', 'website']) assert.deepEqual(own(who), plan.owners[who])
  },
  async 'build: a file with two owners stops it before any agent starts'() {
    for (const file of ['modules/Settings.tsx', 'public/logo.svg', '../elsewhere.ts', 'assets/icon.png']) {
      const shared = { ...plan, owners: { ...plan.owners, main: ['modules/Today.tsx', file] } }
      let started = 0
      await assert.rejects(run('build.js', { dir: '/tmp/app', plan: shared }, () => { started++ }), /belongs to both|inside the app folder/)
      assert.equal(started, 0)
    }
  },
  async 'build: the artist gets the pictures, and the builders get the finished files'() {
    const art = [{ file: 'assets/art/empty.png', shows: 'a cold teapot' }]
    const { calls } = await run('build.js', { dir: '/tmp/app', plan: { ...plan, art } }, (l) => (l === 'art' ? { files: ['assets/icon.png', 'art/source/icon-1.png'], notes: [] } : undefined))
    assert.ok(calls.find((c) => c.label === 'art').prompt.includes('a cold teapot'))
    assert.ok(calls.find((c) => c.label === 'main').prompt.includes('ready to use: ["assets/icon.png"]'))
    for (const file of ['icon.png', 'assets/../brand.png', 'assets/a.png; rm x']) await assert.rejects(run('build.js', { dir: '/tmp/app', plan: { ...plan, art: [{ file, shows: '' }] } }), /inside assets/)
  },
  async 'build: a picture Codex did not draw is named and never a success'() {
    const { result, calls } = await run('build.js', build, (l) => (l === 'art' ? { files: [], notes: ['usage limit'] } : undefined))
    assert.deepEqual([result.ok, result.missing], [false, ['assets/icon.png', 'assets/adaptive.png']])
    assert.ok(calls.at(-1).prompt.includes('never add a placeholder') && calls.at(-1).prompt.includes('["assets/icon.png","assets/adaptive.png"]'))
  },
  async 'build: a file outside a builder\'s list is reported'() {
    const { result } = await run('build.js', build, (l) => (l === 'main' ? { files: ['website.css'], notes: [] } : undefined))
    assert.equal(result.strays.length, 1)
  },
  async 'build: any dead agent is reported and never a success'() {
    for (const label of ['foundation', 'art', 'main', 'edges', 'website', 'feel', 'design review', 'risk review', 'fix']) {
      const { result, logs } = await run('build.js', build, (l) => (l === label ? null : undefined))
      assert.deepEqual([result.ok, result.failed], [false, [label]], label)
      assert.ok(logs.some((l) => l.includes(label)))
    }
  },
  async 'build: a failing verify is not a success'() {
    const { result } = await run('build.js', build, (l) => (l === 'fix' ? { verifyExitCode: 1, fixed: [], rejected: [], untested: [] } : undefined))
    assert.equal(result.ok, false)
  },
  async 'web and site: the same agents and tiers finish, with their own pictures and no phone-app text'() {
    const ios = [...(await run('brief.js', app)).calls, ...(await run('build.js', build)).calls]
    for (const [kind, name] of [['web', 'web app'], ['site', 'website']]) {
      const brief = await run('brief.js', { ...app, kind })
      const made = await run('build.js', { dir: '/tmp/app', plan: WEB[kind] })
      const calls = [...brief.calls, ...made.calls]
      const prompt = (label) => calls.find((c) => c.label === label).prompt
      assert.deepEqual([brief.result.plan.kind, brief.result.plan.features, made.result.ok, made.result.missing, made.result.strays], [kind, [], true, [], []])
      assert.deepEqual(calls.map((c) => [c.label, c.model]), ios.map((c) => [c.label, c.model]))
      for (const c of calls) {
        const leak = `${c.prompt}${JSON.stringify(c.schema)}`.match(/\bexpo\b|liquid ?glass|fastlane|testflight|app store|haptic|assets\/(icon|art|mascot)|undefined|\[object/i)
        assert.ok(!leak, `${kind} ${c.label}: ${leak?.[0]}`)
        assert.ok(/Keychain/.test(c.prompt) && /Never run the "vercel" command/.test(c.prompt) && /headless Chrome/.test(c.prompt), `${kind} ${c.label}: a safety rule is missing`)
      }
      // The live screen finds the idea and the folder with these words
      assert.ok(prompt('market').includes(`this ${name} idea: a tea timer\n`) && prompt('plan').includes('The app folder is /tmp/app, a fresh copy'))
      assert.ok(prompt('apps').includes('platform "web"') && !prompt('apps').includes('"ios"'))
      assert.ok(brief.calls.every((c) => c.prompt.endsWith('[app folder: /tmp/app]')))
      assert.ok(made.calls.every((c) => /Work only in \/tmp\/app\. Read AGENTS/.test(c.prompt) && /No git commit, push/.test(c.prompt)))
      assert.ok(prompt('main').includes('ready to use: ["app/icon.png","public/art/mascot/idle.png"]'))
      const undrawn = await run('build.js', { dir: '/tmp/app', plan: WEB[kind] }, (l) => (l === 'art' ? { files: [], notes: [] } : undefined))
      assert.deepEqual([undrawn.result.ok, undrawn.result.missing], [false, ['app/icon.png', 'public/art/mascot/idle.png']])
      for (const file of ['public/', 'public/art/x.png', 'app/icon.png', 'app/', 'app/privacy/', 'lib/rules.ts']) {
        const shared = { ...WEB[kind], owners: { ...WEB[kind].owners, main: [file] } }
        await assert.rejects(run('build.js', { dir: '/tmp/app', plan: shared }, () => assert.fail('started')), /belongs to both/, file)
      }
      await assert.rejects(run('build.js', { dir: '/tmp/app', plan: { ...WEB[kind], art: [{ file: 'assets/a.png', shows: '' }] } }), /inside public\/art/)
    }
  },
  async 'both: an unknown kind is refused before any agent starts'() {
    let started = 0
    const count = () => { started++ }
    await assert.rejects(run('brief.js', { ...app, kind: 'both' }, count), /kind must be/)
    await assert.rejects(run('build.js', { ...build, plan: { ...plan, kind: 'both' } }, count), /kind must be/)
    assert.equal(started, 0)
  },
  async 'both: args as text, or the template folder, are refused'() {
    await assert.rejects(run('brief.js', JSON.stringify(app)), /as an object/)
    await assert.rejects(run('build.js', JSON.stringify(build)), /as an object/)
    for (const name of ['starter', 'starter/']) await assert.rejects(run('build.js', { dir: `/x/${name}`, plan }), /template/)
  },
  async 'both: the skill folder is required, and reaches the prompts'() {
    for (const [script, args] of [['brief.js', app], ['build.js', build]]) await assert.rejects(run(script, { ...args, skill: undefined }), /Pass skill/)
    assert.ok((await run('build.js', build)).calls.find((c) => c.label === 'art').prompt.includes('bash "/x/idea-to-app/scripts/draw.sh" art/source'))
    assert.ok((await run('brief.js', app)).calls.find((c) => c.label === 'market').prompt.includes('read /x/idea-to-app/../app-idea-research/SKILL.md'))
  },
  async 'skills: the team requests each skill and bundled fallbacks exist'() {
    const full = { dir: '/tmp/app', plan: { ...plan, server: true, imageGeneration: true, features: ['purchases'], widgets: [{ name: 'TodayWidget', kind: 'widget', sizes: ['systemSmall'], shows: '', tap: '' }] } }
    const calls = [...(await run('brief.js', app)).calls, ...(await run('build.js', full)).calls]
    const loaded = used(calls)
    for (const [label, name] of Object.entries({ market: 'app-first-users', plan: 'theming', foundation: 'cwb-local-first', art: 'app-icon', main: 'cwb-mobile-ui', edges: 'cwb-onboarding', website: 'baseline-ui', 'design review': 'fixing-accessibility', 'risk review': 'cwb-app-launch' })) {
      assert.ok(calls.find(c => c.label === label).prompt.includes(`/x/idea-to-app/../${name}/SKILL.md`), label)
    }
    for (const call of calls) {
      for (const [, name] of call.prompt.matchAll(/read \/x\/idea-to-app\/\.\.\/([\w-]+)\/SKILL.md/g)) {
        assert.ok(readFileSync(new URL(`../../${name}/SKILL.md`, import.meta.url), 'utf8').includes(`name: ${name}\n`), name)
      }
    }
    for (const kind of ['web', 'site']) loaded.push(...used([...(await run('brief.js', { ...app, kind })).calls, ...(await run('build.js', { dir: '/tmp/app', plan: WEB[kind] })).calls]))
    assert.deepEqual([...new Set(loaded)].sort(), [...INSTALLED].sort())
    const basic = used((await run('build.js', build)).calls)
    for (const optional of ['expo:expo-data-fetching', 'cwb-ai-image-flow', 'cwb-monetization', 'swiftui-specialist']) assert.ok(!basic.includes(optional), optional)
  },
}

let failures = 0
for (const [name, check] of Object.entries(checks)) {
  try { await check(); console.log(`PASS ${name}`) } catch (error) { failures++; console.log(`FAIL ${name}: ${error.message.split('\n')[0]}`) }
}
process.exit(failures ? 1 : 0)
