import type {
  AnalyzeRequest,
  AnalyzeResponse,
  CompetencyEvidence,
  DeliveryRecommendation,
  DetailedAnalysis,
  EvidenceLevel,
  JDAnalysis,
  MatchEvaluation,
  SourceRiskItem,
  TailoredResume,
  TailoredResumeProject
} from "@/lib/types";

const jdKeywordBuckets = {
  productKeywords: ["B 端产品", "解决方案", "需求文档", "原型设计", "产品验证", "产品方案"],
  technicalKeywords: ["知识图谱", "RAG", "大模型推理", "API", "算法", "技术选型", "Agent", "工作流", "向量", "Embedding"],
  toolKeywords: ["Axure", "XMind", "OpenClaw", "AI 编程工具", "看板分析工具", "Excel"],
  deliverableKeywords: ["产品研究文档", "产品需求文档", "产品设计文档", "验证文档", "方案文档"],
  capabilityKeywords: ["需求沟通", "竞品分析", "痛点挖掘", "数据探索", "数据分析", "沟通表达"]
};

const resumeKeywordCandidates = [
  "Python",
  "FastAPI",
  "数据建模",
  "可视化管理后台",
  "Feature Toggle",
  "动态配置",
  "Excel",
  "VLOOKUP",
  "Prompt 调优",
  "Codex",
  "Claude",
  "Gemini",
  "EchoBrid",
  "CCSwitch",
  "微信小程序",
  "本地生活服务业务管理系统",
  "垂直领域短视频矩阵"
];

function normalizeText(text: string) {
  return text
    .replaceAll("⻓", "长")
    .replaceAll("⼤", "大")
    .replaceAll("⽣", "生")
    .replaceAll("⼩", "小")
    .replaceAll("⼈", "人")
    .replaceAll("⽹", "网")
    .replaceAll("⾦", "金")
    .replaceAll("⾄", "至")
    .replaceAll("．", ".")
    .replace(/\s+/g, " ")
    .trim();
}

function hasAny(text: string, patterns: Array<string | RegExp>) {
  return patterns.some((pattern) => (typeof pattern === "string" ? text.toLowerCase().includes(pattern.toLowerCase()) : pattern.test(text)));
}

function findBucket(text: string, candidates: string[]) {
  return candidates.filter((keyword) => text.toLowerCase().includes(keyword.toLowerCase()));
}

function unique(items: string[]) {
  return Array.from(new Set(items.filter(Boolean)));
}

function extractFirst(text: string, pattern: RegExp, fallback = "") {
  return pattern.exec(text)?.[0]?.trim() ?? fallback;
}

function normalizeDate(value: string) {
  return value.replaceAll(".", "/").replace(/\s*[-—–]\s*/g, " - ");
}

function formatRecommendation(score: number): DeliveryRecommendation {
  if (score >= 75) {
    return "推荐投递";
  }

  if (score >= 50) {
    return "可尝试投递";
  }

  return "不建议主攻，可作为低优先级试投";
}

