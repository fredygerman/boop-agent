#!/usr/bin/env tsx
import { spawnSync } from "node:child_process";

function run(label: string, cmd: string, args: string[]) {
  const result = spawnSync(cmd, args, { stdio: "inherit", shell: false });
  if (result.status !== 0) {
    console.error(`[deprecation-gate] failed at ${label}`);
    process.exit(result.status ?? 1);
  }
}

function main() {
  console.log("[deprecation-gate] validating convex historical migration");
  run("migrate:convex:validate", "pnpm", ["migrate:convex:validate"]);

  console.log("[deprecation-gate] checking no convex imports/files");
  run("guard:no-convex", "pnpm", ["guard:no-convex"]);

  console.log("[deprecation-gate] running typecheck");
  run("typecheck", "pnpm", ["typecheck"]);

  console.log("[deprecation-gate] PASS");
}

main();
