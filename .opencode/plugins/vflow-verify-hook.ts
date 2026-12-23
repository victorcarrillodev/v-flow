// OpenCode verification plugin: runs V-Flow's deterministic verifier on session idle.
// Invokes scripts/hooks/verify-task.sh and surfaces APPROVED / REJECTED status.

import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

interface OpenCodeEvent {
  type?: string;
}

interface PluginContext {
  directory?: string;
}

export default async function vflowVerifyPlugin(ctx: PluginContext) {
  const cwd = ctx.directory ?? process.cwd();

  return {
    event: async ({ event }: { event: OpenCodeEvent }) => {
      if (event?.type !== "session.idle") {
        return;
      }
      try {
        const { stdout } = await execFileAsync(
          "bash",
          ["scripts/hooks/verify-task.sh"],
          { cwd, timeout: 180_000 },
        );
        if (stdout.trim()) {
          console.log(`[vflow-verify] ${stdout.trim()}`);
        }
      } catch (error: unknown) {
        const err = error as { stdout?: string; stderr?: string; message?: string };
        const detail = (err.stdout || err.stderr || err.message || "Verification REJECTED").trim();
        console.error(`[vflow-verify] REJECTED:\n${detail}`);
      }
    },
  };
}
