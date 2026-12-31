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
2. At **Build it?**, compare five palettes made for your idea in light and dark. Pick a palette and a look independently. The workflow checks contrast and shares your colours across the app, widgets, website and art.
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
- **Idea to app** follows the Claude Code workflow. **Swarm** shows local Claude Code, Codex and Devin CLI sessions across repos. Open it even without a build by running `python3 plugin/skills/idea-to-app/scripts/live.py` and choosing Swarm at the printed address.
- Swarm reads the last 24 hours of transcripts and, when available, Devin CLI's local session database in read-only mode. Choose **Bubbles** to see simultaneous exchanges. Green outlines mark **Live** traffic. Quiet connections cycle through older exchanges labeled **Replay**. Click a bubble to inspect it. Unrecorded activity won't appear.
- Select a violet MCP node to highlight callers. Matching server names share a node regardless of case. Use **Same server as…** to link aliases in this browser and **Separate names** to undo. Bubbles show methods, argument counts, errors and available timing. **Batch** measures the wait for a group of results. Raw MCP inputs and outputs stay off the map.
- Press **F** for fullscreen and **Esc** to exit. If the browser blocks fullscreen, the map fills the tab.
- The plugin includes four guides adapted from Buildercult, nine product and design skills from [Code with Beto](https://github.com/Code-with-Beto/skills) and four [UI Skills](https://github.com/ibelick/skills) for web design, accessibility, motion and metadata. Apple's SwiftUI Specialist and App Resizability are optional.

### Follow another machine

Run this from the local scripts directory, replacing `buildbox` with an existing SSH host and adjusting the remote path to the same version of `swarm.py`. Both ends need Python 3.10 or later.

```sh
ssh buildbox 'python3 ~/idea-to-app/plugin/skills/idea-to-app/scripts/swarm.py --stream' | python3 swarm.py --receive buildbox
```

The machine filter appears while the feed is connected. Use a distinct receiver name per machine. The stream includes session and repository identifiers and activity metadata. Add `--messages` after `--stream` only to include recorded agent text. The receiver replaces a private snapshot under `$XDG_DATA_HOME/idea-to-app/swarm` (default `~/.local/share/idea-to-app/swarm`) and removes it on normal exit. Swarm ignores feeds silent for 20 seconds.

## Change it

The landing page is in `site`: plain files, no build step. It isn't installed with the plugin.

The workflow is in `plugin/skills/idea-to-app`. After an edit, run its tests. They use stand-ins and start no agents:

```sh
node plugin/skills/idea-to-app/scripts/test.mjs
python3 plugin/skills/idea-to-app/scripts/live.py test
```

MIT licence. An independent project, not made or endorsed by Anthropic, Apple, Expo, Mobbin or OpenAI.
