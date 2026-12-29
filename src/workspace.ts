import {homedir} from "node:os";
import {join,resolve} from "node:path";
import {realpathSync} from "node:fs";
import {createHash} from "node:crypto";
import {config} from "./core.js";

export function workspace(root:string){
  const path=realpathSync.native(root);
  const key=createHash("sha256").update(process.platform==="win32"?path.toLowerCase():path).digest("hex");
  return join(resolve(process.env.AGENTFLOW_HOME||join(homedir(),".agentflow-local")),"projects",key);
}

export const defaults = config.parse({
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
