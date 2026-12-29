#!/usr/bin/env node
import { subscriptionOptions } from "./subscription.js";
import { parseArgs } from "node:util";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { config, limit, exitCode, orchestrate, PublicError, type Request } from "./core.js";
import { demo, live } from "./providers.js";
import { dashboard, monitor, resume } from "./runs.js";

import {defaults,workspace} from "./workspace.js";
import {existsSync} from "node:fs";
import {join} from "node:path";
const path = ".agentflow/workflows.json";
const help = `agentflow status    Check ChatGPT login without a model call
agentflow init
agentflow dashboard [--watch | --web]
agentflow ask "<question>" [--demo]
agentflow run <workflow> "<goal>" [--plan] [options]
agentflow resume <plan-id> [options]
  --demo          Simulate locally without SDK calls
  --plan          Save an editable plan and stop
  --write         Allow workspace edits during execution
  --interactive   Ask before advancing or applying isolated changes
  --isolated      Apply accepted changes from a temporary Git clone
  --max-calls N   Limit stage invocations
  --max-tokens N  Stop starting stages after N reported tokens`;

function budget(configured?:number,raw?:string) {
  if (raw === undefined) return configured;
  const parsed = limit.safeParse(Number(raw));
  if (!parsed.success) throw new PublicError("Budgets must be positive integers.");
  return Math.min(configured ?? Infinity,parsed.data);
}

async function main() {
  const flag = {type:"boolean"} as const;
  const numberOption = {type:"string"} as const;
  const {positionals:[cmd,arg,...words], values:v} = parseArgs({
    allowPositionals:true, options:{demo:flag,write:flag,plan:flag,help:flag,interactive:flag,
      isolated:flag,watch:flag,web:flag,"max-calls":numberOption,"max-tokens":numberOption}
  });
  if (!cmd || v.help) return console.log(help);
  if (cmd === "dashboard" && v.web) {
    const {serve} = await import("./server.js");
    const server = serve();
    server.once("error",()=>{ console.error("Dashboard port 4317 unavailable."); process.exitCode=1; });
    return server.listen(4317,"127.0.0.1",()=>console.log("Agentflow http://127.0.0.1:4317"));
  }
  if (cmd === "dashboard") return dashboard(!!v.watch);
  if (cmd === "status") {
    subscriptionOptions();
    return console.log("Codex · ChatGPT login verified · API fallback disabled");
  }
  if (cmd === "init") {
    mkdirSync(".agentflow", {recursive:true, mode:0o700});
    writeFileSync(path, JSON.stringify(defaults,null,2)+"\n",{flag:"wx",mode:0o600});
    return console.log("Created " + path);
  }
  const quick=cmd==="ask";
  if (quick && (v.write || v.plan || v.isolated)) throw new PublicError(help);
  if (!quick && (!arg || (cmd !== "run" && cmd !== "resume") || v.watch ||
      (cmd === "run" ? !words.length : words.length || v.plan) ||
      (v.write && (v.demo || v.plan)))) throw new PublicError(help);
  if (!arg || v.web || v.watch) throw new PublicError(help);
  const saved = cmd === "resume" ? resume(arg) : undefined;
  if (saved && saved.demo !== !!v.demo) throw new PublicError("Resume in the same demo or live mode.");
  const name = quick ? "ask" : saved?.name ?? arg;
  const goal = quick ? [arg,...words].join(" ") : saved?.goal ?? words.join(" ");
  const flows = loadConfig();
  if (!quick && !Object.hasOwn(flows,name)) throw new PublicError("Unknown workflow. Check .agentflow/workflows.json.");
  const flow = quick ? Object.values(flows).find(f=>f.access!=="text") : flows[name];
  if (!flow) throw new PublicError("Quick questions require a repository workflow.");
  flow.maxCalls = budget(flow.maxCalls,v["max-calls"]);
  flow.maxTokens = budget(flow.maxTokens,v["max-tokens"]);
  if (v.isolated || (flow.maxTokens && v.write)) flow.isolated = true;
  if (v.demo) flow.isolated = false;
  if (v.interactive) flow.interactive = true;
  const run = monitor(name,!!v.demo);
  const invoke = async (req:Request) => {
    console.error("[" + (v.demo ? "demo" : req.provider) + "] " + (req.name ?? req.stage));
    return (v.demo ? demo : live)(req);
  };
  try {
    run.record("starting");
    const result = await orchestrate(flow,goal,invoke,{
      quick,requireEvidence:true,allowWrite:v.write || v.demo,planOnly:v.plan,savedPlan:saved?.plan,
      approve:flow.interactive ? run.approve : undefined,progress:run.progress
    });
    const checkpoint = v.plan ? run.save(goal,result.plan) : undefined;
    run.record(result.status);
    console.log(JSON.stringify({...result,checkpoint,usage:run.usage},null,2));
    process.exitCode = exitCode(result.status);
  } catch(error) {
    run.record("failed");
    throw error;
  }
}
function loadConfig() {
  const local=join(workspace(process.cwd()),"workflows.json");
  const file=existsSync(local)?local:path;
  if(!existsSync(file))return defaults;
  try { return config.parse(JSON.parse(readFileSync(file,"utf8"))); }
  catch { throw new PublicError("Missing or invalid .agentflow/workflows.json. Check the file or run agentflow init."); }
}
main().catch(error => {
  if (error instanceof PublicError) console.error(error.message);
  else if (error?.code === "EEXIST") console.error("Configuration already exists.");
  else console.error("Agentflow failed. Check arguments, login status and Codex usage. Raw diagnostics suppressed for privacy.");
  process.exitCode = 1;
});
