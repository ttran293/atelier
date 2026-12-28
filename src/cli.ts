#!/usr/bin/env node
import { subscriptionOptions } from "./subscription.js";
import { parseArgs } from "node:util";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { config, exitCode, orchestrate, PublicError, type Request } from "./core.js";
import { demo, live } from "./providers.js";

const path = ".agentflow/workflows.json";
const defaults = config.parse({
  code: {
    access:"workspace-write",
    plan: {provider:"codex", instructions:"Inspect the repository. Plan the smallest change and list acceptance tests."},
    execute: {provider:"codex", instructions:"Implement the plan or revise existing edits using feedback. Preserve unrelated changes. Run relevant tests and report evidence and failures."},
    review: {provider:"codex", instructions:"Inspect actual changes including new files against the goal. Check tests and flag regressions."}
  },
  brief: {
    access:"text",
    plan: {provider:"codex", instructions:"Identify the audience, facts and open questions in the supplied text."},
    execute: {provider:"codex", instructions:"Write a concise decision brief based only on supplied facts. Revise using feedback."},
    review: {provider:"codex", instructions:"Check accuracy against the source, clarity, and coverage of open questions."}
  }
});
const help = `agentflow status    Check ChatGPT login without a model call
agentflow init
agentflow run <workflow> "<goal>" [--demo | --write] [--plan]
  --demo   Simulate locally without SDK calls
  --plan   Stop after planning
  --write  Allow Codex to edit this workspace during execution`;

async function main() {
  const flag = {type:"boolean"} as const;
  const {positionals:[cmd,name,...words], values} = parseArgs({
    allowPositionals:true, options:{demo:flag, write:flag, plan:flag, help:flag}
  });
  if (!cmd || values.help) return console.log(help);
  if (cmd === "status") {
    subscriptionOptions();
    return console.log("Codex · ChatGPT login verified · API fallback disabled");
  }
  if (cmd === "init") {
    mkdirSync(".agentflow", {recursive:true, mode:0o700});
    writeFileSync(path, JSON.stringify(defaults,null,2)+"\n",{flag:"wx",mode:0o600});
    return console.log("Created " + path);
  }
  if (cmd !== "run" || !name || !words.length || (values.write && (values.demo || values.plan)))
    throw new PublicError(help);
  const flows = loadConfig();
  if (!Object.hasOwn(flows,name)) throw new PublicError("Unknown workflow. Check .agentflow/workflows.json.");
  const invoke = async (req:Request) => {
    console.error("[" + (values.demo ? "demo" : req.provider) + "] " + req.stage);
    return (values.demo ? demo : live)(req);
  };
  const result = await orchestrate(flows[name], words.join(" "), invoke,
    { allowWrite: values.write || values.demo, planOnly:values.plan });
  console.log(JSON.stringify(result,null,2));
  process.exitCode = exitCode(result.status);
}
function loadConfig() {
  try { return config.parse(JSON.parse(readFileSync(path,"utf8"))); }
  catch { throw new PublicError("Missing or invalid .agentflow/workflows.json. Check the file or run agentflow init."); }
}
main().catch(error => {
  if (error instanceof PublicError) console.error(error.message);
  else if (error?.code === "EEXIST") console.error("Configuration already exists.");
  else console.error("Agentflow failed. Check arguments, login status and Codex usage. Raw diagnostics suppressed for privacy.");
  process.exitCode = 1;
});
