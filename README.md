# 多模态社交媒体流行度预测与社交网络分析平台 / Multimodal Social Media Popularity Prediction and Social Network Analysis Platform

本项目以社交媒体内容流行度预测为主要目标，并提供社交网络分析作为补充。平台包含两个相互独立的工作台：

1. **流行度预测**：网页调用本机的 v78 模型服务，用 ICIP 图文案例检索配合 v78 模型输出未来 30 天的趋势值；旧 SMTPD 历史曲线基线保留为备用模式。模型准确度尚未在本平台验证。
2. **社交网络分析**：基于真实用户、关注关系和推文样本，提供网络结构、互动统计、文本主题和结果导出。

分析功能使用所配置的数据；首页功能动画仅用于演示。社交网络分析不生成综合影响力分，不推断社会影响力、传播路径或因果关系。

Windows 本地运行步骤见[启动与运行说明](docs/启动与运行说明.md)；交付资产及验收范围见[部署交付清单](docs/部署交付清单.md)；交给 AI 的一次性任务见[本地部署提示词](docs/给AI的本地部署提示词.md)。仓库不包含真实研究数据、模型权重、两份 v78 模型源码与 Python 虚拟环境，需另行取得并确认使用权限。本项目目前仅按本机演示配置，未经公开部署与安全验证。

## English Overview

This project provides two isolated workspaces:

1. **Popularity Prediction**: the web app calls a local v78 model service, which retrieves ICIP image-text cases and outputs a 30-day trend; the older SMTPD baseline is kept as a fallback mode. Model accuracy has not been validated on this platform.
2. **Social Network Analysis**: analyzes real users, following relations, tweets, interactions, text topics, and exports.

Analysis uses the configured data; the home-page animations are demonstrations. Social-network metrics describe observed data and graph structure only; they do not infer influence, diffusion paths, or causality.

## 功能与页面 Features

### 流行度预测 Prediction

- 首页与功能动画预览：`#/`
- 输入研究文本并查看趋势与历史案例：`#/predict`
- 网页把请求发给本机 v78 模型服务：先用 ICIP 图文余弦相似度（文本 0.6 / 图片 0.4）结合元数据匹配与时间衰减检索历史案例，再由 v78 模型输出第 1～30 天的模型值
- 页面展示预测曲线和最接近的历史案例；案例卡片上的综合检索得分是排序分，不是相似百分比
- 输出尺度为 `log2(Day_i / i + 1)`；`Day_i` 的业务指标与单位尚未确认，不应称为播放量、浏览量或实际热度峰值
- 图片、标签和账号资料可留空；缺图按预处理分支处理，缺失账号数值按未知处理，不冒充真实的 `0`
- 参考案例包含 ICIP 原图、文字和历史曲线，可放大图片或选择案例在主图中对照；案例图片从本地 `data/train_imgs/` 读取，缺图不影响预测
- 结果在当前浏览器标签页刷新后恢复，报告可预览并通过浏览器保存为 PDF；报告包含前三条案例和当前对照案例（若不在前三条）
- 需先启动本机模型服务，服务不可用时预测会失败，详见[启动与运行说明](docs/启动与运行说明.md)
- 排行、洞察和视频对比部分具有后端接口，但当前没有对应的预测工作台页面

### Popularity Prediction

- Home and animated feature preview: `#/`
- Research text input, trend, and historical cases: `#/predict`
- The request goes to a local v78 model service: ICIP image-text cosine similarity (text 0.6 / image 0.4) with metadata matching and time decay retrieves historical cases, then the v78 model outputs 30 model values
- The page shows the predicted curve and the closest historical cases; the combined retrieval score on each case is a ranking score, not a similarity percentage
- Outputs use the `log2(Day_i / i + 1)` scale; the business meaning and unit of `Day_i` are unconfirmed
- Images, tags, and account details are optional; a missing image follows the predefined branch, and missing account numbers are treated as unknown rather than a real `0`
- Reference cases include local ICIP images, text, and historical curves. Results survive refresh in the current browser tab; the report can be printed to PDF and includes the first three cases plus the selected comparison if needed
- The local model service must be running; prediction fails when it is unavailable. See the runbook
- Some ranking, insight, and comparison APIs exist, but no corresponding prediction pages are currently available

