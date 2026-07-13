/**
 * ─────────────────────────────────────────────────────────────────────────────
 * Chronicle plugin template — "Word Count Goals"
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * A complete, working plugin you can fork. Installed as-is, it adds:
 *
 *   • a "Goal" tab in the manuscript sidebar showing words written today
 *     against a daily target, with a progress bar
 *   • a `#!/goal` slash command that reports the same numbers
 *   • a section in Global Settings to change the target
 *
 * Along the way it demonstrates the parts almost every plugin needs: typed
 * persisted state (global AND per-manuscript), reacting to the live editor,
 * the activate/deactivate lifecycle, and three contribution slots.
 *
 * The authoritative reference is PLUGINS.md in the Chronicle repo. Where this
 * file says "see PLUGINS.md", that's the document it means.
 *
 * ── Imports ──────────────────────────────────────────────────────────────────
 * You may import, with nothing to declare:
 *   • Host singletons (you get the SAME instance the app uses — never bundle
 *     your own copy or React hooks will crash): `react`, `react/jsx-runtime`,
 *     `react-dom`, `@tiptap/core`, `@tiptap/react`, `@tiptap/react/menus`,
 *     `@tiptap/pm/{state,view,model}`, `motion/react`, `lucide-react`,
 *     `@chronicle/plugin-api`.
 *   • Anything else Chronicle already ships (`clsx`, `compromise`, `jszip`,
 *     `zod`, …) — bundled into your plugin automatically.
 *   • Anything else at all: declare it in the manifest's `"dependencies"` and
 *     the server npm-installs it at build time (needs network on the server).
 */
import React, { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { Target } from 'lucide-react';
import { definePlugin, PLUGIN_API_VERSION, type PluginContext } from '@chronicle/plugin-api';

// ─── State ───────────────────────────────────────────────────────────────────
// Two persistence scopes, both plain JSON and both survive updates:
//   ctx.state.get()/set()                        — one blob for the plugin
//   ctx.state.getForManuscript()/setForManuscript() — one blob per open book
// `set` REPLACES the blob (no merge) — spread the old value if you keep
// several keys. `defaultState` below seeds the global blob on first enable.

/** Global state: the writer's daily target. */
type GoalState = {
  dailyTarget: number;
};

/** Per-manuscript state: where today's session started counting from. */
type GoalManuscriptState = {
  /** ISO day (YYYY-MM-DD) the baseline belongs to. */
  day?: string;
  /** Total words in the book when that day started. */
  startCount?: number;
};

const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length;
const todayKey = () => new Date().toISOString().slice(0, 10);

// ─── Reacting to the editor ──────────────────────────────────────────────────
// `ctx.editor` is the live TipTap instance (null outside the manuscript view —
// always guard). Subscribe to its events for live updates; unsubscribe in the
// effect cleanup or you'll leak listeners across chapter switches.
function useWordCount(editor: Editor | null): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!editor) return;
    const update = () => setCount(countWords(editor.getText()));
    update();
    editor.on('update', update);
    return () => { editor.off('update', update); };
  }, [editor]);
  return count;
}

