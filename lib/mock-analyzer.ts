import type {
  AnalyzeRequest,
  AnalyzeResponse,
  EvidenceLevel,
  EvidenceMapping,
  FactVerification,
  InformationCompleteness,
  InformationCompletenessItem,
  ResumeFactCheck,
  ResumeFactProject,
  SelfAudit
} from "@/lib/types";
import { buildResumeAgentUserPrompt, RESUME_AGENT_SYSTEM_PROMPT } from "@/lib/prompts/resume-agent";

function findKeywords(text: string) {
  const candidates = [
    "AI",
    "AIGC",
    "Prompt",
    "Agent",
    "Workflow",
    "B 端产品",
    "解决方案",
    "需求文档",
    "产品验证",
    "知识图谱",
    "RAG",
    "仿真推演",
    "大模型推理",
    "API",
    "算法",
    "技术选型",
    "Axure",
    "XMind",
    "OpenClaw",
    "AI 编程工具",
    "看板分析",
    "产品研究文档",
    "产品需求文档",
    "产品设计文档",
    "验证文档",
    "需求沟通",
    "竞品分析",
    "痛点挖掘",
    "数据探索",
    "产品分析",
    "用户研究",
    "数据分析",
    "原型",
    "Demo",
    "内容运营",
    "社群",
    "跨部门沟通",
    "Python",
    "SQL",
    "Notion",
    "飞书",
    "Midjourney",
    "ChatGPT"
  ];

  return candidates.filter((keyword) => text.toLowerCase().includes(keyword.toLowerCase())).slice(0, 8);
}

function findKeywordBucket(text: string, candidates: string[]) {
  return candidates.filter((keyword) => text.toLowerCase().includes(keyword.toLowerCase()));
}

function categorizeJdKeywords(jdText: string) {
  const productKeywords = findKeywordBucket(jdText, ["B 端产品", "解决方案", "需求文档", "原型设计", "产品验证", "产品方案"]);
  const technicalKeywords = findKeywordBucket(jdText, ["知识图谱", "RAG", "仿真推演", "大模型推理", "API", "算法", "技术选型", "Agent", "工作流"]);
  const toolKeywords = findKeywordBucket(jdText, ["Axure", "XMind", "OpenClaw", "AI 编程工具", "看板分析工具", "看板分析"]);
  const deliverableKeywords = findKeywordBucket(jdText, ["产品研究文档", "产品需求文档", "产品设计文档", "验证文档", "方案文档"]);
  const capabilityKeywords = findKeywordBucket(jdText, ["需求沟通", "竞品分析", "痛点挖掘", "数据探索", "跨部门沟通", "沟通表达"]);
  const keywords = Array.from(
    new Set([...productKeywords, ...technicalKeywords, ...toolKeywords, ...deliverableKeywords, ...capabilityKeywords])
  );

  return {
    productKeywords,
    technicalKeywords,
    toolKeywords,
    deliverableKeywords,
    capabilityKeywords,
    keywords: keywords.length ? keywords : findKeywords(jdText)
  };
}

