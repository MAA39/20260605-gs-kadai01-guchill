const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const publicDir = path.join(root, "public");
const docsDir = path.join(root, "docs");

function copyRecursive(source, target) {
  const stat = fs.statSync(source);
  if (stat.isDirectory()) {
    fs.mkdirSync(target, { recursive: true });
    for (const entry of fs.readdirSync(source)) {
      copyRecursive(path.join(source, entry), path.join(target, entry));
    }
    return;
  }
  fs.copyFileSync(source, target);
}

fs.mkdirSync(docsDir, { recursive: true });
for (const entry of fs.readdirSync(publicDir)) {
  copyRecursive(path.join(publicDir, entry), path.join(docsDir, entry));
}
fs.writeFileSync(path.join(docsDir, ".nojekyll"), "");
console.log(`Copied static site to ${docsDir}`);
