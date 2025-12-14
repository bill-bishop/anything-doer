"use strict";

const fs = require("fs");

function safeTimestamp(d) {
  return d.toISOString().replace(/[:]/g, "-");
}

function pretty(x) {
  try {
    return JSON.stringify(x, null, 2);
  } catch {
    return String(x);
  }
}

async function ensureDir(dirPath) {
  await fs.promises.mkdir(dirPath, { recursive: true });
}

module.exports = { safeTimestamp, pretty, ensureDir };
