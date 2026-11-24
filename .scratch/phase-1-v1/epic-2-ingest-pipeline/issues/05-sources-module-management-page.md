# 05: sources 模块 + 管理页（shadcn 引入）

**What to build:** sources 模块的配置面（AD-5：本模块唯一写 sources 表）：增/改/暂停恢复/删（删源不删情报——raw_entries SET NULL 生效）；管理页 = 第一个真 UI：shadcn/ui + Tailwind 4 init（暗色默认，UX spine 定档），列表（健康度/连续失败/上次抓取）+ 新建/编辑对话框 + 暂停开关 + 删除确认；不健康源计数 API 就位（指挥台顶栏 epic-4 渲染）。

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] CRUD+暂停 API 走 sources 模块函数（缝 A 可测）；非本模块不得写 sources（断言②有真对象）
- [ ] 删除含情报的源：sources 行消失、raw_entries/items/item_sources 全保留（SET NULL 验证）
- [ ] 管理页可用：列表/新增/编辑/暂停/删除确认；不健康源红色（health-bad 语义色）
- [ ] Tailwind 4 + shadcn init（暗色默认）；`just dev` 出管理页
- [ ] env 闭环/断言②③不红；`just spec` 绿
