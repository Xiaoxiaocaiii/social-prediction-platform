"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..", "src", "main", "resources", "static");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const source = fs.readFileSync(path.join(root, "js", "home-demo.js"), "utf8");
const home = html.slice(html.indexOf('<section id="page-trend"'), html.indexOf('<section id="page-predict"'));

assert.match(home, /ICIP 历史图文案例/);
assert.match(home, /<h3>流行度预测<\/h3>/);
assert.match(home, /填写内容[\s\S]*查看预测走势[\s\S]*了解参考案例/);
assert.match(home, /ICIP 历史案例检索与 v78 模型/);
assert.match(home, /示意图，非预测结果/);
assert.match(home, /href="#\/predict"/);
assert.doesNotMatch(home, /真实视频样本|流行度推演|全站平均热度|真实案例聚合|峰值天|第 30 天热度/);
assert.doesNotMatch(home, /<div class="home-demo-case"><\/div>/);

class Element {
    constructor() {
        this.textContent = "";
        this.listeners = {};
        this.attrs = {};
        const classes = new Set();
        this.classList = {
            add: (...items) => items.forEach((item) => classes.add(item)),
            remove: (...items) => items.forEach((item) => classes.delete(item)),
            contains: (item) => classes.has(item),
            toggle: (item, force) => {
                const enabled = force === undefined ? !classes.has(item) : force;
                if (enabled) classes.add(item); else classes.delete(item);
            }
        };
        this.style = { setProperty() {} };
    }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    setAttribute(name, value) { this.attrs[name] = value; }
    contains() { return false; }
}
const elements = new Map();
const get = (id) => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
};
const query = (selector) => get(selector);
let nextFrame;
let interval;
const windowMock = {
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: (callback) => { nextFrame = callback; return 1; },
    cancelAnimationFrame() {},
    setInterval: (callback) => { interval = callback; }
};
const documentMock = {
    getElementById: get,
    querySelector: query,
    visibilityState: "visible",
    addEventListener() {}
};
vm.runInNewContext(source, { window: windowMock, document: documentMock });
assert.equal(get("home-demo-tool-label").textContent, "内容文字");
assert.equal(get("home-demo-state").textContent, "演示：准备输入");
for (let time = 0; time <= 4000; time += 80) {
    const frame = nextFrame;
    nextFrame = null;
    if (frame) frame(time);
}
assert.equal(get("home-demo-input").textContent, "A mountain landscape on a sunny day");
assert.equal(get("home-demo-state").textContent, "演示完成");
assert.equal(get("home-demo-peak").textContent, "30 天");
assert.equal(get("home-demo-day30").textContent, "模型值");
assert.equal(get("home-demo-samples").textContent, "历史案例");
assert.match(query(".home-demo-overline").textContent, /演示/);
interval();
assert.equal(get("home-demo-tool-label").textContent, "研究对象");
assert.equal(get("home-demo-title").textContent, "社交网络分析");
get("home-demo-submit").listeners.click();
assert.equal(get("home-demo-title").textContent, "流行度预测");
assert.equal(get("home-demo-tool-label").textContent, "内容文字");
console.log("首页预测文案和演示测试通过");