function buildRubricEvaluation(resumeText: string, jdKeywords: string[], resumeKeywords: string[]) {
  const hasProject = /项目|demo|原型|上线|作品|链接|用户|数据|复盘/i.test(resumeText);
  const hasResult = /提升|增长|完成|上线|发布|转化|留存|数据|反馈|链接|\d+/.test(resumeText);
  const hasRisk = /精通|主导|负责整体|大幅|显著|全面赋能|深度赋能/.test(resumeText);
  const keywordHits = jdKeywords.filter((keyword) => resumeKeywords.includes(keyword));

  const dimensions = [
    {
      name: "岗位关键词命中",
      maxScore: 20,
      score: Math.min(20, keywordHits.length * 3 + (keywordHits.length >= 4 ? 4 : 0)),
      evidence: keywordHits.length ? keywordHits.map((keyword) => `简历出现与 JD 相关关键词：${keyword}`) : ["未发现直接关键词命中"],
      jdRequirement: jdKeywords.length ? `JD 高频关键词包括：${jdKeywords.join("、")}` : "JD 要求候选人具备 AI、产品、项目落地等相关能力。",
      deductionReason: keywordHits.length < 4 ? "关键词覆盖不足，且未形成围绕岗位要求的集中表达。" : "关键词有命中，但仍需与项目证据绑定。",
      improvementSuggestion: "补充 JD 中高频关键词，并把每个关键词落到具体项目、任务或产出中。"
    },
    {
      name: "能力证据强度",
      maxScore: 20,
      score: hasProject ? (hasResult ? 15 : 11) : 6,
      evidence: hasProject ? ["简历中出现项目、Demo、作品或实践相关描述。"] : ["未发现能直接证明能力的项目或实践证据。"],
      jdRequirement: "JD 需要候选人不仅知道工具/方法，还能证明自己做过相关任务。",
      deductionReason: hasResult ? "已有部分结果信号，但证据还可以更具体。" : "缺少上线、数据、作品链接、真实反馈等强证明。",
      improvementSuggestion: "为关键能力补充项目目标、你的动作、产出物、结果数据或可展示链接。"
    },
    {
      name: "经历相关性",
      maxScore: 20,
      score: hasProject && keywordHits.length >= 3 ? 15 : hasProject ? 11 : 7,
      evidence: hasProject ? ["简历中有可迁移到目标岗位的项目或实践经历。"] : ["经历与岗位要求的直接连接较弱。"],
      jdRequirement: "JD 要求经历能贴近岗位职责和工作流，而不是泛泛校园经历。",
      deductionReason: keywordHits.length < 3 ? "经历和 JD 关键词之间的对应关系不够清晰。" : "相关性尚可，但需要更聚焦核心职责。",
      improvementSuggestion: "把最相关经历提前，并明确写出它对应 JD 中哪一项职责或能力。"
    },
    {
      name: "表达质量",
      maxScore: 15,
      score: hasProject ? 10 : 7,
      evidence: ["当前简历表达可进一步按动作、方法、结果、岗位相关性重写。"],
      jdRequirement: "JD 隐含要求候选人具备结构化表达和清晰复盘能力。",
      deductionReason: "表达偏经历罗列，缺少问题背景、方法路径和结果证明。",
      improvementSuggestion: "每段经历改成“动作 + 方法 + 结果 + 岗位相关性”结构。"
    },
    {
      name: "风险控制",
      maxScore: 15,
      score: hasRisk ? 8 : 12,
      evidence: hasRisk ? ["简历中存在可能被认为过度包装的强表达。"] : ["未发现明显夸大措辞，但仍需准备面试追问证据。"],
      jdRequirement: "JD 需要候选人具备可被面试验证的真实能力。",
      deductionReason: hasRisk ? "存在夸大、泛化或面试难以证明的表达风险。" : "部分能力仍缺少可验证材料。",
      improvementSuggestion: "把无法证明的“主导、精通、大幅提升”等表达改为更安全的参与式、支持式表达。"
    },
    {
      name: "差异化亮点",
      maxScore: 10,
      score: hasResult ? 7 : 4,
      evidence: hasResult ? ["简历中出现结果、数据、作品或反馈相关信号。"] : ["尚未看到明显差异化成果、链接或数据证明。"],
      jdRequirement: "加分项通常来自作品、数据结果、真实用户反馈或稀缺经历。",
      deductionReason: hasResult ? "已有亮点信号，但需要更明确呈现。" : "缺少能让候选人从同类简历中跳出的证据。",
      improvementSuggestion: "补充作品链接、Demo 截图、用户反馈、数据结果或复盘结论。"
    }
  ];

  return {
    overallScore: dimensions.reduce((sum, dimension) => sum + dimension.score, 0),
    dimensions
  };
}

function buildEvidenceMapping(resumeText: string, jdKeywords: string[], resumeKeywords: string[]): EvidenceMapping {
  const hasProject = /项目|demo|原型|上线|作品|链接|用户|数据|复盘/i.test(resumeText);
  const hasResult = /提升|增长|完成|上线|发布|转化|留存|数据|反馈|链接|\d+/.test(resumeText);
  const competencies = ["AI 工具实践", "产品分析与需求拆解", "Prompt / Agent / Workflow 理解", "项目或 Demo 落地"];

  return {
    competencyEvidence: competencies.map((competency) => {
      const relatedKeyword = jdKeywords.find((keyword) => competency.toLowerCase().includes(keyword.toLowerCase()));
      const keywordHit = relatedKeyword ? resumeKeywords.includes(relatedKeyword) : false;
      const evidenceLevel: EvidenceLevel = hasProject && hasResult ? "强证据" : hasProject ? "中证据" : keywordHit ? "弱证据" : "无证据";

      return {
        competency,
        evidenceLevel,
        resumeEvidence:
          evidenceLevel === "无证据"
            ? ["未发现直接证据"]
            : evidenceLevel === "弱证据"
              ? [`简历中仅出现相关关键词：${relatedKeyword}`]
              : ["简历中出现项目、Demo、作品或实践经历，但仍需补充更具体的动作和结果。"],
        jdRequirement: `JD 对 ${competency} 有明确或隐含要求。`,
        assessment:
          evidenceLevel === "强证据"
            ? "该能力有项目和结果支撑，可以作为重点表达。"
            : evidenceLevel === "中证据"
              ? "该能力有项目经历，但细节和结果不足。"
              : evidenceLevel === "弱证据"
                ? "该能力目前只是关键词出现，不能等同于真正具备。"
                : "该能力暂时缺少可证明内容，评分需要扣分。",
        improvementSuggestion: "补充对应项目、你的动作、使用方法、可验证结果和面试可讲细节。"
      };
    }),
    strongestEvidence: hasProject ? ["项目、Demo 或实践经历可作为当前最强证据。"] : ["暂未发现强证据。"],
    keywordOnlyOrWeakEvidence: jdKeywords
      .filter((keyword) => resumeKeywords.includes(keyword))
      .map((keyword) => `${keyword}：目前更像关键词命中，需要绑定具体项目证据。`),
    noEvidenceRequirements: jdKeywords.filter((keyword) => !resumeKeywords.includes(keyword)),
    transferableCapabilities: ["结构化表达", "内容整理", "项目协作", "用户反馈复盘"],
    mainProjectToHighlight: hasProject ? "优先主打与 AI 工具、产品分析或 Demo 落地最接近的项目。" : "当前没有明显主打项目，需要补充一个最贴近 JD 的项目经历。",
    projectsToDownplay: ["与目标岗位无关、缺少产出或只体现执行杂务的经历。"],
    rewriteSuggestionsNeedingConfirmation: [
      "如真实做过 Axure、XMind、SQL、RAG、Agent、GPT API、A/B 测试、飞书多维表或 AI 接口，可补充到对应项目；未提供证据前不能直接写入。"
    ],
    interviewRiskExpressions: ["精通", "深度拆解", "商业闭环", "显著提升", "审核热切换", "预留 AI 接口"]
  };
}

