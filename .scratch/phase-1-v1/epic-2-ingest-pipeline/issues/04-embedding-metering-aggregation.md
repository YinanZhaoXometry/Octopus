# 04: embedding 端口 + usage 计量 + 聚合 stage

**What to build:** 智谱 embedding-3 适配器（openai-compatible，env 三键）；每次调用插 usage_log（caller=aggregate）；聚合 stage：活跃窗口内新 raw_entries 归并——向量相似（sqlite-vec）且在阈值内并入已有 item（item_sources 追加成员、item id 稳定、canonical=最早发布），否则 1:1 生成新 item；无 key/扩展失败全 1:1（grill 决议）。

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] 同向量两条目合并一 item 两成员；第三次归并不换 item id（canonical 稳定）
- [ ] canonical=最早发布成员；items 标题/正文取 canonical
- [ ] 无 EMBEDDING_API_KEY → 全 1:1，零 embedding 调用，零 usage_log 行
- [ ] 有 key 路径：每次调用一行 usage_log（caller=aggregate, tokens 记账）
- [ ] sqlite-vec items_vec 迁移（原始 DDL）；扩展加载失败 → 降级路径 + 记录（Gotcha/memlog）
- [ ] `just spec` 绿
