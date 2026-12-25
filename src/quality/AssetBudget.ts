/**
 * VEYRA V3 Deployment & Hardware Asset Budgets.
 * Keeps the static bundle safely inside GitHub (<50 MiB/file) and Vercel Hobby (<100 MB) limits
 * while bounding VRAM and draw overhead for 1080p Medium on GTX 1650 (4 GB VRAM).
 */
export const V3_ASSET_BUDGET = {
  /** GitHub warns at 50 MiB and blocks at 100 MiB per file; enforce 10 MiB max per static asset. */
  maxSingleFileBytes: 10 * 1024 * 1024,
  /** Vercel Hobby static deployment cap is 100 MB; keep public/assets well under 40 MB. */
  maxTotalPublicAssetsBytes: 40 * 1024 * 1024,
  /** Minimum expected triangle floor for V3 modular GLB models. */
  minGlbTriangles: 100,
  /** Upper bound for single modular GLB triangles in V3 static catalog. */
  maxHeroGlbTriangles: 150_000,
  /** Expected bundled GLB model count in V3. */
  expectedModelCount: 12,
  /** Expected bundled PNG texture count in V3 (9 PBR material sets). */
  expectedTextureCount: 28
} as const;

export interface BudgetAuditResult {
  passed: boolean;
  totalBytes: number;
  largestFileBytes: number;
  largestFileName: string;
  violations: string[];
}

export function evaluateAssetBudget(
  files: Array<{ name: string; bytes: number }>
): BudgetAuditResult {
  let totalBytes = 0;
  let largestFileBytes = 0;
  let largestFileName = '';
  const violations: string[] = [];

  for (const f of files) {
    totalBytes += f.bytes;
    if (f.bytes > largestFileBytes) {
      largestFileBytes = f.bytes;
      largestFileName = f.name;
    }
    if (f.bytes > V3_ASSET_BUDGET.maxSingleFileBytes) {
      violations.push(
        `File ${f.name} (${f.bytes} bytes) exceeds maxSingleFileBytes (${V3_ASSET_BUDGET.maxSingleFileBytes})`
      );
    }
  }

  if (totalBytes > V3_ASSET_BUDGET.maxTotalPublicAssetsBytes) {
    violations.push(
      `Total assets (${totalBytes} bytes) exceed maxTotalPublicAssetsBytes (${V3_ASSET_BUDGET.maxTotalPublicAssetsBytes})`
    );
  }

  return {
    passed: violations.length === 0,
    totalBytes,
    largestFileBytes,
    largestFileName,
    violations
  };
}
