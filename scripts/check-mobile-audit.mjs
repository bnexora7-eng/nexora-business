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
  ["tar", new Set([
    "GHSA-25mm-r35j-6hgm"
  ])]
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
  if (name === "tar" && item.severity === "high" &&
      nodes.length > 0 && nodes.every(node => node === "node_modules/expo/node_modules/tar") &&
      ids.some(id => id.includes("GHSA-25mm-r35j-6hgm"))) {
    accepted.push({ name, severity: item.severity, advisories: ids, scope: "Expo SDK 54 CLI prebuild tooling only; not shipped in the Android app" });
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
  console.warn("Accepted narrow build-only exceptions: image-size is used by Metro for local asset inspection; tar remains isolated to Expo SDK 54 prebuild tooling because tar 8 changes the extraction API used by prebuild. The audit exception applies only when every affected tar node is nested under Expo; it is not shipped in the Android app. Reassess before each Expo SDK upgrade.");
}
if (failures.length) process.exit(1);
console.log("PASS: no unapproved high/critical mobile dependency vulnerabilities.");
