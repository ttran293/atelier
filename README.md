# Agentflow 0.2

Run reusable planning, execution and review workflows with your Codex ChatGPT login. Both code and brief use the Codex SDK. No Agents SDK or API key is required.

## Quick start on Windows

The prepared project folder already has dependencies and compiled code. For a new copy from the zip, install Node.js 22+ and run these commands in the extracted folder.

```powershell
npm.cmd ci
npm.cmd test
```

From that folder, keep a reference to the local launcher. Use the same PowerShell session when switching to a project.

```powershell
$flow = (Resolve-Path .\agentflow.cmd).Path
& $flow status
Set-Location C:\path\to\your-project
& $flow init
& $flow run code "Add a health endpoint" --demo
```

Replace the example path with a trusted Git checkout. Skip init if .agentflow/workflows.json already exists. For a global command, optionally run npm.cmd link from the framework directory and use agentflow.cmd instead of & $flow. On macOS/Linux use node /path/to/agentflow/dist/cli.js.

## Usage and login

Status checks the bundled Codex CLI login locally. It does not check available credits. If needed, use codex login and choose ChatGPT. A CODEX_API_KEY override blocks live runs. Remove it for just this PowerShell session with Remove-Item Env:CODEX_API_KEY if appropriate. OPENAI_API_KEY is filtered out of child processes. Agentflow requires ChatGPT login before each stage and sets forced_login_method to chatgpt and model_provider to openai. It does not change global Codex settings.

Demo runs use local canned responses. Live runs consume Codex usage under your account settings, which may include additional credits. Agentflow has no spending cap. Each stage starts a fresh thread. A normal run has three stages and one rejected review can add two more. Provider errors stop the workflow without API fallback. Review revisions are separate from any internal Codex retries.

## Live commands

```powershell
& $flow run brief "Prepare a decision brief. Pilot had 18 successes and 2 date errors. Launch Monday?"
& $flow run code "Add a health endpoint and tests" --plan
& $flow run code "Add a health endpoint and tests" --write
```

The last command starts a fresh plan and permits edits during execution only. Use a clean branch and review the diff and tests yourself. No rollback or isolated worktree is provided. A failed run may leave edits. Approval is a model verdict.

## Customize .agentflow/workflows.json

Copy a workflow under a new name and edit the three instructions. Use provider codex for all stages. The access field controls the workspace.

- text starts in an empty temporary directory with a read-only sandbox and instructions to use supplied text only. This is not a guarantee of filesystem isolation.
- read-only inspects the current repository without editing.
- workspace-write requires --write for live execution. Planning and review stay read-only.

Use trusted projects and Codex configurations only. Web search and workspace sandbox network access are disabled. Configured external tools can have separate permissions. Avoid including secrets.

Older v0.1 provider names are normalized in memory without rewriting files. An old agents execution stage defaults to text and codex execution defaults to workspace-write. To upgrade manually set access explicitly and change all provider values to codex.

Each stage receives the goal. Execution gets the plan, previous attempt and feedback. Review sees the plan and latest output. maxRevisions allows 0 to 3 extra attempts, default 1. Progress goes to stderr and results to stdout. Exit codes are 0 for planned or accepted, 1 for errors and 2 for unresolved review.

## Privacy before publishing

Live requests send instructions, task input and relevant context to Codex. Code workflows can inspect files, including ignored files. Review successful output before sharing it. Shell history, process arguments and Codex session data can contain sensitive text. Never supply credentials as goals. Use a clean working copy with secrets removed.

Only selected environment variables are forwarded. Tools that rely on custom environment variables or proxy settings may need separate configuration. Raw CLI errors are suppressed. This does not redact successful model responses or isolate local Codex configuration.

Keep .agentflow/ private in each target project if workflows contain internal instructions. Check your Git author name and email before committing. Use a public alias and your account's verified noreply address if appropriate.
