#!/usr/bin/env node
/**
 * package-for-hub.mjs — Codex variant (wizard-castle)
 *
 * Packages a Codex-built IWSDK app plus its `.codex/` journal into a self-
 * contained hub artifact under `dist/`, ready to drop into the Immersive Web
 * Adventures hub at `public/apps/<slug>/`. The hub only consumes this output;
 * it never runs the build.
 *
 * Produces:
 *   dist/                          (vite build — relative base, embeds in the hub iframe)
 *   dist/thumbnail.png             (strongest app-view screenshot)
 *   dist/journal/session.jsonl     (cleaned transcript, checkpoint_path injected)
 *   dist/journal/stats.json        (field set mirrors public/apps/rocket/journal/stats.json)
 *   dist/journal/checkpoints/<flat>.png|webp
 *
 * Wizard-castle specifics (vs the city-builder Codex variant):
 *   - The live hook populated `journal/checkpoints/<id>/` directly — there is
 *     no recovered-image manifest. Checkpoint call_ids are parsed from the
 *     `<iso-ts>_<call_id>.<ext>` filenames.
 *   - The session was a multi-agent build: every screenshot was taken by a
 *     sub-agent, so no checkpoint call_id matches a top-level tool row. Each
 *     unmatched screenshot is reconstructed as a `browser_screenshot`
 *     tool_call row (true call_id + true capture timestamp from the filename)
 *     spliced into the transcript chronologically, matching the published
 *     row shape of rocket/city-builder.
 *   - Drops `<recommended_plugins>` user_message wrappers (Codex Desktop
 *     injects them; they are not human prompts) on top of the usual noise set.
 *   - Drops `capture` bookkeeping rows — a re-capture run stamps one with the
 *     capture date, which would corrupt updated_at and the active-time spans.
 *   - model / codex_cli_version / originator come from the journal's own
 *     session_meta row instead of being hardcoded.
 *
 * Usage: node scripts/package-for-hub.mjs [--slug wizard-castle] [--session-id <id>]
 *        [--skip-build] [--active-ms <ms>]
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();

// ---------- args ----------

function parseArgs(argv) {
  const args = { slug: "wizard-castle", sessionId: "", skipBuild: false, activeMs: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--slug") args.slug = argv[++i];
    else if (a === "--session-id") args.sessionId = argv[++i];
    else if (a === "--skip-build") args.skipBuild = true;
    else if (a === "--active-ms") args.activeMs = Number(argv[++i]);
  }
  return args;
}

// ---------- journal helpers ----------

const JOURNAL_DIR = path.join(ROOT, ".codex", "journal");

/** Newest `session-*.jsonl` in .codex/journal by mtime. */
function latestSessionId() {
  const files = fs
    .readdirSync(JOURNAL_DIR)
    .filter((f) => f.startsWith("session-") && f.endsWith(".jsonl"))
    .map((f) => ({ f, m: fs.statSync(path.join(JOURNAL_DIR, f)).mtimeMs }))
    .sort((a, b) => b.m - a.m);
  if (!files.length) throw new Error("no session-*.jsonl under .codex/journal");
  return files[0].f.replace(/^session-/, "").replace(/\.jsonl$/, "");
}

function readJsonl(file) {
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));
}

/** A user_message that is framework-injected context/plumbing, not a human turn. */
const NOISE_USER_RE =
  /^\s*<(subagent_notification|hook_prompt|codex_internal_context|turn_aborted|skill|environment_context|recommended_plugins)\b/i;
/** The AGENTS.md / environment opener — kept (like rocket) but excluded from the prompt count. */
function isContextUser(content) {
  return /^\s*#\s*AGENTS\.md\b/i.test(content || "");
}
function isNoiseUser(content) {
  return NOISE_USER_RE.test(content || "");
}

/**
 * Codex Desktop prefixes every prompt with an IDE-context block:
 *
 *   # Context from my IDE setup:
 *   ## Open tabs: …
 *   ## My request for Codex:
 *   <what the human actually typed>
 *
 * Published transcripts (rocket, city-builder) show the bare prompt, so keep
 * only the request body. Left untouched if the marker isn't present.
 */
