import { z } from "zod";

// Use only fixed, non-sensitive messages for CLI diagnostics.
export class PublicError extends Error {}

const role = z.object({
  provider: z.literal("codex"),
  instructions: z.string().trim().min(1),
}).strict();

export const workflow = z.object({
  access: z.enum(["text", "read-only", "workspace-write"]),
  plan: role,
  execute: role,
  review: role,
  maxRevisions: z.number().int().min(0).max(3).default(1),
}).strict();
// Normalize v0.1 configs in memory. Legacy text stages never gain write access.
const legacyRole = role.extend({provider:z.enum(["agents","codex"])});
const compatible = workflow.extend({
  access: workflow.shape.access.optional(),
  plan: legacyRole, execute: legacyRole, review: legacyRole
}).transform(({plan,execute,review,access,maxRevisions}) => {
  const convert = (r: typeof plan) => ({...r, provider:"codex" as const});
  return {
    access: access ?? (execute.provider === "agents" ? "text" : "workspace-write"),
    plan: convert(plan), execute: convert(execute), review: convert(review), maxRevisions
  };
});
export const config = z.record(z.string(), compatible);
export const verdict = z.object({ approved: z.boolean(), feedback: z.string() }).strict();
export type Workflow = z.infer<typeof workflow>;
export type Request = z.infer<typeof role> & {
  stage: "plan" | "execute" | "review";
  input: string;
  write: boolean;
  textOnly: boolean;
};
export type Provider = (request: Request) => Promise<string>;

export async function orchestrate(flow: Workflow, goal: string, invoke: Provider,
  options: { allowWrite?: boolean; planOnly?: boolean } = {}) {
  if (!goal.trim()) throw new PublicError("Provide a goal");
  const editing = flow.access === "workspace-write";
  if (editing && !options.planOnly && !options.allowWrite)
    throw new PublicError("Coding requires --write. Use --plan for read-only planning.");
  const call = async (stage: Request["stage"], context: object) => {
    const result = await invoke({ ...flow[stage], stage,
      textOnly: flow.access === "text", write: editing && stage === "execute", input: JSON.stringify({ goal, ...context }) });
    return z.string().trim().min(1).parse(result);
  };
  const plan = await call("plan", {});
  if (options.planOnly) return { status: "planned", plan };
  let output = "";
  let feedback = "";
  for (let attempt = 0; attempt <= flow.maxRevisions; attempt++) {
    output = await call("execute", { plan, previous: output, feedback });
    const review = verdict.parse(JSON.parse(await call("review", { plan, output })));
    feedback = review.feedback;
    if (review.approved || attempt === flow.maxRevisions)
      return { status: review.approved ? "accepted" : "needs-review",
        plan, output, feedback, attempts: attempt + 1 };
  }
  throw Error("Invalid revision limit");
}
export function exitCode(status: string) { return status === "needs-review" ? 2 : 0; }
