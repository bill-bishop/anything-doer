"use strict";

const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("url");
const { safeTimestamp } = require("./util.js");

async function writeScriptFile({ runDir, step, code }) {
  const stamp = safeTimestamp(new Date());
  const fileName = `${stamp}__step${String(step).padStart(4, "0")}.js`;
  const filePath = path.join(runDir, fileName);
  await fs.promises.writeFile(filePath, code, "utf8");
  return filePath;
}

async function runGeneratedScript(filePath, args) {
  const abs = path.resolve(filePath);
  const url = pathToFileURL(abs).href;

  try {
    const mod = await import(url);

    const candidate =
      (mod && typeof mod.main === "function" && mod) ||
      (mod && mod.default && typeof mod.default.main === "function" && mod.default) ||
      (mod && typeof mod.default === "function" && { main: mod.default }) ||
      null;

    if (!candidate || typeof candidate.main !== "function") {
      return {
        attemptDescription: "Attempted to load and run the generated script, but it did not export a callable main(args).",
        success: false,
        done: true,
        relevantOutput: {
          code: "INVALID_SCRIPT_EXPORT",
          message: "Generated module must export { main } (function).",
          keys: mod ? Object.keys(mod) : null,
          hasDefault: !!(mod && mod.default),
        },
      };
    }

    const result = await candidate.main(args);

    if (!result || typeof result !== "object") {
      return {
        attemptDescription: "Ran the generated main(args), but it returned a non-object result.",
        success: false,
        done: true,
        relevantOutput: { code: "BAD_RETURN", value: result },
      };
    }

    return {
      attemptDescription: String(result.attemptDescription ?? "Ran the generated script."),
      success: Boolean(result.success),
      done: Boolean(result.done),
      relevantOutput: result.relevantOutput,
    };
  } catch (err) {
    return {
      attemptDescription: "Attempted to import and run the generated script, but it crashed during import or execution.",
      success: false,
      done: true,
      relevantOutput: {
        code: "RUNNER_CRASH",
        message: err && err.message ? err.message : String(err),
        stack: err && err.stack ? String(err.stack) : undefined,
      },
    };
  }
}

module.exports = { writeScriptFile, runGeneratedScript };
