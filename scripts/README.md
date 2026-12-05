# v78 本地预测服务

`v78_service.py` 是 ICIP/v78 的独立本机接口，由网页的「流行度预测」模块调用。网页默认使用该模型；SMTPD 历史基线保留为备用模式，两者的曲线不能直接比较。服务仅绑定 `127.0.0.1:5001`，没有认证，不要对外开放。

## 本地文件与启动

需要项目根目录 `social-prediction/src` 中的 `prediction_lstm_v78.py` 和 `graph_attention_v78.py`，以及 `data/algorithm-v78` 中的 `dataset.pkl`、`img_info_TRAIN.csv`、`3_retrieval_v2.py`、`checkpoint_4_epoch.pkl`、BLIP、ViT 和 AnglE 模型缓存。服务使用代码中明确指定的模型快照版本。只加载可信来源的 pickle 和模型文件。以上两份模型源码、数据、权重和检索脚本均不属于代码仓库，需确认授权后单独提供。逐项目录、版本和指纹见[部署交付清单](../docs/部署交付清单.md)。

开发机的 Python 环境位于 `data/algorithm-v78/.venv`，但它依赖本机 Miniconda 和系统包，不可直接复制。目标机器需要按[启动与运行说明](../docs/启动与运行说明.md)新建并验证 Python 环境，还需要 spaCy 的 `en_core_web_sm`。在项目根目录运行：

```powershell
.\data\algorithm-v78\.venv\Scripts\python.exe .\scripts\v78_service.py
```

启动完成后可通过 `GET http://127.0.0.1:5001/health` 检查。服务使用 CPU 且每次预测会加载特征模型，耗时较长；单进程顺序处理请求。首次启动也需要加载数据。Python 依赖版本需与实际环境配套；交付清单列出了开发机实际版本，但尚未在全新目标机器验证完整依赖锁定或跨版本一致性。

案例展示图由 Java 从 `data/train_imgs/` 读取，不是 Python 推理所需的特征模型输入；缺图不影响预测。旧 `data/covers/` 和 `data/img_yt.zip` 是 SMTPD 封面，不可当作 ICIP 案例原图。

## 接口

`POST http://127.0.0.1:5001/predict` 接收 JSON：

| 字段 | 必需 | 说明 |
| --- | --- | --- |
| `text` | 是 | 非空内容文字，当前特征模型和词性工具为英文模型 |
| `datePosted` | 是 | 内容发布时间，Unix 秒级时间戳 |
| `imageBase64` | 否 | 图片文件的 Base64 内容，不含 data URL 前缀，原文件最大 10 MiB |
| `userId` | 否 | 发布账号的标识，字符串；不是网站登录账号 |
| `tags` | 否 | 标签字符串数组 |
| `contacts` | 否 | 账号的联系人数量，非负数 |
| `photoCount` | 否 | 账号的历史图片数量，非负数 |
| `meanViews` | 否 | 账号的历史平均浏览数，非负数 |

缺省的可选字段不会报错，而是按预处理代码中已有的方式处理：没有图片时图片描述记为 `"0"`、图片向量为零向量；缺少账号数值时进入检索的「未知」桶（-1），不会当成 0；缺少账号标识或标签时不参与相应匹配。`0` 只表示调用方明确提供的零。需要说明的是，ICIP 数据本身没有缺图样本，缺图分支是代码中定义好的方式。缺少 `text` 或 `datePosted`、图片不是有效图片、字段类型或取值非法时返回 HTTP 400，错误信息在 `error` 字段。标签编码依据原始 ICIP 文件重建，逐条与 `dataset.pkl` 校验；未出现过的标签不会匹配历史标签，并在 `unknownTags` 返回。

成功返回 `prediction` 的 30 个模型输出、`outputScale`、参考案例总数 `referenceCount`、按相似度排序的前 30 条参考案例 `references`，以及记录本次缺省输入的 `missingInputs`。每条参考案例包含 `imageId`、`score`、`text`、`datePosted`、`tags` 和 `curve`；`curve` 是该案例的历史标签曲线，与模型输出同为 `log2(Day_i / i + 1)` 尺度。原始 `Day_i` 的具体业务含义尚未确认，不应标为播放量或浏览量。当前采用随机种子 42 的训练划分及 `strictTemporal=false`；这与抽查的测试材料高度接近，但尚未证明与训练流水线完全一致。

## 导出预测报告

预测完成后，点击结果区的「导出报告」，在报告预览页选择「打印 / 保存为 PDF」，并在浏览器打印界面选择保存为 PDF。报告使用当前成功结果，不会重新请求预测；包含本次输入、30 天曲线和模型值、前三条参考案例，以及当前选中的对照案例。案例展示图片、文字和历史曲线；图片不可用时显示提示。打印按钮会等待案例图片加载完成或超时。报告中的内容和图片可能包含个人信息，分享前请自行核对。

前端专项测试：

```powershell
node scripts\predict-report.test.js
node scripts\predict-results.test.js
```

```powershell
$env:PYTHONDONTWRITEBYTECODE = "1"
.\data\algorithm-v78\.venv\Scripts\python.exe -m unittest discover -s scripts -p "v78_service_test.py"
```
