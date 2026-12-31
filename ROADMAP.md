# Atelier product direction

Atelier helps a person decide what to build, coordinate the work and verify the result. The project board stays central. Use contextual drawers for details and keep the prompt, navigation and team diagram stable. Use restrained color with text or symbols, and preserve the illustrated desks.

## Current foundations

1. **Project intelligence.** Knowledge holds Product, Engineering, Design, Decision and Lesson notes. File-linked notes use source hashes. Unlinked notes track Git HEAD unless marked persistent. Stale notes require verification. Each repository task receives up to four ranked notes, each capped at 1,200 characters. Text-only workflows receive no project context.
2. **Product ownership.** Request one improvement at a time. Inspect evidence and assumptions in Ideas. Discuss on the original ticket, decline, or approve the latest proposal for the Manager. Each revision spends one call. The team runs with the saved workflow and specialist settings. Approval to plan and implement in isolation is separate from permission to apply or commit.

The map groups tracked filenames by stem, with directory names for common entry points. Same-named modules may be grouped incorrectly. The first 300 groups are retained with up to 12 source and 12 test paths each. A match does not prove test coverage. The Product Owner sees up to 18 groups and eight recent nonarchived task summaries. Other repository tasks receive up to five matching groups once indexing is enabled. No background model polling. A failed scan should leave the task usable without the map.

The inbox orders suggestions by three times estimated impact plus confidence minus effort, each rated 1–3. Ratings are model estimates. Missing impact sorts last. Prioritization grants no execution authority. Review each proposal for an actual user problem, verifiable evidence, a narrow scope and testable acceptance criteria.

## Implementation checkpoint

- **Reliability and onboarding** — project registration captures local metadata and a proposed profile. Check readiness exercises the installed Codex CLI sandbox against one file and tries a headless local page. Live dashboard repository stages probe their actual working directory before model dispatch. A failed probe can use supplied sources or pause with recovery instructions. Forecasts include the extra calls for one automatic revision. Limits still gate every launch.
- **Intelligence and product ownership** — curated journeys link behavior and acceptance criteria to tracked sources, tests, notes and ticket IDs. Changed links exclude journeys from new retrieval. The index reuses unchanged path memberships while still listing Git paths on refresh. Truncated indexes rebuild. Product reviews receive up to ten declined titles including archived declines. Similarity warnings use title words and require human judgment.
- **Remaining limits** — a successful sample read cannot guarantee every tool or file is accessible. Browser smoke tests only establish local rendering. Running project checks, capturing criterion-specific browser evidence and verifying actual user outcomes remain separate work. Nested manifests indicate possible package boundaries. Profile suggestions are local excerpts and require human review. Context limits are counts and character bounds, with no adaptive token allocation yet.

## Audit and delivery order

The trial used two of five calls before implementation. A three-call route then leaves no retry. A read-only proposal also used to lose implementation settings, pass the full suggestion as the goal and force automatic continuation. The audit found that filename matches, four notes and eight recent events are insufficient for understanding product intent or explaining failures. Revisit these findings after each field trial. Compare the actual prompts, route, stored state and evidence against the UI.

The current slice adds local readiness, a product profile, persistent unlinked notes, a reviewed handoff with a call forecast, patch fingerprints and a transition journal for new events. The drawer still shows a short history. A fingerprint identifies a patch and base. It cannot establish that a criterion passed. The following checks define the target for each milestone. See the checkpoint above for current coverage.

| Order | Area | Acceptance check |
| --- | --- | --- |
| 0 | Reliability | Preserve scope, scripts and pauses across approval. Warn before spending the last revision. Probe actual runtime capabilities and explain fallback or blocked work before dispatch. |
| 1 | Onboarding | Capture audience, goal, priority, success measure and non-goals. Extend checkout and npm inspection with tool versions, project instructions, monorepo boundaries and agent access tests. |
| 2 | Intelligence | Let people curate user journeys linked to files, tests, decisions and tickets. Incrementally update affected links on rename or deletion. Rank context by relevance, freshness and budget. Show why it was included. |
| 3 | Product Owner | Tie suggestions to goals, sources and missing evidence. Compare priority, detect duplicates and remember declines before proposing again. |
| 4 | Planning | Extend the editable objective, criteria, exclusions, paths and checks with risks, dependencies and subtasks. Show owners and verification for each criterion. Require renewed approval for scope expansion. |
| 5 | Verification | Bind check output and optional before/after browser artifacts to the current patch and criterion. Separate passed, failed, unverified and unavailable. Invalidate old proof on revision. |
| 6 | Review | Track severity, location, supporting evidence and resolution per finding. Recheck blocking findings before final approval. |
| 7 | Skills | Separate versioned, reusable procedures from role identity. Declare tools and permissions. Preview deterministic routes and required gates for UI, backend and investigation tasks. |
| 8 | Orchestration | Recover from a durable event journal. Test duplicate delivery, dependencies, bounded retries, capability-aware scheduling and conflicting changes in a merge queue. |
| 9 | Learning | Offer a regression test, lint rule, process change or note after a correction. Let people accept, edit, dismiss, reconcile contradictions and prune stale records. |
| 10 | Evaluation | Compare model cost, retries, approval, regressions and outcomes after release against the product measure. |
| 11 | Integrations | Add opt-in GitHub, CI and provider adapters and scheduled reviews with explicit permissions, budgets and cancellation. |

Keep proactive product reviews opt-in with a separate budget, duplicate detection and a stop control. Defer autonomous merges, unrestricted conversation mining and self-editing rules. Prefer inexpensive local checks and targeted retrieval over extra model calls. Keep runtime data, credentials and customer projects out of framework commits. Sharing curated knowledge must be explicit.

## Evaluation for each milestone

- Use a disposable Git project to test the full path through approval, retries, restart, decline, limits and final review.
- Use synthetic fixtures for project knowledge and idea tests. Check source links, assumptions, duplicate ideas and the effect of adding a verified note. Keep registered projects, their ticket IDs and local state out of the test suite.
- Record calls, input, cached input, output, approvals, revision count and failed checks. Compare similar tasks and count cached input only once. A single trial cannot establish savings.
- Verify Board and List, including narrow screens, keyboard access and scroll stability. Keep essential decisions reachable from the board.
- Update this file and the README when behavior changes. Identify the milestone, user outcome, verification evidence and remaining limitations in each change.

## Design references

[Noodle scheduling](https://github.com/poteto/noodle/blob/main/docs/concepts/scheduling.md) and [events](https://github.com/poteto/noodle/blob/main/docs/concepts/events.md) inform routing. [Brainmaxxing reflection](https://github.com/poteto/brainmaxxing/blob/main/.agents/skills/reflect/SKILL.md) and [knowledge audits](https://github.com/poteto/brainmaxxing/blob/main/.agents/skills/meditate/SKILL.md) inform learning. [Lauren Tan’s talk on verification](https://www.youtube.com/watch?v=O_zcc6Xl12g) informs the preference for regression checks over repeated prompt instructions.