### 社交网络分析 Social Network

- 十个任务页路由（共用任务工作台）：概览 `#/social-network`、当前数据 `#/social-network/data`、上传 `#/social-network/data/upload`、质量 `#/social-network/data/quality`、网络结构 `#/social-network/relations`、节点排行 `#/social-network/relations/ranking`、用户关系 `#/social-network/relations/user`、团体与社群 `#/social-network/relations/groups`、互动 `#/social-network/content`、主题 `#/social-network/content/topic`
- B01 数据集入口、质量摘要和当前会话数据上传：`#/social-network/data`、`#/social-network/data/quality`、`#/social-network/data/upload`
- B02 网络总览、结构指标、密度、孤立节点和 PageRank：`#/social-network/relations`
- B03 用户搜索、深度、Top-K、外部节点和局部关注网络：`#/social-network/relations/user`
- B04 入度、出度、PageRank、k-core 和介数中心性排行：`#/social-network/relations/ranking`
- B05 用户详情右侧抽屉：从排行及用户关系结果中的用户入口打开
- B06 点赞、评论、转发独立统计，以及推文排行、用户排行和按发布时间字段分组的时间分布：`#/social-network/content`
- B07 精确主题查询、相关推文/用户/关注关系联动：`#/social-network/content/topic`；关键词与 TF-IDF 接口已存在，但当前没有独立词表 UI
- 全局关系图、社群筛选和账号详情：`#/social-network/network`
- 团体与社群分析：复用 Clique 极大团分析和 Louvain 社群划分，提供成员、关系证据及结果导出
- 节点排行包含独立的跨社群连接候选视图，提供账号详情、关系证据、图内定位和 JSON/CSV/可读报告导出
- 当前会话上传支持 CSV/JSONL；上传数据可运行 Louvain 与 Clique，并用于关系图、社群/团体证据、跨社群候选及相应导出。上传结果按会话隔离，关闭、过期或服务重启后不可恢复
- 数据集入口集中导出；网络总览、重要节点、互动、主题和质量模块提供独立导出

### Social Network Analysis

- Ten task-page routes share the task workspace: overview `#/social-network`, current data `#/social-network/data`, upload `#/social-network/data/upload`, quality `#/social-network/data/quality`, network structure `#/social-network/relations`, node rankings `#/social-network/relations/ranking`, user relations `#/social-network/relations/user`, groups `#/social-network/relations/groups`, interactions `#/social-network/content`, and topics `#/social-network/content/topic`
- B01 dataset entry, quality summary, and temporary-session uploads: `#/social-network/data`, `#/social-network/data/quality`, and `#/social-network/data/upload`
- B02 network overview, structural metrics, density, isolates, and PageRank: `#/social-network/relations`
- B03 user search, depth and Top-K controls, external nodes, and local following networks: `#/social-network/relations/user`
- B04 indegree, outdegree, PageRank, k-core, and betweenness rankings: `#/social-network/relations/ranking`
- B05 user details in a shared side drawer, opened from ranking and user-relation results
- B06 separate like, reply, and repost statistics, plus tweet rankings, user rankings, and time distributions grouped by the available publish-time field: `#/social-network/content`
- B07 exact topic search with related tweets, users, and following relationships: `#/social-network/content/topic`; keyword and TF-IDF APIs exist, but there is no standalone vocabulary UI
- The global graph, community filters, and account details are available at `#/social-network/network`
- Clique and Louvain analysis provide group/community results, member and relationship evidence, and exports
- Node rankings include a separate cross-community connection-candidate view with account details, relationship evidence, graph location, and JSON/CSV/readable-report exports
- Current-session CSV/JSONL uploads support Louvain and Clique analysis, graph/community evidence, bridge candidates, and related exports. Upload results are isolated by session and expire when the session closes, expires, or the service restarts
- Dataset-level export remains available; network overview, important nodes, interactions, topics, and data quality also have module-level export actions