function normalizeResumeText(text: string) {
  return text
    .replaceAll("⻓", "长")
    .replaceAll("⼤", "大")
    .replaceAll("⽣", "生")
    .replaceAll("⼩", "小")
    .replaceAll("⼈", "人")
    .replaceAll("⽹", "网")
    .replaceAll("⾦", "金")
    .replaceAll("⾄", "至")
    .replaceAll("⼾", "户")
    .replaceAll("⽀", "支")
    .replaceAll("⾃", "自")
    .replaceAll("．", ".")
    .replace(/\s+/g, " ");
}

function normalizeDate(raw: string | undefined) {
  return raw?.replaceAll(".", "/").replace(/\s+/g, " ").trim() ?? "未识别";
}

function buildResumeFactCheck(resumeText: string): ResumeFactCheck {
  const text = normalizeResumeText(resumeText);
  const hasDouyinProject = /抖音|短视频|矩阵/.test(text);
  const hasLocalLifeProject = /本地生活|业务管理系统|微信小程序|FastAPI|可视化管理后台/.test(text);
  const educationTime = normalizeDate(/2023[/.]09\s*[-—–]\s*2027[/.]06/.exec(text)?.[0]);
  const ranking = /专业排名前\s*\d+%/.exec(text)?.[0] ?? "未识别";
  const douyinTime = normalizeDate(/2025[/.]11\s*[-—–]\s*(至今|现在)/.exec(text)?.[0]);
  const localLifeTime = normalizeDate(/2026[/.]02\s*[-—–]\s*2026[/.]03/.exec(text)?.[0]);
  const followerResult = /(?:8,800\+?|8800\+?|8800)\s*(?:粉丝|精准粉丝|自然流量增粉)?/.exec(text)?.[0] ?? "";
  const millionVideoResult = /(?:2|两)\s*[支个条]?\s*百万/.test(text) ? "2 支百万级播放视频" : "";
  const projects: ResumeFactProject[] = [];

  if (hasDouyinProject) {
    projects.push({
      projectName: "抖音垂直领域短视频矩阵",
      role: /联合主理人/.test(text) ? "数据运营负责人 / 联合主理人" : "未识别",
      time: douyinTime,
      coreActions: [
        "搭建核心指标监控体系",
        "建立每日数据复盘 SOP",
        "对平台分发逻辑进行逆向拆解",
        "将用户行为路径建模为漏斗",
        "追踪 5 秒完播率、互动率、转粉率并用于内容策略迭代"
      ],
      technicalTools: ["未识别"],
      quantitativeResults: [followerResult, millionVideoResult].filter(Boolean).length
        ? [followerResult, millionVideoResult].filter(Boolean)
        : ["未识别"]
    });
  }

  if (hasLocalLifeProject) {
    projects.push({
      projectName: "本地生活服务业务管理系统 MVP",
      role: /产品搭建|数据统筹/.test(text) ? "产品搭建与数据统筹" : "产品 / 后端开发 / AI 协同开发",
      time: localLifeTime,
      coreActions: [
        "业务需求拆解",
        "结构化线上表单设计",
        "后端数据管道搭建",
        "可视化管理后台设计",
        "配置化上线与展示控制机制"
      ],
      technicalTools: ["Python", "FastAPI", "微信小程序", "可视化管理后台", "动态云开关"].filter((item) =>
        text.toLowerCase().includes(item.toLowerCase()) || item === "可视化管理后台"
      ),
      quantitativeResults: /上线/.test(text) ? ["产品已上线"] : ["未识别"]
    });
  }

  return {
    education: {
      school: text.includes("长春师范大学") ? "长春师范大学" : "未识别",
      major: text.includes("计算机科学与技术") ? "计算机科学与技术" : "未识别",
      degree: /本科/.test(text) ? "本科" : "未识别",
      time: educationTime,
      ranking,
      scholarships: /奖学金/.test(text) ? "原文出现奖学金信息，请以原文为准" : "未识别"
    },
    projects: projects.length
      ? projects
      : [
          {
            projectName: "未识别",
            role: "未识别",
            time: "未识别",
            coreActions: ["未识别"],
            technicalTools: ["未识别"],
            quantitativeResults: ["未识别"]
          }
        ],
    skills: {
      technical: ["计算机科学与技术相关课程", "数据结构", "数据库系统", "软件工程", "Web 开发"].filter((item) => text.includes(item)),
      data: ["数据复盘", "指标监控", "漏斗分析", "用户行为分析"].filter((item) => text.includes(item) || /完播率|互动率|转粉率|SOP/.test(text)),
      ai: ["Codex", "Claude Code", "CCSwitch", "Echobrid", "Gemini", "Reasonix"].filter((item) => text.includes(item)),
      product: ["内容策略迭代", "用户行为路径分析", "业务需求拆解", "MVP 产品交付"].filter((item) =>
        /内容策略|用户行为|业务需求|MVP|产品交付/.test(text)
      )
    },
    quantitativeData: [
      educationTime !== "未识别" ? educationTime : "",
      ranking !== "未识别" ? ranking : "",
      douyinTime !== "未识别" ? douyinTime : "",
      followerResult,
      millionVideoResult,
      text.includes("5 秒完播率") ? "5 秒完播率" : ""
    ].filter(Boolean),
    unreferencedCoreProjects: []
  };
}

