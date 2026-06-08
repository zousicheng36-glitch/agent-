import type { AnalyzeRequest, AnalyzeResponse } from "@/lib/types";
import { extractPdfTextFromDataUrl } from "@/lib/pdf-text";
import { buildResumeAgentUserPrompt, RESUME_AGENT_SYSTEM_PROMPT } from "@/lib/prompts/resume-agent";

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
const PROVIDER_BASE_URLS = {
  deepseek: "https://api.deepseek.com",
  mimo: "https://api.xiaomimimo.com/v1"
} as const;
const MIMO_VISION_MODELS = new Set(["mimo-v2.5", "mimo-v2-omni"]);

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

function assertStringArray(value: unknown, fieldName: string) {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new Error(`模型返回字段 ${fieldName} 不是字符串数组。`);
  }
}

const rubricMaxScores: Record<string, number> = {
  岗位关键词命中: 20,
  能力证据强度: 20,
  经历相关性: 20,
  表达质量: 15,
  风险控制: 15,
  差异化亮点: 10
};
const evidenceLevels = new Set(["强证据", "中证据", "弱证据", "无证据"]);
const factConfidenceLevels = new Set(["confirmed", "resume_claim_only", "user_denied", "needs_confirmation"]);
const factActions = new Set(["keep", "conservative_rewrite", "remove", "ask_confirmation"]);
const riskyPositioningWords = /精通|专家|资深|深度掌握/;
const riskyProjectWords = /北极星指标|商业闭环|深度拆解算法|深度赋能|端到端闭环|显著提升|有效提升|大幅提高|明显改善|审核热切换|极强|独立完成全栈|算法逻辑|合规上线/;
const resumeBodyPromptWords = /如有|如真实|请补充|需用户确认|需要用户确认|用户确认后|建议补充|面试前需准备/;
const unsupportedToolWords = /ChatGPT|SQL|Axure|XMind|Dify|Coze|Midjourney|Runway|数据报告|复盘报告|用户访谈|跨团队协作|PRD|原型图|A\/B\s*测试/i;
const genericJdKeywords = new Set(["AI", "人工智能", "产品", "大模型", "AIGC"]);
const advancedAiCompetencyWords = /RAG|Agent|Workflow|工作流|知识图谱|大模型推理|仿真推演|技术选型|Prompt/i;
const advancedAiEvidenceWords = /RAG|Agent|Workflow|工作流|知识图谱|向量|Embedding|检索增强|知识库|模型调用|API|接口|评测|bad case|Bad Case|流程拆解|节点设计|测试记录|输出物|Prompt\s*模板|提示词模板/i;
const strongExpressionWords = /精通|极强|主导|独立完成|全栈|商业闭环|大幅提升|深度拆解|北极星指标|算法逻辑|合规上线/g;
const deniedFactCandidates = [
  "Excel",
  "SQL",
  "Axure",
  "XMind",
  "OpenClaw",
  "Dify",
  "Coze",
  "Midjourney",
  "Runway",
  "PRD",
  "原型图",
  "用户访谈",
  "跨部门协作",
  "A/B 测试",
  "A/B测试",
  "RAG",
  "Agent",
  "知识图谱",
  "模型训练",
  "数据集建设",
  "GPT API"
];

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractUserDeniedFacts(sourceEvidenceText: string) {
  return deniedFactCandidates.filter((candidate) => {
    const escaped = escapeRegExp(candidate);
    const deniedBefore = new RegExp(`(?:没有|没|未|并未|不曾|不是)(?:[^。；\\n]{0,16})${escaped}`, "i");
    const deniedAfter = new RegExp(`${escaped}(?:[^。；\\n]{0,16})(?:没有|没|未|并未|不曾|不真实|不会|没做过|没用过)`, "i");

    return deniedBefore.test(sourceEvidenceText) || deniedAfter.test(sourceEvidenceText);
  });
}