## 快速开始 Quick Start

### 环境要求 Requirements

- JDK 17
- Maven 3.9+
- Python 3.13 与兼容的模型服务依赖（仅流行度预测需要）
- Node.js（运行前端测试时需要）
- Microsoft Edge 桌面端
- 推荐分辨率：`1920×1080`、`2560×1440`、`3840×2160`

### Environment Requirements

- JDK 17
- Maven 3.9 or later
- Python 3.13 and compatible model-service dependencies for prediction
- Node.js for frontend tests
- Desktop Microsoft Edge
- Recommended viewports: `1920×1080`, `2560×1440`, and `3840×2160`

### 启动 Run

先核对[部署交付清单](docs/部署交付清单.md)并在目标机器重建 Python 环境。不要复制开发机的 `.venv`，它依赖本机 Miniconda 路径和系统包。启动流行度预测时，先在项目根目录运行：

Prepare the separately delivered assets and recreate a compatible Python environment on the target machine; the development `.venv` is not portable. Start the model service first:

```powershell
.\data\algorithm-v78\.venv\Scripts\python.exe .\scripts\v78_service.py
```

确认 `http://127.0.0.1:5001/health` 就绪后，在另一个 PowerShell 窗口启动网站，并显式绑定本机地址：

```powershell
$env:SERVER_ADDRESS = "127.0.0.1"
$env:SERVER_PORT = "8080"
mvn spring-boot:run
```

打开 <http://localhost:8080>。

Open <http://localhost:8080> after startup.

完整环境准备、启动顺序、健康检查与故障提示见[启动与运行说明](docs/启动与运行说明.md)。健康检查不代替真实预测验收。See the runbook for setup, startup order, health checks, and troubleshooting.

`start.bat` 依赖未随仓库提供的本机 `mvn-settings.xml`，换电脑时不要直接使用。若 8080 已被占用，可将 `SERVER_PORT` 改为 `18198` 并使用对应地址。项目没有登录功能，不应直接开放到公网或局域网。

`start.bat` depends on a machine-specific `mvn-settings.xml` that is not included in the repository. If port 8080 is occupied, choose another port such as 18198. The app has no login and should not be exposed to a network.

### 测试 Test

```powershell
mvn test
Get-ChildItem scripts\*.test.js | ForEach-Object {
  node $_.FullName
  if ($LASTEXITCODE -ne 0) { throw "Frontend test failed: $($_.Name)" }
}
git diff --check
```

Run the JavaScript contract tests in PowerShell as shown. A recorded test result is evidence only for the exact code and environment used for that run.

## 数据说明 Dataset

### 预测数据 Prediction Data

预测模块默认走本机 v78 模型服务，使用 ICIP 图文数据集及配套的检索库与模型权重；备用基线使用 SMTPD 视频数据（文本、封面和 30 天热度序列）。原始数据、索引与模型权重都属于本地数据资产，不随代码仓库提交。

The prediction module defaults to the local v78 model service, using the ICIP image-text dataset with its retrieval library and model weights; the fallback baseline uses SMTPD video data (text, covers, and 30-day popularity sequences). Raw data, indexes, and model weights are local assets and are not included in the source repository.

当前服务读取处理后的 `data/algorithm-v78/dataset.pkl`，并用原始 `img_info_TRAIN.csv` 重建和校验标签；案例原图单独位于 `data/train_imgs/`。模型源码、权重、检索脚本和 BLIP、ViT、AnglE 离线快照也需经授权单独提供。`test.pkl`、`train.pkl`、`valid.pkl` 不是当前在线预测的直接输入。完整文件清单及指纹见[部署交付清单](docs/部署交付清单.md)。

