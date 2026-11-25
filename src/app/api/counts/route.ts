import { statfs } from "node:fs/promises";
import { dirname } from "node:path";
import { NextResponse } from "next/server";
import { openDb, defaultDbPath } from "@/shared/db/connection";
import { deckCounts } from "@/modules/command/deckState";
import { diskLowDecision } from "@/shared/platform/disk";

export const dynamic = "force-dynamic";

/** AD-15：轻量计数轮询端点（真值；budgetPaused/diskLow 供顶栏警示）。 */
export async function GET() {
  const d = openDb(defaultDbPath());
  try {
    const counts = deckCounts(d, new Date().toISOString());
    // 磁盘水位守望（epic-17）：目标=DATABASE_PATH 所在文件系统；statfs 失败降级 false 不阻塞计数
    let diskLow = false;
    try {
      const s = await statfs(dirname(defaultDbPath()));
      diskLow = diskLowDecision(s.bavail * s.bsize);
    } catch {
      /* statfs 不可用时保持 false */
    }
    return NextResponse.json({ ...counts, diskLow });
  } finally {
    d.close();
  }
}
