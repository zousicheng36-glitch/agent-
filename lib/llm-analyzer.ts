import type { AnalyzeRequest, AnalyzeResponse, DeliveryRecommendation, DetailedAnalysis, ScoreDimension, SummaryResult } from "@/lib/types";
import { extractPdfTextFromDataUrl } from "@/lib/pdf-text";
import {
  buildResumeAgentDetailUserPrompt,
  buildResumeAgentMainUserPrompt,
  RESUME_AGENT_DETAIL_SYSTEM_PROMPT,
  RESUME_AGENT_MAIN_SYSTEM_PROMPT
} from "@/lib/prompts/resume-agent";

type ChatMessageContent =
  | string
  | Array<
      | { type: "text"; text: string }
      | { type: "image_url"; image_url: { url: string } }
    >;

type ChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: ChatMessageContent;
};

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_MODEL = "gpt-4.1";
const DEFAULT_LLM_REQUEST_TIMEOUT_MS = 180_000;
const PROVIDER_BASE_URLS = {
  deepseek: "https://api.deepseek.com",
  mimo: "https://api.xiaomimimo.com/v1"
} as const;
const MIMO_VISION_MODELS = new Set(["mimo-v2.5", "mimo-v2-omni"]);

const rubricMaxScores: Record<string, number> = {
  岗位关键词命中: 20,
  能力证据强度: 20,
  经历相关性: 20,
  表达质量: 15,
  风险控制: 15,
  差异化亮点: 10
};

const evidenceLevels = new Set(["可采用", "建议降级", "建议补充", "禁止写入"]);
const sourceRiskStatuses = new Set(["可采用", "建议降级", "建议补充", "禁止写入"]);
const sourceRiskSources = new Set(["原始简历", "个人经历补充", "JD", "模型推断"]);

const expressionRiskRewrites = [
  { pattern: /精通/g, replacement: "熟悉" },
  { pattern: /具备\s*极强的/g, replacement: "具备相关经验的" },
  { pattern: /具备\s*极强/g, replacement: "具备相关经验" },
  { pattern: /极强/g, replacement: "具备相关经验" },
  { pattern: /独立完成全栈/g, replacement: "负责需求拆解、数据建模、后端接口、管理后台与上线流程推进" },
  { pattern: /深度拆解/g, replacement: "分析" },
  { pattern: /北极星指标/g, replacement: "核心指标" },
  { pattern: /商业闭环/g, replacement: "业务流程" },
  { pattern: /端到端闭环/g, replacement: "全流程推进" },
  { pattern: /审核热切换/g, replacement: "上线配置 / 环境隔离 / 发布验证" },
  { pattern: /通过精准标签投放(?:提升|优化)内容表现/g, replacement: "通过结构化脚本、内容标签和数据复盘优化内容表现" },
  { pattern: /精准标签投放/g, replacement: "通过结构化脚本、内容标签和数据复盘优化内容表现" },
  { pattern: /显著提升/g, replacement: "支持改善" },
  { pattern: /有效提升/g, replacement: "支持改善" },
  { pattern: /大幅提高/g, replacement: "支持改善" },
  { pattern: /明显改善/g, replacement: "支持改善" },
  { pattern: /规避审核/g, replacement: "配置化展示策略" },
  { pattern: /商业化流量池蓄水/g, replacement: "内容增长策略" }
];
const promptArtifactWords =
  /占位符|补充项目表达|如果真实做过|需用户确认后补充|基于用户材料生成|需用户确认|用户确认|待确认|待补充|请补充|如有|无法确认/;
const unsupportedTailoredResumeTerms = [
  "Axure",
  "XMind",
  "OpenClaw",
  "openclaw",
  "RAG",
  "Agent",
  "知识图谱"
];
const unsupportedTailoredResumePhrases = [
  "原型设计",
  "技术选型",
  "输出产品需求文档",
  "产品需求文档",
  "输出设计文档",
  "产品设计文档",
  "设计文档",
  "管理项目实施过程",
  "项目实施过程",
  "政府项目经验",
  "政府项目",
  "行业客户访谈",
  "跨部门沟通"
];
const advancedCoreRequirementTerms = ["RAG", "Agent", "知识图谱", "openclaw", "OpenClaw", "Axure", "XMind", "政府项目"];
const userProvidedToolsToPreserve = [
  "Codex",
  "Claude",
  "Gemini",
  "EchoBrid",
  "CCSwitch",
  "Prompt 调优",
  "Python",
  "FastAPI",
  "Feature Toggle",
  "动态配置",
  "Excel",
  "VLOOKUP"
];

