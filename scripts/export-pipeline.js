"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { spawnSync, spawn } = require("child_process");
const { PDFDocument } = require("pdf-lib");

const {
  resolveReleaseIdentity,
  resolveReleaseDir,
  loadReleaseConfig,
} = require("./release-identity");

const ROOT = process.cwd();
const EXPORT_CONFIG_FILE = path.join(ROOT, "config", "export-pdf.config.json");
const METADATA_CONFIG_FILE = path.join(ROOT, "config", "pdf-metadata.json");
const PDFCPU_CANDIDATES = [
  path.join(ROOT, "scripts", "pdfcpu"),
  path.join(ROOT, "bin", "pdfcpu"),
  path.join(process.env.HOME || "", "go", "bin", "pdfcpu"),
  "pdfcpu",
];
let aptUpdated = false;
const AUTO_INSTALL_DEPS = process.env.PDF_AUTO_INSTALL_DEPS !== "false";

function log(stage, message) {
  console.log(`[${stage}] ${message}`);
}

function fail(stage, message) {
  console.error(`[${stage}] ${message}`);
  process.exit(1);
}

function loadJSON(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`${label} not found: ${filePath}`);
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    throw new Error(`Could not parse ${label}: ${err.message}`);
  }
}

function parseArgs(argv) {
  const args = {
    profile: null,
    pages: null,
    fast: false,
    noOptimize: false,
    noBake: false,
    validateOnly: false,
  };

  for (const arg of argv) {
    if (arg.startsWith("--profile=")) {
      args.profile = arg.split("=")[1] || "digital";
    } else if (arg.startsWith("--pages=")) {
      args.pages = arg.split("=")[1] || null;
    } else if (arg === "--fast") {
      args.fast = true;
    } else if (arg === "--no-optimize") {
      args.noOptimize = true;
    } else if (arg === "--no-bake") {
      args.noBake = true;
    } else if (arg === "--validate-only") {
      args.validateOnly = true;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "Usage: npm run export -- [options]",
          "",
          "Options:",
          "  --profile=<name>    Release profile (default: config profile)",
          "  --pages=<range>     Page range override, e.g. 1-40 or 12",
          "  --fast              Shortcut for --no-optimize --no-bake",
          "  --no-optimize       Disable Ghostscript optimization pass",
          "  --no-bake           Disable baked-art pass",
          "  --validate-only     Run validation checks only",
        ].join("\n")
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  return args;
}

function parsePagesRange(value) {
  if (!value) return null;
  const m = String(value).trim().match(/^(\d+)(?:-(\d+))?$/);
  if (!m) throw new Error(`Invalid --pages value "${value}". Use N or N-M.`);
  const start = Number(m[1]);
  const end = m[2] ? Number(m[2]) : start;
  if (start < 1 || end < 1 || end < start) {
    throw new Error(`Invalid --pages range "${value}".`);
  }
  return { start, end };
}

function commandExists(cmd, args = ["--version"]) {
  const result = spawnSync(cmd, args, { stdio: "pipe" });
  return !result.error;
}

function findPdfcpu() {
  for (const candidate of PDFCPU_CANDIDATES) {
    const result = spawnSync(candidate, ["version"], { stdio: "pipe" });
    if (!result.error && result.status === 0) return candidate;
  }
  return null;
}

function runCommand(command, args, stage) {
  const joined = `${command} ${args.join(" ")}`;
  log(stage, joined);
  const result = spawnSync(command, args, {
    cwd: ROOT,
    stdio: "inherit",
    env: process.env,
  });
  return !result.error && result.status === 0;
}

function tryAptInstall(packageName, stage) {
  if (!AUTO_INSTALL_DEPS || !commandExists("apt-get", ["--version"])) {
    return false;
  }
  const aptPrefix = commandExists("sudo", ["--version"]) ? ["sudo", "apt-get"] : ["apt-get"];
  const aptCommand = aptPrefix[0];
  const aptArgsPrefix = aptPrefix.slice(1);
  if (!aptUpdated) {
    aptUpdated = runCommand(aptCommand, [...aptArgsPrefix, "update"], stage);
    if (!aptUpdated) return false;
  }
  return runCommand(aptCommand, [...aptArgsPrefix, "install", "-y", packageName], stage);
}

function ensureGhostscriptAvailable() {
  if (commandExists("gs", ["--version"])) return true;
  log("DEPS", "Ghostscript not found. Attempting auto-install...");
  return tryAptInstall("ghostscript", "DEPS") && commandExists("gs", ["--version"]);
}

function ensurePdfcpuAvailable() {
  if (findPdfcpu()) return true;
  log("DEPS", "pdfcpu not found. Attempting auto-install...");
  if (tryAptInstall("pdfcpu", "DEPS") && findPdfcpu()) return true;

  if (!AUTO_INSTALL_DEPS || !commandExists("go", ["version"])) {
    return false;
  }
  const goInstallOk = runCommand(
    "go",
    ["install", "github.com/pdfcpu/pdfcpu/cmd/pdfcpu@latest"],
    "DEPS"
  );
  return goInstallOk && !!findPdfcpu();
}

function runNpmScript(scriptName, scriptArgs = [], envOverrides = null, stage = "RUN") {
  const cmd = ["run", scriptName];
  if (scriptArgs.length > 0) cmd.push("--", ...scriptArgs);
  log(stage, `npm ${cmd.join(" ")}`);
  const result = spawnSync("npm", cmd, {
    cwd: ROOT,
    stdio: "inherit",
    env: envOverrides ? { ...process.env, ...envOverrides } : process.env,
  });
  if (result.status !== 0) {
    throw new Error(`Command failed (exit ${result.status}): npm ${cmd.join(" ")}`);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function disableBookmarksForRun(metadataConfig, reason) {
  if ((metadataConfig.build || {}).applyBookmarks === false) {
    return metadataConfig;
  }
  log("BOOKMARKS", reason);
  return {
    ...metadataConfig,
    build: { ...(metadataConfig.build || {}), applyBookmarks: false },
  };
}

function computeSHA256File(filePath) {
  const bytes = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

async function runValidationChecks({
  profile,
  exportConfig,
  metadataConfig,
}) {
  log("VALIDATE", "Running deterministic release checks...");

  const outputDir = path.join(ROOT, exportConfig.outputDir || "exports");
  const outputFile = exportConfig.outputFile || "book.pdf";
  const pdfPath = path.join(outputDir, outputFile);

  const releaseConfig = loadReleaseConfig();
  const releasesDir = path.resolve(ROOT, releaseConfig.releasesDir || "releases");
  const identity = resolveReleaseIdentity(profile);
  const manifestPath = path.join(
    resolveReleaseDir(identity.semanticVersion, profile, releasesDir, "manifests"),
    "release-manifest.json"
  );
  const checksumPath = path.join(
    resolveReleaseDir(identity.semanticVersion, profile, releasesDir, "checksums"),
    `${path.basename(outputFile, ".pdf")}.sha256`
  );
  const pageMapPath = path.join(ROOT, "docs", "pdf-page-map.json");
  const indexOutputs = [
    path.join(ROOT, "data", "indexes", "recipe-index.json"),
    path.join(ROOT, "data", "indexes", "diy-index.json"),
    path.join(ROOT, "data", "indexes", "reference-index.json"),
  ];

  const failures = [];
  const checks = [];
  const check = (ok, label, detail = "") => {
    const line = `${ok ? "[PASS]" : "[FAIL]"} ${label}${detail ? `: ${detail}` : ""}`;
    checks.push(line);
    if (!ok) failures.push(line);
  };

  check(fs.existsSync(pdfPath), "Exported PDF exists", path.relative(ROOT, pdfPath));
  check(fs.existsSync(pageMapPath), "Page map exists", path.relative(ROOT, pageMapPath));
  for (const idx of indexOutputs) {
    check(fs.existsSync(idx), "Index artifact exists", path.relative(ROOT, idx));
  }
  check(fs.existsSync(manifestPath), "Manifest exists", path.relative(ROOT, manifestPath));
  check(fs.existsSync(checksumPath), "Checksum file exists", path.relative(ROOT, checksumPath));

  if (fs.existsSync(pdfPath) && fs.existsSync(manifestPath)) {
    const manifest = loadJSON(manifestPath, "release manifest");
    const actualHash = computeSHA256File(pdfPath);
    const manifestHash = manifest.outputChecksum?.sha256 || "";
    check(!!manifestHash, "Manifest checksum recorded");
    check(actualHash === manifestHash, "Manifest hash matches PDF");

    const pdfDoc = await PDFDocument.load(fs.readFileSync(pdfPath), {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    const pageCount = pdfDoc.getPageCount();
    check(
      manifest.pageCount === null || manifest.pageCount === pageCount,
      "Page count consistent",
      `manifest=${manifest.pageCount}, pdf=${pageCount}`
    );

    const title = pdfDoc.getTitle() || "";
    const author = pdfDoc.getAuthor() || "";
    const pdfMetadata = [
      title,
      author,
      pdfDoc.getSubject() || "",
      pdfDoc.getKeywords() || "",
      pdfDoc.getCreator() || "",
      pdfDoc.getProducer() || "",
    ];
    if (profile === "print") {
      check(pdfMetadata.every((value) => !value.trim()), "Print PDF metadata absent");
    } else {
      check(title.trim().length > 0, "PDF title metadata present");
      check(author.trim().length > 0, "PDF author metadata present");
    }

    if (profile === "print") {
      check(!manifest.attributionEmbeddedAt, "Print PDF has no invisible attribution layer");
    } else if (manifest.attributionEmbeddedAt) {
      check(true, "Attribution embedding recorded in manifest");
    } else {
      checks.push("[WARN] Attribution embedding timestamp missing in manifest (continuing).");
    }
    check(Object.prototype.hasOwnProperty.call(manifest, "gitCommitHash"), "Manifest includes git commit field");
    check(Object.prototype.hasOwnProperty.call(manifest, "rendererVersion"), "Manifest includes renderer version");
    check(Object.prototype.hasOwnProperty.call(manifest, "exportSettings"), "Manifest includes export settings snapshot");
    check(Object.prototype.hasOwnProperty.call(manifest, "pageRange"), "Manifest includes page range snapshot");
  }

  const applyBookmarks = (metadataConfig.build || {}).applyBookmarks !== false;
  if (applyBookmarks && fs.existsSync(pdfPath)) {
    const pdfcpu = findPdfcpu();
    check(!!pdfcpu, "pdfcpu available for bookmark validation");
    if (pdfcpu) {
      const listResult = spawnSync(pdfcpu, ["bookmarks", "list", pdfPath], { stdio: "pipe" });
      const out = (listResult.stdout || "").toString("utf8");
      const err = (listResult.stderr || "").toString("utf8");
      const ok = listResult.status === 0 && !/\bno bookmarks?\b/i.test(`${out}\n${err}`);
      check(ok, "Bookmarks present in final PDF");
    }
  }

  for (const line of checks) {
    log("VALIDATE", line);
  }

  if (failures.length > 0) {
    throw new Error(`Validation failed with ${failures.length} issue(s).`);
  }

  log("VALIDATE", "All validation checks passed.");
}

(async () => {
  const cli = parseArgs(process.argv.slice(2));
  const pageRangeOverride = parsePagesRange(cli.pages);

  log("CONFIG", "Loading export config...");
  const exportConfig = loadJSON(EXPORT_CONFIG_FILE, "export config");
  const metadataConfig = loadJSON(METADATA_CONFIG_FILE, "PDF metadata config");

  // Resolve active export profile and apply profile-specific build settings
  const exportProfile = cli.profile || exportConfig.profile || "digital";
  cli.profile = exportProfile;
  const profileBuildSettings = ((metadataConfig.buildProfiles || {})[exportProfile] || {});
  if (Object.keys(profileBuildSettings).length > 0) {
    log("PROFILE", `Using export profile "${exportProfile}" with build settings: ${JSON.stringify(profileBuildSettings)}`);
    metadataConfig.build = {
      ...(metadataConfig.build || {}),
      ...profileBuildSettings,
    };
  } else if (exportProfile !== "digital") {
    log("PROFILE", `Export profile "${exportProfile}" requested but not found in buildProfiles; using default build settings.`);
  }

  const optimizeEnabledByDefault = exportConfig.optimize !== false;
  const bakedEnabledByDefault = exportConfig.bakedArt === true;
  const optimizeEnabled = !(cli.fast || cli.noOptimize) && optimizeEnabledByDefault;
  const bakedEnabled = !(cli.fast || cli.noBake) && bakedEnabledByDefault;

  const ghostscriptAvailable = !optimizeEnabled || ensureGhostscriptAvailable();
  if (optimizeEnabled && !ghostscriptAvailable) {
    log("DEPS", "Ghostscript install unavailable. Continuing with optimization disabled.");
  }

  const bookmarkBuildEnabled = (metadataConfig.build || {}).applyBookmarks !== false;
  const pdfcpuAvailable = !bookmarkBuildEnabled || ensurePdfcpuAvailable();
  if (bookmarkBuildEnabled && !pdfcpuAvailable) {
    log("DEPS", "pdfcpu install unavailable. Continuing with bookmark stage disabled.");
    Object.assign(metadataConfig, disableBookmarksForRun(metadataConfig, "Disabled bookmarks for this run."));
  }

  const envOverrides = {
    PDF_STRIP_METADATA: exportProfile === "print" ? "true" : "false",
  };
  if (pageRangeOverride) {
    // export-pdf.js cfg() resolves env vars ahead of config/export-pdf.config.json values.
    envOverrides.PDF_START_PAGE = String(pageRangeOverride.start);
    envOverrides.PDF_END_PAGE = String(pageRangeOverride.end);
    Object.assign(
      metadataConfig,
      disableBookmarksForRun(
        metadataConfig,
        "Partial page export override detected; disabling bookmark stage for this run."
      )
    );
  }
  if (cli.fast || cli.noOptimize) {
    envOverrides.PDF_OPTIMIZE = "false";
  } else if (!ghostscriptAvailable) {
    envOverrides.PDF_OPTIMIZE = "false";
  }
  if (cli.fast || cli.noBake) {
    envOverrides.BAKED_ART = "false";
  }

  let sharedServerProcess = null;
  let sharedServerUrl = null;
  if (!cli.validateOnly && exportConfig.startOwnServer === true) {
    const port = Number(exportConfig.exportServerPort || 5501);
    const httpServerBin = path.join(ROOT, "node_modules", ".bin", "http-server");
    sharedServerProcess = spawn(httpServerBin, [".", "-p", String(port), "--silent", "-c-1"], {
      cwd: ROOT,
      stdio: "ignore",
      detached: false,
    });
    sharedServerUrl = `http://localhost:${port}`;
    envOverrides.PDF_URL = sharedServerUrl;
    envOverrides.PDF_START_OWN_SERVER = "false";
    log("SERVER", `Started shared HTTP server for export pipeline at ${sharedServerUrl}`);
    await sleep(1500);
  }

  const outputDir = path.join(ROOT, exportConfig.outputDir || "exports");
  const outputFile = exportConfig.outputFile || "book.pdf";
  const outputPath = path.join(outputDir, outputFile);
  try {
    if (!cli.validateOnly) {
      log("RENDER", "Rendering and exporting PDF pages...");
      runNpmScript("export:pdf", [], Object.keys(envOverrides).length > 0 ? envOverrides : null, "RENDER");

      log("PAGEMAP", "Generating page map...");
      const pageMapArgs = sharedServerUrl ? [`--url=${sharedServerUrl}`] : [];
      runNpmScript("generate:page-map", pageMapArgs, null, "PAGEMAP");

      log("INDEX", "Generating index artifacts...");
      runNpmScript("generate:indexes", [], null, "INDEX");

      if ((metadataConfig.build || {}).applyMetadata !== false) {
        log("META", "Applying PDF metadata...");
        runNpmScript("apply:metadata", [`--profile=${cli.profile}`], null, "META");
      } else {
        log("META", "Skipped (build.applyMetadata=false).");
      }

      if ((metadataConfig.build || {}).applyBookmarks !== false) {
        const pdfcpuBin = findPdfcpu();
        if (pdfcpuBin) {
          log("BOOKMARKS", `Applying PDF bookmarks with ${pdfcpuBin}...`);
          runNpmScript("apply:bookmarks", [`--pdfcpu=${pdfcpuBin}`], null, "BOOKMARKS");
        } else {
          log("BOOKMARKS", "Skipped (pdfcpu unavailable after dependency attempts).");
          Object.assign(metadataConfig, disableBookmarksForRun(metadataConfig, "Disabled bookmarks for this run."));
        }
      } else {
        log("BOOKMARKS", "Skipped (build.applyBookmarks=false).");
      }

      if (exportProfile === "print") {
        log("ATTRIBUTION", "Skipped for print profile (no invisible attribution layer).");
      } else {
        log("ATTRIBUTION", "Embedding attribution layers...");
        runNpmScript("release:embed", [`--profile=${exportProfile}`], null, "ATTRIBUTION");
      }

      log("MANIFEST", "Generating release manifest and checksum...");
      runNpmScript("release:manifest", [`--profile=${cli.profile}`], null, "MANIFEST");
    } else {
      log("CONFIG", "Validate-only mode enabled: skipping export/build stages.");
    }

    log("VALIDATE", "Running release validation scripts...");
    runNpmScript("release:validate", [`--profile=${cli.profile}`], null, "VALIDATE");
    runNpmScript("release:verify", [`--profile=${cli.profile}`], null, "VALIDATE");

    await runValidationChecks({
      profile: cli.profile,
      exportConfig,
      metadataConfig,
    });

    const finalHash = fs.existsSync(outputPath) ? computeSHA256File(outputPath) : "(no output PDF)";
    log("DONE", `Export complete: ${path.relative(ROOT, outputPath)} (sha256=${finalHash})`);
  } finally {
    if (sharedServerProcess) {
      sharedServerProcess.kill();
      sharedServerProcess = null;
      log("SERVER", "Stopped shared HTTP server.");
    }
  }
})().catch((err) => {
  fail("ERROR", err.message || String(err));
});
