---
type: epic
title: "Phase4/E10：ADMIN_TOKEN 写接口守卫"
parent: initiative-intel-command-center
covers: []
after: ["epic-email-channel"]
refined: false
risk: medium
---

# Phase4/E10：ADMIN_TOKEN 写接口守卫

## Description

spine Conventions（L165）声明契约落地：「无用户体系，单管理员 token 经 env `ADMIN_TOKEN` 保护写接口」。现状：epic-13 PWA 后手机（同局域网）可打到 colima `*:3000` 的全部未守卫写接口——当下真实暴露。middleware 统一拦写方法（POST/PATCH/DELETE），凭据= `x-admin-token` header 或 `admin_token` cookie；`ADMIN_TOKEN` 未配置=守卫关闭（单用户 localhost 信任模型，UX 零改）。配套最小 /login 落 cookie 面（配置了 token 才需要）。

## Outcome

局域网/远程访问场景下写接口有单管理员门；localhost 缺省体验零变化。

## Done when

- [ ] middleware 写方法拦截：无 token 配置=直通；有 token 配置、无/错凭据=401（GET 永不拦）。
- [ ] /api/auth 验 token 落 httpOnly cookie + /login 最小表单页（仅 ADMIN_TOKEN 配置时有意义）。
- [ ] State truth 登记 ADMIN_TOKEN；`.env.example` 同 commit 加行（④闭环绿）；`just spec` 全绿。

## Boundaries

- 不做用户体系/多用户/会话过期（spine：无用户体系）。
- 不拦 GET/HEAD；不拦 worker 内部面（无 HTTP）。
