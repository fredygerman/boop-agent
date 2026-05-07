#!/usr/bin/env node
import { execSync } from "node:child_process";

function fail(message, details = []) {
  console.error(`\n[guard:postgres-only] ${message}`);
  for (const line of details) console.error(`  - ${line}`);
  process.exit(1);
}

const trackedFiles = execSync("git ls-files", { encoding: "utf8" })
  .split("\n")
  .map((x) => x.trim())
  .filter(Boolean);

const forbiddenFiles = trackedFiles.filter((f) => f.startsWith("apps/api/convex/"));
if (forbiddenFiles.length) {
  fail("Convex source files must not be present in mainline.", forbiddenFiles.slice(0, 20));
}

const grepTargets = trackedFiles.filter((f) =>
  /\.(ts|tsx|js|mjs|cjs|json)$/i.test(f)
  && !f.startsWith("docs/legacy/")
  && !f.includes("convex-legacy-")
  && f !== "scripts/guard-postgres-only.mjs"
);

if (!grepTargets.length) {
  console.log("[guard:postgres-only] ok");
  process.exit(0);
}

const cmd = `rg -n "(from ['\\\"]convex/|import\\s+['\\\"]convex/|apps/api/convex/|npx convex dev|convex/_generated)" ${grepTargets.map((f) => `'${f.replace(/'/g, "'\\''")}'`).join(" ")}`;
let output = "";
try {
  output = execSync(cmd, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
} catch (err) {
  output = String(err.stdout ?? "").trim();
}

if (output) {
  const lines = output.split("\n").filter(Boolean);
  fail("Detected forbidden Convex references.", lines.slice(0, 30));
}

console.log("[guard:postgres-only] ok");
