#!/usr/bin/env node
"use strict";

// Khronos glTF 2.0 specification validation. This is independent of UCENO's
// structural intake checks and does not decode meshopt geometry or transcode KTX2.
const fs = require("node:fs");
const path = require("node:path");
const validator = require("gltf-validator");

async function main() {
  const input = process.argv[2];
  if (!input) throw new Error("Usage: node scripts/validate_uceno_glb_khronos.js <asset.glb>");
  const bytes = new Uint8Array(fs.readFileSync(input));
  const report = await validator.validateBytes(bytes, {
    uri: path.basename(input),
    format: "glb",
    writeTimestamp: false,
    maxIssues: 0
  });
  const output = process.argv[3] || input + ".khronos-report.json";
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
  const issues = report.issues || {};
  const counts = issues.numErrors ?? 0;
  const warnings = issues.numWarnings ?? 0;
  const infos = issues.numInfos ?? 0;
  console.log(JSON.stringify({
    validator: "Khronos glTF Validator",
    version: validator.version(),
    asset: input,
    report: output,
    errors: counts,
    warnings,
    infos,
    assetInfo: report.info || null,
    issueMessages: (issues.messages || []).map(({code, severity, message, pointer}) => ({
      code, severity, message, pointer
    }))
  }, null, 2));
  if (counts > 0) process.exitCode = 1;
}

main().catch(error => {
  console.error(error && error.stack ? error.stack : String(error));
  process.exitCode = 1;
});
