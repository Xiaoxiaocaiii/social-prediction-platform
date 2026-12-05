"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../src/main/resources/static/js/predict-report.js"), "utf8");
const context = { window: { location: { origin: "http://localhost:8080" } }, Date, Number, String, Object, Array, Math };
vm.runInNewContext(source, context);
const build = context.window.PredictReport.build;
const prediction = Array.from({ length: 30 }, (_, index) => index / 7);
const cases = Array.from({ length: 5 }, (_, index) => ({
    imageId: String(12345 + index),
    text: index === 4 ? '<img src=x onerror="alert(1)">' : `Case ${index + 1}`,
    score: index / 10,
    tags: ["<test>"],
    datePosted: 1510000000,
    curve: Array.from({ length: 30 }, (_, day) => day / 10)
}));
const snapshot = {
    text: "My <script>alert(1)</script> & text",
    datePosted: 1767312000,
    userId: "user",
    tags: ["sky", "cloud"],
    contacts: "0",
    photoCount: null,
    meanViews: null,
    imageUrl: "blob:example",
    data: {
        mode: "v78", prediction, outputScale: "log2(Day_i / i + 1)",
        referenceCount: 500, referenceCases: cases
    }
};

const report = build(snapshot, { caseIndex: 4, note: "<not a tag>", createdAt: new Date(1767312000000) });
assert.match(report, /流行度预测报告/);
assert.match(report, /打印 \/ 保存为 PDF/);
assert.doesNotMatch(report, /<meta\s+[^>]*name\s*=\s*["']?viewport/i);
assert.match(report, /My &lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; text/);
assert.doesNotMatch(report, /<script>/);
assert.match(report, /src="blob:example"/);
assert.match(report, /<dt>联系人数量<\/dt><dd>0<\/dd>/);
assert.match(report, /<dt>历史图片数<\/dt><dd>未填写<\/dd>/);
assert.match(report, /模型值最高的一天<\/span><strong>第 30 天/);
assert.match(report, /检索案例数<\/span><strong>500/);
assert.match(report, /log2\(Day_i \/ i \+ 1\)/);
assert.match(report, /&lt;not a tag&gt;/);
assert.match(report, /案例 5（当前对照）/);
assert.match(report, /案例 5 历史曲线/);
assert.match(report, /class="reference-line"/);
assert.match(report, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
assert.doesNotMatch(report, /<img src=x/);
assert.match(report, /报告列出前 3 条及当前对照案例/);
assert.doesNotMatch(report, /<h3>案例 4/);
assert.equal((report.match(/class="case-image"/g) || []).length, 4);
assert.match(report, /src="http:\/\/localhost:8080\/api\/reference-images\/12345"/);
assert.match(report, /aria-label="案例 5 的历史曲线"/);
assert.match(report, /图片暂不可用/);
assert.match(report, /id="print-report" type="button" disabled/);
assert.equal((report.match(/<th scope="row">/g) || []).length, 30);

const missingCase = build({
    data: { prediction, referenceCases: [{ imageId: "../bad", curve: [null, NaN], text: "missing" }] }
});
assert.match(missingCase, /案例历史曲线暂不可用/);
assert.match(missingCase, /图片暂不可用/);
assert.doesNotMatch(missingCase, /api\/reference-images\/\.\./);
assert.doesNotMatch(missingCase, /NaN|Infinity/);

const noCases = build({
    text: "constant curve",
    tags: [],
    imageKey: "image-missing",
    data: { mode: "baseline", prediction: Array(30).fill(0), referenceCases: [] }
});
assert.match(noCases, /已提供，图片当前无法恢复/);
assert.match(noCases, /当前为备用预测模式/);
assert.match(noCases, /本次没有可展示的参考案例/);
assert.doesNotMatch(noCases, /class="reference-line"/);
assert.doesNotMatch(noCases, /NaN|Infinity/);
assert.throws(() => build({ data: { prediction: [1] } }), /没有可导出的完整预测结果/);
assert.throws(() => build({ data: { prediction: Array(30).fill(NaN) } }), /没有可导出的完整预测结果/);
console.log("预测报告内容测试通过");