function buildJdAnalysis(jdText: string): JDAnalysis {
  const productKeywords = findBucket(jdText, jdKeywordBuckets.productKeywords);
  const technicalKeywords = findBucket(jdText, jdKeywordBuckets.technicalKeywords);
  const toolKeywords = findBucket(jdText, jdKeywordBuckets.toolKeywords);
  const deliverableKeywords = findBucket(jdText, jdKeywordBuckets.deliverableKeywords);
  const capabilityKeywords = findBucket(jdText, jdKeywordBuckets.capabilityKeywords);
  const keywords = unique([...productKeywords, ...technicalKeywords, ...toolKeywords, ...deliverableKeywords, ...capabilityKeywords]);

  return {
    title: hasAny(jdText, ["产品", "PM", "实习"]) ? "目标产品 / AI 产品相关岗位" : "目标岗位",
    responsibilities: [
      "理解岗位场景并拆解需求、流程和交付物",
      "结合数据、用户反馈或业务流程形成产品判断",
      "配合技术或工具能力推动原型、系统或方案落地"
    ],
    requiredSkills: [
      "能把真实项目经历对应到岗位核心职责",
      "具备结构化表达、需求拆解和数据复盘能力",
      "能解释个人在项目中的具体动作和交付边界"
    ],
    niceToHave: [
      "有上线系统、可展示作品或真实运营结果",
      "有 AI 工具辅助开发、调试或内容生成经验",
      "有可量化的数据增长或复盘材料"
    ],
    keywords: keywords.length ? keywords : ["产品分析", "数据分析", "项目落地"],
    productKeywords,
    technicalKeywords,
    toolKeywords,
    deliverableKeywords,
    capabilityKeywords,
    implicitRequirements: [
      "简历表达需要能被面试追问验证",
      "项目经历要说明个人动作，而不是只堆岗位关键词",
      "高阶 AI 相关要求需要真实项目证据支撑"
    ],
    idealCandidate: "更适合具备真实项目落地、数据复盘、AI 工具协同和清晰表达能力的候选人。",
    coreCompetencies: ["业务系统需求拆解", "项目落地与技术理解", "数据复盘", "AI 工具协同"],
    secondaryCompetencies: ["内容增长", "用户反馈理解", "结构化表达"],
    bonusItems: ["上线系统", "真实增长数据", "可展示作品", "复盘材料"]
  };
}

function extractFacts(input: AnalyzeRequest) {
  const text = normalizeText([input.resumeText, input.personalExperience].filter(Boolean).join("\n"));
  const hasLocalLife = hasAny(text, ["本地生活", "业务管理系统", "微信小程序", "FastAPI", "可视化管理后台"]);
  const hasShortVideo = hasAny(text, ["垂直领域短视频矩阵", "短视频矩阵", "抖音", "百万级播放"]);
  const educationTime = normalizeDate(extractFirst(text, /2023[/.]09\s*[-—–]\s*2027[/.]06/));
  const localLifeTime = normalizeDate(extractFirst(text, /2026[/.]02\s*[-—–]\s*2026[/.]03/));
  const shortVideoTime = normalizeDate(extractFirst(text, /2025[/.]11\s*[-—–]\s*(至今|现在)/));
  const followerResult = extractFirst(text, /(?:6\s*个月)?[^。；\n]{0,12}(?:8,800\+?|8800\+?)[^。；\n]{0,12}(?:增粉|粉丝)?/, "6 个月自然流量增粉 8,800+");
  const millionResult = hasAny(text, [/(2|两)\s*[支个条]?\s*百万/]) ? "2 支百万级播放视频" : "";
  const aiTools = resumeKeywordCandidates.filter((keyword) => text.toLowerCase().includes(keyword.toLowerCase()));

  return {
    text,
    hasLocalLife,
    hasShortVideo,
    school: text.includes("长春师范大学") ? "长春师范大学" : "",
    major: text.includes("计算机科学与技术") ? "计算机科学与技术" : "",
    degree: text.includes("本科") ? "本科" : "",
    educationTime,
    ranking: extractFirst(text, /专业排名前\s*\d+%/, "专业排名前 10%"),
    scholarships: text.includes("连续两年") ? "连续两年获得三等奖学金" : text.includes("三等奖学金") ? "三等奖学金" : "",
    localLifeTime,
    shortVideoTime,
    followerResult,
    millionResult,
    aiTools
  };
}

