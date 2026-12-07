import fs from "node:fs";

const reportPath = process.argv[2];
if (!reportPath) throw new Error("Usage: node check-mobile-audit.mjs <npm-audit-json>");
const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
const vulnerabilities = Object.entries(report.vulnerabilities || {});
const allowedBuildOnly = new Map([
  ["image-size", new Set([
    "GHSA-5p2g-fcmc-qvqq",
    "GHSA-w3rx-r6r6-pgpr"
  ])],
]);
const allowedExpoCliTarAdvisories = new Set([
  "GHSA-25mm-r35j-6hgm",
  "GHSA-mhqm-9wj8-w7r4",
  "GHSA-jmj2-9c5q-vw73",
  "GHSA-hqgx-p3r3-2cfg",
  "GHSA-gvrf-jx37-rjv5",
  "GHSA-6wwr-g865-f46r",
  "GHSA-4pf9-5fpx-xmr6",
  "GHSA-3wwj-8j6r-q339",
  "GHSA-98v3-7xjr-fg83",
  "GHSA-wpwg-r92p-fjjh",
  "GHSA-rgjp-p5j7-w36x",
  "GHSA-qv2w-fc3h-pm27",
  "GHSA-p96f-8xj2-g85p",
  "GHSA-mpg7-vg3p-wc3m",
  "GHSA-ffhw-4r4q-5cwv",
  "GHSA-7c32-79xj-j3jp",
  "GHSA-72fp-85cc-g945",
  "GHSA-xm6h-2993-3ch9",
  "GHSA-9hmx-4f52-v64x",
  "GHSA-9239-v992-p74f"
]);
const failures = [];
const accepted = [];
const warnings = [];

for (const [name, item] of vulnerabilities) {
  const advisories = (item.via || []).filter(value => value && typeof value === "object");
  const ids = advisories.flatMap(value => [value.source, value.url]).filter(Boolean).map(String);
  const nodes = (item.nodes || []).map(String);
  if (name === "image-size" && item.severity === "high" &&
      nodes.length > 0 && nodes.every(node => node === "node_modules/image-size") &&
      ids.length > 0 && [...allowedBuildOnly.get(name)].every(allowed => ids.some(id => id.includes(allowed)))) {
    accepted.push({ name, severity: item.severity, advisories: ids, scope: "Metro build-time asset inspection only" });
    continue;
  }



  // Temporary, narrowly scoped exception: Expo SDK 54's CLI uses tar only
  // to unpack the official Expo prebuild template in ephemeral CI. It is not
  // shipped in the app bundle and never processes application/user archives.
  // Reassess immediately when upgrading Expo SDK / @expo/cli.
  const tarAdvisoryIds = ids.filter(id => id.includes("GHSA-"));
  if (name === "tar" && item.severity === "high" &&
      nodes.length > 0 && nodes.every(node => node === "node_modules/expo/node_modules/tar") &&
      tarAdvisoryIds.length === allowedExpoCliTarAdvisories.size &&
      [...allowedExpoCliTarAdvisories].every(allowed => tarAdvisoryIds.some(id => id.includes(allowed)))) {
    accepted.push({ name, severity: item.severity, advisories: tarAdvisoryIds, scope: "Expo SDK 54 CLI prebuild template extraction only; never application/user archives" });
    continue;
  }

  if (item.severity === "critical" || item.severity === "high") {
    failures.push({ name, severity: item.severity, advisories: ids });
  } else {
    warnings.push({ name, severity: item.severity, advisories: ids });
  }
}

console.log(JSON.stringify({
  counts: report.metadata?.vulnerabilities || {},
  acceptedBuildOnlyExceptions: accepted,
  lowerSeverityWarnings: warnings,
  blockingFindings: failures
}, null, 2));

if (accepted.length) {
  console.warn("Accepted narrow build-only exceptions: image-size is used by Metro local asset inspection; tar is confined to Expo SDK 54 CLI prebuild template extraction and must never process application/user archives. Reassess on each Expo SDK upgrade.");
}
if (failures.length) process.exit(1);
console.log("PASS: no unapproved high/critical mobile dependency vulnerabilities.");
