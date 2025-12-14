"use strict";

/**
 * Turn state into the "LLM-y" prompt string:
 * - Request (human-friendly)
 * - Additional notes (optional)
 * - Past runs: numbered + slim JSON objects
 * - Output contract reminder
 */

function clampHistory(pastRuns, max = 12) {
  if (!Array.isArray(pastRuns)) return [];
  return pastRuns.slice(-max);
}

function slimRunForPrompt(r) {
  return {
    attemptDescription: r?.attemptDescription,
    success: r?.success,
    done: r?.done,
    relevantOutput: r?.relevantOutput,
  };
}

function buildNextModelInput({ userRequest, userAppendix, pastRuns }) {
  const runs = clampHistory(pastRuns, 12);

  let s = "";
  s += "Request:\n";
  s += (userRequest || "").trim() + "\n";
  s +=
      "\n(Produce a complete Node.js module as a string. It must export { main }.\n" +
      "main(args) must always return an object { attemptDescription, success, done, relevantOutput }.\n" +
      "Put the entire main body in try/catch and never throw.)\n";

  if (userAppendix && userAppendix.trim()) {
    s += "\nAdditional notes from the user:\n";
    s += userAppendix.trim() + "\n";
  }

  if (runs.length) {
    s += "\nPast runs (returned objects captured by the runner):\n";
    for (let i = 0; i < runs.length; i++) {
      s += `${i + 1}) ${JSON.stringify(slimRunForPrompt(runs[i]), null, 2)}\n`;
    }
  } else {
    s += "\nPast runs:\n- None yet.\n";
  }


  s += "\nOutput:\n";

  return s;
}

module.exports = { buildNextModelInput, slimRunForPrompt, clampHistory };
