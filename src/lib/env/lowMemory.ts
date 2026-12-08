import fs from "node:fs";
import os from "node:os";

const TRUTHY_ENV_VALUES = new Set(["1", "true", "yes", "on"]);
const FALSY_ENV_VALUES = new Set(["0", "false", "no", "off"]);

/** Default container memory threshold (768 MiB) below which low-memory mode auto-enables. */
export const LOW_MEMORY_CGROUP_THRESHOLD_BYTES = 768 * 1024 * 1024;
export const LOW_MEMORY_SQLITE_CACHE_KB = 2048;

let cachedCgroupLimitBytes: number | null | undefined;

/**
 * Read the Linux cgroup memory limit in bytes (v2 `memory.max`, v1 `memory.limit_in_bytes`).
 * Returns `null` when unlimited, outside a container, or unreadable.
 */
export function readContainerMemoryLimitBytes(): number | null {
  if (cachedCgroupLimitBytes !== undefined) return cachedCgroupLimitBytes;
  const hostBytes = os.totalmem();
  for (const cgroupPath of [
    "/sys/fs/cgroup/memory.max",
    "/sys/fs/cgroup/memory/memory.limit_in_bytes",
  ]) {
    try {
      const raw = fs.readFileSync(cgroupPath, "utf8").trim();
      if (!raw || raw === "max") continue;
      const parsed = Number(raw);
      if (
        Number.isFinite(parsed) &&
        parsed >= 64 * 1024 * 1024 &&
        parsed < hostBytes &&
        parsed < 1024 * 1024 * 1024 * 1024
      ) {
        cachedCgroupLimitBytes = parsed;
        return cachedCgroupLimitBytes;
      }
    } catch {
      // File absent outside Linux cgroups.
    }
  }
  cachedCgroupLimitBytes = null;
  return null;
}

/**
 * Whether low-memory optimizations should run.
 * Explicit `OMNIROUTE_LOW_MEMORY` always wins; otherwise auto-enables when running inside
 * a memory-constrained container (<= 768 MiB cgroup limit, e.g. 512 MB / 612 MB containers).
 */
export function isLowMemoryMode(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = env.OMNIROUTE_LOW_MEMORY;
  if (raw !== undefined && raw.trim() !== "") {
    const normalized = raw.trim().toLowerCase();
    if (TRUTHY_ENV_VALUES.has(normalized)) return true;
    if (FALSY_ENV_VALUES.has(normalized)) return false;
  }
  const cgroupLimit = readContainerMemoryLimitBytes();
  return cgroupLimit !== null && cgroupLimit <= LOW_MEMORY_CGROUP_THRESHOLD_BYTES;
}

/** Reset cached cgroup lookup (tests only). */
export function __resetLowMemoryCacheForTest(): void {
  cachedCgroupLimitBytes = undefined;
}
