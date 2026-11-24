# 05: app 心跳端点 + 空壳页真健康

**What to build:** 心跳端点只读返回三方健康：app 进程、DB 读写探测、worker 最近 tick。worker 活性从 jobs 表最近完成的 platform.heartbeat 行推导——**不加新表**，app 对 jobs 只读（写只归 pipeline，AD-2/AD-5 不破）。指挥台空壳页把三项健康显示出来。

**Blocked by:** 04

**Status:** done 2026-11-24（phase/1-v1）

- [x] 端点返回三字段：app / db / worker（无 worker 运行记录时 worker=null）— e2e 冒烟 curl 验证
- [x] worker 活性只来自 jobs 表读；app 不写任何流水线域表（health() 在 command 模块，只读 SELECT）
  - 实现注记：db 探测为只读（SELECT 1），不做写探测——写路径由启动迁移（instrumentation）证明，健康检查不制造垃圾写
- [x] 空壳页展示三项健康（同 health() 数据面，AD-15 数据源单一）
- [x] 端点处理器缝 A 可测：health() 3 tests（fresh/stale、null、db=error 不抛）；路由/page 是薄壳
- [x] `just spec` 绿（19/19）
- 实现中修复：Edge 运行时加载原生模块（instrumentation 加 NEXT_RUNTIME 守卫）；Next 打包后迁移目录解析（改 cwd 相对路径）——env 闭环测试增框架内建变量白名单（NEXT_RUNTIME）
