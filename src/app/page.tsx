import { health } from "@/modules/command/health";

export const dynamic = "force-dynamic";

export default function CommandDeckShell() {
  const h = health();
  return (
    <main>
      <h1>个人情报指挥中心</h1>
      <p>
        指挥台空壳 — epic-1 平台基线（信息源管理见 <a href="/sources" className="underline">/sources</a>）
      </p>
      <ul>
        <li>app: {h.app}</li>
        <li>db: {h.db}{h.detail ? `（${h.detail}）` : ""}</li>
        <li>
          worker:{" "}
          {h.worker === null
            ? "尚无心跳记录"
            : `${h.worker.lastTick}（${h.worker.fresh ? "新鲜" : "失联"}）`}
        </li>
      </ul>
    </main>
  );
}
