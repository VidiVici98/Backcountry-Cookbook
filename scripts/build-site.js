const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..');
const sourceDir = path.join(repoRoot, 'site');
const outputDir = path.join(repoRoot, 'dist', 'site');

fs.rmSync(outputDir, { recursive: true, force: true });
fs.mkdirSync(path.dirname(outputDir), { recursive: true });
fs.cpSync(sourceDir, outputDir, { recursive: true });

console.log(`Built static site into ${path.relative(repoRoot, outputDir)}`);
