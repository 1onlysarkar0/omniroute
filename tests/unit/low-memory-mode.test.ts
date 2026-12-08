import test from "node:test";
import assert from "node:assert/strict";

import {
  calibrateHeapFallbackMb,
  readContainerMemoryLimitBytes,
  resolveContainerAwareHeapFallbackMb,
} from "../../scripts/build/runtime-env.mjs";
import {
  __resetLowMemoryCacheForTest,
  isLowMemoryMode,
  LOW_MEMORY_SQLITE_CACHE_KB,
} from "../../src/lib/env/lowMemory.ts";

test("readContainerMemoryLimitBytes ignores unlimited cgroup values and reads valid limits", () => {
  const hostBytes = 8 * 1024 * 1024 * 1024;
  const maxReader = () => "max\n";
  assert.equal(readContainerMemoryLimitBytes(hostBytes, maxReader), null);

  const mb512 = 512 * 1024 * 1024;
  const reader512 = (p: string) =>
    p === "/sys/fs/cgroup/memory.max"
      ? `${mb512}\n`
      : (() => {
          throw new Error("ENOENT");
        })();
  assert.equal(readContainerMemoryLimitBytes(hostBytes, reader512), mb512);
});

test("resolveContainerAwareHeapFallbackMb scales below 512 MB inside constrained containers", () => {
  const hostBytes = 64 * 1024 * 1024 * 1024;
  assert.equal(calibrateHeapFallbackMb(hostBytes), 4096);
  assert.equal(resolveContainerAwareHeapFallbackMb(hostBytes, 512 * 1024 * 1024), 317);
  assert.equal(resolveContainerAwareHeapFallbackMb(hostBytes, 612 * 1024 * 1024), 379);
  assert.equal(resolveContainerAwareHeapFallbackMb(hostBytes, 256 * 1024 * 1024), 288);
  assert.equal(resolveContainerAwareHeapFallbackMb(hostBytes, null), 4096);
});

test("isLowMemoryMode honors explicit overrides", () => {
  __resetLowMemoryCacheForTest();
  assert.equal(LOW_MEMORY_SQLITE_CACHE_KB, 2048);
  assert.equal(isLowMemoryMode({ OMNIROUTE_LOW_MEMORY: "true" }), true);
  assert.equal(isLowMemoryMode({ OMNIROUTE_LOW_MEMORY: "1" }), true);
  assert.equal(isLowMemoryMode({ OMNIROUTE_LOW_MEMORY: "false" }), false);
  assert.equal(isLowMemoryMode({ OMNIROUTE_LOW_MEMORY: "0" }), false);
});