function stripIdeContext(content) {
  const text = content || "";
  if (!/^\s*#\s*Context from my IDE setup:/i.test(text)) return text;
  const m = text.match(/^##\s*My request for Codex:\s*$/im);
  if (!m) return text;
  return text.slice(m.index + m[0].length).replace(/^\n+/, "").trimEnd();
}

function tsMs(s) {
  return Date.parse(s);
}

// ---------- checkpoint sourcing ----------

/** "2026-07-11T14-41-12.185Z" -> "2026-07-11T14:41:12.185Z" */
function hyphenTsToIso(stamp) {
  const [date, rest] = stamp.split("T");
  return `${date}T${rest.replace(/-/g, ":")}`;
}

/**
 * Collect screenshot checkpoints the live hook saved under
 * journal/checkpoints/<id>/ as `<iso-ts-hyphenated>_<call_id>.<ext>`.
 * Returns [{ callId, ts, srcAbs, outName }] in capture order.
 */
function collectCheckpoints(sessionId) {
  const dir = path.join(JOURNAL_DIR, "checkpoints", sessionId);
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const f of fs.readdirSync(dir).sort()) {
    const m = f.match(/^(.+Z)_((?:call|toolu)_[A-Za-z0-9_-]+)\.(png|jpe?g|webp)$/i);
    if (!m) continue;
    out.push({
      callId: m[2],
      ts: hyphenTsToIso(m[1]),
      srcAbs: path.join(dir, f),
      outName: f,
    });
  }
  return out;
}

// ---------- main ----------

function main() {
  const args = parseArgs(process.argv.slice(2));
  const slug = args.slug;
  const sessionId = args.sessionId || latestSessionId();
  if (!slug) throw new Error("could not determine slug (pass --slug)");

  const sessionFile = path.join(JOURNAL_DIR, `session-${sessionId}.jsonl`);
  if (!fs.existsSync(sessionFile)) throw new Error(`missing ${sessionFile}`);

  // 1. Build (relative base — the dist embeds in the hub iframe at /apps/<slug>/).
  if (!args.skipBuild) {
    console.log("• building app (npm run build)…");
    execSync("npm run build", { stdio: "inherit", cwd: ROOT });
  }
  const dist = path.join(ROOT, "dist");
  if (!fs.existsSync(dist)) throw new Error("dist/ not found (build failed or --skip-build with no dist)");

  const outJournal = path.join(dist, "journal");
  const outCheckpoints = path.join(outJournal, "checkpoints");
  fs.rmSync(outJournal, { recursive: true, force: true });
  fs.mkdirSync(outCheckpoints, { recursive: true });

  // 2. Load + clean the transcript.
  const raw = readJsonl(sessionFile);
  const rawMeta = raw.find((e) => e.type === "session_meta") || {};
  const cwd = rawMeta.cwd || ROOT;
  const stateModel = rawMeta.model || "gpt-5.6-sol";
  const codexCliVersion = rawMeta.codex_cli_version || "0.144.0-alpha.4";
  const originator = rawMeta.originator || "codex_vscode";

  const kept = raw
    .filter((e) => {
      if (e.type === "session_meta" || e.type === "hook_decision" || e.type === "capture") return false;
      if (e.type === "user_message" && isNoiseUser(e.content)) return false;
      return true;
    })
    .map((e) =>
      e.type === "user_message" ? { ...e, content: stripIdeContext(e.content) } : e,
    );

  const journalToolIds = new Set(
    kept.filter((e) => e.type === "tool_call" && e.tool_use_id).map((e) => e.tool_use_id),
  );

  // 3. Checkpoints: copy images, inject checkpoint_path on matching tool rows,
  //    and reconstruct sub-agent browser_screenshot calls for the rest.
  const checkpoints = collectCheckpoints(sessionId);
  for (const { srcAbs, outName } of checkpoints) {
    fs.copyFileSync(srcAbs, path.join(outCheckpoints, outName));
  }

  const byId = new Map(checkpoints.map((c) => [c.callId, c]));
  for (const e of kept) {
    if (e.type === "tool_call" && byId.has(e.tool_use_id)) {
      e.has_image = true;
      e.checkpoint_path = byId.get(e.tool_use_id).outName;
    }
  }

  let reconstructed = 0;
  for (const c of checkpoints) {
    if (journalToolIds.has(c.callId)) continue;
    // Turn of the last event at or before the capture time (fallback 1).
    let turn = 1;
    let at = kept.length;
    for (let i = 0; i < kept.length; i++) {
      if (kept[i].ts && tsMs(kept[i].ts) > tsMs(c.ts)) {
        at = i;
        break;
      }
      if (kept[i].turn != null) turn = kept[i].turn;
    }
    kept.splice(at, 0, {
      ts: c.ts,
      turn,
      type: "tool_call",
      tool: "browser_screenshot",
      tool_use_id: c.callId,
      input: {},
      has_image: true,
      checkpoint_path: c.outName,
    });
    reconstructed++;
  }

  // 4. Stats from the cleaned transcript.
  const userMsgs = kept.filter((e) => e.type === "user_message");
  const realPrompts = userMsgs.filter((e) => !isContextUser(e.content));
  const assistantMsgs = kept.filter((e) => e.type === "assistant_text");
  const toolCalls = kept.filter((e) => e.type === "tool_call");

  const allTs = kept.map((e) => e.ts).filter(Boolean).sort();
  const startedAt = allTs[0];
  const updatedAt = allTs[allTs.length - 1];

  // Per-turn active spans (Codex journals lack turn_duration rows).
  const turnIds = [...new Set(kept.map((e) => e.turn).filter((t) => t != null))].sort(
    (a, b) => a - b,
  );
  const turnDurations = turnIds.map((t) => {
    const ts = kept.filter((e) => e.turn === t && e.ts).map((e) => tsMs(e.ts));
    return ts.length ? Math.max(...ts) - Math.min(...ts) : 0;
  });
  const activeMs = args.activeMs ?? turnDurations.reduce((a, b) => a + b, 0);

  const sessionMeta = {
    ts: startedAt,
    type: "session_meta",
    session_id: sessionId,
    cwd,
    model: stateModel,
    codex_cli_version: codexCliVersion,
    originator,
    started_at: startedAt,
    updated_at: updatedAt,
    user_messages: realPrompts.length,
    assistant_messages: assistantMsgs.length,
    tool_uses: toolCalls.length,
  };

  const sessionOut = [sessionMeta, ...kept]
    .map((e) => JSON.stringify(e))
    .join("\n");
  fs.writeFileSync(path.join(outJournal, "session.jsonl"), sessionOut + "\n");

  const stats = {
    slug,
    session_id: sessionId,
    user_messages: realPrompts.length,
    user_messages_source:
      "codex-journal user_message rows excluding framework wrappers (recommended_plugins etc.)",
    assistant_messages: assistantMsgs.length,
    assistant_messages_source: "codex-journal assistant_text rows",
    tool_calls: toolCalls.length,
    tool_calls_source:
      "codex-journal tool_call rows plus sub-agent browser_screenshot calls reconstructed from live-hook checkpoint captures",
    checkpoints: checkpoints.length,
    turns: turnIds.length,
    active_ms: activeMs,
    active_ms_source:
      args.activeMs != null
        ? "manual override (--active-ms)"
        : "sum of per-turn Codex journal time spans (hook lacks turn_duration rows)",
    turn_durations_ms: turnDurations,
    model: stateModel,
    built_with: "Codex",
    codex_cli_version: codexCliVersion,
    started_at: startedAt,
    updated_at: updatedAt,
  };
  fs.writeFileSync(path.join(outJournal, "stats.json"), JSON.stringify(stats, null, 2) + "\n");

  // 5. Thumbnail: the last screenshot checkpoint (most-built app view).
  const lastShot = checkpoints[checkpoints.length - 1];
  if (lastShot) {
    fs.copyFileSync(lastShot.srcAbs, path.join(dist, "thumbnail.png"));
  }

  console.log(
    `✓ packaged ${slug}: ${realPrompts.length} prompts, ${toolCalls.length} tool calls ` +
      `(${reconstructed} reconstructed screenshots), ${checkpoints.length} checkpoints, ` +
      `active ${(activeMs / 60000).toFixed(1)}m`,
  );
}

main();
