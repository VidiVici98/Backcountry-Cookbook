/**
 * release-status.js
 *
 * Inspects the current state of a release for a given profile and reports
 * what exists, what is missing, what is consistent, and what step to run next.
 *
 * Does not modify any files. Safe to run at any time.
 *
 * Usage:
 *   node scripts/release-status.js [--profile=<name>]
 *
 * Options:
 *   --profile=<name>   Export profile to check (default: digital)
 */

"use strict";

const crypto = require("crypto");
const fs     = require("fs");
const path   = require("path");
const { PDFDocument } = require("pdf-lib");

const {
  resolveReleaseIdentity,
  resolveReleaseDir,
  loadReleaseConfig,
} = require("./release-identity");

const EXPORT_CONFIG_FILE = path.join(__dirname, "..", "config", "export-pdf.config.json");

function loadExportConfig() {
  try {
    return JSON.parse(fs.readFileSync(EXPORT_CONFIG_FILE, "utf8"));
  } catch {
    return {};
  }
}

function computeSHA256File(filePath) {
  const bytes = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

function tag(value, trueLabel, falseLabel) {
  return value ? trueLabel : falseLabel;
}

function pad(label, value, width) {
  return `  ${label.padEnd(width || 18)}${value}`;
}

// Determine the single most useful next command to run, given current state.
function recommendNextStep(state, profile) {
  if (!state.pdfExists)        return `npm run export:pdf`;
  if (!state.manifestExists)   return `npm run release:manifest -- --profile=${profile}`;
  if (state.checksumMismatch)  return `npm run release:manifest -- --profile=${profile}  (PDF changed since manifest was generated)`;
  if (!state.attributionDone)  return `npm run release:embed -- --profile=${profile}`;
  if (!state.metadataPresent)  return `npm run apply:metadata:${profile}`;
  if (state.validationStatus === "pending" || state.validationStatus === null)
    return `npm run release:validate -- --profile=${profile}`;
  if (state.validationStatus === "failed")
    return `npm run release:validate -- --profile=${profile}  (review failures)`;
  if (state.validationStatus === "valid" || state.validationStatus === "valid-with-warnings")
    return "Release appears complete. Ready to distribute.";
  return `npm run release:validate -- --profile=${profile}`;
}

(async () => {
  const args       = process.argv.slice(2);
  const profileArg = args.find((a) => a.startsWith("--profile="));
  const profile    = profileArg ? profileArg.split("=")[1] : "digital";

  const config      = loadReleaseConfig();
  const releasesDir = path.resolve(process.cwd(), config.releasesDir || "releases");
  const identity    = resolveReleaseIdentity(profile);
  const exportConfig = loadExportConfig();
  const exportDir   = path.join(process.cwd(), exportConfig.outputDir || "exports");
  const exportFile  = exportConfig.outputFile || "book.pdf";

  const pdfPath      = path.join(exportDir, exportFile);
  const releaseBase  = resolveReleaseDir(identity.semanticVersion, profile, releasesDir);
  const manifestPath = path.join(releaseBase, "manifests", "release-manifest.json");

  const SEP  = "═".repeat(62);
  const LINE = "─".repeat(62);

  console.log("\n" + SEP);
  console.log(`  Release Status — ${profile}`);
  console.log(SEP + "\n");
  console.log(pad("Release ID:", identity.releaseId));
  console.log(pad("Version:",    identity.semanticVersion));
  console.log(pad("Channel:",    identity.releaseChannel));
  console.log(pad("Build:",      identity.buildNumber));

  // --- Collect state ---
  const state = {
    pdfExists:         false,
    pdfSizeMb:         null,
    manifestExists:    false,
    checksumMismatch:  false,
    attributionDone:   false,
    attributionDate:   null,
    metadataPresent:   false,
    metadataAuthor:    null,
    metadataTitle:     null,
    validationStatus:  null,
    lastValidated:     null,
    manifestReleaseId: null,
    schemaVersion:     null,
  };

  // --- Artifact ---
  console.log("\n" + LINE);
  console.log("  Artifact");
  console.log(LINE + "\n");
  console.log(pad("PDF path:", path.relative(process.cwd(), pdfPath)));

  if (fs.existsSync(pdfPath)) {
    state.pdfExists = true;
    state.pdfSizeMb = (fs.statSync(pdfPath).size / 1024 / 1024).toFixed(2);
    console.log(pad("PDF:", `[EXISTS]  ${state.pdfSizeMb} MB`));
  } else {
    console.log(pad("PDF:", "[MISSING]  → run: npm run export:pdf"));
  }

  // --- Provenance ---
  console.log("\n" + LINE);
  console.log("  Provenance");
  console.log(LINE + "\n");
  console.log(pad("Manifest:", path.relative(process.cwd(), manifestPath)));

  let manifest = null;
  if (fs.existsSync(manifestPath)) {
    state.manifestExists = true;
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      state.manifestReleaseId = manifest.releaseId;
      state.schemaVersion     = manifest.manifestSchemaVersion;
      state.validationStatus  = manifest.validationStatus || null;
      state.lastValidated     = manifest.lastValidated    || null;
      state.attributionDate   = manifest.attributionEmbeddedAt || null;
      state.attributionDone   = !!manifest.attributionEmbeddedAt;

      console.log(pad("Manifest:", "[EXISTS]"));
      if (state.schemaVersion) {
        console.log(pad("Schema version:", state.schemaVersion));
      }
      if (manifest.releaseId !== identity.releaseId) {
        console.log(pad("Release ID match:", `[MISMATCH]  manifest="${manifest.releaseId}"  config="${identity.releaseId}"`));
      } else {
        console.log(pad("Release ID match:", "[CONSISTENT]"));
      }
    } catch (err) {
      console.log(pad("Manifest:", `[CORRUPT]  ${err.message}`));
    }
  } else {
    console.log(pad("Manifest:", `[MISSING]`));
  }

  // Checksum
  if (state.pdfExists && manifest?.outputChecksum?.sha256) {
    const actualHash   = computeSHA256File(pdfPath);
    const expectedHash = manifest.outputChecksum.sha256;
    if (actualHash === expectedHash) {
      console.log(pad("Checksum:", "[CONSISTENT]  SHA-256 matches manifest"));
    } else {
      state.checksumMismatch = true;
      console.log(pad("Checksum:", "[MISMATCH]  PDF was modified after manifest was generated"));
    }
  } else if (state.manifestExists && !manifest?.outputChecksum?.sha256) {
    console.log(pad("Checksum:", "[MISSING]  not recorded in manifest"));
  } else if (!state.manifestExists) {
    console.log(pad("Checksum:", "[UNKNOWN]  no manifest"));
  }

  // Attribution
  if (state.attributionDone) {
    console.log(pad("Attribution:", `[EMBEDDED]  ${state.attributionDate}`));
  } else if (state.manifestExists) {
    console.log(pad("Attribution:", "[NOT EMBEDDED]"));
  } else {
    console.log(pad("Attribution:", "[UNKNOWN]  no manifest"));
  }

  // Validation status
  if (state.validationStatus) {
    const vLine = state.lastValidated
      ? `${state.validationStatus}  (last checked: ${state.lastValidated})`
      : state.validationStatus;
    console.log(pad("Validation:", vLine));
  } else if (state.manifestExists) {
    console.log(pad("Validation:", "pending"));
  } else {
    console.log(pad("Validation:", "[UNKNOWN]  no manifest"));
  }

  // --- PDF Metadata ---
  console.log("\n" + LINE);
  console.log("  PDF Metadata");
  console.log(LINE + "\n");

  if (state.pdfExists) {
    try {
      const pdfBytes = fs.readFileSync(pdfPath);
      const pdfDoc   = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
      const author   = pdfDoc.getAuthor() || "";
      const title    = pdfDoc.getTitle()  || "";
      state.metadataPresent = !!author;
      state.metadataAuthor  = author;
      state.metadataTitle   = title;
      console.log(pad("Author:", author ? `[PRESENT]  ${author}` : "[MISSING]"));
      console.log(pad("Title:",  title  ? `[PRESENT]  ${title.slice(0, 50)}${title.length > 50 ? "..." : ""}` : "[MISSING]"));
    } catch (err) {
      console.log(pad("Metadata:", `[ERROR]  ${err.message}`));
    }
  } else {
    console.log(pad("Metadata:", "[UNKNOWN]  PDF missing"));
  }

  // --- Recommendation ---
  const nextStep = recommendNextStep(state, profile);
  console.log("\n" + SEP);
  console.log("  Next recommended step:");
  console.log(`  ${nextStep}`);
  console.log(SEP + "\n");
})();
