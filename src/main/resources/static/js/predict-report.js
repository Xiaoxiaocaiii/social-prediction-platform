(function (root) {
    "use strict";

    function escape(value) {
        return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
        });
    }

    function number(value) {
        if (typeof value !== "number" || !Number.isFinite(value)) return "—";
        return String(Math.round(value * 10000) / 10000);
    }

    function localDate(seconds, withTime) {
        if (seconds == null || !Number.isFinite(Number(seconds))) return "未知";
        const date = new Date(Number(seconds) * 1000);
        if (!Number.isFinite(date.getTime())) return "未知";
        const pad = function (value) { return String(value).padStart(2, "0"); };
        const dateText = date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
        return withTime ? dateText + " " + pad(date.getHours()) + ":" + pad(date.getMinutes()) : dateText;
    }

    function chart(prediction, comparison, label) {
        const width = 760, height = 250, left = 78, right = 46, top = 20, bottom = 38;
        const values = prediction.concat(comparison || []).filter(function (value) {
            return typeof value === "number" && Number.isFinite(value);
        });
        let min = Math.min.apply(null, values), max = Math.max.apply(null, values);
        if (min === max) {
            const padding = Math.max(Math.abs(min) * 0.1, 1);
            min -= padding;
            max += padding;
        } else {
            const padding = (max - min) * 0.08;
            min -= padding;
            max += padding;
        }
        function x(index) { return left + index * (width - left - right) / 29; }
        function y(value) { return top + (max - value) * (height - top - bottom) / (max - min); }
        function paths(points, cssClass) {
            const segments = [];
            let segment = [];
            points.slice(0, 30).forEach(function (value, index) {
                if (typeof value === "number" && Number.isFinite(value)) {
                    segment.push(x(index).toFixed(2) + "," + y(value).toFixed(2));
                } else if (segment.length) {
                    segments.push(segment);
                    segment = [];
                }
            });
            if (segment.length) segments.push(segment);
            return segments.map(function (pointsInSegment) {
                return '<polyline class="' + cssClass + '" points="' + pointsInSegment.join(" ") + '"/>';
            }).join("");
        }
        const grid = Array.from({ length: 5 }, function (_, index) {
            const value = max - (max - min) * index / 4;
            const position = top + (height - top - bottom) * index / 4;
            return '<line class="grid" x1="' + left + '" x2="' + (width - right) +
                '" y1="' + position + '" y2="' + position + '"/>' +
                '<text class="axis" x="' + (left - 9) + '" y="' + (position + 4) +
                '" text-anchor="end">' + escape(number(value)) + "</text>";
        }).join("");
        const labels = [0, 9, 19, 29].map(function (index) {
            return '<text class="axis" x="' + x(index).toFixed(2) + '" y="' + (height - 10) +
                '" text-anchor="middle">第 ' + (index + 1) + " 天</text>";
        }).join("");
        return '<svg viewBox="0 0 ' + width + " " + height +
            '" role="img" aria-label="' + escape(label || ("30 天预测曲线" +
                (comparison ? "与所选案例曲线" : ""))) + '">' +
            grid + labels + paths(prediction, "prediction-line") +
            (comparison ? paths(comparison, "reference-line") : "") + "</svg>";
    }

    function caseImage(item, index) {
        const imageId = String(item.imageId == null ? "" : item.imageId);
        const origin = root.location && root.location.origin;
        if (!/^[0-9]{1,20}$/.test(imageId) || !origin || !/^https?:\/\//.test(origin)) {
            return '<div class="case-image-missing">图片暂不可用</div>';
        }
        const url = origin + "/api/reference-images/" + imageId;
        return '<div class="case-image-frame"><img class="case-image" src="' + escape(url) +
            '" alt="案例 ' + (index + 1) + ' 的图片"><span class="case-image-missing" hidden>图片暂不可用</span></div>';
    }

    function build(snapshot, options) {
        options = options || {};
        if (!snapshot || !snapshot.data || !Array.isArray(snapshot.data.prediction) ||
                snapshot.data.prediction.length !== 30 ||
                !snapshot.data.prediction.every(function (value) {
                    return typeof value === "number" && Number.isFinite(value);
                })) {
            throw new Error("没有可导出的完整预测结果");
        }
        const data = snapshot.data;
        const prediction = data.prediction;
        const cases = Array.isArray(data.referenceCases) ? data.referenceCases : [];
        const selectedIndex = Number.isInteger(options.caseIndex) ? options.caseIndex : -1;
        const selected = selectedIndex >= 0 && selectedIndex < cases.length ? cases[selectedIndex] : null;
        const comparison = selected && Array.isArray(selected.curve) &&
            selected.curve.some(function (value) { return typeof value === "number" && Number.isFinite(value); })
            ? selected.curve : null;
        const peakIndex = prediction.reduce(function (peak, value, index) {
            return value > prediction[peak] ? index : peak;
        }, 0);
        const tags = Array.isArray(snapshot.tags) && snapshot.tags.length ? snapshot.tags.join("、") : "未填写";
        const fields = [
            ["发布时间（可为计划时间）", localDate(snapshot.datePosted, true)],
            ["图片", snapshot.imageUrl ? "已提供" : (snapshot.imageKey ? "已提供，图片当前无法恢复" : "未提供")],
            ["发布账号 ID", snapshot.userId || "未填写"],
            ["标签", tags],
            ["联系人数量", snapshot.contacts == null ? "未填写" : snapshot.contacts],
            ["历史图片数", snapshot.photoCount == null ? "未填写" : snapshot.photoCount],
            ["历史平均浏览数", snapshot.meanViews == null ? "未填写" : snapshot.meanViews]
        ];
        const inputFields = fields.map(function (field) {
            return "<div><dt>" + escape(field[0]) + "</dt><dd>" + escape(field[1]) + "</dd></div>";
        }).join("");
        const image = /^blob:/.test(snapshot.imageUrl || "")
            ? '<img class="input-image" src="' + escape(snapshot.imageUrl) + '" alt="本次预测上传的图片">' : "";
        const referenceCount = data.mode === "v78" ? data.referenceCount : data.usedSampleCount;
        const displayedCases = cases.slice(0, 3).map(function (item, index) { return { item: item, index: index }; });
        if (selected && selectedIndex >= 3) displayedCases.push({ item: selected, index: selectedIndex });
        const referenceHtml = displayedCases.length ? displayedCases.map(function (entry) {
            const item = entry.item || {};
            const text = String(item.text || "").replace(/(^|\s)nan(?=\s|$)/gi, "$1")
                .replace(/[ \t]{2,}/g, " ").trim() || "无文字内容";
            const itemTags = Array.isArray(item.tags) && item.tags.length ? item.tags.join("、") : "无";
            const hasCurve = Array.isArray(item.curve) && item.curve.some(function (value) {
                return typeof value === "number" && Number.isFinite(value);
            });
            const caseCurve = hasCurve
                ? chart(item.curve, null, "案例 " + (entry.index + 1) + " 的历史曲线")
                : '<p class="muted">案例历史曲线暂不可用。</p>';
            return '<article class="case"><h3>案例 ' + (entry.index + 1) +
                (entry.index === selectedIndex ? "（当前对照）" : "") + "</h3>" +
                '<div class="case-body">' + caseImage(item, entry.index) +
                '<div><p class="case-text">' + escape(text) + "</p><p class=\"case-meta\">发布日期：" +
                escape(localDate(item.datePosted, false)) + "　|　综合检索得分：" +
                escape(number(item.score)) + "　|　标签：" + escape(itemTags) + "</p></div></div>" +
                '<div class="case-chart"><p class="case-chart-title">案例历史走势</p>' + caseCurve +
                "</div></article>";
        }).join("") : '<p class="muted">本次没有可展示的参考案例。</p>';
        const tableRows = Array.from({ length: 6 }, function (_, row) {
            const cells = Array.from({ length: 5 }, function (_, column) {
                const index = row * 5 + column;
                return '<th scope="row">' + (index + 1) + " 天</th><td>" + escape(number(prediction[index])) + "</td>";
            }).join("");
            return "<tr>" + cells + "</tr>";
        }).join("");
        const createdAt = options.createdAt instanceof Date ? options.createdAt : new Date();
        const generated = localDate(createdAt.getTime() / 1000, true);
        const isV78 = data.mode === "v78";
        const scale = data.outputScale ? escape(data.outputScale) : "未提供";
        const note = options.note ? '<p class="muted">' + escape(options.note) + "</p>" : "";
        const compareLegend = comparison ? '<span><i class="legend reference"></i>案例 ' +
            (selectedIndex + 1) + " 历史曲线</span>" : "";
        const description = isV78
            ? "曲线由 ICIP 图文检索配合 v78 模型得到；检索库来自 2017～2019 年的英文图文数据。文字和标签主要按英文处理，中文效果还没验证。"
            : "当前为备用预测模式，结果不要与 v78 直接比较。";
        return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
            '<meta name="viewport" content="width=device-width,initial-scale=1"><title>流行度预测报告</title>' +
            '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src \'self\' blob: data:; style-src \'unsafe-inline\'; script-src \'nonce-predict-report\'">' +
            '<style>' +
            ' *{box-sizing:border-box}body{margin:0;background:#f1efea;color:#25282c;font:14px/1.65 "Microsoft YaHei",sans-serif}' +
            '.toolbar{position:sticky;top:0;z-index:1;display:flex;justify-content:center;align-items:center;gap:16px;padding:12px;background:#fff;border-bottom:1px solid #ddd}' +
            '.toolbar button{padding:9px 18px;border:0;border-radius:8px;background:#c86b43;color:#fff;font:inherit;font-weight:700;cursor:pointer}' +
            '.report{max-width:860px;margin:24px auto;background:#fff;padding:44px 48px;box-shadow:0 4px 20px #0001}' +
            '.eyebrow{color:#a74e2d;font-size:12px;letter-spacing:2px;font-weight:700}h1,h2,h3{color:#202226;line-height:1.3}h1{font-size:28px;margin:6px 0}h2{font-size:19px;margin:0 0 12px}h3{font-size:15px;margin:0 0 6px}' +
            '.muted,.meta,.case-meta{color:#646970;font-size:12px}.section{border-top:1px solid #ddd;padding-top:20px;margin-top:24px}' +
            '.input-content{white-space:pre-wrap;overflow-wrap:anywhere}.input-image{display:block;max-width:220px;max-height:150px;object-fit:contain;margin:10px 0}' +
            'dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 24px;margin:15px 0 0}dl div{display:flex;gap:8px;min-width:0}dt{font-weight:700;flex-shrink:0}dd{margin:0;overflow-wrap:anywhere}' +
            '.stats{display:flex;gap:12px;margin:16px 0}.stat{flex:1;background:#f5f3ef;padding:10px 12px}.stat strong{display:block;font-size:18px}.stat span{font-size:12px;color:#646970}' +
            'svg{display:block;width:100%;height:auto}.grid{stroke:#e1e1e1;stroke-width:1}.axis{fill:#535962;font-size:12px}.prediction-line,.reference-line{fill:none;stroke:#3a5a8c;stroke-width:3}.reference-line{stroke:#5f8b7c;stroke-width:2;stroke-dasharray:7 5}' +
            '.legend-row{display:flex;gap:20px;color:#555;font-size:12px}.legend{display:inline-block;width:20px;border-top:3px solid #3a5a8c;vertical-align:middle;margin-right:5px}.legend.reference{border-color:#5f8b7c;border-top-style:dashed}' +
            'table{width:100%;border-collapse:collapse;font-size:11px}th,td{border:1px solid #ddd;padding:5px 6px;text-align:left}th{background:#f5f3ef;white-space:nowrap}td{overflow-wrap:anywhere}' +
            '.case{border-top:1px solid #e7e4de;padding:16px 0;break-inside:avoid}.case-body{display:grid;grid-template-columns:180px minmax(0,1fr);gap:16px;align-items:start}.case-image-frame,.case-image-missing{min-height:110px;background:#f5f3ef;display:grid;place-items:center;text-align:center;color:#646970;font-size:12px}.case-image{display:block;max-width:180px;max-height:150px;width:auto;height:auto;object-fit:contain}.case-image[hidden],.case-image-missing[hidden]{display:none}.case-text{white-space:pre-wrap;overflow-wrap:anywhere;margin:0}.case-meta{margin:6px 0 0}.case-chart{max-width:500px;margin-top:12px}.case-chart-title{font-size:12px;color:#646970;margin:0 0 4px}' +
            '@media(max-width:640px){.report{padding:24px 18px;margin:0}dl{grid-template-columns:1fr}.stats{flex-wrap:wrap}.toolbar{flex-wrap:wrap}table{font-size:9px}th,td{padding:3px 2px}.case-body{grid-template-columns:1fr}.case-image-frame{justify-items:start}}' +
            '@media print{@page{size:A4;margin:16mm}body{background:#fff}.toolbar{display:none}.report{max-width:none;margin:0;padding:0;box-shadow:none}.section{break-inside:auto}.stats{break-inside:avoid}svg{max-height:240px}.case{break-inside:avoid}}' +
            '</style></head><body><div class="toolbar"><button id="print-report" type="button" disabled>打印 / 保存为 PDF</button>' +
            '<span id="print-status">正在准备案例图片…</span></div><main class="report">' +
            '<header><div class="eyebrow">POPULARITY PREDICTION REPORT</div><h1>流行度预测报告</h1>' +
            '<div class="meta">报告生成时间：' + escape(generated) + "　|　" +
            (isV78 ? "ICIP 历史案例检索 + v78 模型" : "备用预测模式") + "</div></header>" +
            '<section class="section"><h2>一、预测内容</h2><div class="input-content">' +
            escape(snapshot.text || "未提供") + "</div>" + image + "<dl>" + inputFields + "</dl></section>" +
            '<section class="section"><h2>二、30 天预测走势</h2><div class="stats">' +
            '<div class="stat"><span>模型值最高的一天</span><strong>第 ' + (peakIndex + 1) + " 天</strong></div>" +
            '<div class="stat"><span>第 30 天的模型值</span><strong>' + escape(number(prediction[29])) + "</strong></div>" +
            '<div class="stat"><span>检索案例数</span><strong>' +
            escape(referenceCount == null ? "未提供" : referenceCount) + "</strong></div></div>" +
            '<div class="legend-row"><span><i class="legend"></i>预测曲线</span>' + compareLegend + "</div>" +
            chart(prediction, comparison) + '<p class="muted">纵轴：模型输出值；横轴：发布后的天数。数值最多保留 4 位小数。输出尺度：' +
            scale + "。</p>" + note +
            "<p>模型值用于比较 30 天内的相对高低，不是播放量或浏览量，也不能换算为具体播放量或浏览量。模型值最高的一天不代表真实热度峰值。</p><p>" +
            escape(description) + "</p></section>" +
            '<section class="section"><h2>三、每日模型值</h2><table aria-label="发布后 30 天模型值"><tbody>' +
            tableRows + "</tbody></table></section>" +
            '<section class="section"><h2>四、参考案例</h2><p class="muted">本次返回 ' + cases.length +
            " 条可展示案例；报告列出前 " + Math.min(3, cases.length) +
            " 条" + (selectedIndex >= 3 && selected ? "及当前对照案例" : "") +
            "。综合检索得分是排序分，不是相似百分比。</p>" +
            referenceHtml + '</section></main><script nonce="predict-report">' +
            '(function(){var button=document.getElementById("print-report"),status=document.getElementById("print-status"),images=Array.from(document.querySelectorAll(".case-image")),pending=images.length;' +
            'function finish(image,failed){if(image.dataset.finished)return;image.dataset.finished="1";if(failed){image.hidden=true;image.nextElementSibling.hidden=false;}pending--;ready();}' +
            'function ready(){if(pending<=0){button.disabled=false;status.textContent="选择“另存为 PDF”即可保存报告";}}' +
            'images.forEach(function(image){image.addEventListener("load",function(){finish(image,false);});image.addEventListener("error",function(){finish(image,true);});if(image.complete)finish(image,!image.naturalWidth);});' +
            'setTimeout(function(){images.forEach(function(image){if(!image.dataset.finished)finish(image,true);});},15000);ready();' +
            'button.addEventListener("click",function(){window.print();});})();' +
            "</script></body></html>";
    }

    root.PredictReport = { build: build };
})(window);
