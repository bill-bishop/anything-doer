"use strict";

/**
 * LineIO: minimal cooked-mode line reader.
 * Avoids readline/mintty echo weirdness in some terminals (Git Bash).
 *
 * - askLine(prompt): prints prompt and resolves next line typed.
 * - promptMultiline(header, endToken): reads until endToken line (default ".")
 */
class LineIO {
  /**
   * @param {import("stream").Readable} input
   * @param {import("stream").Writable} output
   */
  constructor(input, output) {
    this.input = input;
    this.output = output;

    this._buf = "";
    this._queue = [];
    this._waiters = [];

    this.input.setEncoding("utf8");
    this.input.on("data", (chunk) => this._onData(chunk));
    this.input.resume();
  }

  _onData(chunk) {
    this._buf += chunk;
    while (true) {
      const idx = this._buf.indexOf("\n");
      if (idx === -1) break;
      let line = this._buf.slice(0, idx);
      this._buf = this._buf.slice(idx + 1);

      if (line.endsWith("\r")) line = line.slice(0, -1);

      if (this._waiters.length) {
        const w = this._waiters.shift();
        w(line);
      } else {
        this._queue.push(line);
      }
    }
  }

  askLine(prompt = "") {
    return new Promise((resolve) => {
      if (prompt) this.output.write(prompt);

      if (this._queue.length) {
        resolve(this._queue.shift());
        return;
      }

      this._waiters.push(resolve);
    });
  }

  async promptMultiline(header, endToken = ".") {
    this.output.write(`${header}\n`);
    this.output.write(`(Enter "${endToken}" on its own line to finish)\n`);

    const lines = [];
    while (true) {
      const line = await this.askLine("> ");
      if (line.trim() === endToken) break;
      lines.push(line);
    }
    return lines.join("\n").trim();
  }
}

module.exports = { LineIO };
