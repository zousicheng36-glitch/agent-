# AI 简历优化 Agent MVP

> 面向大学生和实习求职者的 AI 简历优化 Agent。  
> 输入原始简历 + 目标岗位 JD + 个人经历补充，输出岗位匹配分析、定制简历正文、事实核对与风险检查。

---

## 目录

- [1. 项目简介](#1-项目简介)
- [2. 目标用户与使用场景](#2-目标用户与使用场景)
- [3. 核心功能](#3-核心功能)
- [4. 产品流程 / Agent Workflow](#4-产品流程--agent-workflow)
- [5. 输出结构设计](#5-输出结构设计)
- [6. 风险控制机制](#6-风险控制机制)
- [7. Bad Case 与迭代记录](#7-bad-case-与迭代记录)
- [8. 技术栈](#8-技术栈)
- [9. 页面截图](#9-页面截图)
- [10. 本地运行方式](#10-本地运行方式)
- [11. 当前限制与后续优化](#11-当前限制与后续优化)

---

## 1. 项目简介

这是一个基于大模型的简历优化 Web 应用。核心思路是：**让 AI 扮演"严格的简历优化师 + 面试官 + 风险审查员"三合一的角色**，为用户提供可落地的简历优化方案。

项目的独特之处在于：

- **不是"润色改写"**，而是先完整抽取简历事实 → 拆解 JD 能力要求 → 逐条证据等级打分 → 再给出可落地的定制简历。
- **不是"鼓励用户"**，而是严格评分、扣分不留情面，核心原则是"没有证据不写高分，没有数据不写结果"。
- **不是"一次生成"**，而是简历改写后必须经过"自审机制"——以面试官视角逐条检查改写内容是否有夸大风险，通不过审查的句子不能进入最终简历正文。

项目包含两套分析引擎：

| 引擎 | 文件 | 说明 |
|---|---|---|
| **LLM 引擎** | `lib/llm-analyzer.ts` | 调用 OpenAI-compatible API（支持 OpenAI / DeepSeek / 小米 Mimo / 自定义接口） |
| **Mock 引擎** (fallback) | `lib/mock-analyzer.ts` | 基于正则和规则引擎的离线分析，无 API Key 时自动降级 |

---

## 2. 目标用户与使用场景

### 主要用户群

- **在校大学生**：正在找实习、找第一份工作，简历经验有限，需要 AI 指导"怎么写才像有经验的候选人"。
- **应届毕业生**：已有 1-2 段实习或项目经历，但不知道如何针对不同岗位"定制"简历。
- **投递不同方向岗位的求职者**：手里只有一份简历版本，需要针对 B 端产品、内容运营、AI 产品等不同方向分别优化。

### 典型使用场景

1. **精投一个岗位**：用户已有目标 JD，用 Agent 输出"定制版本的简历正文"，可直接参考修改后投递。
2. **多岗位匹配判断**：用户拿三四个不同方向的 JD 分别跑分析，Agent 告诉你哪个岗位你的匹配度最高、为什么。
3. **简历自检**：用户拿 Agent 的"风险检查"结果来反推自己简历中的夸大表达、关键词堆砌、面试可能被问穿的问题。
4. **经历补充引导**：Agent 的 "informationCompleteness" 会告诉用户每个项目缺少什么信息（角色、时间、工具、量化结果），引导用户补充后再投递。

---

## 3. 核心功能

### 3.1 简历 + JD 多模态输入

- **简历**：文本粘贴 / TXT/MD/CSV/JSON 文件 / PDF 文件 / 图片粘贴（截图直接 Ctrl+V） / 拖拽上传
- **岗位 JD**：同上，支持文本、PDF、图片、截图粘贴
- **个人经历补充**：用户在分析前填写额外信息（项目背景、面试可讲的细节等），Agent 会将这些信息纳入分析，但不会把"未确认真实性"的补充直接写入正式简历正文

### 3.2 岗位解析（jdAnalysis）

- 提取岗位职责、核心技能、加分项
- 区分 **核心能力** / **次要能力** / **加分项**
- 输出 `idealCandidate` 描述（该岗位最想招什么样的人）

### 3.3 简历事实核对（resumeFactCheck）

- 抽取教育背景（学校、专业、时间、排名、奖学金）
- 逐个项目抽取：项目名、角色、时间、核心动作、使用工具、量化结果
- 标注"未识别"字段，**绝不自行猜测**
- 记录未被引用的核心项目及原因

### 3.4 信息完整度评估（informationCompleteness）

- 对每个关键经历打分（0-100）
- 标记缺失信息、风险等级（low / medium / high）
- 区分证据来源："来自原始简历" / "来自个人经历补充" / "来自岗位 JD 推断" / "无法确认"
- 判定哪些经历"可直接改写"，哪些"不建议直接改写"

### 3.5 固定 Rubric 匹配度评分

6 个维度，满分 100 分：

| 维度 | 满分 | 说明 |
|---|---|---|
| 岗位关键词命中 | 20 | 简历是否覆盖 JD 核心关键词 |
| 能力证据强度 | 20 | 关键词出现 ≠ 能力有证据，区分证据等级 |
| 经历相关性 | 20 | 经历是否贴近岗位要求的工作流 |
| 表达质量 | 15 | 是否使用"动作 + 方法 + 结果 + 岗位相关性"结构 |
| 风险控制 | 15 | 是否存在过度包装、关键词堆砌、面试追问风险 |
| 差异化亮点 | 10 | 是否有作品链接、数据结果、真实反馈等差异化证据 |

### 3.6 能力证据映射（evidenceMapping）

- 逐项标注证据等级：
  - **强证据**：有具体项目、动作、数据、结果
  - **中证据**：有项目经历，但结果或细节不足
  - **弱证据**：只在技能区或自我描述中出现关键词
  - **无证据**：简历没有相关内容
- 输出"最应该主打的项目"和"应该弱化的项目"
- 标记"面试风险表达"和"需用户确认的改写"

### 3.7 岗位定制简历正文（customizedResume）

- **完整岗位定制版本**，不是只输出项目片段
- 包含：求职意向 / 教育背景 / 专业技能 / 项目经历（每个 3-5 条 bullet）/ 其他信息
- 所有"精通"降级为"熟练使用/熟悉/具备经验"
- 不自动添加原简历未提供的工具
- 不对时间、排名、奖学金做任何修改
- JD 推断内容不写入正式简历正文，只放入 `confirmationNeeded`

### 3.8 自我审查（selfAudit）

- 简历优化师身份生成候选版本 → 切换为"严格面试官 / 风险审查员"逐条审查
- 每条改写内容标注状态：**安全可用** / **需要补充证据** / **有夸大风险** / **不建议使用**
- 非"安全可用"的句子不得进入简历正文
- 输出审查清单、可直接使用的句子、需补充证据的句子、被删除/降级的句子

### 3.9 风险检查（riskCheck）

- 过度包装检测
- 关键词堆砌检测
- AI 味表达检测
- 面试问穿风险检测
- 更安全替代表达建议

### 3.10 LLM 回退机制

- 优先使用 LLM（`analyzeResumeWithLLM`）
- LLM 失败时自动降级到本地 mock 引擎（`analyzeResumeWithAgent`）
- 通过 HTTP header `x-analyze-source` 区分结果来源（`llm` / `mock`）

---

## 4. 产品流程 / Agent Workflow

```
用户输入
  ├── 原始简历（文本 / PDF / 图片 / 截图粘贴）
  ├── 目标岗位 JD（文本 / PDF / 图片 / 截图粘贴）
  └── 个人经历补充（可选文本 / PDF / 图片）

      │
      ▼
╔══════════════════════════════════════════╗
║          第 1 步：输入归一化              ║
║  · PDF → 文本提取（pdf-parse）           ║
║  · 图片保留为 dataUrl → 传给多模态模型    ║
║  · 文本拼接 + 裁剪                       ║
╚══════════════════════════════════════════╝
      │
      ▼
╔══════════════════════════════════════════╗
║          第 2 步：简历事实核对            ║
║  resumeFactCheck                         ║
║  · 教育背景提取                           ║
║  · 逐个项目提取（名称/角色/时间/动作/工具/结果）║
║  · 标注"未识别"字段                       ║
╚══════════════════════════════════════════╝
      │
      ▼
╔══════════════════════════════════════════╗
║      第 3 步：JD 拆解 + 信息完整度评估    ║
║  · jdAnalysis（核心/次要/加分能力）       ║
║  · informationCompleteness（打分+缺失+等级）║
╚══════════════════════════════════════════╝
      │
      ▼
╔══════════════════════════════════════════╗
║      第 4 步：匹配度评分 + 证据映射       ║
║  · 固定 100 分 Rubric（6 个维度）        ║
║  · 证据等级标注（强/中/弱/无）           ║
║  · 缺口分析 + 优化建议                   ║
╚══════════════════════════════════════════╝
      │
      ▼
╔══════════════════════════════════════════╗
║       第 5 步：岗位定制简历改写           ║
║  customizedResume                        ║
║  · 求职意向（20-40 字，不能夸大）         ║
║  · 教育背景（保留原始事实，可调课程顺序）  ║
║  · 专业技能（按岗位重组，不能用"精通"）   ║
║  · 项目经历（3-5 bullet，动作+方法+结果） ║
║  · 其他信息（只保留对岗位有帮助的信息）    ║
╚══════════════════════════════════════════╝
      │
      ▼
╔══════════════════════════════════════════╗
║       第 6 步：自我审查（核心安全机制）    ║
║  selfAudit                               ║
║  · 切换为"严格面试官"视角                ║
║  · 逐条检查：是否有夸大/虚构/堆砌/难解释   ║
║  · 只有 status="安全可用" 才保留          ║
║  · 输出对照表、事实依据、确认清单         ║
╚══════════════════════════════════════════╝
      │
      ▼
╔══════════════════════════════════════════╗
║       第 7 步：风险检查 + 最终输出        ║
║  riskCheck + gapAnalysis + nextActions  ║
╚══════════════════════════════════════════╝
      │
      ▼
  前端渲染（ResultCard + ScoreCard + BulletList）
```

---

## 5. 输出结构设计

完整的 `AnalyzeResponse` 类型定义见 `lib/types.ts`，核心结构：

```typescript
type AnalyzeResponse = {
  jdAnalysis: JDAnalysis;           // 岗位解析（职责/技能/加分项）
  resumeFactCheck?: ResumeFactCheck; // 简历事实核对表
  informationCompleteness?: InformationCompleteness; // 信息完整度
  resumeAnalysis: ResumeAnalysis;    // 简历分析（亮点/表达问题）
  evidenceMapping?: EvidenceMapping; // 能力证据映射
  matchEvaluation: MatchEvaluation;  // 匹配度评分（Rubric）
  gapAnalysis: GapAnalysis;          // 缺口分析
  optimizationAdvice: OptimizationAdvice; // 优化建议
  customizedResume: CustomizedResume; // 岗位定制简历正文
  selfAudit?: SelfAudit;             // 自我审查结果
  rewrites: RewriteItem[];           // 改写前后对照
  riskCheck: RiskCheck;              // 风险检查
  nextActions: string[];             // 下一步行动建议
};
```

前端渲染时，每个顶级字段对应一个 `ResultCard` 或 `ScoreCard` 组件。  
所有列表字段通过 `BulletList` 组件渲染（安全转义，不支持 HTML）。

---

## 6. 风险控制机制

### 6.1 事实边界控制

- **"没有证据不写结果"**：不允许编造经历、数据、结果、公司、奖项或技术能力
- **"量化数据的红线"**：没有前后对比数据时，只能使用"支持、提升、优化、完成、参与、协助"等保守表达，不能虚构百分比或绝对数值
- **"工具准入清单"**：ChatGPT、SQL、Axure、XMind、Dify、Coze、Midjourney 等工具，如简历未提供证据，只能写"如真实做过可补充"，不能直接写入简历正文

### 6.2 高风险表达拦截

正则黑名单检查，命中即报错或降级：

| 类型 | 示例 |
|---|---|
| 定位词风险 | 精通、专家、资深、深度掌握 |
| 项目结果风险 | 北极星指标、商业闭环、显著提升、有效提升、大幅提高、审核热切换 |
| 提示语混入 | 如有、如真实、请补充、需用户确认、建议补充、面试前需准备 |

### 6.3 自审机制

- 同一份简历改写结果，先用"优化师"身份写，再用"面试官"身份审
- 逐条检查：是否存在用户未提供的数据/结果/职责；是否把个人项目包装成商业项目；是否把使用 AI 工具夸大为完整 Agent 设计能力
- 非"安全可用"的句子不得进入最终简历正文

### 6.4 评分严格性控制

- 固定 Rubric 不允许凭感觉给分
- 只有关键词但没有项目证据，不能高分
- 有项目但和岗位弱相关，不能高分
- 存在夸大、虚构、关键词堆砌、面试风险，要扣分
- LLM 返回后经过 `validateAnalyzeResponse` 校验（字段类型、范围、正则黑名单）

### 6.5 安全防护（service layer）

- **Rate limit**：每 IP 每分钟 10 次请求（服务器内置）
- **Body size limit**：最大 10MB
- **日志脱敏**：LLM 错误响应不包含 raw error body
- **Prompt Injection 防护**：用户输入用 XML 标签包裹，system prompt 声明安全规则
- **.gitignore**：排除 `.env*`、`node_modules/`、`.next/`、`work/`、`outputs/`

---

## 7. Bad Case 与迭代记录

> 以下记录来自 `outputs/` 目录中的实测分析报告，展示了 Agent 在不同阶段的表现和改进。

### Bad Case 1：无 PDF 解析时的信息缺口

**现象**：早期版本中，简历 PDF 需要用户手动复制文本。用户上传 PDF 后未粘贴文本，导致 `resumeFactCheck` 产生大量"未识别"。

**改进**：添加 `lib/pdf-text.ts` 的 PDF 文本提取，PDF 上传后自动提取文本并拼入简历内容。PDF 提取失败时给出明确提示 "请上传图片简历或把 PDF 内容复制到简历文本框"。

### Bad Case 2：多岗位分析中发现证据等级混淆

**现象**（`ai_resume_agent_three_jobs_report.txt`）：同一份简历对三个不同岗位分析时，早期版本存在以下问题：

- **B 端产品岗**：对 RAG / Agent / 知识图谱等能力标注为"无证据"，但用户技能区写了"大模型 Prompt 调优"，不完全匹配 → 区分了"弱证据（技能区出现）"和"无证据（无项目支撑）"。
- **AI 产品体验师岗**：content 方向经历匹配度 75/100 → 合理；但还需要区分"内容效果评估能力"（强证据）和"AI 生成内容评测能力"（无证据）。
- **Agent 岗**：匹配度最低（45/100），分析的"不要硬写"建议对用户最有价值。

**改进**：Prompt 中要求"必须先输出 factCheck 再评分" + "evidenceLevel 必须区分强/中/弱/无四级"。

### Bad Case 3：简历正文混入提示语

**现象**：早期定制简历正文中出现了"如有经验请补充""如真实做过"等提示语。

**改进**：增加 `resumeBodyPromptWords` 黑名单正则，在 `validateAnalyzeResponse` 中检查 `customizedResume` 正文是否包含提示语，命中即报错。同时约束 system prompt 明确写"提示语只能放入 confirmationNeeded，不能进入正式简历正文"。

### Bad Case 4："审核热切换"改写风险

**现象**：用户原始简历使用了"审核热切换"表达，早期模型直接保留或改写为其他高风险表达。

**改进**：
- 添加到 `riskyProjectWords` 黑名单
- Prompt 要求对"审核热切换"给出安全替代表达"配置化上线与展示控制机制"
- mock 引擎的 `buildCustomizedResume` 直接做替换

---

## 8. 技术栈

| 层 | 技术 | 说明 |
|---|---|---|
| **框架** | Next.js 16.2.7 (App Router) | React 全栈框架，服务端 API route |
| **UI 框架** | React 19.2.7 | 前端组件 |
| **语言** | TypeScript 5.7 | 全栈类型安全 |
| **样式** | Tailwind CSS 3.4 + PostCSS | 自定义色板（ink/paper/mint/coral/saffron） |
| **构建** | Turbopack（Next.js 内置） | 开发热更新 |
| **PDF 解析** | pdf-parse ^2.4.5 | 服务端 PDF 文本提取 |
| **LLM API** | OpenAI-compatible | 支持 OpenAI / DeepSeek / 小米 Mimo / 自定义 |
| **包管理** | npm | |
| **ESLint** | 9.x + eslint-config-next | |

### 依赖包

```
dependencies:
  next: 16.2.7
  react: 19.2.7
  react-dom: 19.2.7
  pdf-parse: ^2.4.5

devDependencies:
  @types/node, @types/react, @types/react-dom
  autoprefixer, postcss, tailwindcss
  eslint, eslint-config-next
  typescript
```

---

## 9. 页面截图

以下截图来自当前本地运行版本，展示 Agent 从输入、首屏分析到详细分析的主要输出区域。

### 9.1 输入区与模型配置

- 简历输入框（textarea）+ 拖拽 / 上传 / 粘贴区
- 岗位 JD 输入框（textarea）+ 拖拽 / 上传 / 粘贴区
- 个人经历补充框（textarea）+ 拖拽 / 上传区
- 大模型配置面板（服务商 / 模型 / API Key / Base URL）

![输入区与模型配置](docs/screenshots/00_input_area.png)

### 9.2 首屏匹配结果、缺口与优化建议

对应能力：

- 岗位核心要求判断
- 缺口分析 + 优化建议
- 投递建议与匹配度概览

![首屏匹配结果、缺口与优化建议](docs/screenshots/01_summary_score_gaps.png)

### 9.3 岗位定制简历正文

对应能力：

- 岗位定制简历正文（完整版本）
- 基于事实边界的表达降级
- JD-only 能力不写入正式简历正文

![岗位定制简历正文](docs/screenshots/02_tailored_resume.png)

### 9.4 面试风险与表达风险提示

对应能力：

- 风险检查
- 更安全表达建议
- 表达风险 warning

![面试风险与表达风险提示](docs/screenshots/03_interview_and_expression_risks.png)

### 9.5 JD 解析

对应能力：

- 岗位职责解析
- 必备能力 / 加分项识别
- 产品关键词、技术关键词、工具关键词、交付物关键词拆分

![JD 解析](docs/screenshots/04_jd_analysis.png)

### 9.6 6 维度 Rubric 匹配度评分

对应能力：

- 匹配度评分（6 维度 Rubric，带进度条）
- 每个维度展示 JD 要求、简历证据、扣分原因和优化建议

![6 维度 Rubric 匹配度评分](docs/screenshots/05_six_dimension_rubric.png)

### 9.7 能力证据映射

对应能力：

- 能力证据映射
- 证据等级标注
- 主打项目、可迁移能力、建议补充内容

![能力证据映射](docs/screenshots/06_evidence_mapping.png)

### 9.8 信息来源与表达风险表

对应能力：

- 简历事实与来源风险核对
- 可采用 / 建议降级 / 建议补充 / 禁止写入状态标注
- 更安全表达建议

![信息来源与表达风险表](docs/screenshots/07_source_risk_table.png)

### 9.9 完整风险审查

对应能力：

- 自我审查结果（风险项归类）
- 过度包装检测
- 无依据添加检测
- 强表达降级
- 面试追问风险
- 已从正式简历排除的内容

![完整风险审查](docs/screenshots/08_full_risk_review.png)

> 说明：当前 UI 将“简历事实核对表、信息完整度评估、改写前后对照、下一步行动建议”等能力合并呈现在详细分析、信息来源与表达风险表、完整风险审查和表达风险提示中；还没有单独拆成独立截图模块。后续可继续拆成独立卡片，便于更精确展示。

---

## 10. 本地运行方式

### 前置要求

- Node.js >= 18
- npm

### 安装与运行

```bash
# 1. 克隆仓库
git clone <repo-url>
cd ai-resume-agent-mvp

# 2. 安装依赖
npm install

# 3. 启动开发服务器
npm run dev
# → http://localhost:3000
```

### 使用真实 LLM（可选）

不配 API Key 也能用——项目会自动降级到本地 mock 分析引擎（`lib/mock-analyzer.ts`），功能完整但回复为预设模板内容。

如果需要调用真实模型，按以下任一方式配置：

**方式 A：环境变量（推荐）**

```bash
# 在项目根目录创建 .env.local
LLM_API_KEY=sk-your-key-here
LLM_BASE_URL=https://api.openai.com/v1    # 可选，默认值
LLM_MODEL=gpt-4.1                          # 可选，默认值
```

**方式 B：页面配置面板**

在页面"大模型配置"面板中直接填入：
- 服务商（OpenAI / DeepSeek / 小米 Mimo / 自定义）
- 模型名称
- API Key
- Base URL（自定义服务商时需要）

配置值会保存到浏览器 `localStorage`。

### 可用脚本

```bash
npm run dev         # 启动开发服务器（localhost:3000）
npm run build       # 生产构建
npm run start       # 启动生产服务器
npm run lint        # ESLint 检查
npm run typecheck   # TypeScript 类型检查
```

---

## 11. 当前限制与后续优化

### 🔴 已知限制

| 限制 | 说明 |
|---|---|
| **Mock 引擎是模板** | `lib/mock-analyzer.ts` 的 `analyzeResumeWithAgent` 是基于硬编码关键词的规则引擎，不是真实 LLM。它只对特定简历模板（长春师范大学 + 短视频 + 业务系统项目）产生有意义的结果。通用场景需配置 LLM API Key。 |
| **PDF 解析有限** | `pdf-parse` 基于 pdf.js，对扫描件 PDF 无法提取文本。用户需改用图片上传。DOCX 格式暂不支持。 |
| **无用户系统** | 所有配置存 `localStorage`，分析结果仅内存展示，刷新后消失。没有保存历史分析记录的功能。 |
| **单实例 Rate Limit** | 当前 rate limit 基于进程内 `Map`，多实例部署（serverless）下不共享状态。 |
| **API Key 前端存储** | 模型配置（含 API Key）存储在 `localStorage` 中，同域名下的任何 JS 可读取。如果部署到公共域名，建议改为服务端统一配置。 |
| **无国际化** | 所有 UI 和 Prompt 为中文。英文用户需自行适配。 |

### 🟡 推荐后续优化

1. **集成真实 LLM 作为默认引擎**：配置 OpenAI / DeepSeek API Key 后自动使用 LLM，Mock 只作为 fallback。
2. **分析历史记录**：将分析结果存入本地 IndexedDB 或服务端数据库，支持回顾和对比。
3. **多岗位对比视图**：同时跑多个 JD，并排对比匹配度、建议和定制简历，帮助用户判断投递方向优先级。
4. **简历版本管理**：每次修改后保存版本，支持回滚和差异对比。
5. **面试追问模拟**：基于定制简历内容，生成面试官可能追问的问题列表 + 参考答案建议。
6. **作品链接校验**：如果用户填写了作品链接，自动检查可访问性。
7. **批量 PDF 解析**：将 pdf-parse 替换为 pdfjs-dist 或引入服务端 OCR（Tesseract.js）以支持扫描件。
8. **服务端统一 API Key**：在服务端配置一个默认 LLM Key，用户无需在前端填写 Key，降低泄露风险。
9. **国际化**：准备英文 Prompt 和 UI 文案，支持多语言切换。
10. **CSP Headers**：在 `next.config.ts` 中配置 Content-Security-Policy 等安全头。

---

## 项目结构

```
ai-resume-agent-mvp/
├── app/
│   ├── api/analyze/route.ts    # API 端点（POST /api/analyze）
│   ├── globals.css              # 全局样式
│   ├── layout.tsx               # 根布局
│   └── page.tsx                 # 主页面（"use client"）
├── components/
│   ├── ModelConfigPanel.tsx      # 大模型配置面板
│   ├── ResultCard.tsx            # 结果卡片 + BulletList
│   └── ScoreCard.tsx             # 匹配度评分卡片
├── lib/
│   ├── llm-analyzer.ts           # LLM 调用 + 结果校验
│   ├── mock-analyzer.ts          # Mock 规则引擎（fallback）
│   ├── pdf-text.ts              # PDF 文本提取
│   ├── prompts/
│   │   └── resume-agent.ts       # System Prompt + User Prompt 模板
│   └── types.ts                 # 全部 TypeScript 类型定义
├── outputs/                     # 历史分析报告
├── work/                        # 测试数据 / 日志
├── package.json
├── tsconfig.json
├── tailwind.config.ts
├── next.config.ts
└── .gitignore
```
