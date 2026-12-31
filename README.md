# Atelier 1.0

Run reusable planning, execution and review workflows with your Codex ChatGPT login. Both code and brief use the Codex SDK. No Agents SDK or API key is required.

See [Product direction and next milestones](ROADMAP.md) before planning new features.

## Framework tests

Run `npm test` from the Atelier repository. Tests use synthetic data, disposable repositories and local test servers on temporary ports. Suites that use storage or the CLI import `test/isolated-home.mjs` to keep their databases and run history separate from registered projects. No customer checkout or live model call is needed.

## Project intelligence

Start in **Knowledge → Project setup**. Save the product profile to guide new repository tasks. Adding a trusted project opens setup with local Git, package, instruction and script metadata. Review proposed fields from package.json and README.md before saving. **Check readiness** runs a read-only Codex CLI sandbox probe and a local headless browser smoke test with a temporary profile. Neither runs project scripts or calls a model. Results apply to the sample file and local test page only.

Each live dashboard repository stage tests access before starting its model calls. A failed probe can fall back to explicitly scoped small source files, supplied attachments, an existing diff or Product Owner notes. Without usable context, check sandbox permissions and retry, or start a follow-up naming specific source files. A successful probe does not establish application-level browser access. Mark unlinked notes persistent only for decisions that should survive commits.

Open **Knowledge → Build map** to group tracked source and test paths. Link a path to a note, choose a category and save. The map is a local filename index. Review guesses before relying on them. Product Owner requests build it automatically. Once enabled, new repository tasks refresh it. Notes linked to changed files are excluded until verified.

After building the map, use **Add journey** to record a user flow, expected behavior, tracked files and optional ticket IDs. Changed or missing links require verification. New repository requests can include two matching journeys. The task drawer shows selection reasons. The Product Owner receives recent declines and flags potential duplicates by title.

Use **Ideas** to compare suggestions or request one. Open a ticket to see its project context, discuss a revision or send the latest proposal to the Manager. Each revision uses one additional call from the same budget. Declined ideas remain in Dismissed. The final patch still needs separate approval.

## Quick start on Windows

The prepared project folder already has dependencies and compiled code. For a new copy from the zip, install Node.js 22.13+ and run these commands in the extracted folder.

```powershell
npm.cmd ci
npm.cmd test
```

From that folder, keep a reference to the local launcher. Use the same PowerShell session when switching to a project.

```powershell
$flow = (Resolve-Path .\agentflow.cmd).Path
& $flow status
Set-Location C:\path\to\your-project
& $flow dashboard --web
```

Replace the example path with a trusted Git checkout. No initialization is required. The optional init command writes a project configuration only when explicitly requested. For a global command, optionally run npm.cmd link from the framework directory and use agentflow.cmd instead of & $flow. On macOS/Linux use node /path/to/agentflow/dist/cli.js.

## Dashboard

