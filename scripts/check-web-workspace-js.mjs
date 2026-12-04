import fs from "node:fs";
import vm from "node:vm";

const htmlPath = new URL("../app/index.html", import.meta.url);
const html = fs.readFileSync(htmlPath, "utf8");
const scripts = [...html.matchAll(/<script\\b[^>]*>([\\s\\S]*?)<\\/script>/gi)];

if (scripts.length === 0) {
  throw new Error("No inline JavaScript blocks found in app/index.html");
}

scripts.forEach((match, index) => {
  new vm.Script(match[1], { filename: `app/index.html:inline-script-${index + 1}` });
});

console.log(`Validated ${scripts.length} inline JavaScript block(s) in app/index.html.`);
