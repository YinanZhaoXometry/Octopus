#!/usr/bin/env bash
# octopus 宿主栈体检（epic-18，just doctor 入口）：诊断不修复。
# ✓=健康 ⚠=提示 ✗=致命（非零退出） ·=信息。各项与 AGENTS.md Gotchas 一一对应。
set -u
fail=0

# 1 daemon 可达性（致命）
if docker system df >/dev/null 2>&1; then
  echo "✓ docker daemon 可达"
else
  echo "✗ docker daemon 不可达——先 colima start（ENOSPC 后 blob I/O error 则 stop+start 自愈，先抢库见 AGENTS Gotchas）"
  exit 1
fi

# 2 :3000 监听者身份（Gotcha：残留 next-server 会吃掉流量）
listener=$(lsof -nP -i :3000 -sTCP:LISTEN 2>/dev/null | tail -1 | awk '{print $1}')
if [ -z "${listener:-}" ]; then
  echo "⚠ :3000 无监听——栈可能没起（just up）"
elif printf '%s' "$listener" | grep -qiE 'ssh|docker'; then
  echo "✓ :3000 监听者=colima/docker 转发（${listener}）"
else
  echo "⚠ :3000 监听者=${listener}——非 docker 转发！残留进程会吃掉流量（杀之再 just up；见 AGENTS Gotchas）"
fi

# 3 宿主盘水位（ENOSPC 重灾区）
avail_gb=$(df -g / | tail -1 | awk '{print $4}')
avail_gb=${avail_gb:-0}
if [ "$avail_gb" -lt 1 ]; then
  echo "✗ 宿主盘仅 ${avail_gb}GB 可用（<1GB——ENOSPC 事故直接成因，先腾盘）"
  fail=1
elif [ "$avail_gb" -lt 5 ]; then
  echo "⚠ 宿主盘 ${avail_gb}GB 可用（<5GB 偏紧）"
else
  echo "✓ 宿主盘 ${avail_gb}GB 可用"
fi

# 4 卷库完整性 + 行数 + null 向量（独立容器只读探活，栈停着也能查）
vol=$(docker run --rm -v octopus_octopus-data:/vol:ro --entrypoint node octopus-worker:latest -e '
const Database=require("better-sqlite3");
try{
  const db=new Database("/vol/octopus.db",{readonly:true});
  console.log("quick_check="+db.pragma("quick_check",{simple:true}));
  const t=db.prepare("SELECT COUNT(*) n FROM items").get().n;
  const nv=db.prepare("SELECT COUNT(*) n FROM items WHERE embedding IS NULL").get().n;
  const r=db.prepare("SELECT COUNT(*) n FROM roles").get().n;
  const e=db.prepare("SELECT COUNT(*) n FROM evaluations").get().n;
  console.log("rows items="+t+" roles="+r+" evaluations="+e+" null_vec="+nv);
}catch(err){console.log("DBERR "+err.message)}' 2>&1)
qc=$(printf '%s' "$vol" | grep -o 'quick_check=.*' | cut -d= -f2)
rows=$(printf '%s' "$vol" | grep -o 'rows .*' | head -1)
nvec=$(printf '%s' "$vol" | grep -o 'null_vec=[0-9]*' | cut -d= -f2)
if printf '%s' "$vol" | grep -q 'DBERR'; then
  echo "✗ 卷库不可开：$(printf '%s' "$vol" | grep 'DBERR')（先按 AGENTS Gotchas 三件套抢库）"
  fail=1
elif [ "$qc" != "ok" ]; then
  echo "✗ 卷库 quick_check=${qc:-无响应}（库损坏——先三件套抢库再诊断）"
  fail=1
else
  echo "✓ 卷库 quick_check=ok（${rows:-行数未知}）"
fi
if [ "${nvec:-0}" -gt 0 ]; then
  echo "⚠ embedding null 向量 ${nvec} 条——智谱配额/429 后 aggregate.reembed 自愈追平"
fi

# 5 备份新鲜度（卷内 backups/，daily platform.backup）
latest=$(docker run --rm -v octopus_octopus-data:/vol:ro --entrypoint sh octopus-worker:latest -c 'ls -1 /vol/backups 2>/dev/null | grep -E "^octopus-[0-9]{4}-[0-9]{2}-[0-9]{2}\.db$" | sort | tail -1' 2>/dev/null)
if [ -z "${latest:-}" ]; then
  echo "✗ 卷内零备份——worker backupStage 未产或卷错；just backup 手动补（数据主权 AD-12）"
  fail=1
else
  latest_ts=$(date -j -f "%Y-%m-%d" "$(printf '%s' "$latest" | sed -E 's/octopus-([0-9-]+)\.db/\1/')" "+%s" 2>/dev/null || echo 0)
  week_ago=$(date -v-7d "+%s")
  today=$(date "+%F")
  if [ "$latest_ts" -lt "$week_ago" ]; then
    echo "✗ 最新备份 ${latest} 已超 7 天（每日自产失效？查 worker 日志）"
    fail=1
  elif [ "$latest" != "octopus-${today}.db" ]; then
    echo "⚠ 最新备份 ${latest} 非今日（daily 尚未跑或昨日停机）"
  else
    echo "✓ 备份新鲜：${latest}"
  fi
fi

# 6 env 在场性（只读键名不读值）
if [ -f .env ]; then
  on=""
  off=""
  for k in LLM_API_KEY EMBEDDING_API_KEY VAPID_PUBLIC_KEY BARK_URL TELEGRAM_BOT_TOKEN SMTP_HOST TRUSTED_FETCH_HOSTS ADMIN_TOKEN; do
    if grep -q "^${k}=..*" .env; then on="${on} ${k}"; else off="${off} ${k}"; fi
  done
  echo "· env 已配置:${on}"
  echo "· env 未配置:${off}（缺项=对应能力缺省关，语义见 AGENTS State truth）"
else
  echo "⚠ 无 .env（能力全走缺省；模板抄 .env.example）"
fi

# 7 golden 标注提醒（Q1 阈值数据欠账）
if [ -d data/golden ] && [ -n "$(ls data/golden 2>/dev/null)" ]; then
  echo "✓ golden 标注数据在 data/golden/"
else
  echo "· golden 无标注数据（scripts/golden.ts sample→label→scan；Q1 阈值数值等它）"
fi

exit $fail