function isOpsOrContentRole(jdText: string) {
  return /运营|内容|增长|宣发|AIGC|体验|营销|短视频/.test(jdText);
}

function hasPersonalEvidence(personalExperience: string, keywords: string[]) {
  return keywords.some((keyword) => personalExperience.toLowerCase().includes(keyword.toLowerCase()));
}

function buildInformationCompleteness(factCheck: ResumeFactCheck, personalExperience: string): InformationCompleteness {
  const items = factCheck.projects.map((project) => {
    const hasResult = project.quantitativeResults.some((item) => item !== "未识别");
    const hasTools = project.technicalTools.some((item) => item !== "未识别");
    const hasSupplement = personalExperience.includes(project.projectName) || hasPersonalEvidence(personalExperience, project.projectName.split(/\s|（|）|\(|\)/).filter(Boolean));
    const missingInfo = [
      project.role === "未识别" ? "真实角色和职责边界" : "",
      project.time === "未识别" ? "项目时间" : "",
      hasTools ? "" : "实际使用工具或方法",
      hasResult ? "" : "可验证的结果数据或作品链接",
      hasSupplement ? "" : "项目背景、关键决策和面试可讲细节"
    ].filter(Boolean);
    const completenessScore = Math.max(30, Math.min(95, 45 + (project.role !== "未识别" ? 10 : 0) + (project.time !== "未识别" ? 10 : 0) + (hasTools ? 10 : 0) + (hasResult ? 15 : 0) + (hasSupplement ? 15 : 0)));
    const riskLevel: InformationCompletenessItem["riskLevel"] =
      completenessScore >= 75 ? "low" : completenessScore >= 55 ? "medium" : "high";

    return {
      experienceName: project.projectName,
      completenessScore,
      missingInfo,
      canRewriteDirectly: completenessScore >= 70,
      followUpQuestions: missingInfo.length
        ? [
            `${project.projectName} 的项目背景和目标是什么？`,
            `你在 ${project.projectName} 中具体负责哪些动作，哪些是 AI 辅助完成？`,
            `${project.projectName} 是否有作品链接、截图、用户反馈或结果数据？`
          ]
        : [`${project.projectName} 是否有可展示链接或截图，可用于面试证明？`],
      riskLevel,
      evidenceSources: [
        "来自原始简历",
        hasSupplement ? "来自个人经历补充" : "无法确认"
      ]
    };
  });

  return {
    items,
    questionsToSupplement: Array.from(new Set(items.flatMap((item) => item.followUpQuestions))),
    directlyRewritableExperiences: items.filter((item) => item.canRewriteDirectly).map((item) => item.experienceName),
    notRecommendedForDirectRewrite: items.filter((item) => !item.canRewriteDirectly).map((item) => `${item.experienceName}：${item.missingInfo.join("、") || "信息不足"}`)
  };
}

