const { PDFDocument } = require("pdf-lib");
const fs = require("fs");
const path = require("path");

const CONFIG_FILE = path.join(__dirname, "..", "config", "merge-pdfs.config.json");
function loadConfig() {
  if (!fs.existsSync(CONFIG_FILE)) {
    throw new Error(`Missing config file: ${CONFIG_FILE}`);
  }

  return JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
}

function resolveProjectPath(filePath) {
  return path.isAbsolute(filePath)
    ? filePath
    : path.join(process.cwd(), filePath);
}

async function mergePdfs(inputFiles, outputFile) {
  const mergedPdf = await PDFDocument.create();

  for (const file of inputFiles) {
    const resolvedFile = resolveProjectPath(file);

    if (!fs.existsSync(resolvedFile)) {
      throw new Error(`Input PDF not found: ${resolvedFile}`);
    }

    console.log(`Adding: ${file}`);

    const bytes = fs.readFileSync(resolvedFile);
    const pdf = await PDFDocument.load(bytes);
    const pages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());

    pages.forEach((page) => mergedPdf.addPage(page));
  }

  const mergedBytes = await mergedPdf.save();
  const resolvedOutput = resolveProjectPath(outputFile);

  fs.mkdirSync(path.dirname(resolvedOutput), { recursive: true });
  fs.writeFileSync(resolvedOutput, mergedBytes);

  const finalSize = fs.statSync(resolvedOutput).size;

  console.log(`Merged ${inputFiles.length} PDF(s).`);
  console.log(`Final PDF: ${(finalSize / 1024 / 1024).toFixed(2)} MB`);
  console.log(`Done: ${resolvedOutput}`);
}

(async () => {
  const config = loadConfig();

  if (!Array.isArray(config.inputFiles) || config.inputFiles.length === 0) {
    throw new Error("Config must include a non-empty inputFiles array.");
  }

  if (!config.outputFile) {
    throw new Error("Config must include outputFile.");
  }

  await mergePdfs(config.inputFiles, config.outputFile);
})().catch((err) => {
  console.error("PDF merge failed:");
  console.error(err);
  process.exit(1);
});