旧 SMTPD 数据库应位于 `data/smtpd.db`；`data/covers/` 和 `data/img_yt.zip` 是旧版封面资源，不是 ICIP 案例原图，不能直接替换或擅自删除。缺少相应数据时应检查并如实报告受影响功能。

### 社交网络内置数据 Built-in Social Dataset

当前内置数据集 ID 为 `think-tank-social-network`，版本为 `v1`：

The built-in social-network dataset is `think-tank-social-network`, version `v1`:

以下规模对应 2026-10-29 核验过的本机数据快照；克隆源码不包含原始社交网络数据，本地文件缺失或版本变化时不得直接套用这些计数。

The counts below describe the local snapshot verified on 2026-10-29. The source repository does not include the raw social-network dataset; do not assume these counts apply when local data is absent or has changed.

| 项目 | 数量 |
| --- | ---: |
| 用户数 | 626 |
| 关注关系数 | 12,963 |
| 推文数 | 237,840 |

| Item | Count |
| --- | ---: |
| Users | 626 |
| Following-relation records | 12,963 |
| Tweet records | 237,840 |

以上为数据集摘要中的规模口径：关注关系数对应候选关系记录，质量摘要还会单独报告规范化后的有效关注关系数；推文数对应原始推文记录数，不等于去重后纳入分析的推文数，也不代表账号完整历史推文数。

These are dataset-summary counts. The relationship count is the number of candidate records; the quality summary separately reports valid normalized relationships. The tweet count is the number of raw records, not the deduplicated analysis sample or an account's complete posting history.

内置适配文件 Built-in Adapter Files：

| 文件 | 角色 |
| --- | --- |
| `all_user_info.csv` | 用户资料 |
| `all_following_list.csv` | 聚合关注关系 |
| `all_tweets_raw.csv` | 推文与互动 |

内置数据的中文字段适配是项目内已确认的固定范围，不代表系统会自动识别任意字段名。

The built-in adapter files are `all_user_info.csv` (user profiles), `all_following_list.csv` (aggregated following relations), and `all_tweets_raw.csv` (tweets and interactions). Their Chinese column mappings are explicit project adapters; the system does not infer arbitrary field names.

三份文件应放在 `all_csv/merged_dataset/`。数据库和 CSV 均不随 GitHub 仓库提供；上传样例 `test-data/upload-demo/` 仅用于演示文件格式，不是真实研究数据。

## 当前会话上传格式 Current-Session Upload Formats

上传是当前可用的临时分析能力，不是永久数据集保存。用户为每个文件明确选择 `users`、`relationships` 或 `tweets` 角色；最多 10 个文件，同一角色可以选择多个文件。允许部分角色缺省，实际可用模块由服务端预览中的能力状态决定。

Uploads are available for temporary analysis sessions; they do not create permanently stored datasets. Assign each file an explicit `users`, `relationships`, or `tweets` role. A request accepts up to 10 files, including multiple files for the same role. Roles may be omitted; available analysis modules are determined by the server-side preview.

支持 UTF-8 CSV（必须有表头）或 JSONL（每行一个 JSON 对象），允许 UTF-8 BOM；不支持 Excel、XML、GBK/GB18030、UTF-16 或整文件 JSON 数组。单文件上限为 `128 MiB`，单次请求上限为 `160 MiB`。用户先查看服务端质量预览，再明确激活上传数据集；数据仅存在于当前浏览器标签页关联的分析会话中，空闲 2 小时或最长 24 小时后过期。

Supported inputs are UTF-8 CSV (with a header) and JSONL (one JSON object per line); UTF-8 BOM is accepted. Excel, XML, GBK/GB18030, UTF-16, and whole-file JSON arrays are not supported. The per-file limit is `128 MiB` and the per-request limit is `160 MiB`. The user reviews a server-generated quality preview and explicitly activates the dataset. Uploaded data belongs only to the current browser-tab session and expires after 2 hours of inactivity or 24 hours at most.

