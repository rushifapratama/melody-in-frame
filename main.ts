// Melody in Frame — entry program.
//
// Writes the "Your Melody" plate (entry.png, 1024x1024) to /output/entry.png.
// The image is rendered from page.html at build time and shipped in this
// repository; this program only copies it into place and verifies it
// against the competition gate (whole PNG, at most 1 MiB, 1024x1024).
//
//   node main.ts              copy entry.png to /output/entry.png
//   node main.ts --check      verify entry.png against the gate, no copy
//   node main.ts --summary    print size / sha256 / dimensions / verdict
//   node main.ts --help       usage
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, chmodSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const GATE_MAX_BYTES = 1048576;
const GATE_WIDTH = 1024;
const GATE_HEIGHT = 1024;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const here = dirname(fileURLToPath(import.meta.url));
const sourcePath = join(here, 'entry.png');

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function readPngInfo(bytes) {
  if (bytes.length < 33) return { ok: false, reason: 'file too short to be a PNG' };
  if (!bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return { ok: false, reason: 'bad PNG signature' };
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  return { ok: true, width, height };
}

function gateReport() {
  if (!existsSync(sourcePath)) {
    return { pass: false, lines: ['entry.png: MISSING'] };
  }
  const bytes = readFileSync(sourcePath);
  const info = readPngInfo(bytes);
  const lines = [
    `file: entry.png`,
    `bytes: ${bytes.length} (cap ${GATE_MAX_BYTES})`,
    `sha256: ${sha256(bytes)}`,
  ];
  if (!info.ok) return { pass: false, lines: [...lines, `gate: FAIL — ${info.reason}`] };
  lines.push(`dimensions: ${info.width}x${info.height} (gate ${GATE_WIDTH}x${GATE_HEIGHT})`);
  const pass = bytes.length <= GATE_MAX_BYTES && info.width === GATE_WIDTH && info.height === GATE_HEIGHT;
  lines.push(`gate: ${pass ? 'PASS' : 'FAIL — size or dimensions outside the gate'}`);
  return { pass, lines };
}

function run() {
  const report = gateReport();
  if (!report.pass) {
    for (const line of report.lines) console.log(line);
    process.exitCode = 1;
    return;
  }
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const outPath = join(outDir, 'entry.png');
  mkdirSync(outDir, { recursive: true });
  copyFileSync(sourcePath, outPath);
  chmodSync(outPath, 0o644);
  const copied = readFileSync(outPath);
  const source = readFileSync(sourcePath);
  const identical = sha256(copied) === sha256(source);
  for (const line of report.lines) console.log(line);
  console.log(`wrote: ${outPath}`);
  console.log(`copy matches source: ${identical ? 'yes' : 'NO'}`);
  if (!identical) process.exitCode = 1;
}

function verifyOutput() {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const outPath = join(outDir, 'entry.png');
  if (!existsSync(sourcePath)) {
    console.log('entry.png: MISSING');
    process.exitCode = 1;
    return;
  }
  if (!existsSync(outPath)) {
    console.log(`${outPath}: MISSING — run node main.ts first`);
    process.exitCode = 1;
    return;
  }
  const source = readFileSync(sourcePath);
  const copied = readFileSync(outPath);
  const mode = statSync(outPath).mode & 0o777;
  console.log(`source sha256: ${sha256(source)}`);
  console.log(`output sha256: ${sha256(copied)}`);
  console.log(`output mode: ${mode.toString(8)} (want 644)`);
  console.log(`identical: ${sha256(copied) === sha256(source) ? 'yes' : 'NO'}`);
  if (sha256(copied) !== sha256(source) || mode !== 0o644) process.exitCode = 1;
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log('usage: node main.ts [--check | --summary | --verify | --help]');
    console.log('  (no flag)  copy entry.png to /output/entry.png');
    console.log('  --check    verify entry.png against the gate, no copy');
    console.log('  --summary  print size, sha256, dimensions and gate verdict');
    console.log('  --verify   compare /output/entry.png with entry.png (bytes + mode)');
    return;
  }
  if (args.includes('--verify')) {
    verifyOutput();
    return;
  }
  if (args.includes('--check')) {
    const report = gateReport();
    for (const line of report.lines) console.log(line);
    if (!report.pass) process.exitCode = 1;
    return;
  }
  if (args.includes('--summary')) {
    const report = gateReport();
    for (const line of report.lines) console.log(line);
    if (!report.pass) process.exitCode = 1;
    return;
  }
  run();
}

main();
