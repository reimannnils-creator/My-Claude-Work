// Test runner:  node web/tests/run.mjs [--golden] [--unit]   (default: both)
// Exit code 1 if anything fails.

import { Report } from "./lib.mjs";
import { syncFit } from "../sync_fit.mjs";
import { runGolden } from "./golden.mjs";
import { runUnit } from "./unit.mjs";

const args = new Set(process.argv.slice(2));
const wantGolden = args.has("--golden") || !args.has("--unit");
const wantUnit = args.has("--unit") || !args.has("--golden");

const t0 = performance.now();
const reports = [];

// The Python side keeps per-take event refinements in villagertts/event_fit.json; the port embeds
// a copy (src/event_fit.js). A stale copy would make every event comparison fail confusingly.
{
  console.log("=== Synchronisation ===");
  const r = new Report("sync");
  const stale = syncFit({ check: true });
  r.check("event_fit.js entspricht villagertts/event_fit.json", !stale.changed,
    stale.changed ? "VERALTET - `node web/sync_fit.mjs` ausführen" : `${stale.entries} Takes mit Overrides`);
  reports.push(["Synchronisation", r]);
}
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
