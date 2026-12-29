import { z } from "zod";
import { isolated } from "./isolation.js";

export class PublicError extends Error {}

export const role = z.object({
  provider: z.literal("codex"),
  instructions: z.string().trim().min(1),
  model: z.string().trim().min(1).optional(),
  effort:z.enum(["minimal","low","medium","high","xhigh","max","ultra","persistent"]).optional(),
}).strict();

const auxiliary = role.extend({name:z.string().regex(/^[a-zA-Z][\w-]{0,47}$/)});
const groups = z.array(z.array(auxiliary).min(1).max(8)).optional();
export const limit = z.number().int().positive();
export const workflow = z.object({
  access: z.enum(["text", "read-only", "workspace-write"]),
  plan: role, execute: role, review: role,
  beforePlan: groups, beforeExecute: groups, beforeReview: groups,
  maxCalls: limit.optional(), maxTokens: limit.optional(),
  interactive: z.boolean().optional(), isolated: z.boolean().optional(),
  maxRevisions: z.number().int().min(0).max(3).default(1),
}).strict();
const legacyRole = role.extend({provider:z.enum(["agents","codex"])});
const compatible = workflow.extend({
  access: workflow.shape.access.optional(),
  plan: legacyRole, execute: legacyRole, review: legacyRole
}).transform(({plan,execute,review,access,...rest}) => {
  const convert = (r: typeof plan) => ({...r, provider:"codex" as const});
  return {
    ...rest, access: access ?? (execute.provider === "agents" ? "text" : "workspace-write"),
    plan: convert(plan), execute: convert(execute), review: convert(review)
  };
});
export const config = z.record(z.string(), compatible);
export const verdict = z.object({ approved: z.boolean(), feedback: z.string().trim().min(1),
  missingEvidenceOnly:z.boolean().optional(),evidence:z.array(z.string().trim().min(1)).optional() }).strict();
export const evidenceVerdict=verdict.extend({missingEvidenceOnly:z.boolean(),evidence:z.array(z.string().trim().min(1))});
export function reviewResult(raw:string,requireEvidence=true){
  const result=verdict.parse(JSON.parse(raw));
  if(result.approved&&result.missingEvidenceOnly)throw new PublicError("Approval cannot have missing required evidence.");
  if(requireEvidence && result.approved && !result.evidence?.length)
    throw new PublicError("Approval requires review evidence.");
  return result;
}
export type Workflow = z.infer<typeof workflow>;
export type Request = z.infer<typeof role> & {
  stage: "plan" | "execute" | "review" | "auxiliary";
  name?: string;
  directory?: string;
  proposeEdits?:boolean;
  images?:import("./attachments.js").Attachment[];
  input: string;
  write: boolean;
  textOnly: boolean;
  signal?: AbortSignal;
  activity?: (event:string)=>void;
  usage?: (tokens:number, breakdown?:{input:number;cached:number;output:number}) => void;
};
export type Provider = (request: Request) => Promise<string>;
export type Progress = {calls:number; tokens:number; active:string[]; last:string};
export type Options = {
  allowWrite?: boolean; planOnly?: boolean; savedPlan?: string;
  quick?:boolean; requireEvidence?:boolean;
  approve?: (next:string, context:object, editable?:boolean)=>Promise<boolean | {plan:string}>;
  progress?: (state:Progress)=>void;
};

export async function orchestrate(flow: Workflow, goal: string, invoke: Provider, options: Options = {}) {
  if (options.quick) {
    if (options.planOnly || options.savedPlan !== undefined) throw new PublicError("Quick questions cannot use plans.");
    return runWorkflow({...flow,access:flow.access==="text"?"text":"read-only"},goal,invoke,options);
  }
  if (flow.isolated && flow.access === "workspace-write" && options.allowWrite && !options.planOnly) {
    return isolated(async directory => {
      const result = await runWorkflow(flow,goal,req=>invoke({...req,directory}),options);
      if (result.status === "accepted" && options.approve &&
          !(await options.approve("apply changes", {goal,directory,...result})))
        throw new PublicError("Stopped by user.");
      return result;
    });
  }
  return runWorkflow(flow,goal,invoke,options);
}

