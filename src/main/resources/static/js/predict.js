(function () {
    "use strict";

    const zone = document.getElementById("upload-zone");
    const fileInput = document.getElementById("predict-file");
    const hint = document.getElementById("upload-hint");
    const preview = document.getElementById("upload-preview");
    const previewImg = document.getElementById("upload-preview-img");
    const clearBtn = document.getElementById("upload-clear");
    const textEl = document.getElementById("predict-text");
    const dateEl = document.getElementById("predict-date");
    const userEl = document.getElementById("predict-user");
    const tagsEl = document.getElementById("predict-tags");
    const contactsEl = document.getElementById("predict-contacts");
    const photosEl = document.getElementById("predict-photos");
    const meanViewsEl = document.getElementById("predict-meanviews");
    const submitBtn = document.getElementById("predict-submit");
    const previousBtn = document.getElementById("predict-previous");
    const errorEl = document.getElementById("predict-error");
    const errorMessageEl = document.getElementById("predict-error-message");
    const resultEl = document.getElementById("predict-result");
    const exportBtn = document.getElementById("predict-export");
    const waitEl = document.getElementById("predict-wait");
    const elapsedEl = document.getElementById("predict-elapsed");
    const noteEl = document.getElementById("predict-note");
    const chartEl = document.getElementById("predict-chart");
    const compareEl = document.getElementById("predict-compare");
    const compareTitleEl = document.getElementById("predict-compare-title");
    const compareTextEl = document.getElementById("predict-compare-text");
    const compareBackBtn = document.getElementById("predict-compare-back");
    const compareClearBtn = document.getElementById("predict-compare-clear");
    const refsEl = document.getElementById("predict-refs");
    const refsWrap = document.getElementById("predict-refs-wrap");
    const refsMoreBtn = document.getElementById("predict-refs-more");
    const imageDialog = document.getElementById("reference-image-dialog");
    const imageDialogTitle = document.getElementById("reference-image-title");
    const imageDialogImage = document.getElementById("reference-image-full");
    const imageDialogClose = document.getElementById("reference-image-close");
    const subjectEl = document.getElementById("predict-subject");
    const summaryEl = document.getElementById("predict-subject-summary");
    const summaryTextEl = document.getElementById("predict-summary-text");
    const summaryImageEl = document.getElementById("predict-summary-image");
    const summaryDetailsEl = document.getElementById("predict-summary-details");
    const editBtn = document.getElementById("predict-edit");
    const resultsShell = document.getElementById("predict-results-shell");
    const PREDICTION_STATES = Object.freeze({
        IDLE: "idle",
        LOADING: "loading",
        SUCCESS: "success",
        EMPTY: "empty",
        ERROR: "error"
    });
    const MISSING_LABELS = {
        userId: "发布账号 ID",
        tags: "标签",
        contacts: "联系人数量",
        photoCount: "历史图片数",
        meanViews: "历史平均浏览数",
        image: "图片"
    };

    editBtn.addEventListener("click", function () {
        showInputLayout();
        saveSession();
        textEl.focus();
        window.scrollTo({
            top: Math.max(0, subjectEl.getBoundingClientRect().top + window.scrollY - 96),
            behavior: "smooth"
        });
    });

    function showResultsLayout(snapshot) {
        summaryTextEl.textContent = snapshot.text;
        summaryDetailsEl.innerHTML = inputDetailsHtml(snapshot);
        if (snapshot.imageUrl) {
            summaryImageEl.src = snapshot.imageUrl;
            summaryImageEl.classList.remove("hidden");
        } else {
            summaryImageEl.removeAttribute("src");
            summaryImageEl.classList.add("hidden");
        }
        subjectEl.classList.add("hidden");
        summaryEl.classList.remove("hidden");
        resultsShell.classList.remove("hidden");
    }

    function showInputLayout() {
        subjectEl.classList.remove("hidden");
        summaryEl.classList.add("hidden");
        resultsShell.classList.add("hidden");
        previousBtn.classList.toggle("hidden", !lastSuccessful);
        sessionView = "input";
    }
    let predictionState = PREDICTION_STATES.IDLE;

    function setPredictionState(state) {
        if (Object.values(PREDICTION_STATES).includes(state)) {
            predictionState = state;
        }
    }

    let selectedFile = null;
    let chart = null;
    let lastPrediction = null;
    let lastSuccessful = null;
    const REFERENCE_BATCH_SIZE = 8;
    let referenceItems = [];
    let referencesShown = 0;
    let compareCaseIndex = null;
    let predictionTimer = null;
    let selectedFileKey = null;
    let imageSave = Promise.resolve();
    let sessionView = "input";
    let restoringSession = false;
    let storageWarningShown = false;
    const SESSION_KEY = "predict-session-v1";
    const SCROLL_KEY = "predict-scroll-v1";
    const TAB_KEY = "predict-tab-v1";
    let tabId = null;

    function storageWarning() {
        if (!storageWarningShown) {
            storageWarningShown = true;
            showToast("浏览器无法保存当前预测，刷新后可能需要重新输入。", "error");
        }
    }

    function imageDatabase() {
        return new Promise(function (resolve, reject) {
            if (!window.indexedDB) {
                reject(new Error("IndexedDB unavailable"));
                return;
            }
            const request = window.indexedDB.open("predict-session-images", 1);
            request.onupgradeneeded = function () {
                request.result.createObjectStore("images");
            };
            request.onsuccess = function () { resolve(request.result); };
            request.onerror = function () { reject(request.error); };
        });
    }

    async function storeImage(key, file) {
        const db = await imageDatabase();
        return new Promise(function (resolve, reject) {
            const transaction = db.transaction("images", "readwrite");
            transaction.objectStore("images").put(file, key);
            transaction.oncomplete = function () { db.close(); resolve(); };
            transaction.onerror = function () { db.close(); reject(transaction.error); };
            transaction.onabort = function () { db.close(); reject(transaction.error); };
        });
    }

    async function loadImage(key) {
        if (!key) return null;
        const db = await imageDatabase();
        return new Promise(function (resolve, reject) {
            const transaction = db.transaction("images", "readonly");
            const request = transaction.objectStore("images").get(key);
            request.onsuccess = function () { resolve(request.result || null); };
            request.onerror = function () { reject(request.error); };
            transaction.oncomplete = function () { db.close(); };
        });
    }

    function sessionSnapshot(snapshot) {
        if (!snapshot) return null;
        return {
            text: snapshot.text, datePosted: snapshot.datePosted, userId: snapshot.userId,
            tags: snapshot.tags, contacts: snapshot.contacts, photoCount: snapshot.photoCount,
            meanViews: snapshot.meanViews, imageKey: snapshot.imageKey, data: snapshot.data
        };
    }

    function saveSession() {
        if (restoringSession) return;
        try {
            const expanded = Array.from(refsEl.querySelectorAll('[data-ref-text][aria-expanded="true"]'))
                .map(function (button) { return Number(button.getAttribute("data-ref-text")); });
            const state = {
                version: 1, view: sessionView,
                form: {
                    text: textEl.value, date: dateEl.value, user: userEl.value,
                    tags: tagsEl.value, contacts: contactsEl.value, photos: photosEl.value,
                    meanViews: meanViewsEl.value, imageKey: selectedFileKey
                },
                result: sessionSnapshot(lastSuccessful),
                referencesShown: referencesShown, compareCaseIndex: compareCaseIndex,
                expanded: expanded
            };
            window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(state));
        } catch (error) {
            storageWarning();
        }
    }

    function pad2(value) {
        return String(value).padStart(2, "0");
    }

    function toLocalInputValue(date) {
        return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate()) +
            "T" + pad2(date.getHours()) + ":" + pad2(date.getMinutes());
    }

    function defaultDateValue() {
        return Math.floor(Date.now() / 1000);
    }

    function parseTags(value) {
        const seen = {};
        return String(value || "")
            .split(/[,，]/)
            .map(function (tag) {
                return tag.trim();
            })
            .filter(function (tag) {
                if (!tag || seen[tag]) {
                    return false;
                }
                seen[tag] = true;
                return true;
            });
    }

    function optionalNumber(el) {
        const raw = el.value.trim();
        if (raw === "") {
            return { valid: true, value: null };
        }
        const value = Number(raw);
        if (!Number.isFinite(value) || value < 0) {
            return { valid: false, value: null };
        }
        return { valid: true, value: value };
    }

    function snapshotInput(formData) {
        return {
            text: formData.get("text"),
            datePosted: Number(formData.get("datePosted")),
            userId: formData.get("userId"),
            tags: formData.getAll("tags"),
            contacts: formData.get("contacts"),
            photoCount: formData.get("photoCount"),
            meanViews: formData.get("meanViews"),
            imageKey: selectedFileKey,
            imageUrl: selectedFile ? URL.createObjectURL(selectedFile) : null
        };
    }

    function inputDetailsHtml(input) {
        const date = new Date(input.datePosted * 1000);
        const dateText = Number.isFinite(date.getTime())
            ? toLocalInputValue(date).replace("T", " ") : "未知";
        const fields = [
            ["发布时间（可为计划时间）", dateText],
            ["图片", input.imageUrl ? "已提供" : "未提供"],
            ["发布账号 ID", input.userId || "未填写"],
            ["标签", input.tags.length ? input.tags.join("、") : "未填写"],
            ["联系人数量", input.contacts == null ? "未填写" : input.contacts],
            ["历史图片数", input.photoCount == null ? "未填写" : input.photoCount],
            ["历史平均浏览数", input.meanViews == null ? "未填写" : input.meanViews]
        ];
        return fields.map(function (field) {
            return '<span><b>' + escapeHtml(field[0]) + "：</b>" +
                escapeHtml(field[1]) + "</span>";
        }).join("");
    }

    dateEl.value = toLocalInputValue(new Date());

    function setFile(file, restoredKey) {
        if (file) {
            const type = (file.type || "").toLowerCase();
            const name = (file.name || "").toLowerCase();
            const validType = ["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(type);
            const validExtension = /\.(jpe?g|png|webp)$/.test(name);
            if (!validType && !(type === "" && validExtension)) {
                fileInput.value = "";
                showToast("图片格式不支持，请选择 JPG、PNG 或 WebP 图片", "error");
                return;
            }
        }
        selectedFile = file;
        selectedFileKey = file ? (restoredKey || tabId + "-draft") : null;
        if (file && !restoredKey) {
            const key = selectedFileKey;
            imageSave = imageSave.then(function () {
                return storeImage(key, file);
            }).catch(function () { storageWarning(); });
        }
        if (previewImg.src) {
            URL.revokeObjectURL(previewImg.src);
        }
        if (file) {
            previewImg.src = URL.createObjectURL(file);
            hint.classList.add("hidden");
            preview.classList.remove("hidden");
        } else {
            preview.classList.add("hidden");
            hint.classList.remove("hidden");
            previewImg.src = "";
        }
        saveSession();
    }

    zone.addEventListener("click", function () {
        fileInput.click();
    });

    fileInput.addEventListener("change", function () {
        setFile(fileInput.files[0] || null);
    });

    clearBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        fileInput.value = "";
        setFile(null);
    });

    ["dragover", "dragenter"].forEach(function (ev) {
        zone.addEventListener(ev, function (e) {
            e.preventDefault();
            zone.classList.add("dragover");
        });
    });
    ["dragleave", "drop"].forEach(function (ev) {
        zone.addEventListener(ev, function (e) {
            e.preventDefault();
            zone.classList.remove("dragover");
        });
    });
    zone.addEventListener("drop", function (e) {
        const file = e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) {
            setFile(file);
        }
    });

    function buildFormData(text) {
        const numbers = {
            contacts: optionalNumber(contactsEl),
            photoCount: optionalNumber(photosEl),
            meanViews: optionalNumber(meanViewsEl)
        };
        const invalidLabels = {
            contacts: "联系人数量",
            photoCount: "历史图片数",
            meanViews: "历史平均浏览数"
        };
        for (const key of Object.keys(numbers)) {
            if (!numbers[key].valid) {
                showToast(invalidLabels[key] + "必须是非负数，或留空表示未知", "error");
                return null;
            }
        }
        const formData = new FormData();
        formData.append("text", text);
        const dateValue = dateEl.value ? new Date(dateEl.value) : new Date();
        const epochSeconds = Number.isFinite(dateValue.getTime())
            ? Math.floor(dateValue.getTime() / 1000)
            : defaultDateValue();
        formData.append("datePosted", String(epochSeconds));
        const userId = userEl.value.trim();
        if (userId) {
            formData.append("userId", userId);
        }
        parseTags(tagsEl.value).forEach(function (tag) {
            formData.append("tags", tag);
        });
        Object.keys(numbers).forEach(function (key) {
            if (numbers[key].value != null) {
                formData.append(key, String(numbers[key].value));
            }
        });
        if (selectedFile) {
            formData.append("file", selectedFile);
        }
        return formData;
    }

    async function submit() {
        if (submitBtn.disabled) {
            return;
        }
        const text = textEl.value.trim();
        if (!text) {
            showToast("请先输入内容文字", "error");
            textEl.focus();
            return;
        }
        const formData = buildFormData(text);
        if (!formData) {
            return;
        }
        const snapshot = snapshotInput(formData);
        const snapshotFile = selectedFile;
        const previousSnapshot = lastSuccessful;
        let committed = false;
        errorEl.classList.add("hidden");
        errorMessageEl.textContent = "";
        submitBtn.disabled = true;
        editBtn.disabled = true;
        submitBtn.textContent = "预测中...";
        showResultsLayout(snapshot);
        clearPredictionView();
        setPredictionState(PREDICTION_STATES.LOADING);
        resultEl.classList.add("predict-loading");
        resultEl.classList.remove("hidden");
        resultEl.setAttribute("aria-busy", "true");
        const startedAt = Date.now();
        elapsedEl.textContent = "0";
        waitEl.classList.remove("hidden");
        predictionTimer = window.setInterval(function () {
            elapsedEl.textContent = String(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
        }, 1000);
        refsWrap.classList.add("predict-loading");
        refsWrap.setAttribute("aria-busy", "true");
        renderReferencesLoading();
        sessionView = "input";
        saveSession();
        try {
            await imageSave;
            const data = await API.upload("/api/predict", formData);
            if (!data || !Array.isArray(data.prediction) ||
                    data.prediction.length !== 30 ||
                    !data.prediction.every(Number.isFinite)) {
                throw new Error("预测服务返回的 30 天结果无效");
            }
            if (snapshotFile) {
                const resultKey = tabId + (previousSnapshot && previousSnapshot.imageKey === tabId + "-result-a"
                    ? "-result-b" : "-result-a");
                try {
                    await storeImage(resultKey, snapshotFile);
                    snapshot.imageKey = resultKey;
                } catch (error) {
                    storageWarning();
                }
            }
            snapshot.data = data;
            lastSuccessful = snapshot;
            committed = true;
            await render(data);
            sessionView = "result";
            saveSession();
            if (previousSnapshot && previousSnapshot.imageUrl) {
                URL.revokeObjectURL(previousSnapshot.imageUrl);
            }
        } catch (e) {
            if (committed) {
                lastSuccessful = previousSnapshot;
            }
            if (snapshot.imageUrl) {
                URL.revokeObjectURL(snapshot.imageUrl);
            }
            clearLoadingState();
            clearPredictionView();
            showInputLayout();
            setPredictionState(PREDICTION_STATES.ERROR);
            errorMessageEl.textContent = e && e.message ? e.message : "预测未完成。";
            errorEl.classList.remove("hidden");
            showToast(errorMessageEl.textContent, "error");
        } finally {
            submitBtn.disabled = false;
            editBtn.disabled = false;
            submitBtn.textContent = "开始预测";
        }
    }

    function clearPredictionView() {
        if (chart) {
            chart.dispose();
            chart = null;
        }
        lastPrediction = null;
        noteEl.textContent = "";
        document.getElementById("kpi-peak").textContent = "—";
        document.getElementById("kpi-day30").textContent = "—";
        document.getElementById("kpi-refs").textContent = "—";
        [
            "predict-status-normal",
            "predict-status-sparse",
            "predict-status-fallback"
        ].forEach(function (id) {
            document.getElementById(id).classList.add("hidden");
        });
        refsEl.innerHTML = "";
        referenceItems = [];
        referencesShown = 0;
        compareCaseIndex = null;
        updateCompareSummary();
        refsMoreBtn.classList.add("hidden");
        refsWrap.classList.add("hidden");
        resultEl.classList.add("hidden");
        setPredictionState(PREDICTION_STATES.IDLE);
    }

    function clearLoadingState() {
        if (predictionTimer != null) {
            window.clearInterval(predictionTimer);
            predictionTimer = null;
        }
        waitEl.classList.add("hidden");
        resultEl.classList.remove("predict-loading");
        resultEl.removeAttribute("aria-busy");
        refsWrap.classList.remove("predict-loading");
        refsWrap.removeAttribute("aria-busy");
    }

    previousBtn.addEventListener("click", function () {
        if (!lastSuccessful) {
            return;
        }
        showResultsLayout(lastSuccessful);
        render(lastSuccessful.data);
        sessionView = "result";
        saveSession();
    });

    exportBtn.addEventListener("click", function (event) {
        if (!lastSuccessful || !lastPrediction ||
                (predictionState !== PREDICTION_STATES.SUCCESS && predictionState !== PREDICTION_STATES.EMPTY)) {
            event.preventDefault();
            showToast("请先完成预测，再导出报告。", "error");
            return;
        }
        try {
            if (!window.PredictReport) throw new Error("报告组件未加载，请刷新页面后重试。");
            const html = window.PredictReport.build(lastSuccessful, {
                caseIndex: compareCaseIndex,
                note: buildNote(lastSuccessful.data)
            });
            exportBtn.href = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
        } catch (error) {
            event.preventDefault();
            showToast(error && error.message ? error.message : "报告生成失败，请重试。", "error");
        }
    });

    function buildNote(data) {
        const parts = [];
        if (data.note) {
            parts.push(data.note);
        }
        const missing = (data.missingInputs || [])
            .map(function (key) {
                return MISSING_LABELS[key] || key;
            })
            .join("、");
        if (missing) {
            parts.push("这些没填，已按模型默认方式处理：" + missing);
        }
        if (data.unknownTags && data.unknownTags.length) {
            parts.push("模型没见过的标签，已按未知处理：" + data.unknownTags.join("、"));
        }
        return parts.join("　|　");
    }

    function renderReferenceStatus(data) {
        const isV78 = data.mode === "v78";
        const referenceCount = isV78 ? data.referenceCount : data.usedSampleCount;
        [
            "predict-status-normal",
            "predict-status-sparse",
            "predict-status-fallback"
        ].forEach(function (id) {
            document.getElementById(id).classList.add("hidden");
        });
        const statusId = referenceCount > 0
            ? (referenceCount < 5 ? "predict-status-sparse" : "predict-status-normal")
            : "predict-status-fallback";
        const statusEl = document.getElementById(statusId);
        if (statusId === "predict-status-normal") {
            return;
        }
        statusEl.textContent = referenceCount > 0
            ? "这次用了 " + referenceCount + " 条历史案例参与计算。"
            : isV78
                ? "这次没有找到可用的历史案例，模型在没有案例的情况下给出了结果。"
                : "当前是备用预测模式，没有使用历史案例，结果不要与 v78 直接比较。";
        statusEl.classList.remove("hidden");
    }

    function renderEmptyReferences() {
        refsEl.innerHTML = '<div class="empty">这次没有可展示的历史案例。</div>';
    }

    function updateReferencesMoreButton() {
        const hasMore = referencesShown < referenceItems.length;
        refsMoreBtn.classList.toggle("hidden", !hasMore);
        refsMoreBtn.disabled = !hasMore;
    }

    function renderReferenceBatch(count) {
        const start = referencesShown;
        const nextItems = referenceItems.slice(start, start + (count || REFERENCE_BATCH_SIZE));
        nextItems.forEach(function (item, offset) {
            refsEl.appendChild(buildRef(item, start + offset));
        });
        referencesShown += nextItems.length;
        updateReferencesMoreButton();
    }

    function renderReferences(data) {
        refsEl.innerHTML = "";
        referenceItems = (data.referenceCases || []).slice();
        const referenceCount = data.referenceCount;
        document.getElementById("predict-term-refs-text").innerHTML =
            data.mode === "v78"
                ? "本次有 " + (referenceCount == null ? "若干" : referenceCount) +
                    " 条历史案例参与计算，下面展示其中最接近的 " + referenceItems.length +
                    " 条。案例来自 2017～2019 年的英文图文数据；卡片上的<strong>综合检索得分</strong>是把文字、图片、标签、时间和账号资料的接近程度综合算出的排序分，不是相似百分比。"
                : "当前模式没有提供这类历史案例。";
        referencesShown = 0;
        compareCaseIndex = null;
        updateCompareSummary();
        refsMoreBtn.classList.add("hidden");
        if (!referenceItems.length) {
            renderEmptyReferences();
        } else {
            renderReferenceBatch();
        }
        refsWrap.classList.remove("hidden");
    }

    async function render(data, options) {
        clearLoadingState();
        noteEl.textContent = buildNote(data);
        const referenceCount = data.referenceCount || 0;
        setPredictionState(
            (data.prediction && data.prediction.length) && referenceCount > 0
                ? PREDICTION_STATES.SUCCESS
                : PREDICTION_STATES.EMPTY
        );
        renderReferenceStatus(data);
        renderReferences(data);
        resultEl.classList.remove("hidden");
        const prediction = data.prediction || [];
        let peakIdx = 0;
        for (let i = 1; i < prediction.length; i++) {
            if (prediction[i] > prediction[peakIdx]) {
                peakIdx = i;
            }
        }
        document.getElementById("kpi-peak").textContent =
            prediction.length ? "第 " + (peakIdx + 1) + " 天" : "—";
        document.getElementById("kpi-day30").textContent =
            prediction.length ? formatNumber(prediction[29]) : "—";
        document.getElementById("kpi-refs").textContent =
            data.referenceCount == null ? "—" : referenceCount;
        drawChart(prediction);
        if (!options || !options.preserveScroll) {
            resultEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    }

    function drawChart(prediction) {
        lastPrediction = prediction;
        if (chart) {
            chart.dispose();
        }
        const mainColor = "#3a5a8c";
        const peakColor = "#c2703d";
        const compareColor = (window.chartColors ? window.chartColors().pink : null) || "#5f8b7c";
        chart = echarts.init(chartEl, window.chartTheme ? window.chartTheme() : "light");

        let peakIdx = 0;
        for (let i = 1; i < prediction.length; i++) {
            if (prediction[i] > prediction[peakIdx]) {
                peakIdx = i;
            }
        }
        const series = [{
            name: "预测曲线",
            type: "line",
            smooth: false,
            data: prediction,
            symbol: "none",
            lineStyle: { width: 3, color: mainColor, type: "solid" },
            itemStyle: { color: mainColor },
            areaStyle: {
                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                    { offset: 0, color: "rgba(58, 90, 140, 0.18)" },
                    { offset: 1, color: "rgba(58, 90, 140, 0.02)" }
                ])
            },
            markPoint: {
                data: [{
                    name: "最高模型值 第" + (peakIdx + 1) + " 天",
                    coord: [window.days[peakIdx], prediction[peakIdx]],
                    symbol: "circle",
                    symbolSize: 8,
                    itemStyle: { color: peakColor },
                    label: {
                        position: "top",
                        fontSize: 11,
                        color: peakColor,
                        fontWeight: 600
                    }
                }]
            }
        }];
        const compareItem = compareCaseIndex != null ? referenceItems[compareCaseIndex] : null;
        const compareCurve = compareItem && Array.isArray(compareItem.curve) && compareItem.curve.length
            ? compareItem.curve
            : null;
        if (compareCurve) {
            series.push({
                name: "参考案例历史曲线",
                type: "line",
                smooth: false,
                data: compareCurve,
                symbol: "none",
                lineStyle: { width: 2, color: compareColor, type: "dashed" },
                itemStyle: { color: compareColor }
            });
        }
        chart.setOption({
            animation: true,
            animationDuration: 900,
            animationEasing: "cubicOut",
            tooltip: { trigger: "axis" },
            legend: compareCurve
                ? { top: 0, right: 8, data: ["预测曲线", "参考案例历史曲线"] }
                : undefined,
            grid: { left: 56, right: 24, top: compareCurve ? 42 : 30, bottom: 50 },
            xAxis: {
                type: "category",
                data: window.days,
                axisLabel: { rotate: 30, interval: "auto" }
            },
            yAxis: { type: "value", name: "模型输出", scale: true },
            series: series
        });
    }

    function renderReferencesLoading() {
        refsWrap.classList.remove("hidden");
        refsMoreBtn.classList.add("hidden");
        refsMoreBtn.disabled = true;
        const skeletonCard =
            '<div class="skeleton-card">' +
            '<div class="skeleton skeleton-cover"></div>' +
            '<div class="skeleton-card-body"><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line"></div></div>' +
            "</div>";
        refsEl.innerHTML = skeletonCard.repeat(3);
    }

    function formatDate(epochSeconds) {
        if (!epochSeconds) {
            return "";
        }
        const d = new Date(epochSeconds * 1000);
        if (!Number.isFinite(d.getTime())) {
            return "";
        }
        return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
    }

    function cleanReferenceText(item) {
        return String(item.text || "")
            .replace(/(^|\s)nan(?=\s|$)/gi, "$1")
            .replace(/[ \t]{2,}/g, " ").trim();
    }

    function referencePreview(item) {
        const text = cleanReferenceText(item);
        const characters = Array.from(text);
        return characters.length > 120
            ? characters.slice(0, 120).join("") + "…"
            : text || "无文字内容";
    }

    let predictTooltipPositioningBound = false;

    function positionPredictTermTooltip(tooltip, anchorRect) {
        if (!tooltip || !anchorRect) {
            return;
        }
        const viewportWidth = document.documentElement.clientWidth ||
            window.innerWidth;
        const viewportHeight = document.documentElement.clientHeight ||
            window.innerHeight;
        const margin = 12;
        tooltip.style.left = margin + "px";
        tooltip.style.top = margin + "px";
        const tooltipRect = tooltip.getBoundingClientRect();
        const maxLeft = Math.max(margin, viewportWidth - tooltipRect.width - margin);
        const left = Math.min(
            maxLeft,
            Math.max(margin, anchorRect.left + anchorRect.width / 2 - tooltipRect.width / 2)
        );
        const maxTop = Math.max(margin, viewportHeight - tooltipRect.height - margin);
        const above = anchorRect.top - tooltipRect.height - 8;
        const below = anchorRect.bottom + 8;
        const top = above >= margin
            ? above
            : below <= maxTop
                ? below
                : Math.min(maxTop, Math.max(margin, above));
        tooltip.style.left = Math.round(left) + "px";
        tooltip.style.top = Math.round(top) + "px";
    }

    function repositionVisiblePredictTermTooltips() {
        document.querySelectorAll(
            ".social-network-scope-term-trigger:hover, " +
            ".social-network-scope-term-trigger:focus, " +
            ".social-network-scope-term.is-open .social-network-scope-term-trigger"
        ).forEach(function (trigger) {
            positionPredictTermTooltip(
                trigger.nextElementSibling,
                trigger.getBoundingClientRect()
            );
        });
    }

    function bindPredictTerms(mount) {
        if (!mount || mount.getAttribute("data-predict-term-controls") === "bound") {
            return;
        }
        mount.setAttribute("data-predict-term-controls", "bound");
        if (!predictTooltipPositioningBound) {
            predictTooltipPositioningBound = true;
            window.addEventListener("resize", repositionVisiblePredictTermTooltips);
            window.addEventListener("scroll", repositionVisiblePredictTermTooltips, true);
        }
        const positionTriggerTooltip = function (event) {
            const trigger = event.target.closest("[data-predict-term]");
            if (trigger) {
                positionPredictTermTooltip(
                    trigger.nextElementSibling,
                    trigger.getBoundingClientRect()
                );
            }
        };
        mount.addEventListener("mouseover", positionTriggerTooltip);
        mount.addEventListener("focusin", positionTriggerTooltip);
        mount.addEventListener("click", function (event) {
            const trigger = event.target.closest("[data-predict-term]");
            mount.querySelectorAll("[data-predict-term]").forEach(function (item) {
                if (item !== trigger) {
                    item.setAttribute("aria-expanded", "false");
                    item.parentElement.classList.remove("is-open");
                }
            });
            if (!trigger) {
                return;
            }
            const expanded = trigger.getAttribute("aria-expanded") === "true";
            trigger.setAttribute("aria-expanded", String(!expanded));
            trigger.parentElement.classList.toggle("is-open", !expanded);
            if (!expanded) {
                positionPredictTermTooltip(
                    trigger.nextElementSibling,
                    trigger.getBoundingClientRect()
                );
            }
        });
        mount.addEventListener("keydown", function (event) {
            if (event.key !== "Escape") {
                return;
            }
            const openTerm = mount.querySelector(
                '[data-predict-term][aria-expanded="true"]'
            );
            if (openTerm) {
                openTerm.setAttribute("aria-expanded", "false");
                openTerm.parentElement.classList.remove("is-open");
                openTerm.focus();
                event.stopPropagation();
            }
        });
    }

    function buildRef(item, index) {
        const el = document.createElement("div");
        el.className = "video-card ref-case-card";
        const C = window.chartColors ? window.chartColors() : { cyan: "#3a5a8c" };
        const curve = Array.isArray(item.curve) ? item.curve : [];
        const dayThirty = curve.length >= 30 ? curve[29] : null;
        const tags = (item.tags || []).filter(function (tag) {
            return tag && !/^nan$/i.test(String(tag).trim());
        });
        function tagsHtml(values) {
            return values.map(function (tag) {
                return '<span class="ref-tag">' + escapeHtml(tag) + "</span>";
            }).join("");
        }
        const extraTags = tags.length > 3
            ? '<details class="ref-more-tags"><summary>其余 ' + (tags.length - 3) +
                ' 个标签</summary><div class="ref-tags">' + tagsHtml(tags.slice(3)) +
                "</div></details>" : "";
        const cleanText = cleanReferenceText(item);
        const hasCurve = Array.isArray(item.curve) && item.curve.length > 0;
        const longText = Array.from(cleanText).length > 120;
        const imageId = String(item.imageId == null ? "" : item.imageId);
        const imageHtml = /^[0-9]{1,20}$/.test(imageId)
            ? '<button class="ref-image-button" type="button" data-ref-image="' + index +
                '" aria-label="放大查看案例 ' + (index + 1) + ' 的图片">' +
                '<img class="ref-case-image" src="/api/reference-images/' + imageId +
                '" alt="" loading="lazy" decoding="async"><span>图片暂不可用</span></button>'
            : '<div class="ref-image-unavailable">图片暂不可用</div>';
        el.innerHTML =
            imageHtml +
            '<div class="video-card-body">' +
            '<strong class="ref-case-label">案例 ' + (index + 1) + "</strong>" +
            '<p class="ref-case-preview">' + escapeHtml(referencePreview(item)) + "</p>" +
            (longText ? '<button class="ref-case-text-toggle" type="button" data-ref-text="' +
                index + '" aria-expanded="false">展开完整文字</button>' : "") +
            '<div class="video-meta">' +
            '<span class="heat-badge">综合检索得分 ' + formatNumber(item.score) + "</span>" +
            "<span>" + escapeHtml(formatDate(item.datePosted) || "发布时间未知") + "</span>" +
            "</div>" +
            '<div class="video-meta">' +
            "<span>该案例第 30 天的数值 " + formatNumber(dayThirty) + "</span>" +
            "</div>" +
            (tags.length ? '<div class="ref-tags">' + tagsHtml(tags.slice(0, 3)) + "</div>" : "") +
            extraTags +
            '<div class="ref-curve"><span>案例历史走势</span>' + window.miniTrend(curve, C.cyan) + "</div>" +
            '<button class="btn secondary ref-compare-btn" type="button" data-ref-compare="' + index +
            '" aria-pressed="' + (compareCaseIndex === index ? "true" : "false") + '"' +
            (hasCurve ? "" : " disabled") + ">" +
            (hasCurve ? (compareCaseIndex === index ? "取消对照" : "在图中对照") : "暂无可对照曲线") + "</button>" +
            "</div>";
        return el;
    }

    function updateCompareSummary() {
        const item = compareCaseIndex == null ? null : referenceItems[compareCaseIndex];
        compareEl.classList.toggle("hidden", !item);
        compareTitleEl.textContent = item ? "正在对照：案例 " + (compareCaseIndex + 1) : "";
        compareTextEl.textContent = item ? referencePreview(item) : "";
    }

    function setCompareCase(index, preserveScroll) {
        if (index != null && (!referenceItems[index] ||
                !Array.isArray(referenceItems[index].curve) || !referenceItems[index].curve.length)) {
            return;
        }
        compareCaseIndex = index;
        updateCompareSummary();
        refsEl.querySelectorAll("[data-ref-compare]").forEach(function (btn) {
            const active = Number(btn.getAttribute("data-ref-compare")) === compareCaseIndex;
            btn.classList.toggle("is-active", active);
            btn.setAttribute("aria-pressed", String(active));
            if (!btn.disabled) {
                btn.textContent = active ? "取消对照" : "在图中对照";
            }
        });
        if (lastPrediction) {
            drawChart(lastPrediction);
        }
        if (index != null && !preserveScroll) {
            compareEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        saveSession();
    }

    function setReferenceText(button, expanded) {
        const index = Number(button.getAttribute("data-ref-text"));
        const item = referenceItems[index];
        if (!item) return;
        const text = button.parentElement.querySelector(".ref-case-preview");
        text.textContent = expanded ? cleanReferenceText(item) : referencePreview(item);
        button.setAttribute("aria-expanded", String(expanded));
        button.textContent = expanded ? "收起文字" : "展开完整文字";
    }

    window.addEventListener("resize", function () {
        if (chart) {
            chart.resize();
        }
    });

    refsMoreBtn.addEventListener("click", function () {
        renderReferenceBatch();
        saveSession();
    });
    compareBackBtn.addEventListener("click", function () {
        if (compareCaseIndex == null) {
            return;
        }
        const button = refsEl.querySelector('[data-ref-compare="' + compareCaseIndex + '"]');
        if (button) {
            const card = button.closest(".ref-case-card");
            (card || button).scrollIntoView({ behavior: "smooth", block: "start" });
            button.focus({ preventScroll: true });
        }
    });
    compareClearBtn.addEventListener("click", function () {
        setCompareCase(null);
    });
    imageDialogClose.addEventListener("click", function () {
        imageDialog.close();
    });
    imageDialog.addEventListener("click", function (event) {
        if (event.target === imageDialog) imageDialog.close();
    });
    imageDialog.addEventListener("close", function () {
        imageDialogImage.removeAttribute("src");
    });
    imageDialogImage.addEventListener("error", function () {
        if (imageDialog.open) {
            imageDialog.close();
            showToast("案例图片暂不可用。", "error");
        }
    });
    refsEl.addEventListener("error", function (event) {
        if (!event.target.classList.contains("ref-case-image")) return;
        const button = event.target.parentElement;
        button.classList.add("is-unavailable");
        button.disabled = true;
        button.setAttribute("aria-label", "案例图片暂不可用");
    }, true);
    refsEl.addEventListener("click", function (event) {
        const imageButton = event.target.closest("[data-ref-image]");
        if (imageButton && !imageButton.disabled) {
            const index = Number(imageButton.getAttribute("data-ref-image"));
            const item = referenceItems[index];
            const imageId = String(item && item.imageId != null ? item.imageId : "");
            if (/^[0-9]{1,20}$/.test(imageId)) {
                imageDialogTitle.textContent = "案例 " + (index + 1) + " 的图片";
                imageDialogImage.alt = imageDialogTitle.textContent;
                imageDialogImage.src = "/api/reference-images/" + imageId;
                imageDialog.showModal();
            }
            return;
        }
        const textButton = event.target.closest("[data-ref-text]");
        if (textButton) {
            const expanded = textButton.getAttribute("aria-expanded") !== "true";
            setReferenceText(textButton, expanded);
            saveSession();
            return;
        }
        const btn = event.target.closest("[data-ref-compare]");
        if (!btn) {
            return;
        }
        const index = Number(btn.getAttribute("data-ref-compare"));
        setCompareCase(index === compareCaseIndex ? null : index);
    });
    submitBtn.addEventListener("click", submit);
    window.addEventListener("themechange", function () {
        if (lastPrediction) {
            drawChart(lastPrediction);
        }
    });
    textEl.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            submit();
        }
    });

    bindPredictTerms(document.getElementById("page-predict"));

    [textEl, dateEl, userEl, tagsEl, contactsEl, photosEl, meanViewsEl].forEach(function (field) {
        field.addEventListener("input", saveSession);
        field.addEventListener("change", saveSession);
    });

    function saveScrollPosition() {
        if (restoringSession || !window.location || window.location.hash !== "#/predict") return;
        try {
            window.sessionStorage.setItem(SCROLL_KEY, String(window.scrollY));
        } catch (error) {
            storageWarning();
        }
    }
    window.addEventListener("scroll", saveScrollPosition);
    window.addEventListener("pagehide", saveScrollPosition);

    async function restoreSession() {
        let state;
        let scrollPosition = 0;
        try {
            tabId = window.sessionStorage.getItem(TAB_KEY);
            if (!tabId) {
                tabId = Date.now() + "-" + Math.random().toString(36).slice(2);
                window.sessionStorage.setItem(TAB_KEY, tabId);
            }
            state = JSON.parse(window.sessionStorage.getItem(SESSION_KEY) || "null");
            scrollPosition = Number(window.sessionStorage.getItem(SCROLL_KEY)) || 0;
        } catch (error) {
            storageWarning();
            return;
        }
        if (!state || state.version !== 1 || !state.form) return;
        restoringSession = true;
        try {
            textEl.value = state.form.text || "";
            dateEl.value = state.form.date || "";
            userEl.value = state.form.user || "";
            tagsEl.value = state.form.tags || "";
            contactsEl.value = state.form.contacts || "";
            photosEl.value = state.form.photos || "";
            meanViewsEl.value = state.form.meanViews || "";
            if (state.form.imageKey) {
                let file = null;
                try { file = await loadImage(state.form.imageKey); }
                catch (error) { storageWarning(); }
                if (file) setFile(file, state.form.imageKey);
                else storageWarning();
            }
            const snapshot = state.result;
            if (snapshot && snapshot.data && Array.isArray(snapshot.data.prediction) &&
                    snapshot.data.prediction.length === 30 && snapshot.data.prediction.every(Number.isFinite) &&
                    Array.isArray(snapshot.tags)) {
                snapshot.imageUrl = null;
                if (snapshot.imageKey) {
                    let file = null;
                    try {
                        file = snapshot.imageKey === selectedFileKey
                            ? selectedFile : await loadImage(snapshot.imageKey);
                    } catch (error) { storageWarning(); }
                    if (file) snapshot.imageUrl = URL.createObjectURL(file);
                    else storageWarning();
                }
                lastSuccessful = snapshot;
                if (state.view === "result") {
                    showResultsLayout(snapshot);
                    await render(snapshot.data, { preserveScroll: true });
                    const savedCount = Math.min(Number(state.referencesShown) || 0, referenceItems.length);
                    while (referencesShown < savedCount) {
                        renderReferenceBatch(Math.min(REFERENCE_BATCH_SIZE, savedCount - referencesShown));
                    }
                    if (Number.isInteger(state.compareCaseIndex)) {
                        setCompareCase(state.compareCaseIndex, true);
                    }
                    (Array.isArray(state.expanded) ? state.expanded : []).forEach(function (index) {
                        const button = refsEl.querySelector('[data-ref-text="' + Number(index) + '"]');
                        if (button) setReferenceText(button, true);
                    });
                    sessionView = "result";
                } else {
                    showInputLayout();
                }
            }
        } catch (error) {
            storageWarning();
        } finally {
            const finish = function () {
                if (window.location && window.location.hash === "#/predict") {
                    window.scrollTo({ top: scrollPosition, behavior: "instant" });
                }
                restoringSession = false;
            };
            if (typeof window.requestAnimationFrame === "function") {
                window.requestAnimationFrame(function () { window.requestAnimationFrame(finish); });
            } else {
                finish();
            }
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", restoreSession, { once: true });
    } else {
        restoreSession();
    }
})();
