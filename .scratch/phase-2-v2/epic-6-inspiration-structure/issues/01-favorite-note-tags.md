# 01: favorites note/tags 列 + 编辑面 + 标签筛选

**What to build:** 收藏条目可写一句话备注与标签，灵感库页可内联编辑并按标签筛选——收藏从链接堆变成可检索的行动种子库。

**Blocked by:** None

**Status:** ready-for-agent

- [ ] 迁移 0008（note/tags 可空列，幂等）
- [ ] setFavoriteMeta（command 写者域）+ PATCH /api/favorites + GET 透传
- [ ] 灵感库页：备注/标签展示 + 内联编辑 + 标签筛选 chips
- [ ] toggleFavorite 既有语义零回归；`just spec` 全绿
