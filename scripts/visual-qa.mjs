/**
 * VEYRA V3.9 Browser Visual Regression & Integration QA Runner
 *
 * Usage (after `npm run build && npm run preview`):
 *   1. Capture approved reference baselines:
 *      node scripts/visual-qa.mjs http://localhost:4173 --update-baselines
 *   2. Run full visual regression + network/WebGL/benchmark verification:
 *      node scripts/visual-qa.mjs http://localhost:4173 --max-diff-pct=1.5 --channel-tol=12
 *
 * Fails with non-zero exit code on:
 * - Failed network requests or HTTP >= 400 asset responses
 * - Uncaught JavaScript exceptions, console errors, or WebGL context/runtime errors
 * - Missing or failed 5-region GPU benchmark report
 * - Missing approved baseline images (unless --update-baselines is passed)
 * - Visual regression diffs exceeding configured pixel/channel tolerances
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const args = process.argv.slice(2);
const targetUrl = args.find((a) => !a.startsWith('--')) || 'http://localhost:4173';
const updateBaselines = args.includes('--update-baselines');
const maxDiffPct = Number(
  (args.find((a) => a.startsWith('--max-diff-pct=')) || '--max-diff-pct=1.5').split('=')[1]
);
const channelTol = Number(
  (args.find((a) => a.startsWith('--channel-tol=')) || '--channel-tol=12').split('=')[1]
);

const outDir = path.resolve(process.cwd(), 'qa-artifacts');
const baselineDir = path.resolve(process.cwd(), 'qa-baselines');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(baselineDir, { recursive: true });

/** Minimal zero-dependency PNG decoder (8-bit RGB/RGBA) for pixel-level visual regression diffs. */
function decodePng(buf) {
  const magic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!buf.subarray(0, 8).equals(magic)) throw new Error('Invalid PNG signature');
  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  const idatChunks = [];
  while (offset + 12 <= buf.byteLength) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const bitDepth = data.readUInt8(8);
      colorType = data.readUInt8(9);
      if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
        throw new Error(`Unsupported PNG format (bitDepth=${bitDepth}, colorType=${colorType})`);
      }
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + len;
  }
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const pixels = Buffer.alloc(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  let src = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[src++];
    const rowOff = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[src++];
      const a = x >= bpp ? pixels[rowOff + x - bpp] : 0;
      const b = y > 0 ? pixels[rowOff - stride + x] : 0;
      const c = x >= bpp && y > 0 ? pixels[rowOff - stride + x - bpp] : 0;
      let recon = val;
      if (filter === 1) recon = (val + a) & 0xff;
      else if (filter === 2) recon = (val + b) & 0xff;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) recon = (val + paeth(a, b, c)) & 0xff;
      pixels[rowOff + x] = recon;
    }
  }
  return { width, height, bpp, pixels };
}

function comparePngBuffers(actualBuf, baselineBuf, tol) {
  const a = decodePng(actualBuf);
  const b = decodePng(baselineBuf);
  if (a.width !== b.width || a.height !== b.height) {
    return {
      mismatchedPct: 100,
      meanAbsDiff: 255,
      reason: `Dimension mismatch: actual ${a.width}x${a.height} vs baseline ${b.width}x${b.height}`
    };
  }
  const totalPixels = a.width * a.height;
  let mismatched = 0;
  let sumDiff = 0;
  for (let i = 0; i < totalPixels; i++) {
    const ia = i * a.bpp;
    const ib = i * b.bpp;
    const dr = Math.abs(a.pixels[ia] - b.pixels[ib]);
    const dg = Math.abs(a.pixels[ia + 1] - b.pixels[ib + 1]);
    const db = Math.abs(a.pixels[ia + 2] - b.pixels[ib + 2]);
    sumDiff += (dr + dg + db) / 3;
    if (dr > tol || dg > tol || db > tol) mismatched++;
  }
  return {
    mismatchedPct: Number(((mismatched / totalPixels) * 100).toFixed(3)),
    meanAbsDiff: Number((sumDiff / totalPixels).toFixed(2)),
    reason: null
  };
}