上传前会展示来源与责任提示，但不会验证数据来源或授权。来源说明可留空；空值记录为“用户未提供”。上传原文件、规范化快照和分析结果只在当前会话中使用，不作为永久数据集保存；内置数据分析结果的本机缓存属于独立存储边界。

Source and responsibility notices are displayed before upload, but the platform does not verify provenance or authorization. A source description is optional; an empty value is recorded as “not provided by the user.” Uploaded files, normalized snapshots, and analysis results are scoped to the current session and are not registered as permanent datasets. Built-in analysis artifacts use a separate local storage boundary.

以下是三种逻辑角色的字段示例：

The following examples show the standard fields for each logical role:

### `users.csv`

```csv
user_id,username,display_name,bio,followers_count,following_count
1002259603537702912,example_user,Example User,,1475,20
```

### `relationships.csv`

```csv
source_user_id,target_user_id
1002259603537702912,188736341
```

关系方向固定为：

The relationship direction is fixed:

```text
source_user_id → target_user_id
```

含义是 source 用户关注 target 用户。

This means that the source user follows the target user.

### `tweets.csv`

```csv
tweet_id,user_id,created_at,text,like_count,reply_count,repost_count,bookmark_count
1997991551738183929,1002259603537702912,2025-12-08,"Example text",3,0,0,0
```

JSONL 文件每行必须是一个 JSON 对象。CSV 必须有表头并使用 UTF-8；允许 UTF-8 BOM，不支持无表头 CSV、Excel、XML、GBK/GB18030 或整文件 JSON 数组。

JSONL requires one JSON object per line. CSV requires a header and UTF-8 encoding; UTF-8 BOM is accepted. Headerless CSV, Excel, XML, GBK/GB18030, and whole-file JSON arrays are not supported.

用户 ID 和推文 ID 始终按字符串处理，不能转换为整数或 JavaScript `Number`。

User and tweet IDs must remain strings; do not convert them to integers or JavaScript `Number` values.

上传时以页面模板和服务端质量预览为准；内置数据的字段映射不代表任意字段名都能自动识别。

Use the page templates and server-side quality preview for uploads; the built-in mappings do not imply automatic detection of arbitrary fields.

## 指标口径 Metric Semantics

| 指标 | 含义 |
| --- | --- |
| 数据内被关注数（入度） | 当前规范化关系数据中指向该节点的唯一有效关注关系数量 |
| 数据内关注数（出度） | 当前规范化关系数据中该节点指向其他节点的唯一有效关注关系数量 |
| 密度 | 当前规范化有向网络的结构密度 |
| PageRank | 网络结构位置指标，不等于社会影响力 |
| 点赞/评论/转发 | 三类互动分别统计，不合成综合分 |
| 关键词 | 精确词元匹配后的频率与文档频率 |
| TF-IDF | 文本区分度，不表示影响力 |
| 主题网络 | 匹配用户之间的真实关注关系，不表示传播路径 |

缺失值表示未采集或无法关联；明确采集到的 `0` 保留为有效零值。重复推文在原始层保留，分析层按规则去重并报告冲突。

| Metric | Meaning |
| --- | --- |
| In-degree | Number of unique valid normalized relations directed to a node within the dataset |
| Out-degree | Number of unique valid normalized relations originating from a node within the dataset |
| Density | Structural density of the normalized directed network |
| PageRank | A network-position metric, not a measure of social influence |
| Likes / replies / reposts | Reported separately; never combined into a composite score |
| Keywords | Frequency and document frequency after exact token matching |
| TF-IDF | Text distinctiveness, not influence |
| Topic network | Real following relations among matched users; not a diffusion path |

Missing values mean “not collected” or “not linkable”; an observed `0` remains a valid zero. Duplicate tweets remain in the raw layer; the analysis layer deduplicates according to its rules and reports conflicts.

## API 概览 API

所有社交网络接口前缀为：

```text
/api/social-network/datasets/{datasetId}
```