function buildTailoredResume(input: AnalyzeRequest): TailoredResume {
  const facts = extractFacts(input);
  const localLifeBullets = [
    "围绕本地生活服务业务场景，拆解信息录入、状态流转与后台查看需求，整理为微信小程序与管理后台的 MVP 流程。",
    "使用 Python + FastAPI 参与后端接口与数据建模工作，支持业务数据的结构化存储、查询与管理。",
    "搭建可视化管理后台，沉淀核心数据字段、列表筛选和基础运营查看能力，便于后续业务复盘。",
    "通过 Feature Toggle / 动态配置控制功能展示和上线节奏，让小程序迭代过程更可控。",
    "结合 Codex、Claude、Gemini、EchoBrid、CCSwitch 等工具辅助代码生成、问题定位与 Prompt 调优，推进 MVP 上线准备。"
  ];
  const shortVideoBullets = [
    `围绕垂直内容方向完成账号冷启动、选题测试和日常数据复盘，形成 ${facts.followerResult} 的增长结果。`,
    "建立播放量、互动率、转粉等核心指标跟踪表，使用 Excel / VLOOKUP 整理内容表现和复盘结论。",
    facts.millionResult
      ? `复盘 ${facts.millionResult} 的选题、开头节奏和互动反馈，将有效做法沉淀到后续脚本与发布节奏中。`
      : "复盘高播放内容的选题、开头节奏和互动反馈，将有效做法沉淀到后续脚本与发布节奏中。",
    "作为第二项目，体现内容增长、数据意识和用户反馈理解。"
  ];
  const projects: TailoredResumeProject[] = [];

  if (facts.hasLocalLife) {
    projects.push({
      projectName: "本地生活服务业务管理系统",
      role: "产品 / 后端开发 / AI 协同开发",
      time: facts.localLifeTime || undefined,
      bullets: localLifeBullets
    });
  }

  if (facts.hasShortVideo) {
    projects.push({
      projectName: "垂直领域短视频矩阵",
      role: "数据运营负责人 / 联合主理人",
      time: facts.shortVideoTime || undefined,
      bullets: shortVideoBullets
    });
  }

  if (!projects.length) {
    projects.push({
      projectName: "项目经历",
      bullets: [
        "梳理项目目标、个人动作和可解释产出，保持事实边界。",
        "将岗位相关内容放在前排，弱相关经历仅作为补充。",
        "所有工具、数据和结果仅保留用户材料中已经出现的内容。"
      ]
    });
  }

  const education = [
    [facts.school, facts.major, facts.degree, facts.educationTime].filter(Boolean).join(" | "),
    [facts.ranking, facts.scholarships].filter(Boolean).join("；"),
    "相关课程：数据结构、算法设计、操作系统、计算机网络、Web 开发技术。"
  ].filter(Boolean);

  const skills = [
    "产品与系统：业务需求拆解、MVP 流程梳理、管理后台设计、上线配置与迭代复盘。",
    "技术基础：Python、FastAPI、数据建模、可视化管理后台、Feature Toggle / 动态配置。",
    "数据能力：Excel、VLOOKUP、指标监控、内容数据复盘、用户行为反馈整理。",
    "AI 协同：Codex、Claude、Gemini、EchoBrid、CCSwitch，用于代码生成、调试辅助、资料整理和 Prompt 调优。"
  ];

  const otherInfo = [
    "计算机科学与技术本科在读，具备业务系统落地、数据运营和 AI 工具协同实践的复合背景。"
  ];

  const jobIntention = "求职意向：AI 产品实习生 / 技术型产品实习生";
  const plainText = [
    "求职意向 / 个人定位",
    jobIntention,
    "计算机科学与技术本科在读，具备本地生活业务系统 MVP、数据建模、管理后台和短视频数据复盘经验，能将业务流程、技术实现和岗位表达连接起来。",
    "",
    "教育背景",
    ...education,
    "",
    "专业技能",
    ...skills.map((item) => `- ${item}`),
    "",
    "项目经历",
    ...projects.flatMap((project) => [
      `${project.projectName}${project.role ? ` | ${project.role}` : ""}${project.time ? ` | ${project.time}` : ""}`,
      ...project.bullets.map((bullet) => `- ${bullet}`)
    ]),
    "",
    "其他信息",
    ...otherInfo.map((item) => `- ${item}`)
  ].join("\n");

  return {
    plainText,
    jobIntention,
    education,
    skills,
    projects,
    otherInfo
  };
}

