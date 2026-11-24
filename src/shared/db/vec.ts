import type { Db } from "./connection";

/**
 * sqlite-vec 基座（AD-12/AD-14）：原始 DDL 建虚拟表（不进 drizzle 迁移），
 * 扩展加载失败 → 返回 false，聚合走降级路径（grill 决议：全 1:1，不阻塞）。
 * 弱集合按连接缓存，重复调用零成本。
 */
const degraded = new WeakSet<Db>();
const ready = new WeakSet<Db>();

export function ensureVec(db: Db): boolean {
  if (ready.has(db)) return true;
  if (degraded.has(db)) return false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getLoadablePath } = require("sqlite-vec") as { getLoadablePath: () => string };
    // 连接须以 openDb(path, { allowExtension: true }) 创建，否则 loadExtension 抛错 → 降级
    db.loadExtension(getLoadablePath());
    db.exec(
      "CREATE VIRTUAL TABLE IF NOT EXISTS items_vec USING vec0(item_id TEXT PRIMARY KEY, embedding FLOAT[2048] distance_metric=cosine)",
    );
    ready.add(db);
    return true;
  } catch (e) {
    degraded.add(db);
    console.log(
      JSON.stringify({
        ts: new Date().toISOString(),
        module: "shared.db",
        stage: "vec.degraded",
        detail: String(e).slice(0, 200),
      }),
    );
    return false;
  }
}

/** 聚合活跃窗口外/归档条目不进向量表（AD-17）。 */
export function vecInsert(db: Db, itemId: string, vector: number[]): void {
  db.prepare("INSERT OR REPLACE INTO items_vec(item_id, embedding) VALUES (?, ?)").run(
    itemId,
    Buffer.from(new Float32Array(vector).buffer),
  );
}

/** KNN 余弦距离检索（distance_metric=cosine 于 DDL）；阈值 0.10 ≈ 相似度 0.90（Deferred：真实数据调参）。 */
export function vecNearest(db: Db, vector: number[], k = 5): Array<{ itemId: string; distance: number }> {
  // vec0 的 k 是约束：只能内联字面量，参数绑定会静默返回空
  if (!Number.isInteger(k) || k < 1 || k > 100) throw new Error(`vec0 k 需为 1~100 整数，收到 ${k}`);
  const rows = db
    .prepare(
      `SELECT item_id, distance FROM items_vec WHERE embedding MATCH ? AND k = ${k} ORDER BY distance`,
    )
    .all(Buffer.from(new Float32Array(vector).buffer)) as Array<{ item_id: string; distance: number }>;
  return rows.map((r) => ({ itemId: r.item_id, distance: r.distance }));
}