主要接口：

| 接口 | 说明 |
| --- | --- |
| `GET /api/health` | 健康检查 |
| `GET /.../{datasetId}` | 数据集摘要、质量和能力 |
| `GET /.../{datasetId}/network/summary` | 网络总览 |
| `GET /.../{datasetId}/network/local` | 局部网络 |
| `GET /.../{datasetId}/network/graph` | 全局关系图数据、社群归属及完整范围/画布展示范围摘要 |
| `GET /.../{datasetId}/network/bridge-candidates` | 跨社群连接候选分页 |
| `GET /.../{datasetId}/network/bridge-candidates/{accountId}/evidence` | 候选账号按社群和方向分页的关注关系证据 |
| `POST /.../{datasetId}/network/exports` | 已完成的 Clique/Louvain 结果及当前页证据导出 |
| `GET /.../{datasetId}/rankings` | 指标排行 |
| `GET /.../{datasetId}/users/search` | 用户搜索 |
| `GET /.../{datasetId}/users/{userId}` | 用户详情 |
| `GET /.../{datasetId}/interactions/*` | 互动分析 |
| `GET /.../{datasetId}/text/*` | 文本与主题分析 |
| `POST /.../{datasetId}/exports` | JSON/CSV/打印摘要导出 |
| `POST /api/social-network/datasets/upload` | 接收上传文件并创建异步预览任务 |
| `GET /api/social-network/datasets/upload-tasks/{uploadTaskId}` | 查询上传任务和质量预览状态 |
| `DELETE /api/social-network/datasets/upload-tasks/{uploadTaskId}` | 取消尚未完成的上传任务 |
| `DELETE /api/social-network/datasets/{datasetId}/sessions/{sessionId}` | 结束临时上传分析会话 |

| Endpoint | Description |
| --- | --- |
| `GET /api/health` | Health check |
| `GET /.../{datasetId}` | Dataset summary, quality, and capabilities |
| `GET /.../{datasetId}/network/summary` | Network overview |
| `GET /.../{datasetId}/network/local` | Local following network |
| `GET /.../{datasetId}/network/graph` | Global graph data, community assignments, and full/displayed-scope summaries |
| `GET /.../{datasetId}/network/bridge-candidates` | Paginated cross-community connection candidates |
| `GET /.../{datasetId}/network/bridge-candidates/{accountId}/evidence` | Paginated relationship evidence by community and direction |
| `POST /.../{datasetId}/network/exports` | Export completed Clique/Louvain results and selected evidence pages |
| `GET /.../{datasetId}/rankings` | Metric rankings |
| `GET /.../{datasetId}/users/search` | User search |
| `GET /.../{datasetId}/users/{userId}` | User details |
| `GET /.../{datasetId}/interactions/*` | Interaction analysis |
| `GET /.../{datasetId}/text/*` | Text and topic analysis |
| `POST /.../{datasetId}/exports` | Synchronous JSON, CSV, or print-summary export |
| `POST /api/social-network/datasets/upload` | Accept upload files and create an asynchronous preview task |
| `GET /api/social-network/datasets/upload-tasks/{uploadTaskId}` | Read upload-task and preview status |
| `DELETE /api/social-network/datasets/upload-tasks/{uploadTaskId}` | Cancel a pending upload task |
| `DELETE /api/social-network/datasets/{datasetId}/sessions/{sessionId}` | Close a temporary analysis session |

响应统一包含 `success`、`code`、`message`、`requestId`、`data`、`warnings` 和 `meta`。错误响应不暴露本地路径、堆栈或内部配置。

The main API prefix is `/api/social-network/datasets/{datasetId}`. Responses use the shared `success`, `code`, `message`, `requestId`, `data`, `warnings`, and `meta` envelope. Errors do not expose local paths, stack traces, or internal configuration.

