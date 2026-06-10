export type AnalyzeRequest = {
  resumeText: string;
  jdText: string;
  personalExperience?: string;
  jobDescription?: string;
  modelConfig?: ModelConfig;
  resumeFile?: UploadedResumeFile;
  jdFile?: UploadedResumeFile;
  personalExperienceFile?: UploadedResumeFile;
  jdImage?: UploadedImage;
};

export type DetailedAnalyzeRequest = AnalyzeRequest & {
  summaryResult?: SummaryResult;
};

export type ModelProvider = "openai" | "gemini" | "claude" | "deepseek" | "mimo" | "custom";

export type ModelConfig = {
  provider: ModelProvider;
  model: string;
  apiKey: string;
  baseUrl?: string;
};

export type UploadedImage = {
  name: string;
  mimeType: string;
  dataUrl: string;
};

export type UploadedResumeFile = {
  name: string;
  mimeType: string;
  dataUrl: string;
  kind: "image" | "pdf";
};

export type DeliveryRecommendation = "推荐投递" | "可尝试投递" | "不建议主攻，可作为低优先级试投";

export type JDAnalysis = {
  title: string;
  responsibilities: string[];
  requiredSkills: string[];
  niceToHave: string[];
  keywords: string[];
  productKeywords: string[];
  technicalKeywords: string[];
  toolKeywords: string[];
  deliverableKeywords: string[];
  capabilityKeywords: string[];
  implicitRequirements: string[];
  idealCandidate: string;
  coreCompetencies: string[];
  secondaryCompetencies: string[];
  bonusItems: string[];
};

export type ScoreDimension = {
  name: string;
  score: number;
  maxScore: number;
  evidence: string[];
  jdRequirement: string;
  deductionReason: string;
  improvementSuggestion: string;
};

export type MatchEvaluation = {
  overallScore: number;
  dimensions: ScoreDimension[];
};

export type EvidenceLevel = "可采用" | "建议降级" | "建议补充" | "禁止写入";

export type CompetencyEvidence = {
  competency: string;
  evidenceLevel: EvidenceLevel;
  resumeEvidence: string[];
  jdRequirement: string;
  assessment: string;
  improvementSuggestion: string;
};

export type EvidenceMapping = {
  competencyEvidence: CompetencyEvidence[];
  strongestEvidence: string[];
  attentionItems: string[];
  requirementsNeedingSupplement: string[];
  transferableCapabilities: string[];
  mainProjectToHighlight: string;
  projectsToDownplay: string[];
};

export type SourceRiskStatus = "可采用" | "建议降级" | "建议补充" | "禁止写入";
export type SourceRiskSource = "原始简历" | "个人经历补充" | "JD" | "模型推断";

export type SourceRiskItem = {
  expression: string;
  source: SourceRiskSource;
  status: SourceRiskStatus;
  reason: string;
  safeExpression: string;
};

export type RiskCheck = {
  overPackaging: string[];
  unsupportedAdditions: string[];
  strongExpressionDowngrades: string[];
  interviewRisk: string[];
  safeExpressionRules: string[];
  removedFromResume: string[];
};

export type TailoredResumeProject = {
  projectName: string;
  role?: string;
  time?: string;
  bullets: string[];
};

export type TailoredResume = {
  plainText: string;
  jobIntention: string;
  education: string[];
  skills: string[];
  projects: TailoredResumeProject[];
  otherInfo: string[];
};

export type SummaryResult = {
  matchScore: number;
  recommendation: DeliveryRecommendation;
  coreReasons: string[];
  mainExperience: string;
  roleGaps: string[];
  immediateFixes: string[];
  tailoredResume: TailoredResume;
  interviewRisks: string[];
  expressionRiskWarnings?: string[];
};

export type DetailedAnalysis = {
  jdAnalysis: JDAnalysis;
  rubric: MatchEvaluation;
  evidenceMapping: EvidenceMapping;
  sourceRiskTable: SourceRiskItem[];
  fullRiskReview: RiskCheck;
};

export type AnalyzeResponse = {
  summaryResult: SummaryResult;
  detailedAnalysis?: DetailedAnalysis;
};