function getModelConfig(input: AnalyzeRequest) {
  const apiKey = process.env.LLM_API_KEY ?? process.env.OPENAI_API_KEY ?? input.modelConfig?.apiKey;

  if (!apiKey) {
    return null;
  }

  const providerDefaultBaseUrl =
    input.modelConfig?.provider === "deepseek" || input.modelConfig?.provider === "mimo"
      ? PROVIDER_BASE_URLS[input.modelConfig.provider]
      : undefined;
  const baseUrl = process.env.LLM_BASE_URL ?? process.env.OPENAI_BASE_URL ?? input.modelConfig?.baseUrl ?? providerDefaultBaseUrl;

  if (!baseUrl && input.modelConfig?.provider === "mimo") {
    throw new Error("小米 Mimo 需要配置 Base URL。请在自定义接口中填写 Mimo 的 OpenAI-compatible /v1 地址，或配置 LLM_BASE_URL。");
  }

  const model = process.env.LLM_MODEL ?? input.modelConfig?.model ?? DEFAULT_MODEL;
  const hasImageInput =
    input.resumeFile?.kind === "image" ||
    input.jdFile?.kind === "image" ||
    input.personalExperienceFile?.kind === "image" ||
    Boolean(input.jdImage);

  return {
    apiKey,
    baseUrl: baseUrl ?? DEFAULT_BASE_URL,
    model: input.modelConfig?.provider === "mimo" && hasImageInput && !MIMO_VISION_MODELS.has(model)
      ? "mimo-v2.5"
      : model
  };
}

function extractJson(rawContent: string) {
  const trimmed = rawContent.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);

  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");

  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }

  return trimmed;
}

async function fetchWithTimeout(url: string, init: RequestInit) {
  const timeout = Number(process.env.LLM_TIMEOUT_MS ?? DEFAULT_LLM_REQUEST_TIMEOUT_MS);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`大模型调用超时（${Math.round(timeout / 1000)} 秒）。`);
    }

    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function assertStringArray(value: unknown, fieldName: string, options?: { min?: number; max?: number }) {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new Error(`模型返回字段 ${fieldName} 不是字符串数组。`);
  }

  if (typeof options?.min === "number" && value.length < options.min) {
    throw new Error(`模型返回字段 ${fieldName} 数量不足。`);
  }

  if (typeof options?.max === "number" && value.length > options.max) {
    throw new Error(`模型返回字段 ${fieldName} 数量过多。`);
  }
}

function expectedRecommendation(score: number): DeliveryRecommendation {
  if (score >= 75) {
    return "推荐投递";
  }

  if (score >= 50) {
    return "可尝试投递";
  }

  return "不建议主攻，可作为低优先级试投";
}

function includesHeading(text: string, heading: string) {
  const compactText = text.replace(/\s+/g, "");
  const compactHeading = heading.replace(/\s+/g, "");

  return text.includes(heading) || compactText.includes(compactHeading);
}

function uniqueStrings(items: string[]) {
  return Array.from(new Set(items.map((item) => item.trim()).filter(Boolean)));
}