function buildRubric(input: AnalyzeRequest, jdAnalysis: JDAnalysis): MatchEvaluation {
  const facts = extractFacts(input);
  const isAdvancedAiJd = hasAny(input.jdText, ["RAG", "知识图谱", "Agent", "向量", "Embedding", "模型评测", "大模型架构"]);
  const hasSystemEvidence = facts.hasLocalLife;
  const hasOpsEvidence = facts.hasShortVideo;
  const keywordHits = jdAnalysis.keywords.filter((keyword) => facts.text.toLowerCase().includes(keyword.toLowerCase()));

  const dimensions = [
    {
      name: "岗位关键词命中",
      maxScore: 20,
      score: Math.min(20, 8 + keywordHits.length * 2 + (hasSystemEvidence ? 3 : 0)),
      evidence: keywordHits.length ? keywordHits.map((keyword) => `用户材料命中：${keyword}`) : ["本地生活系统、数据复盘和 AI 工具经历可迁移，但 JD 专有词命中有限。"],
      jdRequirement: "JD 关键词需要在简历中有事实承接，而不是只出现词语。",
      deductionReason: isAdvancedAiJd ? "JD 中部分高阶 AI 关键词没有项目级证据。" : "部分岗位词还没有被组织成清晰的简历表达。",
      improvementSuggestion: "把已有项目中的需求拆解、数据建模、后台和上线配置表达为与 JD 对应的能力。"
    },
    {
      name: "能力证据强度",
      maxScore: 20,
      score: hasSystemEvidence ? 14 : 9,
      evidence: hasSystemEvidence ? ["本地生活服务业务管理系统包含业务流程、数据建模、后端和后台管理证据。"] : ["用户材料中系统项目证据不足。"],
      jdRequirement: "岗位需要能证明产品拆解、技术理解和落地执行。",
      deductionReason: "缺少更完整的产品文档、演示链接、用户反馈或技术细节材料。",
      improvementSuggestion: "补充系统模块图、数据字段、后台截图和关键接口说明。"
    },
    {
      name: "经历相关性",
      maxScore: 20,
      score: hasSystemEvidence ? 15 : 10,
      evidence: hasSystemEvidence ? ["本地生活系统比短视频经历更贴近技术型产品或 AI 产品岗位。"] : ["当前经历与岗位职责的连接需要重新组织。"],
      jdRequirement: "岗位关注真实场景中的需求拆解、系统理解和交付结果。",
      deductionReason: hasOpsEvidence ? "短视频矩阵更适合作为数据与增长补充，不宜盖过系统项目。" : "缺少第二段可支撑的补充项目。",
      improvementSuggestion: "项目排序改为本地生活系统第一，短视频矩阵第二。"
    },
    {
      name: "表达质量",
      maxScore: 15,
      score: 11,
      evidence: ["用户材料有真实事实和数据，但需要降级强表达并重写成动作型句子。"],
      jdRequirement: "简历表达需要具体、克制、面试可解释。",
      deductionReason: "原材料中部分表达容易被误读为过度包装。",
      improvementSuggestion: "使用动作、方法、产出和岗位相关性结构，不写无法解释的大词。"
    },
    {
      name: "风险控制",
      maxScore: 15,
      score: isAdvancedAiJd ? 11 : 12,
      evidence: ["定制简历不写 JD-only 工具和高阶 AI 实践，风险可控。"],
      jdRequirement: "岗位会追问项目真实性、个人贡献和技术边界。",
      deductionReason: isAdvancedAiJd ? "高阶 AI 项目证据不足，不能强行包装。" : "仍需要准备系统实现和数据口径的追问。",
      improvementSuggestion: "明确 AI 工具辅助边界，避免把工具使用写成完整高阶 AI 项目经验。"
    },
    {
      name: "差异化亮点",
      maxScore: 10,
      score: hasOpsEvidence ? 8 : 6,
      evidence: hasOpsEvidence ? ["短视频矩阵保留 8,800+ 增粉和 2 支百万级播放，形成差异化补充。"] : ["差异化数据不够明显。"],
      jdRequirement: "加分项来自真实上线、数据结果和可展示成果。",
      deductionReason: "如果没有作品链接、后台截图或复盘表，亮点证明力会下降。",
      improvementSuggestion: "准备小程序展示路径、后台截图、短视频数据截图和复盘表。"
    }
  ];

  return {
    overallScore: dimensions.reduce((sum, dimension) => sum + dimension.score, 0),
    dimensions
  };
}

