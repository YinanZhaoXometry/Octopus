# 01: SMTP 适配器接入通道数组

**What to build:** 配置 SMTP 六 env 后，高优情报双体邮件送达 TO（深链按钮）；不配零回归。jsonTransport 测试注入。

**Blocked by:** None

**Status:** ready-for-agent

- [ ] nodemailer 依赖 + email 适配器（name=email；缺 HOST/FROM/TO → null）
- [ ] jsonTransport fixture：mail 形状断言（from/to/subject/text/html 深链）
- [ ] worker 通道数组接入；State truth 六 env（④闭环绿）
- [ ] `just spec` 全绿