function buildCustomizedResume(factCheck: ResumeFactCheck, jdText: string, personalExperience: string) {
  const preferOps = isOpsOrContentRole(jdText);
  const projects = [...factCheck.projects].filter((project) => project.projectName !== "未识别");

  projects.sort((left, right) => {
    if (!preferOps) {
      return left.projectName.includes("业务管理系统") ? -1 : right.projectName.includes("业务管理系统") ? 1 : 0;
    }

    return left.projectName.includes("短视频") || left.projectName.includes("抖音")
      ? -1
      : right.projectName.includes("短视频") || right.projectName.includes("抖音")
        ? 1
        : 0;
  });

  const education = factCheck.education;
  const skills = [
    preferOps
      ? "内容与增长：具备短视频账号冷启动、内容策略迭代和数据复盘经验。"
      : "产品落地：具备业务需求拆解、MVP 搭建和业务管理系统上线经验。",
    "数据能力：熟悉指标监控、数据复盘、漏斗分析和用户行为路径分析。",
    "工程理解：具备计算机科学与技术本科背景，学习过数据结构、算法设计、计算机网络和 Web 开发技术。",
    factCheck.skills.ai.length
      ? `AI 协同：熟悉 ${factCheck.skills.ai.join("、")} 等工具的辅助开发和内容整理场景。`
      : "AI 协同：原始简历未提供明确 AI 工具名称时，不自动添加工具。",
    factCheck.skills.technical.includes("数据结构") ? "基础课程：具备数据结构等计算机基础课程学习经历。" : ""
  ].filter(Boolean);

  const customizedProjects = projects.map((project) => {
    if (project.projectName.includes("短视频") || project.projectName.includes("抖音")) {
      return {
        projectName: project.projectName,
        role: project.role,
        time: project.time,
        bullets: [
          "主导账号从 0 到 1 冷启动，围绕内容定位、发布节奏和平台反馈进行迭代，支撑内容运营类岗位对增长执行的要求。",
          "搭建核心指标监控体系，并用每日数据复盘 SOP 跟踪播放、互动和转粉表现，为选题优化提供依据。",
          "结合内容表现复盘视频开头、互动设计和用户反馈，调整后续内容策略，体现数据驱动的运营方法。",
          `运营账号形成 ${project.quantitativeResults.join("、")} 等结果，可作为内容增长和数据复盘能力的事实证据。`
        ]
      };
    }

    return {
      projectName: project.projectName,
      role: project.role,
      time: project.time,
      bullets: [
        "参与本地生活服务业务管理系统 MVP 搭建，从业务需求拆解到系统上线推进产品交付，体现产品落地能力。",
        "将线下业务流程抽象为线上表单和后台管理链路，支持业务信息标准化录入和查询。",
        "参与后端数据管道、数据库和可视化管理后台相关工作，能理解业务系统的技术实现约束。",
        "使用配置化上线与展示控制机制支持产品上线，体现对上线配置和展示边界的基础理解。"
      ]
    };
  });

  return {
    jobIntention: preferOps
      ? "计算机本科在读，具备内容增长、数据复盘和业务系统上线经验。"
      : "计算机本科在读，具备业务系统 MVP 搭建和数据化运营实践。",
    education: [
      `${education.school} | ${education.major}${education.degree} | ${education.time}`,
      `专业排名：${education.ranking}；奖学金：${education.scholarships}`,
      "相关课程：数据结构、算法设计、Web 开发技术、计算机网络、操作系统。"
    ],
    skills,
    projects: customizedProjects.length
      ? customizedProjects
      : [
          {
            projectName: "未识别",
            role: "未识别",
            time: "未识别",
            bullets: ["未识别到可改写项目。", "请补充项目名称、角色和时间。", "请补充核心动作和量化结果。"]
          }
        ],
    otherInfo: ["暂无原始简历已提供且与目标岗位直接相关的证书、作品集链接或附件信息。"],
    beforeAfterComparison: [
      {
        originalHint: "深度拆解平台流量分发逻辑",
        rewritten: "拆解平台内容分发表现，并结合指标复盘调整选题和发布策略。",
        safetyNote: "避免把运营观察写成算法层能力。"
      },
      {
        originalHint: "审核热切换 / 躲避审查",
        rewritten: "配置化上线与展示控制机制。",
        safetyNote: "避免出现容易引发合规追问的表述。"
      },
      {
        originalHint: "精通 Excel 或其他工具",
        rewritten: "熟练使用 / 熟悉 / 具备实践经验。",
        safetyNote: "所有技能强度降级为面试可解释表达。"
      }
    ],
    factBasis: [
      "来自原始简历：教育背景保留学校、专业、时间、排名和奖学金。",
      "来自原始简历：短视频项目改写依据为抖音垂直领域短视频矩阵、数据运营负责人 / 联合主理人、账号冷启动、指标监控、每日复盘 SOP、8,800+ 和 2 支百万级播放视频。",
      "来自原始简历：业务系统项目改写依据为本地生活服务业务管理系统 MVP、业务需求拆解、后端数据管道、可视化管理后台和产品上线事实。",
      "来自原始简历：专业技能来自 resumeFactCheck.skills，不自动补充原简历未提供的工具。",
      personalExperience.trim()
        ? "来自个人经历补充：仅用于判断信息完整度和生成追问问题；未能核实的补充内容不直接写入正式简历正文。"
        : "无法确认：本次未提供个人经历补充，项目背景、职责边界、作品链接等不足处以保守表达处理。",
      "来自岗位 JD 推断：只用于判断岗位关注点和项目排序，不作为候选人事实写入正式简历正文。"
    ],
    confirmationNeeded: [
      "是否真实使用过 ChatGPT 辅助内容选题或脚本生成。",
      "是否真实使用过 SQL、Axure、XMind、Dify、Coze、Midjourney、Runway。",
      "是否写过 PRD、画过原型图或做过用户访谈。",
      "是否有短视频作品链接、小程序演示路径、后台截图或数据复盘表。"
    ],
    interviewQuestions: [
      "短视频项目的每日数据复盘 SOP 具体包含哪些步骤？",
      "两个百万播放视频分别如何复盘，下一轮内容策略如何调整？",
      "本地生活系统的核心用户角色、业务流程和后台模块是什么？",
      "配置化上线与展示控制机制如何设计，边界和风险是什么？"
    ],
    notRecommendedExpressions: [
      "不建议写“北极星指标”，可改为“核心指标”。",
      "不建议写“商业闭环”，除非有收入、转化或成交数据。",
      "不建议写“深度拆解算法”，可改为“拆解平台内容分发表现”。",
      "不建议写“显著提升”，除非有明确前后对比数据。",
      "不建议写“审核热切换”，可改为“配置化上线与展示控制机制”。"
    ]
  };
}