Run `& $flow dashboard --web` from a trusted Git project and open [Atelier](http://127.0.0.1:4317). Alternatively, use `npm.cmd run dashboard` from the built framework repository. Run one dashboard process at a time. The project picker adds other trusted Git directories by absolute path. Each keeps its own SQLite database, team and memory. The dashboard listens on loopback and trusts local users of the machine. Do not expose it through a public proxy.

1. New dashboard tasks use live Codex. Type a question, try `@QA check the error handling`, or describe an implementation task. The route preview uses local rules and costs no model calls. Check the selected workflow, permissions, planned calls and instructions before starting.
2. Choose **Auto-select team**, **Quick question**, **Plan only** or **Full team**. Economy favors single answers for non-edit requests. Balanced uses wording to select a single answer, an investigation with independent review, or a planned team. Thorough adds architecture and QA specialists where available. Explicit strategies take precedence. Use Options to override specialists and limits.
3. Live mode uses your Codex account. Automatic mode runs through handoffs and can revise failed edits up to the configured limits. Disable **Continue automatically** to pause at handoffs. Edit the plan before execution, queue instructions to the team or a pending agent, or insert an immediate read-only consultation. Messages affect future matching turns. Pause waits for a stage boundary. Stop signals cancellation and prevents subsequent stages. Completed usage cannot be undone.
4. Inspect reports and evidence. Request a revision when needed. An approved verdict requires at least one evidence item, which remains a model claim. Command activity shows observed exit codes without exposing raw commands. Verify the result yourself.
5. Dashboard writes require explicit permission and a clean Git root. Each stage recreates an isolated clone from the base commit and the latest patch. Use **Approve changes** after review. Choose **Approve and apply** to leave the patch uncommitted or select **Commit these changes locally** and enter a message to approve and commit. Nothing is pushed. Another change to the checkout can block application. Ignored dependencies and local services are absent, and generated changes outside Git are discarded. The current patch limit is 4 MB. Never put credentials in tracked files.
6. Open History to resume, retry a failed stage, follow up or continue a completed plan. Follow-ups start fresh budgets with up to 6,000 characters from the parent conversation. A restart pauses interrupted stages for explicit retry. If interrupted during patch application, inspect Git manually before taking further action.

Each project opens in **Workspace**. Switch between **Board** and **List** under the team diagram. Open **Details** for the full roster and team settings. Board groups tasks by live status. Search by ticket, title, prompt, role or commit, or filter by status. Select a desk to see its worker slots. Progress counts completed calls against the current plan, which can change on retry. The activity line opens recent transitions. Select a card or list row to inspect it in a side panel. Use the top-left button to expand or collapse the sidebar. Both preferences are saved in this browser. Select a desk to highlight its assignments. Review evidence, request changes or approve in the panel. Press Escape or use the close button to return to the dashboard. **Remove from board** keeps the task, evidence and usage in History. Restore it from **History → Removed from board → Restore to board**. Pause or stop active work first. Removing a pending proposal releases reserved files. The prompt starts a separate task even while another is selected. Use **Start follow-up** for prior context. In automatic routing, @Manager and @Developer run the full team. Use Quick question for a single read-only answer. @Reviewer stays read-only in automatic routing. Select **Start task** for any workflow. For edits, the team works on a separate copy and waits for your approval before applying changes. A prior Manager answer can continue in the same task using Send to Developer. Options includes a per-task model override, priority, dependency and limits. Successful edits appear under Completed after approval. Answers and plans finish without a file approval. **Team settings** controls simultaneous assignments per role (two Developers and one of each other role by default). Configure models and instructions under Agents and Workflows. Each stage competes for the slots it needs. Higher priority runs first among eligible tasks, with equal priorities served in queue order. Running calls are never preempted. Pausing a queued task removes it from scheduling until resumed. After a restart, interrupted and queued work requires manual resumption.

**Start after** waits for one earlier task to be applied, accepted, answered or planned. Stopping that task blocks its dependents. A scheduled edit reserves its allowed paths, or the entire project if unscoped. Overlapping edits wait while work runs and while its patch awaits a decision. Stop an unwanted proposal to release its paths. The clean checkout and original commit checks still apply separately at each approval. Applying a patch can block other edits until the checkout is clean. Start fresh work if the base commit changes.

The optional daily project threshold sums reported live dashboard tokens by local call start date. It is checked before dispatch. Concurrent stages can exceed it. Resume blocked work manually after changing the threshold or on a new day.

The dashboard accepts concurrent tasks. Only the designated execution stage can edit. A single task can have parallel read-only specialists. Each stage receives the plan, targeted messages and relevant notes. Economy and Balanced include the most recent report per agent, capped at 1,400 characters each. Thorough includes up to ten recent reports at 4,000 characters each. Economy defaults to low reasoning effort unless the role specifies an effort. Each stage uses a separate SDK thread. A failed group may require retrying all members.

### Editing and context

Live dashboard edits on Windows, and explicitly scoped edits on any platform, use structured proposals. The Developer reads the clone and returns a list of exact replacements. Atelier validates the paths, scope and unique matches before writing to the temporary clone. Proposals can create or update regular UTF-8 files. They cannot delete files, write hidden paths, follow links or modify binary files. Other unscoped dashboard edits and the separate CLI still use the normal workspace sandbox. The reviewer receives a separate reconstruction of the proposed patch. Final application always requires your dashboard approval.

For small tasks, choose specific source files in Allowed files or folders. Atelier can include up to six scoped source files within a combined 48 KB budget, a short current diff, and project instructions and the installed Next.js CSS guide for scoped CSS execution and review. Directory scopes and larger files still need repository inspection. Reports show command counts and the editing method. Open Details for the input, cached input and output breakdown. Total tokens include cached input once. These counts do not measure cost or remaining subscription quota.

### Re-review and approval

Choose **Ask reviewer again** on the original task and add new evidence to reassess its patch. This runs just the read-only reviewer for one call. It preserves earlier verdicts and works even after all developer revisions are used. Call and token limits still apply. To change the implementation, use **Ask for changes** while revisions remain.

**Approve and apply** checks the base and working tree before writing. An explicit override confirmation is required if the reviewer requested changes. **Record approval** is available when the tracked diff already matches the stored patch exactly, and leaves files untouched. Human decisions and notes are kept separately from the model's verdict. A read-only task can be accepted without editing files. No model call is required to approve.

A new follow-up creates a separate conversation. **Return to original task** takes you back to the review controls. Dashboard URLs include the project and task IDs so you can reopen the same conversation after refreshing.

### Agents, memory and usage

Select the **Product Owner** desk and **Ask for an idea**, or start a prompt with `@ProductOwner`. One read-only call proposes a focused improvement. Open the ticket in **Needs you** to decline it or approve it for the Manager. Review the proposed objective and acceptance criteria, fill any gaps and specify exclusions. Confirm allowed paths, trusted checks and automatic continuation. The preview counts planned calls against the remaining budget. It also shows the cost of one automatic revision when enabled in the workflow. It cannot predict token consumption. Approval continues the same ticket with the saved team. Edits still require separate final approval. Ordinary tasks skip ideation.

Use **Edit team** on the board to add a specialist before development or review, create a new specialist, or remove one from automatic routing. **As needed** uses the task and profile. **Off** keeps the specialist available for explicit assignments. Specialists at the same step work in parallel and each consumes one call per pass. These project defaults affect new team tasks and investigations. Direct questions and plan-only requests keep their short routes. Queued and active tasks retain their original team. Explicit workflow stages take precedence.

Agents lets you create specialists and set instructions, model and reasoning effort. Workflows saves a private local override of the project JSON including built-in roles. Use model identifiers and effort values supported by your account. Workflow changes affect new runs. The server checks for conflicting file edits before saving.

Memory stores user-approved notes. Link a note to a file under 2 MB to detect content changes, or leave the source blank to track the current commit. Commit tracking does not detect uncommitted edits. Stale notes stay visible but are excluded from retrieval. Pin important notes. Up to four notes are selected by pin and keyword overlap. Text workflows omit repository notes.

Usage separates uncached input, cached input and output as reported by the SDK. It excludes unreported or interrupted work. CLI totals are listed separately. Call limits reserve enough calls for the planned review. Token thresholds apply between stages and cannot stop a running call or measure remaining subscription credits.

Atelier stores dashboard tasks, notes, files, verification logs, workflow overrides and terminal runs under ~/.agentflow-local/projects/<path hash>/ by default. Set AGENTFLOW_HOME to use another private directory. This data is unencrypted. Each canonical checkout path has its own history. Moving a checkout changes that key. SQLite may emit an experimental warning.

On first open, existing .agentflow/state/agentflow.db records are copied into local storage. Keep the original files as backups. Older terminal runs remain readable in place. The dashboard reads a project workflows.json until a local override is saved. Only the optional CLI init command creates that project configuration.

### Screenshots, automatic revisions and checks

Paste, drop or attach up to six PNG, JPEG, WebP or UTF-8 text files when creating tasks or requesting another review or revision. Limits are 4 MB per file, 32 KB for text and 8 MB total. Captions travel with the task. Live agents receive the images as local image inputs and text files as prompt context. Remove sensitive content before attaching.

For live editing, choose any allowed paths relative to the repository root, separated by commas. Leave empty to allow the whole project. A file or directory matches exactly or by directory prefix. Atelier checks both sides of renames and discards out-of-scope patches. This restricts accepted Git edits, not what agents can read or processes can do.

Each nonempty developer patch is reconstructed in a disposable checkout for git diff --cached --check. Select available npm test, lint, typecheck or build scripts for additional verification. Only enable scripts you trust. These run as your OS account outside the model sandbox and can have external side effects. The verifier copies installed node_modules if present, disables npm downloads, requires an unchanged package.json and times out each script after three minutes. A large dependency tree can take time and disk space. Logs retain the last 6,000 characters per command. Agents receive a shorter excerpt. No screenshot comparison or browser test is implied by lint passing.

Failed checks prevent approval. In automatic mode they feed back to the developer before review. A rejected review can also trigger another developer pass. Evidence-only rejections pause for verification instead of repeating development. The workflow revision, call and token limits still apply. A manual re-review runs only the reviewer. The dashboard always waits before applying a patch.

## Usage and login

Status checks the bundled Codex CLI login locally. It does not check available credits. If needed, use codex login and choose ChatGPT. A CODEX_API_KEY override blocks live runs. Remove it for just this PowerShell session with Remove-Item Env:CODEX_API_KEY if appropriate. OPENAI_API_KEY is filtered out of child processes. Atelier requires ChatGPT login before each stage and sets forced_login_method to chatgpt and model_provider to openai. It does not change global Codex settings.

Demo runs use local canned responses. Live runs consume Codex usage under your account settings, which may include additional credits. Each stage starts a fresh thread. A default run has three stages and one rejected review can add two more. Stage and token budgets are optional. There is no currency or subscription credit cap. Provider errors stop the workflow without API fallback. Review revisions are separate from any internal Codex retries.

## Live commands

For a single read-only CLI call, use `& $flow ask "Where does the runner check the review budget?"`. This uses the first non-text workflow's execution instructions. A token threshold on a live CLI write automatically enables Git isolation.

```powershell
& $flow run brief "Prepare a decision brief. Pilot had 18 successes and 2 date errors. Launch Monday?"
& $flow run code "Add a health endpoint and tests" --plan
& $flow run code "Add a health endpoint and tests" --write
```

The last command starts a fresh plan and permits edits during execution only. Use a clean branch and review the diff and tests yourself. Direct runs can leave edits after a failure. Add --isolated to keep edits in a temporary clone until acceptance. Approval is a model verdict.

## Control a run from PowerShell

Run these commands at the root of the target repository. The first command uses a live Codex turn. Append --demo to the planning command and replace --write with --demo on resume for a local rehearsal.

```powershell
$draft = & $flow run code "Add a health endpoint and tests" --plan | ConvertFrom-Json
$draft.plan
$draft.checkpoint.file
# Optionally edit the plan field in this JSON file and save it before continuing.
& $flow resume $draft.checkpoint.id --write --interactive --isolated --max-calls 6
```

Resume reads the saved goal and plan, skips planning, and uses the current workflow definition and checkout. Check for changes since planning. A checkpoint can be reused. It does not restore a running thread or partially completed execution. Each invocation gets a fresh budget and CLI flags. Demo checkpoints require --demo on resume.

With --interactive, the terminal displays the stage inputs and waits for y before each execution, review, or auxiliary group, including revisions. Planning after auxiliary reports also requires approval. In isolated mode a final prompt shows the clone path for inspecting changes before applying them. Declining stops the run. Direct writes already made stay in place. These prompts control stages, not individual tool calls.

With --isolated, a live write run requires a clean Git repository root with a commit. Keep .agentflow/ private. A local temporary clone starts at HEAD without untracked files, ignored dependencies, local environment files, or initialized submodules. Choose direct mode when tests require these files. On acceptance Atelier checks the original checkout again and applies an unstaged Git patch including new non-ignored files. It discards the clone on rejection, cancellation at a prompt, or ordinary failure. External side effects cannot be undone. Forced termination can leave a temporary directory behind. Isolation only applies to workspace-write workflows and does not provide a security boundary.

## Monitor progress

Open another terminal at the target root and run the launcher with the dashboard command.

```powershell
& C:\path\to\agentflow\agentflow.cmd dashboard --watch
```

Omit --watch for one snapshot. The terminal shows the latest 15 runs, active stages, calls, reported tokens, and update times. A forcibly interrupted process can leave a stale running status. All CLI runs, including read-only and demo runs, write local metadata in the external workspace runs directory. Plan-only runs also save the goal and plan in plain text there. The runner creates a Git ignore file in this directory. Remove old run files when no longer needed.

## Add extra stages and limits

This example is a complete workflows.json with one named workflow. Merge the checked entry into an existing file to keep other workflows. Replace the example model identifier with one available to your account or omit model to use the SDK default.

```json
{
  "checked": {
    "access": "workspace-write",
    "interactive": true,
    "isolated": true,
    "maxCalls": 10,
    "maxTokens": 100000,
    "maxRevisions": 1,
    "plan": {"provider":"codex","instructions":"Plan the smallest change."},
    "execute": {"provider":"codex","model":"YOUR_MODEL","instructions":"Implement the plan and run tests."},
    "beforeReview": [
      [
        {"name":"tests","provider":"codex","instructions":"Find missing test cases."},
        {"name":"compatibility","provider":"codex","instructions":"Check public API compatibility."}
      ],
      [
        {"name":"summary","provider":"codex","instructions":"Summarize the reports and rank risks."}
      ]
    ],
    "review": {"provider":"codex","instructions":"Check the diff and reports. Reject unresolved defects."}
  }
}
```

Use beforePlan, beforeExecute, or beforeReview to add sequential groups. Within each group up to eight read-only agents run concurrently. Each group sees prior reports for that phase, and the main stage receives all reports for its phase in configuration order. Execution and review groups rerun on revisions. Only the main reviewer returns the verdict. Any role may set model and effort.

--max-calls caps stage invocations including auxiliary agents and revisions. A group must fit in the remaining calls before it starts. --max-tokens checks cumulative SDK input plus output tokens before starting another stage or group. In-flight calls can exceed the threshold. Missing usage stops a token-limited run. Neither limit controls internal Codex retries. CLI limits can tighten configured limits.

## Customize workflows

Copy a workflow under a new name and edit the three instructions. Use provider codex for all stages. The access field controls the workspace.

- text starts in an empty temporary directory with a read-only sandbox and instructions to use supplied text only. This is not a guarantee of filesystem isolation.
- read-only inspects the current repository without editing.
- workspace-write requires --write for live execution. Planning and review stay read-only.

Use trusted projects and Codex configurations only. Web search and workspace sandbox network access are disabled. Configured external tools can have separate permissions. Avoid including secrets.

Older v0.1 provider names are normalized in memory without rewriting files. An old agents execution stage defaults to text and codex execution defaults to workspace-write. To upgrade manually set access explicitly and change all provider values to codex.

Each stage receives the goal. Execution gets the plan, previous attempt and feedback. Review sees the plan and latest output. maxRevisions allows 0 to 3 extra attempts, default 1. Progress goes to stderr and results to stdout. Exit codes are 0 for answered, planned or accepted, 1 for errors and 2 for unresolved review.

## Privacy before publishing

Live requests send instructions, task input and relevant context to Codex. Code workflows can inspect files, including ignored files. Review successful output before sharing it. Shell history, process arguments and Codex session data can contain sensitive text. Never supply credentials as goals. Use a clean working copy with secrets removed.

Only selected environment variables are forwarded. Tools that rely on custom environment variables or proxy settings may need separate configuration. Raw CLI errors are suppressed. This does not redact successful model responses or isolate local Codex configuration.

Keep .agentflow/ private in each target project if workflows contain internal instructions. Check your Git author name and email before committing. Use a public alias and your account's verified noreply address if appropriate.
