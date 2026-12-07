import fs from "node:fs";

const config = JSON.parse(fs.readFileSync("app.json", "utf8")).expo;
const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));

const checks = [
  ["app name", config.name === "ALPINOSS"],
  ["app slug", config.slug === "alpinoss"],
  ["Android application ID", config.android?.package === "com.alpinoss.app"],
  ["semantic app version", /^\d+\.\d+\.\d+$/.test(config.version || "")],
  ["positive Android versionCode", Number.isInteger(config.android?.versionCode) && config.android.versionCode > 0],
  ["payment live mode disabled", config.extra?.paymentsLive === false],
  ["no Android runtime permissions declared", Array.isArray(config.android?.permissions) && config.android.permissions.length === 0],
  ["Expo SDK 54 dependency", /^~54\./.test(pkg.dependencies?.expo || "")],
  ["React Native dependency present", typeof pkg.dependencies?.["react-native"] === "string"],
  ["secure storage dependency present", typeof pkg.dependencies?.["expo-secure-store"] === "string"]
];

let failed = false;
for (const [label, passed] of checks) {
  console.log(`${passed ? "PASS" : "FAIL"} ${label}`);
  if (!passed) failed = true;
}
if (failed) process.exitCode = 1;