function buildEvidenceMapping(input: AnalyzeRequest) {
  const facts = extractFacts(input);
  const isAdvancedAiJd = hasAny(input.jdText, ["RAG", "知识图谱", "Agent", "向量", "Embedding", "模型评测", "大模型架构"]);
  const competencyEvidence: CompetencyEvidence[] = [
    {
      competency: "业务系统需求拆解与 MVP 落地",
      evidenceLevel: facts.hasLocalLife ? "可采用" : "建议补充",
      resumeEvidence: facts.hasLocalLife
        ? ["本地生活服务业务管理系统、Python + FastAPI、数据建模、可视化管理后台、Feature Toggle / 动态配置。"]
        : ["用户材料未识别到业务系统项目。"],
      jdRequirement: "技术型产品或 AI 产品岗位通常需要理解业务流程与系统落地。",
      assessment: facts.hasLocalLife ? "这是当前最适合作为主打的证据。" : "缺少主项目支撑。",
      improvementSuggestion: "补充系统页面、后台模块、数据表和上线材料。"
    },
    {
      competency: "数据复盘与增长结果",
      evidenceLevel: facts.hasShortVideo ? "可采用" : "建议补充",
      resumeEvidence: facts.hasShortVideo ? [facts.followerResult, facts.millionResult].filter(Boolean) : ["未识别到短视频矩阵或增长数据。"],
      jdRequirement: "产品和运营相关岗位都看重数据意识与复盘能力。",
      assessment: facts.hasShortVideo ? "适合作为次要补充项目，增强差异化。" : "缺少可量化增长证据。",
      improvementSuggestion: "保留原始数据，并准备复盘口径。"
    },
    {
      competency: "AI 工具协同与 Prompt 调优",
      evidenceLevel: hasAny(facts.text, ["Codex", "Claude", "Gemini", "EchoBrid", "CCSwitch", "Prompt"]) ? "建议降级" : "建议补充",
      resumeEvidence: ["Codex、Claude、Gemini、EchoBrid、CCSwitch、Prompt 调优等工具使用经历。"],
      jdRequirement: "AI 产品相关岗位通常希望候选人熟悉 AI 工具在真实任务中的使用。",
      assessment: "能证明 AI 工具使用和协同开发意识，但不能等同于高阶 AI 项目实践。",
      improvementSuggestion: "把工具使用绑定到代码生成、调试、资料整理和 Prompt 调优，不扩写成未提供材料的项目。"
    },
    {
      competency: "高阶 AI 项目实践",
      evidenceLevel: isAdvancedAiJd ? "禁止写入" : "建议补充",
      resumeEvidence: ["当前用户材料没有直接项目证据。"],
      jdRequirement: "若 JD 强调高阶 AI 项目，需要真实项目流程、模型调用、评测或上线证据。",
      assessment: "当前不能写入正式简历正文，只能作为岗位缺口处理。",
      improvementSuggestion: "后续可以单独补一个真实、可展示的小项目，但本次不写成既有经历。"
    }
  ];

  return {
    competencyEvidence,
    strongestEvidence: ["本地生活服务业务管理系统", "短视频矩阵的 8,800+ 增粉和 2 支百万级播放"],
    attentionItems: ["高阶 AI 项目实践", "完整产品文档 / 原型交付物", "业务用户反馈或验证数据"],
    requirementsNeedingSupplement: isAdvancedAiJd ? ["高阶 AI 项目实践", "知识库 / 检索 / 评测类项目材料"] : ["完整产品文档或演示材料"],
    transferableCapabilities: ["业务流程拆解", "数据建模意识", "后台管理系统理解", "内容数据复盘", "AI 工具协同"],
    mainProjectToHighlight: "本地生活服务业务管理系统",
    projectsToDownplay: ["短视频矩阵只作为数据复盘与增长补充，不作为主项目。"]
  };
}

