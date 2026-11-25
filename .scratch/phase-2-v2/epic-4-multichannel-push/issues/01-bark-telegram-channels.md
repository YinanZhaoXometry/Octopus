# 01: Bark/Telegram 适配器 + notify 通道数组化

**What to build:** 配置 `BARK_URL` 或 `TELEGRAM_BOT_TOKEN`+`TELEGRAM_CHAT_ID` 后，高优情报（realtime ≥4、非免打扰）同时推到所有已配置通道——webpush 按订阅循环、Bark/Telegram 各一次；通道失败互不拖累；全通道未配置时行为与今天完全一致（skip 不写行）。

**Blocked by:** None

**Status:** done 2026-11-25

- [x] Bark 适配器：POST `<BARK_URL>` JSON `{title,body,url}`；env 缺项 → null；fixture server 断言形状
- [x] Telegram 适配器：POST sendMessage `{chat_id, text 三行}`；缺 token/chatId → null
- [x] PushPort 加 name；notify deps.channels：判据链既有断言零改动迁移全过
- [x] 全通道 null → skip 不写行（泛化零通道不烧首达）；webpush 零订阅但 bark 可用 → 照常推且记账
- [x] 通道抛错只记日志，他通道照发、pushed 照记（发送即记账语义原样）
- [x] worker 三通道组装；State truth 三 env + .env.example（④闭环绿）；`just spec` 全绿
