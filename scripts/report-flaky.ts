#!/usr/bin/env bun
/**
 * Lists the tests that failed and then passed on a retry, from Playwright's
 * JSON report. Retries keep CI green through a flake, which also hides it, so
 * CI prints each one as a warning and in the job summary.
 */
import { appendFile } from "node:fs/promises";

interface Suite {
  title: string;
  specs?: { title: string; file: string; line: number; tests: { status: string; projectName: string }[] }[];
  suites?: Suite[];
}

const path = process.argv[2] ?? "test-results/report.json";
if (!(await Bun.file(path).exists())) {
  console.log(`report-flaky: no report at ${path}`);
  process.exit(0);
}
const report = (await Bun.file(path).json()) as { suites: Suite[] };

const flaky: string[] = [];
const walk = (suite: Suite) => {
  for (const spec of suite.specs ?? []) {
    for (const test of spec.tests) {
      if (test.status === "flaky") flaky.push(`[${test.projectName}] ${spec.file}:${spec.line} ${spec.title}`);
    }
  }
  suite.suites?.forEach(walk);
};
report.suites.forEach(walk);

console.log(`report-flaky: ${flaky.length} flaky`);
for (const line of flaky) console.log(`::warning title=Flaky test::${line}`);
if (process.env.GITHUB_STEP_SUMMARY && flaky.length) {
  await appendFile(
    process.env.GITHUB_STEP_SUMMARY,
    `### ${flaky.length} flaky test(s) passed only on retry\n\n${flaky.map((line) => `- ${line}`).join("\n")}\n`,
  );
}