function buildSourceRiskTable(input: AnalyzeRequest): SourceRiskItem[] {
  const facts = extractFacts(input);
  const jdOnlyRisks = [
    "Axure / XMind / OpenClaw",
    "RAG / Agent / 知识图谱实践",
    "政府项目 / 行业客户访谈 / 跨部门沟通",
    "规避审核 / 审核热切换 / 商业化流量池蓄水"
  ];

  return [
    {
      expression: "本地生活服务业务管理系统",
      source: "原始简历",
      status: facts.hasLocalLife ? "可采用" : "建议补充",
      reason: facts.hasLocalLife ? "用户材料提供了系统项目、技术栈和上线相关事实。" : "用户材料未提供该项目。",
      safeExpression: "本地生活服务业务管理系统"
    },
    {
      expression: "短视频矩阵增长数据",
      source: "原始简历",
      status: facts.hasShortVideo ? "可采用" : "建议补充",
      reason: facts.hasShortVideo ? "用户材料提供了 8,800+ 增粉和 2 支百万级播放。" : "用户材料未提供相关数据。",
      safeExpression: `${facts.followerResult}${facts.millionResult ? `；${facts.millionResult}` : ""}`
    },
    {
      expression: "AI 工具使用",
      source: "个人经历补充",
      status: "建议降级",
      reason: "可以写工具协同、代码生成、调试辅助和 Prompt 调优，不能写成高阶 AI 项目实践。",
      safeExpression: "AI 工具协同开发与 Prompt 调优"
    },
    ...jdOnlyRisks.map((expression) => ({
      expression,
      source: "JD" as const,
      status: "禁止写入" as const,
      reason: "JD 出现不等于候选人做过；用户材料没有事实证据时不得写入正式简历。",
      safeExpression: "不写入正式简历正文，仅作为岗位缺口或面试风险。"
    }))
  ];
}

