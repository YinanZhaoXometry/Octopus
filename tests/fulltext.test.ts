import { describe, it, expect } from "vitest";
import { extractArticleText, FULLTEXT_MAX_CHARS } from "../src/modules/pipeline/fulltext";

// 缝 A：提取纯函数（HTML → 正文文本）。fixture HTML 直接喂真 readability（epic-2 fixture 先例）。
// 正文长度要够 readability 评分器工作：微型页它会把 nav 也并入内容（合成页不真实）。
const paras = Array.from({ length: 8 }, (_, i) => `<p>第${i}段：这里是一段足够长的正文内容，讲述事件的来龙去脉与具体细节，确保评分器能把文章主体识别出来并隔离导航与页脚。</p>`).join("");
const PAGE = `<html><head><title>T</title><style>body{color:red}</style></head><body>
<nav>菜单 首页 登录</nav><script>window.evil()</script>
<article><h1>标题在此</h1>${paras}</article>
<footer>版权所有 备案号</footer></body></html>`;

describe("全文提取纯函数（epic-6 票 02，闭合 epic-2 Deferred）", () => {
  it("提取正文：剥 script/style/nav/footer，保留正文段落，压空白", () => {
    const text = extractArticleText(PAGE);
    expect(text).toContain("标题在此");
    expect(text).toContain("第0段：这里是一段足够长的正文内容");
    expect(text).toContain("第7段");
    expect(text).not.toContain("evil()");
    expect(text).not.toContain("body{color:red}");
    expect(text).not.toContain("菜单 首页 登录");
    expect(text).not.toContain("备案号");
    expect(text).not.toMatch(/\s{2,}/); // 压空白
  });

  it("无可读正文 → null（纯脚本页 / 空文档 / 解析炸）", () => {
    expect(extractArticleText("<html><body><script>1+1</script></body></html>")).toBeNull();
    expect(extractArticleText("")).toBeNull();
    expect(extractArticleText("<html><body></body></html>")).toBeNull();
  });

  it("20k 字上限（防巨页灌库；评估侧 4000 截断不变）", () => {
    const huge = `<html><body><article><p>${"很长的正文。".repeat(20000)}</p></article></body></html>`;
    const text = extractArticleText(huge);
    expect(text!.length).toBe(FULLTEXT_MAX_CHARS);
  });
});
