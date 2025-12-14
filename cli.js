#!/usr/bin/env node
"use strict";

const path = require("path");
const { LineIO } = require("./io.js");
const { ensureDir, pretty } = require("./util.js");
const { buildNextModelInput } = require("./promptFormat.js");
const { generateOneOffScript } = require("./generator.js");
const { writeScriptFile, runGeneratedScript } = require("./runner.js");

const RUN_DIR = path.resolve(process.cwd(), ".oneoff-runs");

function menuText() {
  return [
    "",
    "Choose an action:",
    "  [Enter] run next step",
    "  a       append notes to the next input",
    "  e       edit the main request",
    "  r       reset (clear past runs + notes)",
    "  q       quit",
    "",
  ].join("\n");
}

async function requireRequest(io) {
  const req = await io.promptMultiline(
    "Enter your request (human-friendly). Example: “Find all TODOs in this project and show me where they are.”",
    "."
  );
  return req.trim();
}

function renderHeader(step) {
  process.stdout.write("\n============================================================\n");
  process.stdout.write(`Loop step ${step}\n`);
  process.stdout.write("============================================================\n");
}

function renderLastRun(lastRun) {
  process.stdout.write("\nLast run output (what will be fed into the next loop):\n");
  if (!lastRun) {
    process.stdout.write("(none yet)\n");
    return;
  }
  process.stdout.write(pretty(lastRun) + "\n");
}

function renderNextInput(nextInput, history) {
  process.stdout.write("\nNext input to the intelligent function:\n");
  process.stdout.write("------------------------------------------------------------\n");
  process.stdout.write(nextInput + "\n");
  process.stdout.write("------------------------------------------------------------\n");

  if (history.length) {
    const last = history[history.length - 1];
    process.stdout.write(
      `\nHistory summary: last run was success=${!!last.success}, done=${!!last.done} | attempt="${String(last.attemptDescription || "").slice(0, 80)}"\n`
    );
  }
}

/**
 * Interleave anchored user notes into the pastRuns stream.
 * - history items are runs 1..N
 * - notesByAfterRun[k] are notes to appear after Past run k
 *   (k=0 means before Past run 1 — useful if user adds notes before any runs exist)
 */
function interleaveNotesIntoRuns(history, notesByAfterRun) {
  const out = [];

  const preNotes = notesByAfterRun?.[0];
  if (Array.isArray(preNotes) && preNotes.length) {
    for (const note of preNotes) out.push({ __kind: "user_note", afterRun: 0, note });
  }

  for (let i = 0; i < history.length; i++) {
    const runNumber = i + 1;
    out.push(history[i]);

    const notes = notesByAfterRun?.[runNumber];
    if (Array.isArray(notes) && notes.length) {
      for (const note of notes) out.push({ __kind: "user_note", afterRun: runNumber, note });
    }
  }

  return out;
}

async function main() {
  await ensureDir(RUN_DIR);

  const io = new LineIO(process.stdin, process.stdout);

  let state = {
    request: "",
    notesByAfterRun: {}, // { [afterRun:number]: string[] } ; afterRun is 1-based (0 allowed)
    history: [],
    lastRun: null,
    step: 1,
  };

  const argRequest = process.argv
    .slice(2)
    .filter((a) => !a.startsWith("--"))
    .join(" ")
    .trim();
  state.request = argRequest;

  while (true) {
    renderHeader(state.step);
    renderLastRun(state.lastRun);

    if (!state.request) {
      state.request = await requireRequest(io);
      if (!state.request) {
        process.stdout.write("No request provided. Exiting.\n");
        break;
      }
    }

    const pastRunsWithNotes = interleaveNotesIntoRuns(state.history, state.notesByAfterRun);
    let nextInput = buildNextModelInput({
      userRequest: state.request,
      userAppendix: "",
      pastRuns: pastRunsWithNotes,
    });
    renderNextInput(nextInput, state.history);

    process.stdout.write(menuText());
    const choice = (await io.askLine("> ")).trim().toLowerCase();

    if (choice === "q") break;

    if (choice === "a") {
      const extra = await io.promptMultiline(
        "Append notes (these become additional context; they do not replace the request).",
        "."
      );

      const note = extra.trim();
      if (note) {
        const afterRun = state.history.length;
        state.notesByAfterRun[afterRun] = state.notesByAfterRun[afterRun] || [];
        state.notesByAfterRun[afterRun].push(note);
      }

      continue;
    }

    if (choice === "e") {
      const newReq = await io.promptMultiline("Replace the main request with:", ".");
      if (newReq.trim()) state.request = newReq.trim();
      continue;
    }

    if (choice === "r") {
      const maybeNewReq = await io.promptMultiline(
        'Reset complete. Enter a new request (or "." to keep the current one).',
        "."
      );
      state.history = [];
      state.lastRun = null;
      state.notesByAfterRun = {};
      if (maybeNewReq.trim()) state.request = maybeNewReq.trim();
      state.step = 1;
      continue;
    }

    const pastRunsWithNotes2 = interleaveNotesIntoRuns(state.history, state.notesByAfterRun);
    nextInput = buildNextModelInput({
      userRequest: state.request,
      userAppendix: "",
      pastRuns: pastRunsWithNotes2,
    });

    const scriptCode = await generateOneOffScript({ modelInput: nextInput });

    const filePath = await writeScriptFile({
      runDir: RUN_DIR,
      step: state.step,
      code: scriptCode,
    });
    process.stdout.write(`\nWrote one-off script:\n  ${path.relative(process.cwd(), filePath)}\n`);

    const runResult = await runGeneratedScript(filePath, { rootDir: process.cwd() });

    const withMeta = {
      ...runResult,
      meta: {
        step: state.step,
        scriptFile: path.relative(process.cwd(), filePath),
        timestamp: new Date().toISOString(),
      },
    };

    state.history.push(withMeta);
    state.lastRun = withMeta;
    state.step += 1;

    process.stdout.write("\nRun complete.\n");
    process.stdout.write(withMeta.done ? "This run reported done:true.\n" : "This run reported done:false.\n");
  }

  process.stdout.write("\nBye.\n");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