// ─── The sidebar tab ─────────────────────────────────────────────────────────
// Rendered inside the manuscript sidebar whenever the user opens our tab. It's
// an ordinary React component; Tailwind utility classes work because the app's
// stylesheet is already loaded (use `dark:` variants — the app has both themes).
// A plugin that throws while rendering is contained by an error boundary and
// shown as failed in Settings; it cannot take the app down.
function GoalTab({ ctx }: { ctx: PluginContext }) {
  const total = useWordCount(ctx.editor);
  const { dailyTarget } = ctx.state.get() as GoalState;

  // Roll the daily baseline: first render of a new day snapshots the current
  // total, and "written today" is measured against that snapshot.
  const [baseline, setBaseline] = useState<number | null>(null);
  useEffect(() => {
    if (ctx.editor === null) return;
    const ms = ctx.state.getForManuscript() as GoalManuscriptState;
    if (ms.day === todayKey() && typeof ms.startCount === 'number') {
      setBaseline(ms.startCount);
      return;
    }
    const start = countWords(ctx.editor.getText());
    // Spread the old blob: setForManuscript replaces, never merges.
    ctx.state.setForManuscript({ ...ms, day: todayKey(), startCount: start });
    setBaseline(start);
    // ctx itself is rebuilt across renders; key the effect on what we read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.manuscriptId, ctx.editor]);

  const written = baseline === null ? 0 : Math.max(0, total - baseline);
  const pct = dailyTarget > 0 ? Math.min(100, Math.round((written / dailyTarget) * 100)) : 0;

  return (
    <div className="p-4 space-y-3">
      <p className="text-[10px] uppercase tracking-widest font-bold opacity-40">Today's goal</p>
      <p className="text-2xl font-semibold tabular-nums">
        {written}
        <span className="text-sm opacity-40"> / {dailyTarget} words</span>
      </p>
      <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
        <div
          className="h-full rounded-full bg-blue-500/70 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-[11px] opacity-50">
        {total} words in this chapter. Change the target in Settings → Plugins.
      </p>
    </div>
  );
}

// ─── The settings panel ──────────────────────────────────────────────────────
// Rendered as this plugin's own section inside Global Settings. It receives
// the full PluginContext as props.
function GoalSettings(ctx: PluginContext) {
  const [target, setTarget] = useState(() => (ctx.state.get() as GoalState).dailyTarget);

  return (
    <div className="space-y-2">
      <label className="text-[11px] font-bold opacity-60" htmlFor="wordcount-target">
        Daily word target
      </label>
      <input
        id="wordcount-target"
        type="number"
        min={0}
        value={target}
        onChange={(e) => {
          const next = Math.max(0, Number(e.target.value) || 0);
          setTarget(next);
          ctx.state.set({ dailyTarget: next } satisfies GoalState);
        }}
        className="w-32 px-3 py-2 rounded-xl border border-black/10 dark:border-white/10 bg-transparent text-sm tabular-nums"
      />
    </div>
  );
}

// ─── The plugin definition ───────────────────────────────────────────────────
// The default export. `definePlugin` is an identity function that exists for
// type inference — the shape is what matters.
export default definePlugin({
  // Must equal the host's PLUGIN_API_VERSION or the plugin is refused at load.
  apiVersion: PLUGIN_API_VERSION,

  // Must match `id` in chronicle-plugin.json. RENAME BOTH when you fork this:
  // the id is the on-disk folder and how other plugins depend on you.
  id: 'example.wordcount',
  name: 'Word Count Goals',
  description: 'Tracks progress toward a daily word target.',

  // Seeds ctx.state.get() the first time the plugin is enabled.
  defaultState: { dailyTarget: 1000 },

  // Optional lifecycle. Throwing inside `activate` disables the plugin cleanly
  // and surfaces the error in Settings — do your sanity checks here. Detach
  // anything global (window listeners, timers) in `deactivate`.
  activate: (ctx) => {
    // Example of a soft dependency check at runtime: this plugin works fully
    // offline, but a plugin needing AI would check `ctx.services.ai.available`
    // (and declare `"wants": ["host:ai"]` in its manifest so Settings shows
    // "Limited" when AI is off).
    void ctx;
  },
  deactivate: () => {
    // Nothing to detach: our editor listeners live in React effects, which
    // unmount with the UI.
  },

  // ── Contribution slots ─────────────────────────────────────────────────────
  // Declare only what you use. The full menu (see PLUGINS.md for each):
  //   editorExtensions(ctx) — TipTap extensions merged into every editor
  //                           (checkers, input rules, marks)
  //   sidebarTabs[]         — tabs in the manuscript sidebar        (below)
  //   views[]               — full-page takeovers (render gets close())
  //   libraryActions[]      — icon buttons on Library book cards
  //   selectionActions[]    — actions on the text-selection bubble menu
  //   slashCommands[]       — `#!/name` editor commands              (below)
  //   companion             — a free-floating overlay component
  //   settingsPanel         — your section in Global Settings        (below)
  //
  // Checkers: publish findings to `ctx.services.findings` (the shared bus) so
  // panels like the Issues Panel can list them without importing you:
  //   ctx.services.findings.publish('mychecker', [{ start, end, kind, message }])
  //
  // ⚠️ If you ever build your OWN TipTap editor (a full-page view, say), you
  // MUST create it via ctx.services.editor.createEditorOptions(...). An editor
  // built from bare StarterKit parses chapters against an incomplete schema
  // and SILENTLY DELETES the app's custom marks (comments, audio tokens) on
  // the first save. PLUGINS.md § "Building your own editor" has the details.
  contributes: {
    sidebarTabs: [
      {
        id: 'wordcount-goal',
        label: 'Goal',
        icon: Target, // any component taking className; lucide-react qualifies
        render: (ctx) => <GoalTab ctx={ctx} />,
      },
    ],

    slashCommands: [
      {
        name: 'goal', // typed as #!/goal in the editor
        description: 'Show progress toward today’s word target',
        run: (ctx) => {
          const words = ctx.editor ? countWords(ctx.editor.getText()) : 0;
          const { dailyTarget } = ctx.state.get() as GoalState;
          // Toasts are routed to the host. `#!/goal 1500` would arrive as
          // args=['1500'] in run(ctx, args) if you want parameters.
          ctx.services.toast(`${words} words in this chapter — target ${dailyTarget}.`);
        },
      },
    ],

    settingsPanel: GoalSettings,
  },
});