全局关系图接口默认最多返回 100 个节点和 500 条关系，可通过 `maxNodes`、`maxEdges` 及 `includeExternalNodes` 调整展示范围；单次请求上限为 1,000 个节点和 15,000 条关系，并通过 `truncated` 标识截断。社群划分和跨社群候选基于完整规范化网络及同一份 Louvain 结果；响应分别提供完整筛选范围统计和本次画布展示统计。展示被截断不代表范围外账号或关系不存在。

The global-graph API defaults to at most 100 nodes and 500 relations. `maxNodes`, `maxEdges`, and `includeExternalNodes` can adjust the displayed range, up to 1,000 nodes and 15,000 relations per request. Responses mark truncation with `truncated` and separate full filtered-scope statistics from the displayed canvas. Community assignments and bridge candidates use the complete normalized network and the same Louvain result. Truncation does not mean omitted accounts or relations do not exist.

数据集入口保留集中式导出；网络总览、重要节点、互动、主题和数据质量模块也可导出当前结果。导出 API 同步返回内容，前端使用浏览器 Blob 生成文件，不创建服务端临时下载文件。单次导出上限为 `2 MiB`，超限整体拒绝；主题导出必须带当前查询词。

Dataset-level export remains available. Network overview, important nodes, interactions, topics, and data-quality modules can also export their current results. The API returns export content synchronously; the browser creates a local Blob download, and the server does not create a temporary download file. Each export is limited to `2 MiB` and is rejected as a whole when oversized. Topic exports require the current query term.

## 状态与限制 States and Limitations

统一状态包括：

```text
idle / loading / available / empty / limited / failed / disabled / unavailable
```

- `limited` 表示网络截断、样本不足或作者关联覆盖有限。
- `empty` 表示没有可展示的结果，不生成虚假图表或空表头。
- 互动接口逐模块容错，单个指标失败不会关闭整个互动模块。
- 外部节点可以参与网络计算，但默认不进入用户资料排行。
- 当前导出是同步响应承载，不生成永久文件或下载链接。
- 内置快照缓存复用同一数据集版本；版本变化必须重新计算。
- Clique/Louvain 使用受限的独立 Worker；不按整机可用内存设置分析准入门槛。
- 项目仅支持桌面 Microsoft Edge，不扩展移动端、平板端或触摸设备适配。

- `limited` means the graph, sample, or author-linkage coverage is capped.
- `empty` means there is no result to display; the UI does not invent chart values or empty table headers.
- Interaction sections degrade independently; one failed metric does not disable the entire module.
- External nodes may participate in network calculations but are excluded from user-profile rankings by default.
- Exports are synchronous responses; the server does not keep permanent files or download links.
- Snapshot caches are scoped to a dataset version; a version change requires recalculation.
- Clique/Louvain run in bounded Worker processes. Whole-machine available memory is not an analysis gate.
- Desktop Microsoft Edge is the only supported browser target; mobile, tablet, and touch layouts are out of scope.

## 验收与演示检查 Acceptance and Demo Checks

以下是目标机器的演示前检查步骤，用于验证当前运行环境，不代表检查已自动完成。

1. 启动应用并打开 `http://localhost:8080/#/social-network`。
2. 核对当前数据集规模及质量，并区分候选关系、规范化有效关系及原始/去重推文口径；不要将其他数据快照的计数当作验收标准。
3. 检查网络总览、PageRank、用户搜索、局部网络和用户详情抽屉。
4. 检查当前会话上传：选择文件角色、查看服务端质量预览、显式激活，再切回内置数据并关闭会话。
5. 切换点赞、评论、转发，检查互动排行和时间序列。
6. 输入真实关键词，检查主题推文、相关用户和真实关系边。
7. 分别使用集中式入口及五个模块入口生成 JSON、CSV 和打印摘要；检查查询条件、截断信息和超限提示。
8. 检查加载、空、部分可用和失败提示。
9. 在三个目标桌面分辨率检查表格、长文本、导出对话框、图表和关系方向。
10. 打开全局关系图，检查社群筛选、画布截断说明、账号详情及图内定位。
11. 运行 Clique/Louvain，检查成员与关系证据；在节点排行核对跨社群候选及导出内容。
12. 上传三份演示 CSV，检查质量预览、激活、Louvain/Clique、跨社群候选、证据和导出；关闭或重启后确认旧会话失效。
13. 先确认本机 v78 模型服务已启动（见[启动与运行说明](docs/启动与运行说明.md)），再打开 `#/predict` 提交一次有图预测，检查模型结果、案例图片、文字与对照、刷新恢复，以及报告预览和 PDF 导出。