function assertKeywordBuckets(result: AnalyzeResponse) {
  const jdAnalysis = result.jdAnalysis;
  const keywordFields = [
    "productKeywords",
    "technicalKeywords",
    "toolKeywords",
    "deliverableKeywords",
    "capabilityKeywords"
  ] as const;

  for (const field of keywordFields) {
    assertStringArray(jdAnalysis[field], `jdAnalysis.${field}`);
  }

  assertStringArray(jdAnalysis.keywords, "jdAnalysis.keywords");

  const categorizedKeywords = keywordFields.flatMap((field) => jdAnalysis[field] ?? []);
  const concreteKeywords = categorizedKeywords.filter((keyword) => keyword && !genericJdKeywords.has(keyword.trim()));

  if (!categorizedKeywords.length) {
    throw new Error("JD 解析缺少 5 类关键词，不能泛化为通用 AI 产品岗位。");
  }

  if (jdAnalysis.keywords.length <= 1 && jdAnalysis.keywords.some((keyword) => genericJdKeywords.has(keyword.trim()))) {
    throw new Error("jdAnalysis.keywords 不能只输出 AI/产品/大模型等泛词。");
  }

  if (concreteKeywords.length && jdAnalysis.keywords.every((keyword) => genericJdKeywords.has(keyword.trim()))) {
    throw new Error("JD 中存在具体产品/技术/工具/交付物/能力关键词，但 keywords 只包含泛词。");
  }
}