async function runWorkflow(flow: Workflow, goal: string, invoke: Provider, options: Options) {
  if (!goal.trim()) throw new PublicError("Provide a goal");
  const editing = flow.access === "workspace-write";
  if (editing && !options.planOnly && !options.allowWrite)
    throw new PublicError("Coding requires --write. Use --plan for read-only planning.");
  if (flow.interactive && !options.approve) throw new PublicError("Approval callback required.");
  const state:Progress = {calls:0,tokens:0,active:[],last:"starting"};
  const update = () => options.progress?.({...state,active:[...state.active]});
  const check = (count:number) => {
    if (flow.maxCalls && state.calls + count > flow.maxCalls)
      throw new PublicError("Stage call budget exhausted.");
    if (flow.maxTokens && state.tokens >= flow.maxTokens)
      throw new PublicError("Token budget exhausted.");
  };
  const approve = async (next:string, context:object, editable=false) => {
    if (!options.approve) return;
    const decision = await options.approve(next,{goal,...context},editable);
    if (!decision) throw new PublicError("Stopped by user.");
    if (editable && typeof decision === "object") {
      plan = z.string().trim().min(1).parse(decision.plan);
      Object.assign(context,{plan});
    }
  };
  const call = async (stage:Request["stage"], spec:z.infer<typeof role> & {name?:string}, context:object) => {
    const label = spec.name ?? stage;
    state.calls++;
    state.active.push(label);
    update();
    let reported = false;
    try {
      const result = await invoke({...spec, stage, textOnly: flow.access === "text",
        write: editing && stage === "execute", input:JSON.stringify({goal,...context}),
        usage(tokens) {
          state.tokens += z.number().int().nonnegative().parse(tokens);
          reported = true;
        }});
      if (flow.maxTokens && !reported) throw new PublicError("Provider did not report token usage.");
      return z.string().trim().min(1).parse(result);
    } finally {
      state.active.splice(state.active.indexOf(label),1);
      state.last = label;
      update();
    }
  };
  if (options.quick) {
    check(1);
    const output = await call("auxiliary",{...flow.execute,name:"answer",
      instructions:flow.execute.instructions+"\nAnswer only. Do not implement, edit files or run other agents. Inspect only necessary files. State what you verified."},{});
    return {status:"answered",output,plan:""};
  }
  let plan:string;
  async function run(stage:"plan"|"execute"|"review", context:object, batches:z.infer<typeof groups>) {
    const reports:{name:string;output:string}[] = [];
    const data = () => reports.length ? {...context,reports} : context;
    for (const batch of batches ?? []) {
      check(batch.length);
      await approve(batch.map(r=>r.name).join(", "),data());
      // Wait for every reader before advancing or cleaning up the workspace.
      const results = await Promise.allSettled(batch.map(async spec=>({
        name:spec.name,output:await call("auxiliary",spec,data())
      })));
      for (const result of results) {
        if (result.status === "rejected") throw result.reason;
        reports.push(result.value);
      }
    }
    check(1);
    const input = data();
    if (stage !== "plan" || reports.length) await approve(stage,input,stage==="execute" && !reports.length);
    return call(stage,flow[stage],input);
  }
  plan = options.savedPlan === undefined ? await run("plan",{},flow.beforePlan)
    : z.string().trim().min(1).parse(options.savedPlan);
  if (options.planOnly) return {status:"planned",plan};
  let output = "";
  let feedback = "";
  for (let attempt = 0; attempt <= flow.maxRevisions; attempt++) {
    const required=2+[...(flow.beforeExecute??[]),...(flow.beforeReview??[])].reduce((n,b)=>n+b.length,0);
    check(required);
    output = await run("execute",{plan,previous:output,feedback},flow.beforeExecute);
    const review = reviewResult(await run("review",{plan,output},flow.beforeReview),options.requireEvidence??true);
    feedback = review.feedback;
    if (review.approved || attempt === flow.maxRevisions)
      return {status:review.approved ? "accepted" : "needs-review",
        plan,output,feedback,attempts:attempt+1};
  }
  throw Error("Invalid revision limit");
}
export function exitCode(status: string) { return status === "needs-review" ? 2 : 0; }