function auditSentence(sentence: string) {
  const checks = [
    "检查是否存在用户未提供的数据、结果、职责或项目背景",
    "检查是否存在把个人项目包装成商业项目的风险",
    "检查是否存在把使用 AI 工具夸大为完整 Agent 设计能力的风险",
    "检查是否存在关键词堆砌",
    "检查是否存在面试官追问后用户难以解释的表达"
  ];

  if (/商业闭环|商业项目|企业级|Agent 设计|RAG|模型训练|显著提升|大幅提高|转化率|收入/.test(sentence)) {
    return {
      sentence,
      status: "有夸大风险" as const,
      checks,
      reason: "句子包含未被当前简历事实充分支撑的结果型或强 AI 能力表达。",
      safeVersion: sentence
        .replace(/显著提升|大幅提高/g, "用于支持")
        .replace(/商业闭环|商业项目|企业级/g, "项目实践")
        .replace(/Agent 设计|RAG|模型训练/g, "AI 工具使用")
    };
  }

  if (/建议|如有|请补充|需确认/.test(sentence)) {
    return {
      sentence,
      status: "不建议使用" as const,
      checks,
      reason: "正式简历正文不能混入提示语或待确认内容。",
      safeVersion: ""
    };
  }

  if (/截图|链接|用户反馈|作品/.test(sentence)) {
    return {
      sentence,
      status: "需要补充证据" as const,
      checks,
      reason: "该句涉及证明材料，用户提供截图、链接或后台记录后更适合写入。",
      safeVersion: sentence.replace(/有.+?(截图|链接)/g, "可提供相关证明材料")
    };
  }

  return {
    sentence,
    status: "安全可用" as const,
    checks,
    reason: "句子基于原始简历事实，表达保守，面试可解释。",
    safeVersion: sentence
  };
}

function buildSelfAudit(customizedResume: ReturnType<typeof buildCustomizedResume>): SelfAudit {
  const sentences = [
    customizedResume.jobIntention,
    ...customizedResume.skills,
    ...customizedResume.projects.flatMap((project) => project.bullets),
    ...customizedResume.otherInfo
  ];
  const items = sentences.map(auditSentence);

  return {
    checklist: [
      "是否存在用户未提供的数据、结果、职责或项目背景。",
      "是否存在把个人项目包装成商业项目的风险。",
      "是否存在把使用 AI 工具夸大为完整 Agent 设计能力的风险。",
      "是否存在关键词堆砌。",
      "是否存在面试官追问后用户难以解释的表达。",
      "哪些句子可以直接使用，哪些句子需要用户补充信息后才能使用。"
    ],
    items,
    directlyUsableSentences: items.filter((item) => item.status === "安全可用").map((item) => item.safeVersion),
    needEvidenceBeforeUse: items.filter((item) => item.status === "需要补充证据").map((item) => item.sentence),
    removedOrDowngradedSentences: items
      .filter((item) => item.status === "有夸大风险" || item.status === "不建议使用")
      .map((item) => `${item.sentence}：${item.reason}`)
  };
}

function buildFactVerification(factCheck: ResumeFactCheck, personalExperience: string): FactVerification {
  const personalText = personalExperience.toLowerCase();
  const hasPersonalSupplement = Boolean(personalExperience.trim());
  const items: FactVerification["items"] = [];

  for (const tool of [...factCheck.skills.ai, ...factCheck.skills.technical, ...factCheck.skills.data, ...factCheck.skills.product]) {
    items.push({
      fact: tool,
      category: "skill",
      confidence: personalText.includes(tool.toLowerCase()) ? "confirmed" : "resume_claim_only",
      evidence: personalText.includes(tool.toLowerCase())
        ? ["来自原始简历", "来自个人经历补充"]
        : ["来自原始简历", "个人经历补充未进一步说明"],
      action: personalText.includes(tool.toLowerCase()) ? "keep" : "conservative_rewrite",
      safeExpression: personalText.includes(tool.toLowerCase()) ? tool : `${tool}：保守表述为具备相关实践或了解，避免强化。`
    });
  }

  for (const project of factCheck.projects.filter((item) => item.projectName !== "未识别")) {
    items.push({
      fact: project.projectName,
      category: "project",
      confidence: hasPersonalSupplement ? "confirmed" : "resume_claim_only",
      evidence: hasPersonalSupplement ? ["来自原始简历", "来自个人经历补充"] : ["来自原始简历"],
      action: "keep",
      safeExpression: project.projectName
    });

    for (const result of project.quantitativeResults.filter((item) => item !== "未识别")) {
      items.push({
        fact: result,
        category: "result",
        confidence: hasPersonalSupplement ? "confirmed" : "resume_claim_only",
        evidence: hasPersonalSupplement ? ["来自原始简历", "来自个人经历补充"] : ["来自原始简历"],
        action: hasPersonalSupplement ? "keep" : "conservative_rewrite",
        safeExpression: result
      });
    }
  }

  return {
    items,
    needsConfirmationFacts: [
      "是否有可展示 Demo、后台截图、小程序路径或作品链接。",
      "是否写过产品文档、原型或验证文档。",
      "是否使用过 Axure、XMind、SQL、Excel 等工具。"
    ],
    userDeniedRemovals: [],
    strongExpressionDowngrades: [
      "精通 → 熟悉 / 具备基础使用经验",
      "极强排错 → 具备基础环境配置与问题排查经验",
      "独立完成全栈搭建 → 使用 AI 工具辅助完成 MVP 搭建与调试",
      "深度拆解算法 → 分析平台内容分发表现",
      "北极星指标 → 核心指标",
      "商业闭环 → 内容增长链路 / 产品使用链路"
    ],
    safeExpressionsToKeep: ["核心指标", "数据复盘", "MVP 搭建", "产品上线", "业务需求拆解"]
  };
}