function validateAnalyzeResponse(value: unknown, sourceEvidenceText = ""): AnalyzeResponse {
  if (!value || typeof value !== "object") {
    throw new Error("模型返回不是 JSON 对象。");
  }

  const result = value as AnalyzeResponse;

  if (!result.jdAnalysis || !result.resumeAnalysis || !result.matchEvaluation) {
    throw new Error("模型返回缺少核心分析字段。");
  }

  assertKeywordBuckets(result);

  if (!result.resumeFactCheck || !Array.isArray(result.resumeFactCheck.projects)) {
    throw new Error("模型返回缺少简历事实核对表。");
  }

  if (!result.informationCompleteness || !Array.isArray(result.informationCompleteness.items)) {
    throw new Error("模型返回缺少信息完整度判断 informationCompleteness。");
  }

  for (const item of result.informationCompleteness.items) {
    if (typeof item.completenessScore !== "number" || item.completenessScore < 0 || item.completenessScore > 100) {
      throw new Error(`信息完整度评分不合法：${item.experienceName}`);
    }

    if (!["low", "medium", "high"].includes(item.riskLevel)) {
      throw new Error(`信息完整度风险等级不合法：${item.experienceName}`);
    }

    assertStringArray(item.missingInfo, `informationCompleteness.${item.experienceName}.missingInfo`);
    assertStringArray(item.followUpQuestions, `informationCompleteness.${item.experienceName}.followUpQuestions`);
    assertStringArray(item.evidenceSources, `informationCompleteness.${item.experienceName}.evidenceSources`);
  }

  assertStringArray(result.informationCompleteness.questionsToSupplement, "informationCompleteness.questionsToSupplement");
  assertStringArray(result.informationCompleteness.directlyRewritableExperiences, "informationCompleteness.directlyRewritableExperiences");
  assertStringArray(result.informationCompleteness.notRecommendedForDirectRewrite, "informationCompleteness.notRecommendedForDirectRewrite");

  if (!result.selfAudit || !Array.isArray(result.selfAudit.items)) {
    throw new Error("模型返回缺少自我审查结果 selfAudit。");
  }

  if (!result.factVerification || !Array.isArray(result.factVerification.items)) {
    throw new Error("模型返回缺少用户事实确认 factVerification。");
  }

  assertStringArray(result.factVerification.needsConfirmationFacts, "factVerification.needsConfirmationFacts");
  assertStringArray(result.factVerification.userDeniedRemovals, "factVerification.userDeniedRemovals");
  assertStringArray(result.factVerification.strongExpressionDowngrades, "factVerification.strongExpressionDowngrades");
  assertStringArray(result.factVerification.safeExpressionsToKeep, "factVerification.safeExpressionsToKeep");

  for (const item of result.factVerification.items) {
    if (!factConfidenceLevels.has(item.confidence)) {
      throw new Error(`factVerification 可信度不合法：${item.fact}`);
    }

    if (!factActions.has(item.action)) {
      throw new Error(`factVerification 处理动作不合法：${item.fact}`);
    }

    assertStringArray(item.evidence, `factVerification.${item.fact}.evidence`);

    if (item.confidence === "user_denied" && item.action !== "remove") {
      throw new Error(`用户明确否认的事实必须删除：${item.fact}`);
    }
  }

  assertStringArray(result.selfAudit.checklist, "selfAudit.checklist");
  assertStringArray(result.selfAudit.directlyUsableSentences, "selfAudit.directlyUsableSentences");
  assertStringArray(result.selfAudit.needEvidenceBeforeUse, "selfAudit.needEvidenceBeforeUse");
  assertStringArray(result.selfAudit.removedOrDowngradedSentences, "selfAudit.removedOrDowngradedSentences");

  for (const item of result.selfAudit.items) {
    if (!["安全可用", "需要补充证据", "有夸大风险", "不建议使用"].includes(item.status)) {
      throw new Error(`selfAudit 状态不合法：${item.status}`);
    }

    assertStringArray(item.checks, `selfAudit.${item.sentence}.checks`);
  }

  if (!result.resumeFactCheck.education) {
    throw new Error("模型返回缺少教育背景事实核对。");
  }

  if (!result.evidenceMapping || !Array.isArray(result.evidenceMapping.competencyEvidence)) {
    throw new Error("模型返回缺少能力证据映射。");
  }

  for (const item of result.evidenceMapping.competencyEvidence) {
    if (!evidenceLevels.has(item.evidenceLevel)) {
      throw new Error(`模型返回了未知证据等级：${item.evidenceLevel}`);
    }

    assertStringArray(item.resumeEvidence, `evidenceMapping.${item.competency}.resumeEvidence`);

    if (item.evidenceLevel === "弱证据" && !/待补充|补充|不足|不能等同|不能判定|弱证据/.test(`${item.assessment}${item.improvementSuggestion}`)) {
      throw new Error(`弱证据能力必须标注待补充：${item.competency}`);
    }
  }

  if (typeof result.matchEvaluation.overallScore !== "number") {
    throw new Error("模型返回缺少总体匹配度评分。");
  }

  if (!Array.isArray(result.matchEvaluation.dimensions)) {
    throw new Error("模型返回缺少分维度评分。");
  }

  for (const dimension of result.matchEvaluation.dimensions) {
    if (typeof dimension.name !== "string" || !(dimension.name in rubricMaxScores)) {
      throw new Error(`模型返回了未知评分维度：${dimension.name}`);
    }

    if (dimension.maxScore !== rubricMaxScores[dimension.name]) {
      throw new Error(`模型返回评分维度 ${dimension.name} 的 maxScore 不正确。`);
    }

    if (typeof dimension.score !== "number" || dimension.score < 0 || dimension.score > dimension.maxScore) {
      throw new Error(`模型返回评分维度 ${dimension.name} 的 score 不合法。`);
    }

    assertStringArray(dimension.evidence, `matchEvaluation.dimensions.${dimension.name}.evidence`);
  }

  const scoreTotal = result.matchEvaluation.dimensions.reduce((sum, dimension) => sum + dimension.score, 0);
  result.matchEvaluation.overallScore = scoreTotal;

  assertStringArray(result.jdAnalysis.responsibilities, "jdAnalysis.responsibilities");
  assertStringArray(result.resumeAnalysis.relevantHighlights, "resumeAnalysis.relevantHighlights");
  assertStringArray(result.gapAnalysis.missingKeywords, "gapAnalysis.missingKeywords");
  assertStringArray(result.optimizationAdvice.moduleOrder, "optimizationAdvice.moduleOrder");
  assertStringArray(result.riskCheck.interviewRisk, "riskCheck.interviewRisk");
  assertStringArray(result.riskCheck.userDeniedRemovals ?? [], "riskCheck.userDeniedRemovals");
  assertStringArray(result.riskCheck.strongExpressionDowngrades ?? [], "riskCheck.strongExpressionDowngrades");
  assertStringArray(result.riskCheck.safeExpressionsToKeep ?? [], "riskCheck.safeExpressionsToKeep");
  assertStringArray(result.nextActions, "nextActions");

  if (!result.customizedResume) {
    throw new Error("模型返回缺少完整岗位定制简历 customizedResume。");
  }

  if (typeof result.customizedResume.jobIntention !== "string" || riskyPositioningWords.test(result.customizedResume.jobIntention)) {
    throw new Error("customizedResume.jobIntention 不合法，不能包含精通/专家/资深/深度掌握等高风险词。");
  }

  assertStringArray(result.customizedResume.education, "customizedResume.education");
  assertStringArray(result.customizedResume.skills, "customizedResume.skills");
  assertStringArray(result.customizedResume.otherInfo, "customizedResume.otherInfo");
  assertStringArray(result.customizedResume.factBasis, "customizedResume.factBasis");
  assertStringArray(result.customizedResume.confirmationNeeded, "customizedResume.confirmationNeeded");
  assertStringArray(result.customizedResume.interviewQuestions, "customizedResume.interviewQuestions");
  assertStringArray(result.customizedResume.notRecommendedExpressions, "customizedResume.notRecommendedExpressions");

  if (!Array.isArray(result.customizedResume.projects) || result.customizedResume.projects.length === 0) {
    throw new Error("customizedResume.projects 必须包含完整项目经历。");
  }

  for (const project of result.customizedResume.projects) {
    if (!project.projectName || !project.role || !project.time) {
      throw new Error("customizedResume.projects 项目名称、角色和时间不能为空。");
    }

    assertStringArray(project.bullets, `customizedResume.projects.${project.projectName}.bullets`);

    if (project.bullets.length < 3 || project.bullets.length > 5) {
      throw new Error(`customizedResume.projects.${project.projectName}.bullets 必须为 3-5 条。`);
    }

    if (project.bullets.some((bullet) => riskyProjectWords.test(bullet))) {
      throw new Error(`customizedResume.projects.${project.projectName}.bullets 包含高风险表达。`);
    }

    if (project.bullets.some((bullet) => resumeBodyPromptWords.test(bullet))) {
      throw new Error(`customizedResume.projects.${project.projectName}.bullets 混入了需确认/建议补充类提示语。`);
    }
  }

  if (!Array.isArray(result.customizedResume.beforeAfterComparison)) {
    throw new Error("customizedResume.beforeAfterComparison 必须是数组。");
  }

  const formalResumeText = [
    result.customizedResume.jobIntention,
    ...result.customizedResume.education,
    ...result.customizedResume.skills,
    ...result.customizedResume.projects.flatMap((project) => project.bullets),
    ...result.customizedResume.otherInfo
  ].join("\n");

  const unsafeAuditItems = result.selfAudit.items.filter((item) => item.status !== "安全可用" && item.sentence && formalResumeText.includes(item.sentence));

  if (unsafeAuditItems.length) {
    throw new Error(`customizedResume 正式正文包含未通过自审的句子：${unsafeAuditItems.map((item) => item.sentence).join("；")}`);
  }

  if (resumeBodyPromptWords.test(formalResumeText)) {
    throw new Error("customizedResume 正式简历正文中不能出现如有/需确认/建议补充等提示语。");
  }

  if (riskyProjectWords.test(formalResumeText)) {
    throw new Error("customizedResume 正式简历正文中不能出现无数据支撑的高风险结果型表达。");
  }

  const resumeEvidenceText = [sourceEvidenceText, JSON.stringify(result.resumeFactCheck)].join("\n");
  const userDeniedFacts = Array.from(new Set([...extractUserDeniedFacts(sourceEvidenceText), ...result.factVerification.userDeniedRemovals]));
  const deniedFactsInResumeBody = userDeniedFacts.filter((fact) => fact && formalResumeText.toLowerCase().includes(fact.toLowerCase()));

  if (deniedFactsInResumeBody.length) {
    throw new Error(`用户已否认的内容不能出现在正式简历正文中：${deniedFactsInResumeBody.join("、")}`);
  }

  const strongExpressionMatches = Array.from(new Set(formalResumeText.match(strongExpressionWords) ?? []));
  const reviewedStrongExpressions = [
    ...result.factVerification.strongExpressionDowngrades,
    ...result.factVerification.safeExpressionsToKeep,
    ...(result.riskCheck.strongExpressionDowngrades ?? []),
    ...(result.riskCheck.safeExpressionsToKeep ?? [])
  ].join("\n");
  const unreviewedStrongExpressions = strongExpressionMatches.filter((expression) => !reviewedStrongExpressions.includes(expression));

  if (unreviewedStrongExpressions.length) {
    throw new Error(`正式简历正文包含未经过事实确认/降级判断的强表达：${unreviewedStrongExpressions.join("、")}`);
  }

  const unsupportedStrongAiEvidence = result.evidenceMapping.competencyEvidence.filter((item) => {
    if (item.evidenceLevel !== "强证据" || !advancedAiCompetencyWords.test(`${item.competency}${item.jdRequirement}`)) {
      return false;
    }

    return !advancedAiEvidenceWords.test(resumeEvidenceText);
  });

  if (unsupportedStrongAiEvidence.length) {
    throw new Error(
      `Prompt/Agent/Workflow/RAG 等能力缺少项目、流程、测试记录或输出物证据，不能判为强证据：${unsupportedStrongAiEvidence
        .map((item) => item.competency)
        .join("、")}`
    );
  }

  const weakOrNoEvidenceCompetencies = result.evidenceMapping.competencyEvidence
    .filter((item) => item.evidenceLevel === "弱证据" || item.evidenceLevel === "无证据")
    .map((item) => item.competency);
  const strongestEvidenceText = result.evidenceMapping.strongestEvidence.join("\n");
  const inconsistentStrongestEvidence = weakOrNoEvidenceCompetencies.filter((competency) => strongestEvidenceText.includes(competency));

  if (inconsistentStrongestEvidence.length) {
    throw new Error(`前文为弱证据或无证据的能力，不能在 strongestEvidence 中作为强证据：${inconsistentStrongestEvidence.join("、")}`);
  }

  if (unsupportedToolWords.test(formalResumeText)) {
    const unsupportedMatches = Array.from(new Set(formalResumeText.match(unsupportedToolWords) ?? []));
    const unsupportedWithoutEvidence = unsupportedMatches.filter((word) => !resumeEvidenceText.includes(word));

    if (unsupportedWithoutEvidence.length) {
      throw new Error(`customizedResume 正式简历正文写入了原简历无证据内容：${unsupportedWithoutEvidence.join("、")}`);
    }
  }

  return result;
}

