import { describe, it, expect } from "vitest";

const GB = 1024 ** 3;

describe("diskLowDecision 水位判定", () => {
  it("缺省阈值 2GB：低于=低，恰好等于=不低（边界留给真正 < 的时刻）", async () => {
    const { diskLowDecision, DISK_LOW_WATER_BYTES } = await import("../src/shared/platform/disk");
    expect(DISK_LOW_WATER_BYTES).toBe(2 * GB);
    expect(diskLowDecision(2 * GB)).toBe(false);
    expect(diskLowDecision(2 * GB - 1)).toBe(true);
  });

  it("边界矩阵：0/巨量/自定义阈值", async () => {
    const { diskLowDecision } = await import("../src/shared/platform/disk");
    expect(diskLowDecision(0)).toBe(true);
    expect(diskLowDecision(55 * GB)).toBe(false);
    expect(diskLowDecision(100, 101)).toBe(true); // 100 < 101
    expect(diskLowDecision(100, 100)).toBe(false); // 恰等=不低
    expect(diskLowDecision(100, 99)).toBe(false); // 100 < 99 不成立
  });
});
