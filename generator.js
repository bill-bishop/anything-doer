"use strict";

const {createOpenAIAdapterFromEnv, runLLMFunction} = require("build-prompt");
const {examples} = require("./generator.examples");

/**
 *
 * Input: { modelInput: string }
 * Output: string containing a complete Node.js module that exports { main }.
 */
async function generateOneOffScript({ modelInput }) {
    console.log("======================= LLM INPUT =========================", modelInput);

    const openAIAdapter = await createOpenAIAdapterFromEnv();

  const { completion } = await runLLMFunction(
      openAIAdapter,
      {
        examples,
        input: modelInput,
      }
  );

    console.log("======================= LLM OUTPUT =========================", completion);

    return completion;
}

module.exports = { generateOneOffScript };
