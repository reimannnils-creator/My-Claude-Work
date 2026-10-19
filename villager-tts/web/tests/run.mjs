// Test runner:  node web/tests/run.mjs [--golden] [--unit]   (default: both)
// Exit code 1 if anything fails.

import { Report } from "./lib.mjs";
import { runGolden } from "./golden.mjs";
import { runUnit } from "./unit.mjs";

const args = new Set(process.argv.slice(2));
const wantGolden = args.has("--golden") || !args.has("--unit");
const wantUnit = args.has("--unit") || !args.has("--golden");

const t0 = performance.now();
const reports = [];
if (wantUnit) {
  console.log("=== Unit-Tests ===");
  reports.push(["Unit-Tests", await runUnit(new Report("unit"))]);
}
if (wantGolden) {
  console.log("\n=== Golden-Tests (Vergleich mit Python, golden.json) ===");
  reports.push(["Golden-Tests", await runGolden(new Report("golden"))]);
}

console.log("\n=== Zusammenfassung ===");
let failed = 0;
for (const [name, r] of reports) {
  console.log(`${name}: ${r.passed} OK, ${r.failed} FAIL`);
  failed += r.failed;
  for (const f of r.failures) console.log(`   FAIL: ${f}`);
}
console.log(`${failed === 0 ? "ALLES GRÜN" : failed + " FEHLER"} (${((performance.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(failed === 0 ? 0 : 1);
