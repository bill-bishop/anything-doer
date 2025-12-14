"use strict";

const examples = [
    {
        input: `Please find all TODOs and FIXMEs in this project (ignore node_modules, dist, build, .git). I want to see where they are.

Past runs:
- None yet.`,
        output: `"use strict";

const fs = require("fs");
const path = require("path");

const IGNORE_DIRS = new Set(["node_modules", ".git", "dist", "build", "out", ".next", "coverage"]);
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const SNIFF_BYTES = 8192;
const CONCURRENCY = 16;
const RE = /\\b(TODO|FIXME)\\b[:\\s-]?(.*)?/g;

async function walkCollect(dir, out) {
  let entries;
  try { entries = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const ent of entries) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (IGNORE_DIRS.has(ent.name)) continue;
      await walkCollect(p, out);
    } else if (ent.isFile()) {
      out.push(p);
    }
  }
}

async function sniffText(filePath) {
  let fh;
  try { fh = await fs.promises.open(filePath, "r"); } catch { return false; }
  try {
    const buf = Buffer.allocUnsafe(SNIFF_BYTES);
    const { bytesRead } = await fh.read(buf, 0, SNIFF_BYTES, 0);
    for (let i = 0; i < bytesRead; i++) if (buf[i] === 0) return false;
    return true;
  } catch {
    return false;
  } finally {
    try { await fh.close(); } catch {}
  }
}

async function scanFile(root, filePath) {
  let st;
  try { st = await fs.promises.stat(filePath); } catch { return []; }
  if (st.size > MAX_FILE_BYTES) return [];
  if (!(await sniffText(filePath))) return [];

  let text;
  try { text = await fs.promises.readFile(filePath, "utf8"); } catch { return []; }

  const rel = path.relative(root, filePath) || path.basename(filePath);
  const lines = text.split(/\\r?\\n/);

  const hits = [];
  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i];
    RE.lastIndex = 0;
    let m;
    while ((m = RE.exec(lineText))) {
      hits.push({ file: rel, line: i + 1, col: m.index + 1, text: lineText.trimEnd() });
    }
  }
  return hits;
}

async function runPool(items, limit, worker) {
  const results = [];
  let idx = 0;

  async function runner() {
    while (true) {
      const i = idx++;
      if (i >= items.length) return;
      const r = await worker(items[i]);
      if (r && r.length) results.push(r);
    }
  }

  await Promise.all(Array.from({ length: Math.max(1, limit) }, runner));
  return results.flat();
}

async function main(args = {}) {
  const root = path.resolve(args.rootDir || process.cwd());

  const attemptDescription =
    "Scanned the project for TODO/FIXME comments while skipping common build/dep folders, " +
    "skipping large or binary-ish files, and producing a deterministic list of matches.";

  try {
    const st = await fs.promises.stat(root);
    if (!st.isDirectory()) {
      return { attemptDescription, success: false, done: true, relevantOutput: { code: "NOT_DIR", message: "Not a directory: " + root } };
    }

    const files = [];
    await walkCollect(root, files);
    files.sort();

    const hits = await runPool(files, CONCURRENCY, (p) => scanFile(root, p));

    hits.sort((a, b) =>
      a.file !== b.file ? (a.file < b.file ? -1 : 1) :
      a.line !== b.line ? a.line - b.line :
      a.col - b.col
    );

    return { attemptDescription, success: true, done: true, relevantOutput: { hits, count: hits.length } };
  } catch (err) {
    return { attemptDescription, success: false, done: true, relevantOutput: { code: "UNCAUGHT", message: err?.message ?? String(err) } };
  }
}

module.exports = { main };`
    },

    {
        input: `Can you rename all the .jpeg images under ./assets to .jpg? If a .jpg already exists, just leave it alone.

Past runs:
1) {
  attemptDescription: "Tried renaming every .jpeg to .jpg directly, but it stopped when a .jpg already existed for some files.",
  success: false,
  done: true,
  relevantOutput: { code: "EEXIST", message: "target exists" }
}`,
        output: `"use strict";

const fs = require("fs");
const path = require("path");

const IGNORE_DIRS = new Set(["node_modules", ".git"]);
const FROM_EXT = ".jpeg";
const TO_EXT = ".jpg";

async function walk(dir, onFile) {
  let entries;
  try { entries = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const ent of entries) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (IGNORE_DIRS.has(ent.name)) continue;
      await walk(p, onFile);
    } else if (ent.isFile()) {
      await onFile(p);
    }
  }
}

async function exists(p) {
  try { await fs.promises.access(p, fs.constants.F_OK); return true; } catch { return false; }
}

async function main(args = {}) {
  const assetsDir = path.resolve(args.assetsDir || path.join(process.cwd(), "assets"));
  const maxActionSamples = Number.isFinite(args.maxActionSamples) ? args.maxActionSamples : 50;

  const attemptDescription =
    "Renamed .jpeg images to .jpg under the assets folder, skipping any file where the .jpg already exists.";

  try {
    const st = await fs.promises.stat(assetsDir);
    if (!st.isDirectory()) {
      return { attemptDescription, success: false, done: true, relevantOutput: { code: "ENOENT", message: "No dir: " + assetsDir } };
    }

    const files = [];
    await walk(assetsDir, async (p) => {
      if (path.extname(p).toLowerCase() === FROM_EXT) files.push(p);
    });
    files.sort();

    let renamed = 0, skipped = 0, errors = 0;
    const actions = [];

    for (const from of files) {
      const to = from.slice(0, -FROM_EXT.length) + TO_EXT;
      try {
        if (await exists(to)) {
          skipped++;
          continue;
        }
        await fs.promises.rename(from, to);
        renamed++;
      } catch {
        errors++;
      }
    }

    return { attemptDescription, success: errors === 0, done: true, relevantOutput: { renamed, skipped, errors } };
  } catch (err) {
    return { attemptDescription, success: false, done: true, relevantOutput: { code: "UNCAUGHT", message: err?.message ?? String(err) } };
  }
}

module.exports = { main };`
    }
];

module.exports = { examples };