async function run() {
  let playwright;
  try {
    playwright = await import('playwright');
  } catch {
    console.error(
      'ERROR: Playwright is not installed. Never skip browser QA silently. Install via `npm install -D playwright && npx playwright install chromium`.'
    );
    process.exit(1);
  }

  const browser = await playwright.chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

  const errors = [];
  const failedRequests = [];

  await page.addInitScript(() => {
    window.__VEYRA_WEBGL_ERRORS__ = [];
    window.addEventListener('webglcontextlost', () => {
      window.__VEYRA_WEBGL_ERRORS__.push('webglcontextlost');
    });
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('requestfailed', (req) => {
    failedRequests.push(`requestfailed: ${req.url()} (${req.failure()?.errorText || 'unknown'})`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      failedRequests.push(`HTTP ${res.status()}: ${res.url()}`);
    }
  });

  console.log(`Opening ${targetUrl} ...`);
  await page.goto(targetUrl, { waitUntil: 'networkidle' });
  await page.waitForSelector('#loading-overlay.hidden', { timeout: 30000 });

  const regions = [
    'meridian-city',
    'cloudrest-observatory',
    'northglass-port',
    'redstone-quarry',
    'palmgrove-resort'
  ];

  const visualFailures = [];

  for (const poiId of regions) {
    await page.evaluate((id) => {
      if (!window.__VEYRA_QA__) throw new Error('window.__VEYRA_QA__ hook missing');
      window.__VEYRA_QA__.inspectPOI(id);
    }, poiId);
    await page.waitForTimeout(1200);

    const shotName = `v3.9.0_${poiId}.png`;
    const actualPath = path.join(outDir, shotName);
    const baselinePath = path.join(baselineDir, shotName);
    const actualBuf = await page.screenshot({ path: actualPath });

    if (updateBaselines) {
      fs.writeFileSync(baselinePath, actualBuf);
      console.log(`Updated baseline: ${baselinePath}`);
    } else if (!fs.existsSync(baselinePath)) {
      visualFailures.push(
        `Missing baseline for ${poiId} (${baselinePath}). Run with --update-baselines first.`
      );
    } else {
      const baselineBuf = fs.readFileSync(baselinePath);
      const diff = comparePngBuffers(actualBuf, baselineBuf, channelTol);
      console.log(
        `Visual diff [${poiId}]: ${diff.mismatchedPct}% pixels > tol(${channelTol}), meanAbsDiff=${diff.meanAbsDiff}`
      );
      if (diff.reason || diff.mismatchedPct > maxDiffPct) {
        visualFailures.push(
          `Visual regression in ${poiId}: ${diff.reason || `${diff.mismatchedPct}% > max ${maxDiffPct}%`}`
        );
      }
    }
  }

  // Execute and validate mandatory 5-region GPU benchmark report
  const report = await page.evaluate(async () => {
    if (!window.__VEYRA_QA__) throw new Error('window.__VEYRA_QA__ hook missing');
    return await window.__VEYRA_QA__.runBenchmark();
  });

  if (!report || !Array.isArray(report.waypoints) || report.waypoints.length !== 5 || report.overall.totalFrames <= 0) {
    errors.push('Benchmark execution failed or returned incomplete waypoint/frame data.');
  } else {
    const reportPath = path.join(outDir, 'veyra-v3.9.0-gpu-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(
      `Saved GPU report (${reportPath}): Avg ${report.overall.avgFps} FPS | 1% Low ${report.overall.onePercentLowFps} FPS | P99 ${report.overall.p99Fps} FPS`
    );
  }

  const webglErrors = await page.evaluate(() => window.__VEYRA_WEBGL_ERRORS__ || []);
  for (const wErr of webglErrors) errors.push(`WebGL error: ${wErr}`);

  await browser.close();

  const allFailures = [...failedRequests, ...errors, ...visualFailures];
  if (allFailures.length > 0) {
    console.error('VEYRA V3.9 Visual & Integration QA FAILED:\n- ' + allFailures.join('\n- '));
    process.exit(1);
  }

  console.log('VEYRA V3.9 Visual Regression & Browser Integration QA PASSED (0 errors, 0 failed requests).');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
