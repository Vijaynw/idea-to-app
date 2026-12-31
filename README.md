# Idea to app

One sentence in, a working iPhone app and its website out. A workflow for [Claude Code](https://claude.com/claude-code).

It researches your idea, asks you once whether to build it, then a team of agents draws, builds and reviews the app on your Mac. [See how it works](https://idea-to-app-tau.vercel.app).

## Install

In Claude Code, type these one at a time:

```
/plugin marketplace add Vijaynw/idea-to-app
```

```
/plugin install idea-to-app@idea-to-app
```

Start a new session, then describe your app:

```
/idea-to-app a tea timer that knows how I like each tea
```

If another command already uses that name, type `/idea-to-app:idea-to-app` instead.

## What you need

| | For |
|---|---|
| A Mac with Claude Code, Node 24 and Python 3 | Everything. Runs use your own Claude plan, and the build uses the most |
| [Codex](https://www.npmjs.com/package/@openai/codex), signed in with ChatGPT | Drawing the icon and pictures: `npm install -g @openai/codex`, then `codex login` |
| Mobbin, connected to Claude | Studying real app screens. Without it, you're asked whether to go on |
| An iPhone with Expo Go | Trying the app |
| Expo and Apple developer accounts, and fastlane | Only for TestFlight and the App Store |

Each run checks the first two rows before any agent starts, and tells you what to fix.

## What happens in a run

1. Three agents research the market, similar apps and websites. A planner writes `docs/brief.md`.
2. It stops and asks: **Build it?** You also pick one of five looks.
3. Seven agents build the app, its art, its website and its widgets. Two review it and one fixes what they found.
4. You try it on your own phone in Expo Go and ask for changes.
5. When you ask, Claude helps with TestFlight, store text and screenshots. The App Store readiness check flags blockers before upload.

The app is made in a new folder on your Desktop. A live screen in your browser shows every agent at work.

## What it won't do

- Build before you say yes.
- Commit, deploy or send anything to Apple or Expo unless you ask.
- Sign on your Mac. Expo builds and signs in the cloud, so your Keychain isn't used.

## Better with these plugins

They're made by other people and aren't included. Agents use the ones you have and work without the rest. Look for them by name in Claude's plugin directory:

`expo`, `react-native-app-design`, `react-native-best-practices`, `skills-for-real-react-react-native-engineers`, `galascribe-apple-system-features`, `ui-haptics`, `apple-design`, `shipcheck`, `aso-specialist`, `frontend-design`

## Good to know

- Made for iPhone apps. Web apps aren't supported yet.
- The live screen reads the records Claude Code keeps of each run in `~/.claude/projects`. If a Claude Code update changes them, the screen may stay empty, but the agents still work.
- The research, design and habit guides adapt methods from the Buildercult YouTube channel.

## Change it

The landing page is in `site`: plain files, no build step. It isn't installed with the plugin.

The workflow is in `plugin/skills/idea-to-app`. After an edit, run its tests. They use stand-ins and start no agents:

```sh
node plugin/skills/idea-to-app/scripts/test.mjs
python3 plugin/skills/idea-to-app/scripts/live.py test
```

MIT licence. An independent project, not made or endorsed by Anthropic, Apple, Expo, Mobbin or OpenAI.
