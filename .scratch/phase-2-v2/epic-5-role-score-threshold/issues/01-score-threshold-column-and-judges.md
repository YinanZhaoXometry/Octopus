# 01: score_threshold 列 + 判据三处 + 白盒抽屉字段

**What to build:** 某战线在白盒抽屉设专属阈值（如 3）后，该战线的角标计数、卡片高优分段、推送判据同时按 3 判定；不设的战线照旧全局 4——三处判据同源永不漂移。

**Blocked by:** None

**Status:** ready-for-agent

- [ ] 迁移 0007（roles.score_threshold INTEGER 可空，幂等）
- [ ] notify：阈值读 role 行 COALESCE——threshold=3 时 score3 推送、threshold=5 时 score4 不推
- [ ] deckState：counts.highUnread 与 cards 分段按各战区阈值归段（A=5/B=3/C=NULL 断言）
- [ ] roles API + 白盒抽屉：2~5 校验、空=全局 4、越界 400
- [ ] 既有构成裁决/判据断言零回归；`just spec` 全绿
