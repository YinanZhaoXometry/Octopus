import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

// 架构测试（AD-18）——断言消息写"违反哪条 AD、防什么事故"（缝 B：静态源码扫描）。
const ROOT = join(import.meta.dirname, "..");
const src = (...p: string[]) => join(ROOT, "src", ...p);
const rel = (f: string) => f.slice(ROOT.length + 1);

const WEB_MODULES = ["command", "roles", "sources"] as const;

// ── AD-18② 表域写者（epic-6 票 01；2026-11-28 计量接缝收口）──────────────────
// 归属真值 = spine AD-5 表 + AD-3/AD-7 计量单点收口：
// - items_vec 写语句在 shared/db 单点（AD-6 式基础设施）；
// - usage_log（仅 INSERT）与 llm_receipts（INSERT+UPDATE，禁 DELETE）唯一写者收口至
//   shared/ports/metering.ts（AD-3 端口封装 + AD-7 先落账再消费，pipeline/roles 零直写）。

type Stmt = "INSERT" | "UPDATE" | "DELETE";

const WRITE_PATTERNS: { stmt: Stmt; re: RegExp }[] = [
  { stmt: "INSERT", re: /\bINSERT(?:\s+OR\s+(?:IGNORE|REPLACE))?\s+INTO\s+([a-z_][a-z0-9_]*)/gi },
  { stmt: "UPDATE", re: /\bUPDATE\s+([a-z_][a-z0-9_]*)\s+SET\b/gi },
  { stmt: "DELETE", re: /\bDELETE\s+FROM\s+([a-z_][a-z0-9_]*)/gi },
];

/** 从源码文本提取全部 SQL 写语句（语句类型 + 表名）。ON CONFLICT DO UPDATE SET 无表名，不误报。 */
function extractWrites(text: string): { stmt: Stmt; table: string }[] {
  const out: { stmt: Stmt; table: string }[] = [];
  for (const { stmt, re } of WRITE_PATTERNS) {
    for (const m of text.matchAll(re)) out.push({ stmt, table: m[1] });
  }
  return out;
}

// 路径（相对 src/）→ 域；未映射区域默认零写权限（app 路由、shared 其余含传输适配器、未来新目录）。
function domainOf(relPath: string): string {
  if (relPath.startsWith("modules/pipeline/")) return "pipeline";
  if (relPath.startsWith("modules/roles/")) return "roles";
  if (relPath.startsWith("modules/sources/")) return "sources";
  if (relPath.startsWith("modules/command/")) return "command";
  if (relPath.startsWith("shared/db/")) return "shared-db";
  if (relPath === "shared/ports/metering.ts") return "shared-metering";
  return "unmapped";
}

// "*" = 全语句；数组 = 白名单语句。
const OWNERSHIP: Record<string, Record<string, "*" | Stmt[]>> = {
  pipeline: {
    raw_entries: "*", items: "*", item_sources: "*", evaluations: "*",
    notifications: "*", source_health: "*", jobs: "*", // spine AD-5：流水线全域；jobs 消费域
  },
  roles: { roles: "*", quick_action_results: "*" }, // QA 结果缓存写者释疑 memlog 2026-11-25
  sources: { sources: "*" },
  command: {
    jobs: ["INSERT"], // AD-2/AD-5：仅投递
    read_state: "*", favorites: "*", preferences: "*", push_subscriptions: "*", // epic-5 释疑行
  },
  "shared-db": { items_vec: "*" }, // vec 单点（AD-6 式基础设施，调用方 pipeline）
  "shared-metering": {
    usage_log: ["INSERT"], // AD-7：append-only 台账唯一写者
    llm_receipts: ["INSERT", "UPDATE"], // AD-7：回执生命周期唯一写者（禁 DELETE）
  },
};

