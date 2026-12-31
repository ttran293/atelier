import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { CodexOptions } from "@openai/codex-sdk";
import { PublicError } from "./core.js";

// Only pass OS, locale and credential-store locations needed by Codex.
const allowed = new Set([
  "PATH", "PATHEXT", "SYSTEMROOT", "WINDIR", "COMSPEC", "PROGRAMFILES",
  "PROGRAMDATA", "APPDATA", "LOCALAPPDATA", "USERPROFILE", "HOMEDRIVE",
  "HOMEPATH", "HOME", "TMPDIR", "TEMP", "TMP", "CODEX_HOME",
  "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS",
  "LANG", "LC_ALL", "LC_CTYPE", "TERM"
]);

// Resolve the CLI from the SDK so the check uses the same installation as exec.
const sdk = createRequire(import.meta.resolve("@openai/codex-sdk"));
export const cli = join(dirname(sdk.resolve("@openai/codex/package.json")), "bin", "codex.js");

function checkLogin(env: Record<string, string>) {
  const result = spawnSync(process.execPath, [cli, "login", "status"], {
    env, encoding: "utf8", timeout: 15000, windowsHide: true
  });
  return result.status === 0 &&
    /^Logged in using ChatGPT\s*$/m.test(result.stdout + "\n" + result.stderr);
}

export function subscriptionOptions(source = process.env, verify = checkLogin): CodexOptions {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined) continue;
    if (/^CODEX_API_KEY$/i.test(key) && value)
      throw new PublicError("CODEX_API_KEY override detected. Unset it in this shell for subscription mode.");
    if (allowed.has(key.toUpperCase())) env[key] = value;
  }
  if (!verify(env)) throw new PublicError("Could not verify ChatGPT login. Run codex login with ChatGPT, then agentflow status.");
  return { env, config: { forced_login_method: "chatgpt", model_provider: "openai" } };
}
