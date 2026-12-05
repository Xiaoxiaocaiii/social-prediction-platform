"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const source = fs.readFileSync(path.join(root, "src/main/resources/static/js/predict.js"), "utf8");
const reportSource = fs.readFileSync(path.join(root, "src/main/resources/static/js/predict-report.js"), "utf8");
const html = fs.readFileSync(path.join(root, "src/main/resources/static/index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "src/main/resources/static/css/style.css"), "utf8");

class Element {
    constructor() {
        this.value = "";
        this.src = "";
        this.files = [];
        this.children = [];
        this.listeners = {};
        this.attributes = {};
        const names = new Set();
        this.classList = {
            add: (...items) => items.forEach((item) => names.add(item)),
            remove: (...items) => items.forEach((item) => names.delete(item)),
            contains: (item) => names.has(item),
            toggle: (item, force) => {
                const add = force === undefined ? !names.has(item) : force;
                if (add) names.add(item); else names.delete(item);
                return add;
            }
        };
    }
    set innerHTML(value) { this._html = value; this.children = []; }
    get innerHTML() { return this._html || ""; }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    setAttribute(name, value) { this.attributes[name] = value; }
    getAttribute(name) { return this.attributes[name]; }
    removeAttribute(name) { delete this.attributes[name]; if (name === "src") this.src = ""; }
    querySelectorAll() { return []; }
    querySelector() { return null; }
    appendChild(child) { this.children.push(child); }
    focus(options) { this.lastFocus = options || true; }
    scrollIntoView(options) { this.lastScroll = options; }
    getBoundingClientRect() { return { top: 0 }; }
    showModal() { this.open = true; }
    close() { this.open = false; if (this.listeners.close) this.fire("close"); }
    fire(name, event = {}) { return this.listeners[name](event); }
}

class FormDataMock {
    constructor() { this.values = []; }
    append(key, value) { this.values.push([key, value]); }
    get(key) { const entry = this.values.find((item) => item[0] === key); return entry ? entry[1] : null; }
    getAll(key) { return this.values.filter((item) => item[0] === key).map((item) => item[1]); }
}

function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[ch]);
}

function response(offset, mode = "v78", imageUsed = true) {
    return {
        mode,
        prediction: Array.from({ length: 30 }, (_, i) => i + offset),
        outputScale: mode === "v78" ? "log2(Day_i / i + 1)" : null,
        referenceCount: 500,
        imageUsed,
        missingInputs: [],
        unknownTags: [],
        referenceCases: [{
            imageId: "23647573678",
            text: "nan Example nan",
            tags: ["a", "b", "c", "d", "<unsafe>"],
            datePosted: 1510000000,
            score: 0.42,
            curve: Array.from({ length: 30 }, (_, i) => i)
        }]
    };
}