/** 文件（相对 src/ 的路径）+ 源码文本 → 违反 AD-5 的写语句清单。 */
function violationsFor(relPath: string, text: string): { stmt: Stmt; table: string }[] {
  const own = OWNERSHIP[domainOf(relPath)] ?? {};
  const out: { stmt: Stmt; table: string }[] = [];
  for (const w of extractWrites(text)) {
    const rule = own[w.table];
    if (rule === "*" || (Array.isArray(rule) && rule.includes(w.stmt))) continue;
    out.push(w);
  }
  return out;
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return walk(p);
    return /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

describe("skeleton（spine Structural Seed）", () => {
  it("四模块 + shared 三件在位", () => {
    for (const d of [...WEB_MODULES, "pipeline"]) {
      expect(existsSync(src("modules", d)), `src/modules/${d} 缺失 — spine Structural Seed 要求四模块骨架`).toBe(true);
    }
    for (const d of ["db", "ports", "platform"]) {
      expect(existsSync(src("shared", d)), `src/shared/${d} 缺失 — spine Structural Seed 要求 shared 三件`).toBe(true);
    }
  });
});

/** 提取源码中的全部模块说明符（覆盖静态 import/export from 与动态 import(...)）。 */
function extractModuleSpecifiers(text: string): string[] {
  const out: string[] = [];
  const re = /(?:from\s+|import\s*\(\s*)["']([^"']+)["']/g;
  for (const m of text.matchAll(re)) out.push(m[1]!);
  return out;
}

/** 检测文件是否 import 了 src/modules/pipeline（含 ../pipeline 等相对路径与 @/modules/pipeline 别名）。 */
function findPipelineImport(filePath: string, text: string): string | null {
  const pipelineRoot = src("modules", "pipeline");
  for (const spec of extractModuleSpecifiers(text)) {
    if (spec.startsWith(".")) {
      const target = resolve(dirname(filePath), spec);
      if (target === pipelineRoot || target.startsWith(`${pipelineRoot}/`)) return spec;
    } else if (/^(?:@\/)?modules\/pipeline(?:\/|$)/.test(spec)) {
      return spec;
    }
  }
  return null;
}

/** 检测业务模块是否绕过计量门面直接引用底层传输接口/适配器或直接调用 .chat( / .embedMany(。 */
function findRawAiBypass(filePath: string, text: string): string | null {
  const forbiddenDirs = [
    src("shared", "ports", "transport"),
    src("shared", "ports", "llm"),
    src("shared", "ports", "embedding"),
  ];
  for (const spec of extractModuleSpecifiers(text)) {
    if (spec.startsWith(".")) {
      const target = resolve(dirname(filePath), spec).replace(/\.tsx?$/, "");
      if (forbiddenDirs.some((d) => target === d || target.startsWith(`${d}/`))) {
        return `import "${spec}"`;
      }
    } else if (/^(?:@\/)?shared\/ports\/(?:transport|llm|embedding)(?:\/|$)/.test(spec)) {
      return `import "${spec}"`;
    }
  }
  const rawCall = text.match(/\.\s*(?:chat|embedMany)\s*\(/);
  if (rawCall) return `raw call "${rawCall[0].trim()}"`;
  return null;
}

describe("AD-18① 模块边界与 AD-3/AD-7 计量接缝封口", () => {
  it("fixture 红：相对路径 ../pipeline/... 与别名 @/modules/pipeline 均被拦截", () => {
    expect(
      findPipelineImport(
        src("modules", "command", "deckState.ts"),
        `import { budgetExceeded } from "../pipeline/evaluator";`,
      ),
    ).toBe("../pipeline/evaluator");
    expect(
      findPipelineImport(
        src("app", "api", "deck", "route.ts"),
        `import { runEvaluate } from "@/modules/pipeline/evaluateStage";`,
      ),
    ).toBe("@/modules/pipeline/evaluateStage");
  });

  it("Web 三模块与 app 路由不 import pipeline 内部（含相对路径）", () => {
    const roots = [...WEB_MODULES.map((m) => src("modules", m)), src("app")];
    for (const r of roots) {
      for (const f of walk(r)) {
        const hit = findPipelineImport(f, readFileSync(f, "utf8"));
        expect(
          hit,
          `AD-18①/AD-2：${rel(f)} import 了 pipeline 内部（${hit}）— Web 只投递 job、不触碰流水线（防绕过幂等锁与预算计量，形成第二条状态变更路径）`,
        ).toBeNull();
      }
    }
  });

  it("fixture 红：modules/** 引用原始 transport/适配器或直调 .chat/.embedMany 即违规", () => {
    expect(
      findRawAiBypass(
        src("modules", "roles", "chief.ts"),
        `import type { LlmTransport } from "../../shared/ports/transport";`,
      ),
    ).toBe(`import "../../shared/ports/transport"`);
    expect(
      findRawAiBypass(
        src("modules", "pipeline", "evaluator.ts"),
        `import { createOpenAILlm } from "@/shared/ports/llm/deepseek";`,
      ),
    ).toBe(`import "@/shared/ports/llm/deepseek"`);
    expect(
      findRawAiBypass(src("modules", "roles", "quickActions.ts"), `await deps.llm.chat({ system: "", user: "" });`),
    ).toBe(`raw call ".chat("`);
    expect(
      findRawAiBypass(src("modules", "pipeline", "aggregateStage.ts"), `await deps.embed.embedMany(texts);`),
    ).toBe(`raw call ".embedMany("`);
  });

  it("src/modules/** 只经 MeteredLlmPort / MeteredEmbeddingPort 访问模型（禁触底层 transport）", () => {
    for (const f of walk(src("modules"))) {
      const hit = findRawAiBypass(f, readFileSync(f, "utf8"));
      expect(
        hit,
        `AD-3/AD-7：${rel(f)} 绕过计量端口（${hit}）— 业务模块只准经 shared/ports 注入 MeteredLlmPort/MeteredEmbeddingPort，严禁直触底层传输或未计量调用`,
      ).toBeNull();
    }
  });
});

describe("AD-18③ URL 归一化单点", () => {
  it("URL 归一化逻辑只出现在 shared/db", () => {
    // AD-6：规范化规则只允许在 shared/db **定义**。别处 import 调用是正道，
    // 本地再实现一份才是事故——所以扫定义（function/const），不扫 import。
    const pattern = /(function\s+(?:normalizeUrl|urlHash)\b|const\s+(?:normalizeUrl|urlHash)\s*=)/;
    for (const f of walk(src())) {
      if (f.includes(join("shared", "db"))) continue;
      const hit = readFileSync(f, "utf8").match(pattern);
      expect(
        hit,
        `AD-6/AD-18③：URL 归一化实现出现在 shared/db 之外（${rel(f)}）— 只准 import，不准另写`,
      ).toBeNull();
    }
  });
});

describe("AD-18④ env 双向闭环", () => {
  it("代码读的每个 env 在模板里，模板每个条目有代码读", () => {
    // 防的事故：代码读了未登记的 env（部署时静默缺配置），或模板列了没人读的死键（凭证清单撒谎）。
    // 框架自注入变量（非运营者配置）不属闭环范围。动态读走 envInt("NAME")，同样算数。
    const FRAMEWORK_INTERNAL = new Set(["NEXT_RUNTIME"]);
    const examplePath = join(ROOT, ".env.example");
    const codeVars = new Set<string>();
    const envRead = /process\.env\.([A-Z][A-Z0-9_]*)|env(?:Int|Str)\(\s*["']([A-Z][A-Z0-9_]*)["']/g;
    for (const f of walk(src())) {
      for (const m of readFileSync(f, "utf8").matchAll(envRead)) {
        const name = m[1] ?? m[2];
        if (name && !FRAMEWORK_INTERNAL.has(name)) codeVars.add(name);
      }
    }
    let templateVars: Set<string>;
    try {
      templateVars = new Set(
        [...readFileSync(examplePath, "utf8").matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]),
      );
    } catch {
      throw new Error(
        `AD-18④：.env.example 不存在，但代码读了 { ${[...codeVars].join(", ")} } — 先建模板再读值`,
      );
    }
    expect(
      [...codeVars].filter((v) => !templateVars.has(v)),
      "AD-18④：代码读了 env 但 .env.example 未列 — 补模板行（含语义注释）",
    ).toEqual([]);
    expect(
      [...templateVars].filter((v) => !codeVars.has(v)),
      "AD-18④：.env.example 列了但无代码读 — 删掉或先写读值（模板不许撒谎）",
    ).toEqual([]);
  });
});

describe("AD-18⑤ jobs.type 闭合枚举", () => {
  // 独立真值来源：spine AD-11 五成员 + epic-1 spec 决议新增 platform.heartbeat（走 AD-11 正门）。
  // 防的事故：新 job 类型不入枚举就使用 → 领取/重试/幂等语义各自为政。
  const SPINE_ENUM = [
    "fetch.tick",
    "evaluate.item",
    "evaluate.backfill",
    "notify.push",
    "retention.sweep",
    "platform.heartbeat", // epic-1 spec 2026-11-24：worker 心跳自检
    "platform.backup", // epic-6 票 03 2026-11-24：每日备份（数据主权，spine Deferred「备份策略」闭合）
    "aggregate.reembed", // epic-7 票 02 2026-11-25：每日补算 null 向量（429 降级自愈闭环）
  ];

  it("枚举定义与 spine 清单全等（多一个少一个都红）", async () => {
    const { JOB_TYPES } = await import("../src/shared/db/schema");
    expect([...JOB_TYPES].sort()).toEqual([...SPINE_ENUM].sort());
  });

  it("源码中出现的 job 类型字面量都在枚举内", () => {
    const members = new Set(SPINE_ENUM);
    // 只扫 type 上下文（job 类型位）；日志 stage 名等叙述性字符串不算 job 类型
    const literal = /type\s*:\s*["']((?:fetch|evaluate|notify|retention|platform)\.[a-z]+(?:\.[a-z]+)*)["']/g;
    for (const f of walk(src())) {
      const text = readFileSync(f, "utf8");
      for (const m of text.matchAll(literal)) {
        expect(
          members.has(m[1]),
          `AD-11/AD-18⑤：${rel(f)} 出现枚举外 job 类型 ${m[1]} — 先入 shared/db/schema JOB_TYPES 与本测试`,
        ).toBe(true);
      }
    }
  });
});

describe("AD-18② 表域写者", () => {
  // matcher 纯函数（本文件内定义）：从源码文本提取 SQL 写语句（语句类型 + 表名）。
  // 覆盖四种形态：INSERT INTO / INSERT OR IGNORE|REPLACE INTO / UPDATE <t> SET / DELETE FROM。
  // ON CONFLICT ... DO UPDATE SET 不带表名，不误报；叙述性注释含关键字属已知取舍（同断言⑤）。
  it("matcher 识别全部写语句形态", () => {
    expect(extractWrites(`db.prepare("INSERT INTO items (id) VALUES (?)")`)).toEqual([
      { stmt: "INSERT", table: "items" },
    ]);
    expect(
      extractWrites(`db.prepare("INSERT OR IGNORE INTO notifications (item_id, role_id) VALUES (?, ?)")`),
    ).toEqual([{ stmt: "INSERT", table: "notifications" }]);
    expect(extractWrites(`db.prepare("INSERT OR REPLACE INTO items_vec(item_id) VALUES (?)")`)).toEqual([
      { stmt: "INSERT", table: "items_vec" },
    ]);
    expect(extractWrites("db.prepare(`UPDATE jobs SET status='done' WHERE id=?`)")).toEqual([
      { stmt: "UPDATE", table: "jobs" },
    ]);
    expect(extractWrites(`db.prepare("DELETE FROM favorites WHERE item_id = ?")`)).toEqual([
      { stmt: "DELETE", table: "favorites" },
    ]);
  });

  it("非写语句不误报（SELECT / DO UPDATE SET 无表名 / CREATE TABLE DDL）", () => {
    expect(extractWrites("SELECT * FROM items WHERE id = ?")).toEqual([]);
    expect(extractWrites("ON CONFLICT(item_id, role_id) DO UPDATE SET disposition='read'")).toEqual([]);
    expect(extractWrites("CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY)")).toEqual([]);
  });

  it("fixture 红：模块写归属外表即违规", () => {
    const v = violationsFor("modules/command/deckState.ts", `db.prepare("DELETE FROM items WHERE id=?")`);
    expect(v).toHaveLength(1);
    expect(v[0]).toMatchObject({ stmt: "DELETE", table: "items" });
  });

  it("fixture 红：Web 层（app 路由）零直写 — 一切写经模块正门（AD-2）", () => {
    const v = violationsFor("app/api/favorites/route.ts", `db.prepare("DELETE FROM favorites WHERE item_id = ?")`);
    expect(v).toHaveLength(1);
  });

  it("fixture 红绿：usage_log 与 llm_receipts 唯一写者为 shared/ports/metering.ts（AD-7 单点计量）", () => {
    // shared/ports/metering.ts 合法权限与边界
    expect(violationsFor("shared/ports/metering.ts", "INSERT INTO usage_log (id) VALUES (1)")).toHaveLength(0);
    expect(violationsFor("shared/ports/metering.ts", "UPDATE usage_log SET input_tokens=1")).toHaveLength(1);
    expect(violationsFor("shared/ports/metering.ts", "DELETE FROM usage_log WHERE id=?")).toHaveLength(1);
    expect(violationsFor("shared/ports/metering.ts", "INSERT INTO llm_receipts (logic_key) VALUES ('k')")).toHaveLength(0);
    expect(violationsFor("shared/ports/metering.ts", "UPDATE llm_receipts SET status='completed'")).toHaveLength(0);
    expect(violationsFor("shared/ports/metering.ts", "DELETE FROM llm_receipts WHERE logic_key=?")).toHaveLength(1);
    expect(violationsFor("shared/ports/metering.ts", "INSERT INTO items (id) VALUES (1)")).toHaveLength(1);

    // pipeline / roles / command / 底层适配器均严禁再直写 usage_log 或 llm_receipts
    expect(violationsFor("modules/pipeline/evaluator.ts", "INSERT INTO usage_log (id) VALUES (1)")).toHaveLength(1);
    expect(violationsFor("modules/pipeline/evaluator.ts", "UPDATE llm_receipts SET status='completed'")).toHaveLength(1);
    expect(violationsFor("modules/roles/chief.ts", "INSERT INTO usage_log (id) VALUES (1)")).toHaveLength(1);
    expect(violationsFor("shared/ports/llm/deepseek.ts", "INSERT INTO usage_log (id) VALUES (1)")).toHaveLength(1);
    expect(violationsFor("modules/command/x.ts", "INSERT INTO llm_receipts (id) VALUES (1)")).toHaveLength(1);
  });

  it("fixture 绿红：jobs 双写者特例（AD-5 释疑行：command 投递 INSERT + pipeline 消费/自产运维 tick）", () => {
    expect(violationsFor("modules/command/submit.ts", "INSERT INTO jobs (id, type) VALUES (1, 'x')")).toHaveLength(0);
    expect(violationsFor("modules/pipeline/jobs.ts", "INSERT INTO jobs (id) VALUES (1)")).toHaveLength(0);
    expect(violationsFor("modules/pipeline/jobs.ts", "UPDATE jobs SET status='done'")).toHaveLength(0);
    expect(violationsFor("modules/roles/x.ts", "INSERT INTO jobs (id) VALUES (1)")).toHaveLength(1);
    expect(violationsFor("modules/command/submit.ts", "UPDATE jobs SET status='done'")).toHaveLength(1);
  });

  it("存量全仓扫描绿（正例回归）", () => {
    for (const f of walk(src())) {
      const relPath = rel(f).slice("src/".length);
      const v = violationsFor(relPath, readFileSync(f, "utf8"));
      expect(
        v,
        `AD-5/AD-18②：${rel(f)} 违规写语句 ${JSON.stringify(v)} — 表域写者归属见 spine AD-5 表；items_vec 归 shared/db 单点，usage_log + llm_receipts 归 shared/ports/metering.ts 单点`,
      ).toEqual([]);
    }
  });
});
