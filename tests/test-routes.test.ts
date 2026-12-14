import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { parse } from "yaml";

it("documents root, starter and changed-node test routes separately", () => {
  const page = readFileSync("docs/TESTABILITY.md", "utf8");
  const { jobs } = parse(readFileSync(".github/workflows/ci.yml", "utf8"));
  for (const job of ["verify", "starter", "node-tests"]) {
    expect(jobs).toHaveProperty(job);
    expect(page).toContain(`\`${job}\` job`);
  }
  const nodeTests = page
    .split("\n")
    .find((line) => line.startsWith("- **Node tests.**"));
  expect(nodeTests).toContain("npm test --ignore-scripts");
  expect(nodeTests).toMatch(/Python agents .*pytest/);
  expect(nodeTests).toMatch(/Python functions .*standalone scripts/);
  expect(nodeTests).toMatch(/Connectors .*syntax check/);
  expect(page).toMatch(/without a .*top-level test are skipped/);
  expect(page).toContain("tests/connector-contracts.test.ts");
  expect(page).toContain("The root suite runs with `npm test`");
});