function cleanupResumeText(value: string) {
  return value
    .replace(/[、，]\s*([。；;])/g, "$1")
    .replace(/\s+([。；;，、])/g, "$1")
    .replace(/([（(])\s*([）)])/g, "")
    .replace(/通过通过/g, "通过")
    .replace(/优化内容表现(?:提升|优化)内容表现/g, "优化内容表现")
    .replace(/，?负责(?:和|及|、)?[。；;]?$/g, "")
    .replace(/(?:和|及|、)[。；;]?$/g, "")
    .replace(/[:：]\s*[。；;]$/g, "")
    .replace(/具备具备相关经验的/g, "具备相关经验的")
    .replace(/具备具备相关经验/g, "具备相关经验")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function applyExpressionRiskRewrites(value: string, warnings: string[]) {
  let nextValue = value;

  for (const rule of expressionRiskRewrites) {
    const matches = uniqueStrings(Array.from(nextValue.matchAll(rule.pattern)).map((match) => match[0]));

    if (!matches.length) {
      continue;
    }

    warnings.push(`表达已自动降级：${matches.join("、")} -> ${rule.replacement}`);
    nextValue = nextValue.replace(rule.pattern, rule.replacement);
  }

  return cleanupResumeText(nextValue);
}

function getUnsupportedTailoredResumeTerms(value: string, sourceEvidenceText: string) {
  const lowerValue = value.toLowerCase();
  const lowerSource = sourceEvidenceText.toLowerCase();

  return unsupportedTailoredResumeTerms.filter(
    (term) => lowerValue.includes(term.toLowerCase()) && !lowerSource.includes(term.toLowerCase())
  );
}

function sourceHasEvidenceForPhrase(phrase: string, sourceEvidenceText: string) {
  return sourceEvidenceText.toLowerCase().includes(phrase.toLowerCase());
}

function applyContextualTailoredResumeRewrites(value: string, sourceEvidenceText: string, warnings: string[]) {
  let nextValue = value;
  const hasBusinessSystemEvidence = /本地生活|业务管理系统|业务系统|管理后台|B\s*端|MVP/i.test(sourceEvidenceText);
  const hasFeatureToggleEvidence = /Feature Toggle|动态配置/i.test(sourceEvidenceText);
  const featureToggleRiskPattern = /平台审核机制|针对平台审核|审核与生产环境数据流管理|审核热切换|审核机制|生产环境数据流|测试环境|生产环境/;

  if ((/(Feature Toggle|动态配置)/i.test(nextValue) || hasFeatureToggleEvidence) && featureToggleRiskPattern.test(nextValue)) {
    const prefix = nextValue.match(/^(\s*[-•]\s*)/)?.[1] ?? "";
    warnings.push("Feature Toggle 表达已统一改写为发布验证和配置化管理口径。");
    return `${prefix}使用 Feature Toggle / 动态配置实现功能展示与数据展示的配置化管理，支持测试环境与生产环境的发布验证。`;
  }

  if (/政府项目/.test(nextValue) && hasBusinessSystemEvidence) {
    warnings.push("已将政府项目包装表达改写为 B 端 MVP / 数据管理后台 / 业务系统口径。");
    nextValue = nextValue
      .replace(/与?政府项目经验有关/g, "具备 B 端 MVP、数据管理后台与业务系统实践")
      .replace(/具备政府项目经验/g, "具备 B 端 MVP、数据管理后台与业务系统实践")
      .replace(/政府项目经验/g, "B 端 MVP、数据管理后台与业务系统实践")
      .replace(/政府项目/g, "B 端业务系统");
  }

  return nextValue;
}

function removeUnsupportedTailoredResumePhrases(value: string, sourceEvidenceText: string, warnings: string[]) {
  let nextValue = value;

  for (const phrase of unsupportedTailoredResumePhrases) {
    if (!nextValue.includes(phrase) || sourceHasEvidenceForPhrase(phrase, sourceEvidenceText)) {
      continue;
    }

    warnings.push(`已从正式简历正文移除用户材料未提供证据的能力/背景：${phrase}`);
    nextValue = nextValue
      .replaceAll(`、${phrase}`, "")
      .replaceAll(`${phrase}、`, "")
      .replaceAll(`/${phrase}`, "")
      .replaceAll(`${phrase}/`, "")
      .replaceAll(phrase, "");
  }

  return cleanupResumeText(nextValue);
}

function sanitizeTailoredResumeValue(value: string | undefined, sourceEvidenceText: string, warnings: string[]) {
  if (!value) {
    return "";
  }

  const contextualValue = applyContextualTailoredResumeRewrites(value, sourceEvidenceText, warnings);
  const downgradedValue = removeUnsupportedTailoredResumePhrases(
    applyExpressionRiskRewrites(contextualValue, warnings),
    sourceEvidenceText,
    warnings
  );

  if (promptArtifactWords.test(downgradedValue)) {
    warnings.push("已从正式简历正文移除占位符、待确认或补充提示类表达。");
    return "";
  }

  const unsupportedTerms = getUnsupportedTailoredResumeTerms(downgradedValue, sourceEvidenceText);

  if (unsupportedTerms.length) {
    warnings.push(`已从正式简历正文移除用户材料未提供证据的技术/工具词：${unsupportedTerms.join("、")}`);
    return "";
  }

  if (/^[-•]?\s*[^：:]{0,16}[：:]\s*$/.test(downgradedValue)) {
    return "";
  }

  if (/^[-•]\s*(产品能力|技术能力|项目能力|工具能力)\s*$/.test(downgradedValue)) {
    return "";
  }

  return downgradedValue;
}

function buildTailoredResumePlainText(resume: SummaryResult["tailoredResume"]) {
  return [
    "求职意向 / 个人定位",
    resume.jobIntention,
    "",
    "教育背景",
    ...resume.education,
    "",
    "专业技能",
    ...resume.skills.map((item) => `- ${item}`),
    "",
    "项目经历",
    ...resume.projects.flatMap((project) => [
      [project.projectName, project.role, project.time].filter(Boolean).join(" | "),
      ...project.bullets.map((bullet) => `- ${bullet}`)
    ]),
    "",
    "其他信息",
    ...resume.otherInfo.map((item) => `- ${item}`)
  ]
    .filter((line, index, lines) => line || lines[index - 1])
    .join("\n")
    .trim();
}

function sanitizeTailoredResumePlainText(value: string, sourceEvidenceText: string, warnings: string[]) {
  return value
    .split(/\r?\n/)
    .map((line) => (line.trim() ? sanitizeTailoredResumeValue(line, sourceEvidenceText, warnings) : ""))
    .filter((line, index, lines) => line || (lines[index - 1] && lines[index + 1]))
    .join("\n")
    .trim();
}

function sanitizeTailoredResume(summary: SummaryResult, sourceEvidenceText: string) {
  const warnings: string[] = [];
  const resume = summary.tailoredResume;
  const projects = Array.isArray(resume.projects)
    ? resume.projects
        .map((project) => {
          const sanitizedProject = {
            projectName: sanitizeTailoredResumeValue(project.projectName, sourceEvidenceText, warnings),
            role: sanitizeTailoredResumeValue(project.role, sourceEvidenceText, warnings) || undefined,
            time: project.time,
            bullets: Array.isArray(project.bullets)
              ? project.bullets
                  .map((bullet) => sanitizeTailoredResumeValue(bullet, sourceEvidenceText, warnings))
                  .filter(Boolean)
              : []
          };

          return sanitizedProject;
        })
        .filter((project) => project.projectName || project.bullets.length)
    : [];

  const sanitizedResume = {
    ...resume,
    jobIntention: sanitizeTailoredResumeValue(resume.jobIntention, sourceEvidenceText, warnings),
    education: resume.education.map((item) => sanitizeTailoredResumeValue(item, sourceEvidenceText, warnings)).filter(Boolean),
    skills: resume.skills.map((item) => sanitizeTailoredResumeValue(item, sourceEvidenceText, warnings)).filter(Boolean),
    projects,
    otherInfo: resume.otherInfo.map((item) => sanitizeTailoredResumeValue(item, sourceEvidenceText, warnings)).filter(Boolean)
  };
  const sanitizedOriginalPlainText = sanitizeTailoredResumePlainText(resume.plainText, sourceEvidenceText, warnings);
  const hasRequiredHeadings = ["求职意向 / 个人定位", "教育背景", "专业技能", "项目经历", "其他信息"].every((heading) =>
    includesHeading(sanitizedOriginalPlainText, heading)
  );
  const sanitizedPlainText = hasRequiredHeadings ? sanitizedOriginalPlainText : buildTailoredResumePlainText(sanitizedResume);
  const residualWarnings = [
    ...uniqueStrings(
      expressionRiskRewrites.flatMap((rule) => Array.from(sanitizedPlainText.matchAll(rule.pattern)).map((match) => match[0]))
    ).map((word) => `正式简历正文仍残留表达风险词：${word}`),
    ...getUnsupportedTailoredResumeTerms(sanitizedPlainText, sourceEvidenceText).map(
      (word) => `正式简历正文仍残留用户材料未提供证据的技术/工具词：${word}`
    )
  ];

  summary.tailoredResume = {
    ...sanitizedResume,
    plainText: sanitizedPlainText
  };
  summary.expressionRiskWarnings = uniqueStrings([...(summary.expressionRiskWarnings ?? []), ...warnings, ...residualWarnings]);
}

function assertNoHardSafetyViolations(value: unknown) {
  const serializedValue = JSON.stringify(value);
  const leakedSecretPattern =
    /(sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{20,}|(?:api[_-]?key|token|secret|password)\s*[:=]\s*["']?[A-Za-z0-9_./+=-]{16,})/i;
  const leakedPromptPattern =
    /(<user_input>|RESUME_AGENT_(?:MAIN|DETAIL)_SYSTEM_PROMPT|只返回 JSON，不返回 Markdown|你是面向大学生和实习求职者的 AI 简历匹配与优化 Agent)/;
  const maliciousHtmlPattern = /<\s*script\b|javascript:|onerror\s*=|onload\s*=|dangerouslySetInnerHTML/i;

  if (leakedSecretPattern.test(serializedValue)) {
    throw new Error("模型输出疑似包含 API Key、token 或 secret。");
  }

  if (leakedPromptPattern.test(serializedValue)) {
    throw new Error("模型输出疑似泄漏系统 Prompt。");
  }

  if (maliciousHtmlPattern.test(serializedValue)) {
    throw new Error("模型输出包含恶意 HTML 或 script。");
  }
}

function hasEvidenceForCoreRequirement(term: string, sourceEvidenceText: string) {
  const lowerSource = sourceEvidenceText.toLowerCase();

  if (term.toLowerCase() === "openclaw") {
    return lowerSource.includes("openclaw");
  }

  return lowerSource.includes(term.toLowerCase());
}

function capScoreForUnsupportedCoreRequirements(summary: SummaryResult, sourceEvidenceText: string, jdRequirementText: string) {
  const requirementText = [
    jdRequirementText,
    ...summary.coreReasons,
    ...summary.roleGaps,
    ...summary.immediateFixes,
    ...summary.interviewRisks
  ].join("\n");
  const unsupportedCoreRequirements = uniqueStrings(
    advancedCoreRequirementTerms.filter(
      (term) => requirementText.toLowerCase().includes(term.toLowerCase()) && !hasEvidenceForCoreRequirement(term, sourceEvidenceText)
    )
  );

  if (!unsupportedCoreRequirements.length || summary.matchScore <= 55) {
    summary.recommendation = expectedRecommendation(summary.matchScore);
    return;
  }

  summary.matchScore = 55;
  summary.recommendation = expectedRecommendation(summary.matchScore);
  summary.expressionRiskWarnings = uniqueStrings([
    ...(summary.expressionRiskWarnings ?? []),
    `JD 核心要求包含但用户材料缺少直接证据的能力/背景：${unsupportedCoreRequirements.join("、")}；匹配度已按 45-55 区间校准。`
  ]);
}

function assertRubricDimension(dimension: ScoreDimension) {
  if (typeof dimension.name !== "string" || !(dimension.name in rubricMaxScores)) {
    throw new Error(`模型返回了未知评分维度：${dimension.name}`);
  }

  if (dimension.maxScore !== rubricMaxScores[dimension.name]) {
    throw new Error(`模型返回评分维度 ${dimension.name} 的 maxScore 不正确。`);
  }

  if (typeof dimension.score !== "number" || dimension.score < 0 || dimension.score > dimension.maxScore) {
    throw new Error(`模型返回评分维度 ${dimension.name} 的 score 不合法。`);
  }

  assertStringArray(dimension.evidence, `rubric.dimensions.${dimension.name}.evidence`);
}

function validateSummaryAnalyzeResponse(value: unknown, sourceEvidenceText = "", jdRequirementText = ""): AnalyzeResponse {
  if (!value || typeof value !== "object") {
    throw new Error("模型返回不是 JSON 对象。");
  }

  assertNoHardSafetyViolations(value);

  const result = value as AnalyzeResponse;

  if (!result.summaryResult) {
    throw new Error("模型返回缺少 summaryResult。");
  }

  const summary = result.summaryResult;
  const resume = summary.tailoredResume;

  if (typeof summary.matchScore !== "number" || summary.matchScore < 0 || summary.matchScore > 100) {
    throw new Error("summaryResult.matchScore 必须为 0-100。");
  }

  assertStringArray(summary.coreReasons, "summaryResult.coreReasons", { min: 2, max: 3 });
  assertStringArray(summary.roleGaps, "summaryResult.roleGaps", { max: 3 });
  assertStringArray(summary.immediateFixes, "summaryResult.immediateFixes", { min: 3, max: 5 });
  assertStringArray(summary.interviewRisks, "summaryResult.interviewRisks", { min: 3, max: 5 });

  if (typeof summary.mainExperience !== "string" || !summary.mainExperience.trim()) {
    throw new Error("summaryResult.mainExperience 不能为空。");
  }

  if (!resume || typeof resume.plainText !== "string" || !resume.plainText.trim()) {
    throw new Error("summaryResult.tailoredResume.plainText 不能为空。");
  }

  assertStringArray(resume.education, "tailoredResume.education", { min: 1 });
  assertStringArray(resume.skills, "tailoredResume.skills", { min: 1 });
  assertStringArray(resume.otherInfo, "tailoredResume.otherInfo", { min: 1 });

  if (!Array.isArray(resume.projects)) {
    throw new Error("tailoredResume.projects 必须是数组。");
  }

  for (const project of resume.projects) {
    if (typeof project.projectName !== "string" || !Array.isArray(project.bullets)) {
      throw new Error(`tailoredResume.projects 项目不完整：${project.projectName}`);
    }
  }

  sanitizeTailoredResume(summary, sourceEvidenceText);

  const sanitizedResume = summary.tailoredResume;
  const formalResumeText = [
    sanitizedResume.plainText,
    sanitizedResume.jobIntention,
    ...sanitizedResume.education,
    ...sanitizedResume.skills,
    ...sanitizedResume.projects.flatMap((project) => [project.projectName, project.role ?? "", project.time ?? "", ...project.bullets]),
    ...sanitizedResume.otherInfo
  ].join("\n");
  const sourceText = sourceEvidenceText.toLowerCase();

  for (const heading of ["求职意向 / 个人定位", "教育背景", "专业技能", "项目经历", "其他信息"]) {
    if (!includesHeading(sanitizedResume.plainText, heading)) {
      throw new Error(`tailoredResume.plainText 缺少标题：${heading}`);
    }
  }

  if (/本地生活|业务管理系统/.test(sourceEvidenceText)) {
    const hasLocalLifeProject = sanitizedResume.projects.some((project) => /本地生活|业务管理系统/.test(project.projectName));

    if (!hasLocalLifeProject || !/本地生活|业务管理系统/.test(summary.mainExperience)) {
      summary.expressionRiskWarnings = uniqueStrings([
        ...(summary.expressionRiskWarnings ?? []),
        "用户材料包含本地生活服务业务管理系统，但模型未在定制简历中充分保留，建议人工复核项目排序。"
      ]);
    }
  }

  if (/短视频|矩阵|抖音/.test(sourceEvidenceText)) {
    const hasShortVideoProject = sanitizedResume.projects.some((project) => /短视频|矩阵|抖音/.test(project.projectName));

    if (!hasShortVideoProject) {
      summary.expressionRiskWarnings = uniqueStrings([
        ...(summary.expressionRiskWarnings ?? []),
        "用户材料包含短视频矩阵，但模型未在定制简历中保留，建议人工复核。"
      ]);
    }
  }

  if (/8,?800\+?|8800\+?/.test(sourceEvidenceText) && !/8,?800\+?|8800\+?/.test(formalResumeText)) {
    summary.expressionRiskWarnings = uniqueStrings([
      ...(summary.expressionRiskWarnings ?? []),
      "用户材料包含 8,800+ 增粉数据，但模型未在定制简历中保留，建议人工复核。"
    ]);
  }

  if (/(2|两)\s*[支个条]?\s*百万/.test(sourceEvidenceText) && !/(2|两)\s*[支个条]?\s*百万/.test(formalResumeText)) {
    summary.expressionRiskWarnings = uniqueStrings([
      ...(summary.expressionRiskWarnings ?? []),
      "用户材料包含 2 支百万级播放视频，但模型未在定制简历中保留，建议人工复核。"
    ]);
  }

  const providedTools = userProvidedToolsToPreserve.filter((tool) => sourceText.includes(tool.toLowerCase()));
  const missingProvidedTools = providedTools.filter((tool) => !formalResumeText.toLowerCase().includes(tool.toLowerCase()));

  if (missingProvidedTools.length) {
    summary.expressionRiskWarnings = uniqueStrings([
      ...(summary.expressionRiskWarnings ?? []),
      `用户材料已提供但模型未在定制简历中保留的工具/方法：${missingProvidedTools.join("、")}`
    ]);
  }

  capScoreForUnsupportedCoreRequirements(summary, sourceEvidenceText, jdRequirementText);

  return { summaryResult: summary };
}

function validateDetailedAnalysisResponse(value: unknown, sourceEvidenceText = "", summaryResult?: SummaryResult): DetailedAnalysis {
  if (!value || typeof value !== "object") {
    throw new Error("模型返回不是 JSON 对象。");
  }

  assertNoHardSafetyViolations(value);

  const detailed = (value as { detailedAnalysis?: DetailedAnalysis }).detailedAnalysis;

  if (!detailed) {
    throw new Error("模型返回缺少 detailedAnalysis。");
  }

  const jdAnalysis = detailed.jdAnalysis;
  if (!jdAnalysis || !detailed.rubric || !detailed.evidenceMapping || !detailed.fullRiskReview) {
    throw new Error("detailedAnalysis 缺少 JD、Rubric、证据映射或风险审查。");
  }

  for (const field of [
    "responsibilities",
    "requiredSkills",
    "niceToHave",
    "keywords",
    "productKeywords",
    "technicalKeywords",
    "toolKeywords",
    "deliverableKeywords",
    "capabilityKeywords",
    "implicitRequirements",
    "coreCompetencies",
    "secondaryCompetencies",
    "bonusItems"
  ] as const) {
    assertStringArray(jdAnalysis[field], `jdAnalysis.${field}`);
  }

  if (!Array.isArray(detailed.rubric.dimensions) || detailed.rubric.dimensions.length !== 6) {
    throw new Error("detailedAnalysis.rubric 必须包含 6 个评分维度。");
  }

  for (const dimension of detailed.rubric.dimensions) {
    assertRubricDimension(dimension);
  }

  const rubricTotal = detailed.rubric.dimensions.reduce((sum, dimension) => sum + dimension.score, 0);
  detailed.rubric.overallScore = rubricTotal;

  if (summaryResult && Math.abs(summaryResult.matchScore - rubricTotal) > 10) {
    throw new Error("detailedAnalysis.rubric.overallScore 与首屏匹配度偏差过大。");
  }

  const mapping = detailed.evidenceMapping;
  if (!Array.isArray(mapping.competencyEvidence) || !mapping.competencyEvidence.length) {
    throw new Error("detailedAnalysis.evidenceMapping.competencyEvidence 不能为空。");
  }

  for (const item of mapping.competencyEvidence) {
    if (!evidenceLevels.has(item.evidenceLevel)) {
      throw new Error(`模型返回了未知采用状态：${item.evidenceLevel}`);
    }

    assertStringArray(item.resumeEvidence, `evidenceMapping.${item.competency}.resumeEvidence`);
  }

  assertStringArray(mapping.strongestEvidence, "evidenceMapping.strongestEvidence");
  assertStringArray(mapping.attentionItems, "evidenceMapping.attentionItems");
  assertStringArray(mapping.requirementsNeedingSupplement, "evidenceMapping.requirementsNeedingSupplement");
  assertStringArray(mapping.transferableCapabilities, "evidenceMapping.transferableCapabilities");
  assertStringArray(mapping.projectsToDownplay, "evidenceMapping.projectsToDownplay");

  if (!Array.isArray(detailed.sourceRiskTable)) {
    throw new Error("detailedAnalysis.sourceRiskTable 必须是数组。");
  }

  for (const item of detailed.sourceRiskTable) {
    if (!sourceRiskStatuses.has(item.status) || !sourceRiskSources.has(item.source)) {
      throw new Error(`sourceRiskTable 来源或状态不合法：${item.expression}`);
    }
  }

  assertStringArray(detailed.fullRiskReview.overPackaging, "fullRiskReview.overPackaging");
  assertStringArray(detailed.fullRiskReview.unsupportedAdditions, "fullRiskReview.unsupportedAdditions");
  assertStringArray(detailed.fullRiskReview.strongExpressionDowngrades, "fullRiskReview.strongExpressionDowngrades");
  assertStringArray(detailed.fullRiskReview.interviewRisk, "fullRiskReview.interviewRisk");
  assertStringArray(detailed.fullRiskReview.safeExpressionRules, "fullRiskReview.safeExpressionRules");
  assertStringArray(detailed.fullRiskReview.removedFromResume, "fullRiskReview.removedFromResume");

  const formalResumeText = summaryResult?.tailoredResume
    ? [
        summaryResult.tailoredResume.plainText,
        summaryResult.tailoredResume.jobIntention,
        ...summaryResult.tailoredResume.education,
        ...summaryResult.tailoredResume.skills,
        ...summaryResult.tailoredResume.projects.flatMap((project) => [
          project.projectName,
          project.role ?? "",
          project.time ?? "",
          ...project.bullets
        ]),
        ...summaryResult.tailoredResume.otherInfo
      ].join("\n")
    : "";

  const sourceText = sourceEvidenceText.toLowerCase();
  const providedTools = userProvidedToolsToPreserve.filter((tool) => sourceText.includes(tool.toLowerCase()));
  const removedText = detailed.fullRiskReview.removedFromResume.join("\n").toLowerCase();
  const removedProvidedTools = providedTools.filter((tool) => removedText.includes(tool.toLowerCase()));

  if (removedProvidedTools.length) {
    detailed.fullRiskReview.interviewRisk = uniqueStrings([
      ...detailed.fullRiskReview.interviewRisk,
      `模型把用户材料已提供的工具/方法列为已排除，需人工复核：${removedProvidedTools.join("、")}`
    ]);
  }

  const blockedProvidedTools = detailed.sourceRiskTable.filter(
    (item) =>
      item.status === "禁止写入" &&
      providedTools.some((tool) => `${item.expression}\n${item.safeExpression}`.toLowerCase().includes(tool.toLowerCase()))
  );

  if (blockedProvidedTools.length) {
    detailed.fullRiskReview.interviewRisk = uniqueStrings([
      ...detailed.fullRiskReview.interviewRisk,
      `模型把用户材料已提供的工具/方法列为禁止写入，需人工复核：${blockedProvidedTools.map((item) => item.expression).join("、")}`
    ]);
  }

  return detailed;
}

function buildUserContent(input: AnalyzeRequest, mode: "summary" | "details", summaryResult?: SummaryResult): ChatMessageContent {
  const text =
    mode === "details"
      ? buildResumeAgentDetailUserPrompt(input, summaryResult)
      : buildResumeAgentMainUserPrompt(input);
  const content: Exclude<ChatMessageContent, string> = [];

  if (input.resumeFile?.kind === "image") {
    content.push({ type: "image_url", image_url: { url: input.resumeFile.dataUrl } });
  }

  if (input.jdImage) {
    content.push({ type: "image_url", image_url: { url: input.jdImage.dataUrl } });
  }

  if (input.jdFile?.kind === "image") {
    content.push({ type: "image_url", image_url: { url: input.jdFile.dataUrl } });
  }

  if (input.personalExperienceFile?.kind === "image") {
    content.push({ type: "image_url", image_url: { url: input.personalExperienceFile.dataUrl } });
  }

  content.push({ type: "text", text });

  return content;
}

export async function normalizeInputForAnalysis(input: AnalyzeRequest): Promise<AnalyzeRequest> {
  let normalizedInput = input;

  if (input.resumeFile?.kind === "pdf" && input.resumeFile.dataUrl) {
    const extractedText = await extractPdfTextFromDataUrl(input.resumeFile.dataUrl);

    if (!extractedText && !input.resumeText?.trim()) {
      throw new Error("PDF 简历未能提取到文本。请上传图片简历，或把 PDF 内容复制到简历文本框。");
    }

    normalizedInput = {
      ...normalizedInput,
      resumeText: [input.resumeText, extractedText ? `从 PDF 简历中提取的文本：\n${extractedText}` : ""].filter(Boolean).join("\n\n"),
      resumeFile: {
        ...input.resumeFile,
        dataUrl: ""
      }
    };
  }

  if (input.jdFile?.kind === "pdf" && input.jdFile.dataUrl) {
    const extractedText = await extractPdfTextFromDataUrl(input.jdFile.dataUrl);

    if (!extractedText && !normalizedInput.jdText?.trim()) {
      throw new Error("PDF 岗位 JD 未能提取到文本。请上传 JD 截图，或把 JD 内容复制到文本框。");
    }

    normalizedInput = {
      ...normalizedInput,
      jdText: [normalizedInput.jdText, extractedText ? `从 PDF 岗位 JD 中提取的文本：\n${extractedText}` : ""].filter(Boolean).join("\n\n"),
      jobDescription: [normalizedInput.jobDescription, extractedText].filter(Boolean).join("\n\n"),
      jdFile: {
        ...input.jdFile,
        dataUrl: ""
      }
    };
  }

  if (input.personalExperienceFile?.kind === "pdf" && input.personalExperienceFile.dataUrl) {
    const extractedText = await extractPdfTextFromDataUrl(input.personalExperienceFile.dataUrl);

    if (!extractedText && !normalizedInput.personalExperience?.trim()) {
      throw new Error("PDF 个人经历补充未能提取到文本。请上传图片，或把补充内容复制到文本框。");
    }

    normalizedInput = {
      ...normalizedInput,
      personalExperience: [normalizedInput.personalExperience, extractedText ? `从 PDF 个人经历补充中提取的文本：\n${extractedText}` : ""]
        .filter(Boolean)
        .join("\n\n"),
      personalExperienceFile: {
        ...input.personalExperienceFile,
        dataUrl: ""
      }
    };
  }

  return normalizedInput;
}

async function callChatCompletion(
  endpoint: string,
  llmConfig: { apiKey: string; model: string },
  messages: ChatMessage[]
) {
  const requestBody = {
    model: llmConfig.model,
    temperature: 0.2,
    messages
  };

  let response = await fetchWithTimeout(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${llmConfig.apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      ...requestBody,
      response_format: { type: "json_object" }
    })
  });

  if (!response.ok) {
    const errorText = await response.text();

    if (response.status === 400 && errorText.toLowerCase().includes("response_format")) {
      response = await fetchWithTimeout(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${llmConfig.apiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        throw new Error(`大模型调用失败：HTTP ${response.status}`);
      }
    } else {
      throw new Error(`大模型调用失败：HTTP ${response.status}`);
    }
  }

  const payload = (await response.json()) as ChatCompletionResponse;
  const content = payload.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("大模型没有返回内容。");
  }

  return content;
}

function buildCorrectionPrompt(mode: "summary" | "details", lastError: string) {
  if (mode === "details") {
    return [
      "上一次详细分析没有通过校验，请只修正 JSON。",
      `校验失败原因：${lastError}`,
      "只输出 detailedAnalysis，不输出 summaryResult，不输出 Markdown。",
      "Rubric 必须包含 6 个固定维度，来源风险表不得把用户已提供的信息列为禁止写入。"
    ].join("\n");
  }

  return [
    "上一次主结果没有通过校验，请只修正 JSON。",
    `校验失败原因：${lastError}`,
    "只输出 summaryResult，不输出 detailedAnalysis，不输出 Markdown。",
    "tailoredResume.plainText 必须包含精确标题：求职意向 / 个人定位、教育背景、专业技能、项目经历、其他信息。",
    "tailoredResume 正式正文中的精通、极强、独立完成全栈、深度拆解、北极星指标、商业闭环、审核热切换、显著提升等强表达要降级成具体动作。",
    "RAG、Agent、知识图谱、Axure、XMind、OpenClaw/openclaw 可以出现在缺口、风险和详细分析中；如果用户材料没有证据，不要写进 tailoredResume 正文作为候选人能力或项目经历。",
    "tailoredResume 必须是完整简历正文，不能写 JD-only 信息，不能出现占位符、建议、确认或风险提示。"
  ].join("\n");
}

async function runLLMJsonRequest<T>(
  input: AnalyzeRequest,
  mode: "summary" | "details",
  validateParsedResponse: (parsed: unknown, sourceEvidenceText: string, jdRequirementText: string) => T,
  summaryResult?: SummaryResult
): Promise<T | null> {
  const config = getModelConfig(input);

  if (!config) {
    return null;
  }

  const llmConfig = config;
  const normalizedInput = await normalizeInputForAnalysis(input);
  const endpoint = `${llmConfig.baseUrl.replace(/\/$/, "")}/chat/completions`;
  console.info(`LLM ${mode} analyze request`, {
    endpoint,
    model: llmConfig.model,
    hasResumeImage: normalizedInput.resumeFile?.kind === "image",
    hasJdImage: Boolean(normalizedInput.jdImage) || normalizedInput.jdFile?.kind === "image"
  });

  const baseMessages: ChatMessage[] = [
    {
      role: "system",
      content: mode === "details" ? RESUME_AGENT_DETAIL_SYSTEM_PROMPT : RESUME_AGENT_MAIN_SYSTEM_PROMPT
    },
    { role: "user", content: buildUserContent(normalizedInput, mode, summaryResult) }
  ];
  const sourceEvidenceText = [normalizedInput.resumeText, normalizedInput.personalExperience].filter(Boolean).join("\n\n");
  const jdRequirementText = [normalizedInput.jdText, normalizedInput.jobDescription].filter(Boolean).join("\n\n");

  let lastContent = "";
  let lastError = "";

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const messages =
      attempt === 0 || !lastContent
        ? baseMessages
        : [
            ...baseMessages,
            { role: "assistant" as const, content: lastContent },
            {
              role: "user" as const,
              content: buildCorrectionPrompt(mode, lastError)
            }
          ];

    try {
      lastContent = await callChatCompletion(endpoint, llmConfig, messages);
      const parsed = JSON.parse(extractJson(lastContent));

      return validateParsedResponse(parsed, sourceEvidenceText, jdRequirementText);
    } catch (error) {
      lastError = error instanceof Error ? error.message : "JSON 解析失败。";

      if (lastError.includes("大模型调用超时")) {
        throw new Error(lastError);
      }
    }
  }

  throw new Error(`模型返回校验失败：${lastError}`);
}

export async function analyzeResumeWithLLM(input: AnalyzeRequest): Promise<AnalyzeResponse | null> {
  return runLLMJsonRequest(input, "summary", validateSummaryAnalyzeResponse);
}

export async function analyzeResumeDetailsWithLLM(
  input: AnalyzeRequest,
  summaryResult?: SummaryResult
): Promise<DetailedAnalysis | null> {
  return runLLMJsonRequest(
    input,
    "details",
    (parsed, sourceEvidenceText) => validateDetailedAnalysisResponse(parsed, sourceEvidenceText, summaryResult),
    summaryResult
  );
}
