# Chronicle plugin template — Word Count Goals

A complete, working Chronicle plugin meant to be **forked**. Installed as-is it
tracks progress toward a daily word target: a **Goal** tab in the manuscript
sidebar, a `#!/goal` slash command, and its own section in Global Settings.

Every non-obvious line in [`src/index.tsx`](src/index.tsx) is commented — read
it top to bottom and you have seen typed persisted state (global and
per-manuscript), live editor subscriptions, the plugin lifecycle, and three
contribution slots. The full plugin-author reference is **PLUGINS.md in the
Chronicle repo**; this README covers what you need to get moving.

## Quick start

1. **Fork / copy this repo.**
2. **Rename the plugin** — change `id` in *both* `chronicle-plugin.json` and
   `src/index.tsx` (they must match). The id is the on-disk folder name and how
   other plugins depend on yours: `[a-z0-9._-]`, e.g. `yourname.myplugin`.
3. **Install it**: Settings → Plugins → Install from git, paste your repo URL —
   or paste a **filesystem path** on the server while developing. Chronicle
   clones/copies, validates the manifest, compiles server-side, and lists it.
4. **Enable it.** Open a manuscript and look for the Goal tab.

There is no build step on your side: plain TypeScript/TSX, no `package.json`,
no bundler, no `npm install`. The server compiles with esbuild at install time;
compile errors appear against the plugin in Settings.

### Development loop

Install from a local path, edit, then **re-install** (uninstall + install, or
Update) to pick up changes. Type-check locally by symlinking Chronicle's
`node_modules` next to this repo if you want IDE support — the included
`tsconfig.json` is for IDEs only.

## Repo anatomy

```
chronicle-plugin-template/
  chronicle-plugin.json   ← the manifest (below)
  tsconfig.json           ← IDE support only; the server never reads it
  src/index.tsx           ← entry file; default-exports definePlugin({...})
```

## The manifest

`chronicle-plugin.json` must sit at the repo root. This template uses only the
required fields; the optional capability fields are how you declare
dependencies and take over built-ins:

| Field | Meaning |
|---|---|
| `id` | Unique, `[a-z0-9._-]`, must match the id in `src/index.tsx` |
| `name`, `description`, `version` | Shown in Settings → Plugins |
| `entry` | Path to your entry file, relative to the repo root |
| `minAppVersion` | Chronicle refuses to load the plugin below this version |
| `provides` | Capability strings you offer (you always implicitly provide your own `id`) |
| `requires` | Hard deps — the plugin **refuses to enable** until every one is present |
| `wants` | Soft deps — enables anyway, Settings marks it *Limited* and says what's absent |
| `conflicts` | Can't enable alongside a provider of this capability (list your own tag to mean "only one of me") |
| `replaces` | Shadow a built-in while enabled (`core:grammar`, `core:tense`, `core:autocorrect`, `core:outliner`, `core:proofreader`, `core:thesaurus`, `core:issues` — anything else is a manifest error) |
| `dependencies` | npm packages the server installs at build time (`--ignore-scripts`); needs network on the server |

Reserved capability prefixes: `host:*` is provided by the server
(`host:languagetool`, `host:ai`, `host:gemini`), `core:*` names the built-ins.
Everything else is yours to define — depend on another plugin by its id.

## The context (`ctx`) in one screen

```ts
ctx.manuscriptId          // string | null (null outside a manuscript)
ctx.editor                // live TipTap Editor | null — always guard
ctx.state.get() / .set()  // persisted JSON, global to the plugin
ctx.state.getForManuscript() / .setForManuscript()   // scoped to the open book
                          // NOTE: set() REPLACES the blob — spread the old one

ctx.services.toast(message)          // user-visible notice, routed to the host
ctx.services.grammar.lint(text)      // LanguageTool → findings with offsets
ctx.services.ai.available            // check BEFORE calling respond
ctx.services.ai.respond(prompt, sys) // server-mediated; keys never reach you
ctx.services.settings.get/set(key)   // small key/value settings store

ctx.services.findings.publish(source, findings)  // checker → panel bus
ctx.services.findings.subscribe(cb)              // → unsubscribe fn
ctx.services.findings.snapshot()

ctx.services.editor.createEditorOptions({...})   // see the warning below
```

## Contribution slots

Declare any of these under `contributes` (this template uses the ⭐ ones):

| Slot | What it does |
|---|---|
| `editorExtensions(ctx)` | TipTap extensions merged into every editor — checkers, input rules, marks |
| ⭐ `sidebarTabs[]` | A tab in the manuscript sidebar (`{ id, label, icon, render }`) |
| `views[]` | A full-page view; `render` receives `close()` |
| `libraryActions[]` | An icon button on each Library book card |
| `selectionActions[]` | An action on the text-selection bubble menu |
| ⭐ `slashCommands[]` | An editor command typed as `#!/name`; `run(ctx, args)` |
| `companion` | A free-floating overlay component |
| ⭐ `settingsPanel` | Your own section inside Global Settings |

Plus lifecycle: `activate(ctx)` / `deactivate()`. Throwing in `activate`
disables your plugin cleanly and shows the error in Settings.

## ⚠️ Building your own editor

If your plugin creates its **own** TipTap editor, build it from
`ctx.services.editor.createEditorOptions(...)` — never from bare StarterKit.
Chapter content is HTML parsed against the schema your extensions define; a
bare-StarterKit editor **silently deletes** Chronicle's custom marks (inline
comments, audio tokens, epigraphs) the moment you save. PLUGINS.md § *Building
your own editor* explains, and a core test enforces the safe path round-trips.

## Trust model

Plugins run inside the app with full privileges — same model as Obsidian and
VS Code: trust on install, not a sandbox. Say what your plugin talks to in
your README; prefer `ctx.services.*` over raw `fetch` so users can audit at a
glance.

## Publishing

Push the repo (manifest at the root), and it's installable by URL. No
registry, no packaging. Cut a tag if you want users to pin to it.
