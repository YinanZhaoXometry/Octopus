/**
 * 结构化日志（Conventions）：JSON 行，含 module/stage/jobId（可空字段省略）。
 * 关键事件必打；本仓库不引第三方日志库，一行 JSON 就是全部契约。
 */
export function logEvent(fields: {
  module: string;
  stage: string;
  level?: "info" | "warn" | "error";
  jobId?: string;
  [key: string]: unknown;
}): void {
  const { level = "info", jobId, ...rest } = fields;
  console.log(
    JSON.stringify({ ts: new Date().toISOString(), level, module: rest.module, stage: rest.stage, ...(jobId ? { jobId } : {}), ...strip(rest) }),
  );
}

function strip(obj: Record<string, unknown>): Record<string, unknown> {
  const { module: _m, stage: _s, ...rest } = obj;
  return rest;
}
