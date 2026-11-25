/**
 * 磁盘水位守望（epic-17，ENOSPC 事故产品化）。
 * 判定目标是 DATABASE_PATH 所在文件系统（容器内=VM 卷盘；宿主盘由 just doctor 管）。
 */

/** 低水位阈值：可用字节低于此值触发顶栏警示（2GB）。 */
export const DISK_LOW_WATER_BYTES = 2 * 1024 ** 3;

/** 恰好等于阈值=不低（报警留给真正 < 的时刻）。 */
export function diskLowDecision(freeBytes: number, threshold: number = DISK_LOW_WATER_BYTES): boolean {
  return freeBytes < threshold;
}