### English Checklist

These checks must be executed on the target machine; their presence here is not evidence that the current runtime passed. See the [local deployment guide](docs/给AI的本地部署提示词.md) for startup instructions.

1. Start the application and open `http://localhost:8080/#/social-network`.
2. Check the current dataset summary and quality; distinguish candidate relations from valid normalized relations and raw tweets from deduplicated samples.
3. Check the network overview, PageRank, user search, local network, and user-details drawer.
4. Test a current-session upload: assign file roles, inspect the server-generated quality preview, explicitly activate the dataset, then switch back to the built-in dataset and close the session.
5. Switch between likes, replies, and reposts; check rankings and the time series.
6. Search for a real topic term and check matched tweets, related users, and real following relations.
7. Generate JSON, CSV, and print-summary exports from both the dataset entry and all five module actions; verify query metadata, truncation information, and oversized-result handling.
8. Check loading, empty, partial, and failed states.
9. At all three target desktop viewports, inspect tables, long text, export dialogs, charts, and relation direction.
10. Open the global graph and check community filters, truncation notices, account details, and graph navigation.
11. Run Clique/Louvain, inspect member and relationship evidence, and verify bridge candidates and exports from node rankings.
12. Upload the three demo CSV files and check preview, activation, analysis, bridge evidence, and exports; confirm the old session expires after closure or restart.
13. Confirm the local v78 model service is running (see the runbook), then open `#/predict`, submit a prediction, and confirm a result is returned.

本机运行及演示步骤见[本地部署说明](docs/给AI的本地部署提示词.md)。

See the [local deployment guide](docs/给AI的本地部署提示词.md) for local setup and verification steps.

## 项目结构 Project Structure

```text
src/main/java/com/prediction/           # Spring Boot 后端
src/main/resources/static/              # HTML/CSS/JavaScript 前端
src/main/java/com/prediction/socialnetwork/ # 社交网络领域、分析和导出
scripts/                                # 预测数据处理脚本与 v78 服务（scripts/README.md）
docs/启动与运行说明.md                  # 本机启动/健康检查/停止与故障提示
docs/部署交付清单.md                    # 模型/数据资产、指纹和目标机验收
docs/给AI的本地部署提示词.md             # Windows 一次性部署任务书
data/                                   # 本地预测数据资产，不提交到 Git
```

`src/main/java/com/prediction/` contains the Spring Boot backend; `src/main/resources/static/` contains the frontend; `scripts/` contains data utilities. The repository includes the Windows deployment guide but not local research data.

## 数据来源与声明 Data Notice

流行度预测默认使用 ICIP 图文数据集（数据与模型权重不随仓库提供，来源与授权需另行确认）；备用基线使用 SMTPD：<https://github.com/zhuwei321/SMTPD>。

社交网络数据集由项目开发者整理并提供；当前仓库未附带完整的采集来源与授权证明材料，因此不能据此声称来源或授权已核验。使用者应自行确认数据集的使用权限与隐私合规要求。

The default popularity-prediction path uses the ICIP image-text dataset (its data and model weights are not included; confirm their provenance and authorization separately); the fallback baseline uses SMTPD: <https://github.com/zhuwei321/SMTPD>.

The social-network dataset is curated and provided by the project developer. This repository does not include complete collection-provenance or authorization evidence, so it does not claim those details have been verified. Users are responsible for confirming applicable permissions and privacy requirements.