function buildUserContent(input: AnalyzeRequest): ChatMessageContent {
  const text = buildResumeAgentUserPrompt(input);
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

    if (!extractedText) {
      throw new Error("PDF 简历未能提取到文本。请上传图片简历，或把 PDF 内容复制到简历文本框。");
    }

    normalizedInput = {
      ...normalizedInput,
      resumeText: [input.resumeText, `从 PDF 简历中提取的文本：\n${extractedText}`].filter(Boolean).join("\n\n"),
      resumeFile: {
        ...input.resumeFile,
        dataUrl: ""
      }
    };
  }

  if (input.jdFile?.kind === "pdf" && input.jdFile.dataUrl) {
    const extractedText = await extractPdfTextFromDataUrl(input.jdFile.dataUrl);

    if (!extractedText) {
      throw new Error("PDF 岗位 JD 未能提取到文本。请上传 JD 截图，或把 JD 内容复制到文本框。");
    }

    normalizedInput = {
      ...normalizedInput,
      jdText: [normalizedInput.jdText, `从 PDF 岗位 JD 中提取的文本：\n${extractedText}`].filter(Boolean).join("\n\n"),
      jobDescription: [normalizedInput.jobDescription, extractedText].filter(Boolean).join("\n\n"),
      jdFile: {
        ...input.jdFile,
        dataUrl: ""
      }
    };
  }

  if (input.personalExperienceFile?.kind === "pdf" && input.personalExperienceFile.dataUrl) {
    const extractedText = await extractPdfTextFromDataUrl(input.personalExperienceFile.dataUrl);

    if (!extractedText) {
      throw new Error("PDF 个人经历补充未能提取到文本。请上传图片，或把补充内容复制到文本框。");
    }

    normalizedInput = {
      ...normalizedInput,
      personalExperience: [normalizedInput.personalExperience, `从 PDF 个人经历补充中提取的文本：\n${extractedText}`]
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

export async function analyzeResumeWithLLM(input: AnalyzeRequest): Promise<AnalyzeResponse | null> {
  const config = getModelConfig(input);

  if (!config) {
    return null;
  }

  const llmConfig = config;
  const normalizedInput = await normalizeInputForAnalysis(input);
  const endpoint = `${llmConfig.baseUrl.replace(/\/$/, "")}/chat/completions`;
  console.info("LLM analyze request", {
    endpoint,
    model: llmConfig.model,
    hasResumeImage: normalizedInput.resumeFile?.kind === "image",
    hasJdImage: Boolean(normalizedInput.jdImage) || normalizedInput.jdFile?.kind === "image"
  });

  const baseMessages: ChatMessage[] = [
    { role: "system", content: RESUME_AGENT_SYSTEM_PROMPT },
    { role: "user", content: buildUserContent(normalizedInput) }
  ];
  const sourceEvidenceText = [normalizedInput.resumeText, normalizedInput.personalExperience].filter(Boolean).join("\n\n");

  async function callChatCompletion(messages: ChatMessage[]) {
    const requestBody = {
      model: llmConfig.model,
      temperature: 0.2,
      messages
    };

    let response = await fetch(endpoint, {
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
        response = await fetch(endpoint, {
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

  let lastContent = "";
  let lastError = "";

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const messages =
      attempt === 0
        ? baseMessages
        : [
            ...baseMessages,
            { role: "assistant" as const, content: lastContent },
            {
              role: "user" as const,
              content: [
                "上一次输出没有通过安全校验，请只基于原始简历和个人经历补充重写完整 JSON。",
                `校验失败原因：${lastError}`,
                "修正要求：",
                "1. 删除正式简历正文中没有事实证据的工具、职责、数据和结果。",
                "2. 重新提取 jdAnalysis.productKeywords、technicalKeywords、toolKeywords、deliverableKeywords、capabilityKeywords，不能只输出 AI 泛词。",
                "3. JD 提到但用户未提供证据的内容，只能放入 confirmationNeeded、riskCheck 或 nextActions。",
                "4. Prompt/Agent/Workflow/RAG 只有关键词或泛化描述时，最多标为弱证据或中证据，并写明待补充。",
                "5. 必须输出 factVerification，并按 confirmed/resume_claim_only/user_denied/needs_confirmation 标注工具、技能、数据、职责、结果。",
                "6. 用户明确否认的事实必须从 customizedResume 正式正文删除，并写入 userDeniedRemovals。",
                "7. 精通、极强、主导、独立完成、全栈、商业闭环、大幅提升、深度拆解、北极星指标、算法逻辑、合规上线等强表达必须进入 safeExpressionsToKeep 或 strongExpressionDowngrades。",
                "8. customizedResume 正式正文必须是一份完整岗位定制简历，但不能出现需用户确认/建议补充类提示语。",
                "9. 保持原 JSON schema，不要输出 Markdown，不要解释。"
              ].join("\n")
            }
          ];

    try {
      lastContent = await callChatCompletion(messages);
      return validateAnalyzeResponse(JSON.parse(extractJson(lastContent)), sourceEvidenceText);
    } catch (error) {
      lastError = error instanceof Error ? error.message : "JSON 解析失败。";
    }
  }

  throw new Error(`JSON 解析失败：${lastError}`);
}