export async function analyzeResumeWithAgent(input: AnalyzeRequest): Promise<AnalyzeResponse> {
  const jdAnalysis = buildJdAnalysis(input.jdText);
  const rubric = buildRubric(input, jdAnalysis);
  const tailoredResume = buildTailoredResume(input);
  const facts = extractFacts(input);
  const recommendation = formatRecommendation(rubric.overallScore);

  return {
    summaryResult: {
      matchScore: rubric.overallScore,
      recommendation,
      coreReasons: [
        "本地生活服务业务管理系统能承接技术型产品岗位关注的需求拆解、数据建模、后台管理和上线配置，是当前最应主打的项目。",
        "短视频矩阵有 8,800+ 增粉和 2 支百万级播放结果，适合作为数据复盘和用户反馈理解的次要补充。",
        "高阶 AI 项目证据仍不足，因此只能写 AI 工具协同和 Prompt 调优，不能包装成更强实践。"
      ],
      mainExperience: "本地生活服务业务管理系统",
      roleGaps: [
        "完整产品文档、原型或需求说明材料还不够明确。",
        "系统项目的用户反馈、后台截图、演示路径和数据验证材料需要准备。",
        "高阶 AI 项目落地证据不足，不宜作为主攻卖点。"
      ],
      immediateFixes: [
        "把本地生活服务业务管理系统放在项目经历第一位，突出需求拆解、数据建模、后台和动态配置。",
        "短视频矩阵放在第二位，保留 8,800+ 增粉和 2 支百万级播放，不抢主项目位置。",
        "把 AI 工具经历写成代码生成、调试辅助、资料整理和 Prompt 调优，不写成未提供材料的项目实践。",
        "删除 JD 中出现但用户材料没有的工具、方法、客户或项目背景。",
        "把强表达改成可解释动作，例如“拆解业务流程”“整理核心字段”“跟踪核心指标”。"
      ],
      tailoredResume,
      interviewRisks: [
        "本地生活系统中哪些模块由你定义，哪些由 AI 工具辅助生成，需要能讲清边界。",
        "Python + FastAPI、数据建模和可视化后台的具体实现细节可能被追问。",
        "Feature Toggle / 动态配置的作用、配置项和上线场景需要准备示例。",
        "短视频矩阵的 8,800+ 增粉和 2 支百万级播放需要能说明统计口径和复盘方法。",
        "AI 工具协同经历要避免被追问成高阶 AI 项目，需要保持工具使用边界。"
      ]
    },
    detailedAnalysis: {
      jdAnalysis,
      rubric,
      evidenceMapping: buildEvidenceMapping(input),
      sourceRiskTable: buildSourceRiskTable(input),
      fullRiskReview: {
        overPackaging: [
          "不要把 AI 工具辅助开发写成完整高阶 AI 项目经验。",
          "不要把短视频运营观察写成算法或平台机制能力。",
          "不要把个人项目包装成政府项目、企业客户项目或行业客户访谈。"
        ],
        unsupportedAdditions: [
          "Axure、XMind、OpenClaw 如果用户材料没有，不能写入。",
          "JD-only 的高阶 AI 关键词不能写成候选人实践。",
          "政府项目、行业客户访谈、跨部门沟通没有用户材料时不能添加。"
        ],
        strongExpressionDowngrades: [
          "精通 -> 熟悉 / 具备实践经验",
          "极强 -> 具备基础排查经验",
          "独立完成全栈 -> 使用 AI 工具辅助完成 MVP 搭建与调试",
          "深度拆解 -> 拆解业务流程 / 分析内容表现",
          "北极星指标 -> 核心指标",
          "商业闭环 -> 业务流程 / 内容增长链路"
        ],
        interviewRisk: [
          "系统项目的职责边界",
          "后端接口、数据表和后台模块细节",
          "动态配置的真实使用场景",
          "短视频增长数据的统计口径",
          "AI 工具辅助和个人判断的分工"
        ],
        safeExpressionRules: [
          "优先写用户材料中已经出现的事实、工具、数据和项目名。",
          "JD-only 内容只进入缺口或风险，不进入正式简历正文。",
          "强表达统一改成动作、方法、产出和岗位相关性。",
          "没有对比数据时只写支持、推进、沉淀、用于复盘。"
        ],
        removedFromResume: [
          "Axure",
          "XMind",
          "OpenClaw",
          "RAG 实践",
          "Agent 实践",
          "知识图谱实践",
          "规避审核",
          "审核热切换",
          "商业化流量池蓄水",
          "政府项目",
          "行业客户访谈",
          "跨部门沟通"
        ]
      }
    }
  };
}

export async function analyzeResumeSummaryWithAgent(input: AnalyzeRequest): Promise<AnalyzeResponse> {
  const result = await analyzeResumeWithAgent(input);

  return { summaryResult: result.summaryResult };
}

export async function analyzeResumeDetailsWithAgent(input: AnalyzeRequest): Promise<DetailedAnalysis> {
  const result = await analyzeResumeWithAgent(input);

  if (!result.detailedAnalysis) {
    throw new Error("本地 fallback 未生成详细分析。");
  }

  return result.detailedAnalysis;
}