async function main() {
    const elements = new Map();
    for (const match of html.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)) {
        const el = new Element();
        if (/\bclass="[^"]*\bhidden\b/.test(match[0])) el.classList.add("hidden");
        elements.set(match[1], el);
    }
    const get = (id) => {
        assert.ok(elements.has(id), `missing element ${id}`);
        return elements.get(id);
    };
    const uploads = [];
    const firstResponse = response(0);
    firstResponse.referenceCases.push(...Array.from({ length: 29 }, (_, i) => ({
        imageId: `case-${i + 2}`,
        text: i === 0 ? `${"long ".repeat(30)}<unsafe>` : (i === 1 ? "" : `Case ${i + 2}`),
        tags: [],
        datePosted: 1510000000,
        score: 0.4,
        curve: i === 2 ? [] : Array.from({ length: 30 }, (_, day) => day + i + 1)
    })));
    const emptyResponse = response(40, "v78", false);
    emptyResponse.referenceCases = [];
    emptyResponse.referenceCount = 0;
    let resolveFirst;
    const pendingFirst = new Promise((resolve) => { resolveFirst = resolve; });
    const outcomes = [
        pendingFirst, new Error("service unavailable"), response(10, "v78", false),
        response(20, "v78", false), response(30, "baseline", false), emptyResponse
    ];
    const revoked = [];
    let blobIndex = 0;
    const chartCalls = [];
    const listeners = {};
    const reports = [];
    let now = 100000;
    let timer = null;
    let timerCleared = false;
    const session = new Map();
    const images = new Map();
    const sessionStorage = {
        getItem: (key) => session.get(key) || null,
        setItem: (key, value) => session.set(key, String(value))
    };
    const indexedDB = {
        open() {
            const request = {};
            queueMicrotask(() => {
                request.result = {
                    transaction() {
                        const transaction = {
                            objectStore() {
                                return {
                                    put(file, key) {
                                        images.set(key, file);
                                        queueMicrotask(() => transaction.oncomplete());
                                    },
                                    get(key) {
                                        const read = {};
                                        queueMicrotask(() => {
                                            read.result = images.get(key);
                                            read.onsuccess();
                                            if (transaction.oncomplete) transaction.oncomplete();
                                        });
                                        return read;
                                    }
                                };
                            }
                        };
                        return transaction;
                    },
                    close() {}
                };
                request.onsuccess();
            });
            return request;
        }
    };
    class FakeDate extends Date {
        static now() { return now; }
    }
    const windowMock = {
        days: Array.from({ length: 30 }, (_, i) => `第 ${i + 1} 天`),
        miniTrend: () => "<svg></svg>",
        chartColors: () => ({ cyan: "#123456" }),
        chartTheme: () => "light",
        scrollTo() {},
        scrollY: 0,
        location: { hash: "#/predict" },
        sessionStorage,
        indexedDB,
        setInterval(callback) { timer = callback; timerCleared = false; return 1; },
        clearInterval() { timer = null; timerCleared = true; },
        addEventListener(name, callback) { listeners[name] = callback; }
    };
    const context = {
        document: { getElementById: get, createElement: () => new Element() },
        window: windowMock,
        URL: {
            createObjectURL: (blob) => {
                if (blob && blob.type === "text/html;charset=utf-8") reports.push(blob);
                return `blob:${++blobIndex}`;
            },
            revokeObjectURL: (url) => revoked.push(url)
        },
        FormData: FormDataMock,
        API: { async upload(url, data) {
            uploads.push({ url, data });
            const result = outcomes.shift();
            if (result instanceof Error) throw result;
            return result;
        } },
        echarts: {
            graphic: { LinearGradient: class {} },
            init(el) {
                return {
                    setOption(option) { chartCalls.push({ el, option }); },
                    dispose() {},
                    resize() {}
                };
            }
        },
        showToast: (message) => { context.lastToast = message; },
        formatNumber: (value) => value == null ? "-" : String(value),
        escapeHtml,
        Date: FakeDate, Number, String, Object, Array, Blob
    };
    vm.runInNewContext(reportSource, context, { filename: "predict-report.js" });
    vm.runInNewContext(source, context, { filename: "predict.js" });

    let prevented = false;
    get("predict-export").fire("click", { preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(context.lastToast, "请先完成预测，再导出报告。");
    get("predict-text").value = "first <script>";
    get("predict-date").value = "2026-01-02T10:20";
    get("predict-contacts").value = "0";
    get("predict-file").files = [{ name: "first.jpg", type: "image/jpeg" }];
    get("predict-file").fire("change");
    const firstSubmission = get("predict-submit").fire("click");
    assert.equal(get("predict-wait").classList.contains("hidden"), false);
    assert.equal(get("predict-elapsed").textContent, "0");
    now += 3200;
    timer();
    assert.equal(get("predict-elapsed").textContent, "3");
    resolveFirst(firstResponse);
    await firstSubmission;
    assert.equal(get("predict-wait").classList.contains("hidden"), true);
    assert.equal(timerCleared, true);
    assert.equal(uploads[0].data.get("contacts"), "0");
    assert.equal(get("predict-summary-text").textContent, "first <script>");
    assert.equal(get("predict-summary-image").src, "blob:2");
    assert.equal(get("predict-refs").children.length, 8);
    assert.equal(get("predict-refs-more").classList.contains("hidden"), false);
    assert.match(get("predict-summary-details").innerHTML, /2026-01-02 10:20/);
    assert.match(get("predict-summary-details").innerHTML, /联系人数量：<\/b>0/);
    assert.match(get("predict-summary-details").innerHTML, /历史图片数：<\/b>未填写/);
    const ref = get("predict-refs").children[0].innerHTML;
    assert.match(ref, /src="\/api\/reference-images\/23647573678"/);
    assert.match(ref, /loading="lazy"/);
    assert.ok(ref.indexOf('class="ref-image-button"') < ref.indexOf('class="ref-case-preview"'));
    assert.ok(ref.indexOf('class="ref-case-preview"') < ref.indexOf('class="ref-curve"'));
    assert.match(get("predict-refs").children[1].innerHTML, /图片暂不可用/);
    assert.match(ref, /Example/);
    assert.match(ref, /class="ref-case-preview"/);
    assert.doesNotMatch(ref, /<details class="ref-case-text">/);
    assert.doesNotMatch(ref, /\bnan\b/i);
    assert.match(ref, /综合检索得分 0\.42/);
    assert.doesNotMatch(ref, /data-predict-term/);
    assert.match(ref, /其余 2 个标签/);
    assert.match(ref, /&lt;unsafe&gt;/);
    assert.match(ref, /data-ref-compare="0"/);
    assert.match(ref, /在图中对照/);
    assert.match(get("predict-refs").children[1].innerHTML, /展开完整文字/);
    assert.doesNotMatch(get("predict-refs").children[1].innerHTML, /&lt;unsafe&gt;/);
    assert.match(css, /\.ref-case-text-toggle/);
    assert.doesNotMatch(get("predict-refs").children[1].innerHTML, /<details class="ref-case-text">/);
    assert.equal((get("predict-refs").children[1].innerHTML.match(/class="ref-case-preview"/g) || []).length, 1);
    assert.match(get("predict-refs").children[2].innerHTML, /无文字内容/);
    assert.match(get("predict-refs").children[3].innerHTML, /disabled>暂无可对照曲线/);
    assert.match(html, /<details class="predict-extra-details">/);
    assert.match(html, /账号资料不会自动获取，不清楚的项目可以留空，仍可开始预测/);
    for (const id of ["predict-user", "predict-tags"]) {
        assert.match(html, new RegExp('<label for="' + id + '">[^<]+<\\/label>'));
    }
    assert.doesNotMatch(html, /<label class="predict-field">(?:(?!<\/label>)[\s\S])*data-predict-term/);
    assert.ok(html.indexOf('id="predict-date"') < html.indexOf('<details class="predict-extra-details">'));
    assert.ok(html.indexOf('<details class="predict-extra-details">') < html.indexOf('id="predict-submit"'));
    assert.ok(html.indexOf('id="predict-chart"') < html.indexOf('class="result-kpis"'));
    assert.match(html, /class="predict-section-head predict-section-head-actions"[\s\S]*?<h2>预测结果<\/h2>[\s\S]*?id="predict-export"[\s\S]*?<\/div>\s*<div id="predict-result"/);
    assert.match(css, /#predict-trend:has\(#predict-result\.predict-loading\) #predict-export\s*\{\s*display:\s*none/);
    assert.match(html, /id="predict-read-guide"/);
    const guide = html.match(/<div id="predict-read-guide"[\s\S]*?<\/ul>/);
    assert.ok(guide);
    assert.match(guide[0], /不是播放量或浏览量，也不能换算成具体播放量或浏览量/);
    assert.match(guide[0], /文字和标签主要按英文处理，中文效果还没验证/);
    assert.doesNotMatch(guide[0], /业务指标和单位尚未确认|不是实时数据/);
    assert.doesNotMatch(html, /predict-term-result|解释：结果阅读说明|不是实时数据/);
    const refsTerm = get("predict-term-refs-text").innerHTML;
    assert.match(refsTerm, /500 条.*30 条/);
    assert.match(refsTerm, /<strong>综合检索得分<\/strong>/);
    assert.doesNotMatch(refsTerm, /文字默认收起/);

    const refsEl = get("predict-refs");
    const imageButton = new Element();
    imageButton.setAttribute("data-ref-image", "0");
    refsEl.fire("click", {
        target: { closest: (selector) => selector === "[data-ref-image]" ? imageButton : null }
    });
    assert.equal(get("reference-image-dialog").open, true);
    assert.equal(get("reference-image-title").textContent, "案例 1 的图片");
    assert.equal(get("reference-image-full").src, "/api/reference-images/23647573678");
    get("reference-image-close").fire("click");
    assert.equal(get("reference-image-dialog").open, false);
    assert.equal(get("reference-image-full").src, "");
    const failedImage = new Element();
    failedImage.classList.add("ref-case-image");
    failedImage.parentElement = imageButton;
    refsEl.fire("error", { target: failedImage });
    assert.equal(imageButton.disabled, true);
    assert.equal(imageButton.classList.contains("is-unavailable"), true);
    const buttons = Array.from({ length: 30 }, (_, index) => {
        const button = new Element();
        const card = new Element();
        button.closest = () => card;
        button.card = card;
        button.setAttribute("data-ref-compare", String(index));
        button.disabled = index === 3;
        return button;
    });
    refsEl.querySelectorAll = (selector) => selector === "[data-ref-compare]"
        ? buttons.slice(0, refsEl.children.length) : [];
    refsEl.querySelector = (selector) => {
        const match = selector.match(/data-ref-compare="(\d+)"/);
        return match ? buttons[Number(match[1])] : null;
    };
    const choose = (index) => refsEl.fire("click", {
        target: { closest: (selector) => selector === "[data-ref-compare]" ? buttons[index] : null }
    });
    const textButton = new Element();
    const textPreview = new Element();
    textButton.setAttribute("data-ref-text", "1");
    textButton.setAttribute("aria-expanded", "false");
    textButton.parentElement = { querySelector: () => textPreview };
    const toggleText = () => refsEl.fire("click", {
        target: { closest: (selector) => selector === "[data-ref-text]" ? textButton : null }
    });
    toggleText();
    assert.equal(textPreview.textContent, `${"long ".repeat(30)}<unsafe>`);
    assert.equal(textButton.textContent, "收起文字");
    toggleText();
    assert.ok(textPreview.textContent.endsWith("…"));
    assert.equal(textButton.textContent, "展开完整文字");
    choose(0);
    assert.equal(get("predict-compare").classList.contains("hidden"), false);
    assert.equal(get("predict-compare-title").textContent, "正在对照：案例 1");
    assert.equal(get("predict-compare-text").textContent, "Example");
    assert.equal(buttons[0].getAttribute("aria-pressed"), "true");
    assert.equal(chartCalls.at(-1).option.series.length, 2);
    assert.equal(get("predict-compare").lastScroll.block, "start");
    get("predict-refs-more").fire("click");
    assert.equal(refsEl.children.length, 16);
    assert.equal(buttons[0].getAttribute("aria-pressed"), "true");
    choose(9);
    assert.equal(get("predict-compare-title").textContent, "正在对照：案例 10");
    assert.equal(buttons[0].getAttribute("aria-pressed"), "false");
    assert.equal(buttons[9].getAttribute("aria-pressed"), "true");
    assert.equal(chartCalls.at(-1).option.series[1].data[0], 9);
    get("predict-export").fire("click", { preventDefault() { throw new Error("unexpected prevention"); } });
    const firstReport = await reports[0].text();
    assert.match(firstReport, /first &lt;script&gt;/);
    assert.match(firstReport, /案例 10（当前对照）/);
    assert.match(firstReport, /class="reference-line"/);
    assert.equal(uploads.length, 1);
    const savedSession = session.get("predict-session-v1");
    const saved = JSON.parse(savedSession);
    assert.equal(saved.view, "result");
    assert.equal(saved.referencesShown, 16);
    assert.equal(saved.compareCaseIndex, 9);
    assert.ok(images.has(saved.form.imageKey));
    assert.ok(images.has(saved.result.imageKey));
    get("predict-compare-back").fire("click");
    assert.equal(buttons[9].card.lastScroll.block, "start");
    assert.equal(buttons[9].lastFocus.preventScroll, true);
    assert.equal(buttons[9].getAttribute("aria-pressed"), "true");
    get("predict-refs-more").fire("click");
    assert.equal(refsEl.children.length, 24);
    get("predict-refs-more").fire("click");
    assert.equal(refsEl.children.length, 30);
    assert.equal(get("predict-refs-more").classList.contains("hidden"), true);
    assert.equal(get("predict-refs-more").disabled, true);
    get("predict-compare-clear").fire("click");
    assert.equal(get("predict-compare").classList.contains("hidden"), true);
    assert.equal(chartCalls.at(-1).option.series.length, 1);
    choose(0);
    choose(0);
    assert.equal(get("predict-compare").classList.contains("hidden"), true);
    choose(0);

    get("predict-edit").fire("click");
    get("upload-clear").fire("click", { stopPropagation() {} });
    assert.ok(revoked.includes("blob:1"));
    assert.ok(!revoked.includes("blob:2"));
    get("predict-text").value = "failed attempt";
    await get("predict-submit").fire("click");
    assert.equal(context.lastToast, "service unavailable");
    assert.equal(get("predict-error").classList.contains("hidden"), false);
    assert.equal(get("predict-error-message").textContent, "service unavailable");
    assert.equal(timerCleared, true);
    assert.equal(get("predict-previous").classList.contains("hidden"), false);
    get("predict-previous").fire("click");
    assert.equal(get("predict-summary-text").textContent, "first <script>");
    assert.equal(get("predict-summary-image").src, "blob:2");
    assert.equal(get("predict-compare").classList.contains("hidden"), true);
    get("predict-export").fire("click", { preventDefault() { throw new Error("unexpected prevention"); } });
    const previousReport = await reports[1].text();
    assert.match(previousReport, /first &lt;script&gt;/);
    assert.doesNotMatch(previousReport, /failed attempt/);

    get("predict-edit").fire("click");
    get("predict-text").value = "second & different";
    get("predict-contacts").value = "";
    get("predict-tags").value = "sky, clouds";
    await get("predict-submit").fire("click");
    assert.equal(get("predict-error").classList.contains("hidden"), true);
    assert.equal(get("predict-summary-image").classList.contains("hidden"), true);
    assert.equal(get("predict-summary-text").textContent, "second & different");
    assert.ok(revoked.includes("blob:2"));
    const mainChart = chartCalls.filter((call) => call.el === get("predict-chart")).at(-1);
    assert.equal(mainChart.option.series[0].data[0], 10);

    get("predict-edit").fire("click");
    get("predict-text").value = "third";
    await get("predict-submit").fire("click");
    assert.equal(get("predict-summary-text").textContent, "third");
    get("predict-previous").fire("click");
    assert.equal(get("predict-summary-text").textContent, "third");

    get("predict-edit").fire("click");
    get("predict-text").value = "different model";
    await get("predict-submit").fire("click");
    get("predict-edit").fire("click");
    get("predict-text").value = "empty references";
    await get("predict-submit").fire("click");
    assert.equal(get("predict-refs").innerHTML, '<div class="empty">这次没有可展示的历史案例。</div>');
    assert.equal(get("predict-compare").classList.contains("hidden"), true);
    assert.equal(uploads.length, 6);

    session.set("predict-session-v1", savedSession);
    elements.clear();
    for (const match of html.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)) {
        const el = new Element();
        if (/\bclass="[^"]*\bhidden\b/.test(match[0])) el.classList.add("hidden");
        elements.set(match[1], el);
    }
    vm.runInNewContext(source, context, { filename: "predict-reloaded.js" });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(get("predict-subject").classList.contains("hidden"), true);
    assert.equal(get("predict-summary-text").textContent, "first <script>");
    assert.ok(get("predict-summary-image").src.startsWith("blob:"));
    assert.equal(get("predict-text").value, "first <script>");
    assert.equal(get("predict-refs").children.length, 16);
    assert.equal(get("predict-compare-title").textContent, "正在对照：案例 10");
    assert.equal(uploads.length, 6);
    get("predict-export").fire("click", { preventDefault() { throw new Error("unexpected prevention"); } });
    const restoredReport = await reports[2].text();
    assert.match(restoredReport, /案例 10（当前对照）/);
    assert.match(restoredReport, /src="blob:/);
    assert.equal(uploads.length, 6);

    saved.referencesShown = 9;
    saved.compareCaseIndex = null;
    session.set("predict-session-v1", JSON.stringify(saved));
    elements.clear();
    for (const match of html.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)) {
        const el = new Element();
        if (/\bclass="[^"]*\bhidden\b/.test(match[0])) el.classList.add("hidden");
        elements.set(match[1], el);
    }
    vm.runInNewContext(source, context, { filename: "predict-legacy-session.js" });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(get("predict-refs").children.length, 9);
    get("predict-refs-more").fire("click");
    assert.equal(get("predict-refs").children.length, 17);
    console.log("预测结果交互测试通过");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