export async function analyzeResumeWithAgent(input: AnalyzeRequest): Promise<AnalyzeResponse> {
  const promptPreview = {
    system: RESUME_AGENT_SYSTEM_PROMPT,
    user: buildResumeAgentUserPrompt(input)
  };

  // TODO: Replace this mock with a real LLM call.
  // Suggested integration point:
  // 1. Send promptPreview.system and promptPreview.user to OpenAI / Gemini / Claude.
  // 2. Ask the model to return JSON that matches AnalyzeResponse.
  // 3. Validate the JSON before returning it to the UI.
  void promptPreview;

  const jdKeywordBuckets = categorizeJdKeywords(input.jdText);
  const jdKeywords = jdKeywordBuckets.keywords.length ? jdKeywordBuckets.keywords : findKeywords(input.jdText);
  const combinedResumeText = [input.resumeText, input.personalExperience].filter(Boolean).join("\n\n");
  const resumeKeywords = findKeywords(combinedResumeText);
  const resumeFactCheck = buildResumeFactCheck(input.resumeText);
  const informationCompleteness = buildInformationCompleteness(resumeFactCheck, input.personalExperience ?? "");
  const customizedResume = buildCustomizedResume(resumeFactCheck, input.jdText, input.personalExperience ?? "");
  const selfAudit = buildSelfAudit(customizedResume);
  const factVerification = buildFactVerification(resumeFactCheck, input.personalExperience ?? "");

  return {
    jdAnalysis: {
      title: input.jdText.match(/岗位|职位|实习|产品|运营|AI/) ? "AI 产品 / AI Agent 方向实习岗位" : "目标岗位",
      responsibilities: [
        "理解目标用户场景，拆解 AI 工具或 Agent 产品需求",
        "参与竞品分析、需求梳理、Prompt / Workflow 设计与效果验证",
        "协助推动 Demo、原型或轻量产品方案落地"
      ],
      requiredSkills: [
        "具备 AI 工具使用经验，能把工具用于真实任务",
        "能进行产品分析、用户需求拆解和结构化表达",
        "理解 Prompt、Agent 或 Workflow 的基本工作方式"
      ],
      niceToHave: ["有可展示的 Demo / 项目作品", "有内容运营、账号运营或用户增长经验", "具备基础技术理解和跨部门沟通能力"],
      keywords: jdKeywordBuckets.keywords.length ? jdKeywordBuckets.keywords : ["Prompt", "Agent", "产品分析", "Demo", "用户洞察"],
      productKeywords: jdKeywordBuckets.productKeywords,
      technicalKeywords: jdKeywordBuckets.technicalKeywords,
      toolKeywords: jdKeywordBuckets.toolKeywords,
      deliverableKeywords: jdKeywordBuckets.deliverableKeywords,
      capabilityKeywords: jdKeywordBuckets.capabilityKeywords,
      implicitRequirements: ["需要主动学习新工具", "需要能把模糊需求转成可执行方案", "需要产出可复用文档或案例"],
      idealCandidate: "该岗位更想招具备 AI 工具实践、产品思维、表达能力和轻量落地能力的候选人，而不仅是会罗列工具名称的人。",
      coreCompetencies: ["AI 工具实践", "产品分析与需求拆解", "Prompt / Agent / Workflow 理解", "项目或 Demo 落地"],
      secondaryCompetencies: ["内容表达", "用户洞察", "跨部门沟通"],
      bonusItems: ["作品链接", "真实数据结果", "上线 Demo", "账号或社群运营成果"]
    },
    resumeFactCheck,
    informationCompleteness,
    resumeAnalysis: {
      education: ["已从简历文本中识别到教育背景信息，建议在正式接入模型后提取学校、专业、时间和相关课程。"],
      skills: resumeKeywords.length ? resumeKeywords : ["当前技能信息较分散，建议按 AI 工具、产品方法、数据工具、协作工具分组表达。"],
      projects: ["简历中与项目相关的内容可进一步补充目标、方法、产出和岗位相关性。"],
      internships: ["如有实习或实践经历，建议突出你负责的任务、协作对象和交付结果。"],
      contentOrOperations: ["如有内容作品、账号运营、社群运营经历，建议补充选题、用户反馈和传播效果。"],
      relevantHighlights: ["已有经历可以向 AI 工具实践、产品分析、内容表达和 Demo 落地方向收束。"],
      expressionProblems: ["部分表达偏经历罗列，缺少问题背景、行动方法和结果证明。"]
    },
    evidenceMapping: buildEvidenceMapping(combinedResumeText, jdKeywords, resumeKeywords),
    matchEvaluation: buildRubricEvaluation(combinedResumeText, jdKeywords, resumeKeywords),
    gapAnalysis: {
      missingKeywords: jdKeywords.filter((keyword) => !resumeKeywords.includes(keyword)),
      underExpressedExperiences: ["项目经历中的目标、方法和结果没有充分展开", "AI 工具使用经历缺少具体任务和产出"],
      unprovenCapabilities: ["Agent / Workflow 理解能力", "从用户问题到产品方案的拆解能力", "轻量 Demo 的落地和验证能力"],
      likelyInterviewQuestions: ["你具体如何设计 Prompt 或 Workflow？", "这个项目最终产出了什么？", "你如何判断方案有效？"]
    },
    optimizationAdvice: {
      moduleOrder: ["教育背景", "核心技能", "AI / 产品相关项目", "实习 / 实践经历", "内容作品 / 账号运营经历", "其他经历"],
      skillDescriptions: ["把技能按使用场景分组，避免只堆工具名", "为关键工具补充使用深度，例如用于调研、生成、评估或自动化"],
      projectExperience: ["每段项目用背景、动作、方法、结果、岗位相关性展开", "优先展示与 AI Agent、Prompt、产品分析、Demo 落地相关的项目"],
      portfolioExperience: ["如果有文章、账号或作品集，补充主题定位、目标用户和反馈", "把内容经历连接到用户洞察和传播能力"],
      emphasize: ["AI 工具真实使用场景", "产品分析和需求拆解能力", "可展示的项目或 Demo", "学习速度和结构化表达"],
      downplay: ["与岗位无关的泛泛校园经历", "没有证据支撑的宏大描述", "过多工具名堆叠"]
    },
    customizedResume,
    selfAudit,
    factVerification,
    rewrites: [
      {
        originalHint: "AI / 产品相关项目经历",
        rewritten: "围绕目标岗位场景，参与 AI 工具应用方案梳理，使用 Prompt 拆解任务流程并整理关键输出模板，支持完成从需求理解到 Demo 验证的基础闭环，体现了对 AI 产品落地流程的理解。",
        safetyNote: "未虚构具体数据，正式使用前请替换为你真实参与的项目名称、工具和产出。"
      },
      {
        originalHint: "内容作品 / 账号运营经历",
        rewritten: "针对目标用户的信息获取需求，参与内容选题、资料整理和发布复盘，结合用户反馈优化表达方式，支持提升内容与用户问题的匹配度，可迁移到岗位中的用户洞察和内容传播工作。",
        safetyNote: "如果没有账号运营经历，请不要使用该段；可改成课程作业、社群实践或作品集经历。"
      },
      {
        originalHint: "项目协作 / 实践经历",
        rewritten: "在项目推进中负责需求记录、方案整理和协作沟通，使用文档工具沉淀任务拆解、进度和验收要点，支持团队完成阶段性交付，体现了跨角色沟通和执行落地能力。",
        safetyNote: "请保留与你真实职责一致的动作，不要把协助表达成主导。"
      }
    ],
    riskCheck: {
      overPackaging: ["避免把“体验过 AI 工具”写成“精通 AI Agent 产品设计”", "没有主导项目时，不要使用“负责整体架构”这类表述"],
      keywordStuffing: ["不要连续罗列 Prompt、Agent、Workflow、AIGC 等关键词而不解释场景", "每个关键词最好对应一个真实任务或产出"],
      aiTone: ["减少“显著提升、深度赋能、全面优化”等空泛表达", "多使用具体动作，例如调研、拆解、整理、验证、复盘"],
      interviewRisk: ["如果写了 Demo，需要准备演示链接或截图", "如果写了用户洞察，需要说明样本来源和判断依据"],
      saferExpressions: ["将“主导完成 AI Agent 系统”改为“参与 AI Agent 使用场景拆解和基础 Demo 验证”", "将“大幅提升效率”改为“支持优化信息整理和任务执行流程”"],
      userDeniedRemovals: factVerification.userDeniedRemovals,
      strongExpressionDowngrades: factVerification.strongExpressionDowngrades,
      safeExpressionsToKeep: factVerification.safeExpressionsToKeep
    },
    nextActions: [
      "把简历中最相关的 2-3 段经历补充为“动作 + 方法 + 结果 + 岗位相关性”结构",
      "为每个岗位关键词找到至少一个真实经历证据",
      "准备 3 个面试可讲的项目细节：目标、你的动作、结果或复盘"
    ]
  };
}
