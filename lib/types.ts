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

export type JDAnalysis = {
  title: string;
  responsibilities: string[];
  requiredSkills: string[];
  niceToHave: string[];
  keywords: string[];
  productKeywords?: string[];
  technicalKeywords?: string[];
  toolKeywords?: string[];
  deliverableKeywords?: string[];
  capabilityKeywords?: string[];
  implicitRequirements: string[];
  idealCandidate: string;
  coreCompetencies?: string[];
  secondaryCompetencies?: string[];
  bonusItems?: string[];
};

export type ResumeAnalysis = {
  education: string[];
  skills: string[];
  projects: string[];
  internships: string[];
  contentOrOperations: string[];
  relevantHighlights: string[];
  expressionProblems: string[];
};

export type ResumeFactProject = {
  projectName: string;
  role: string;
  time: string;
  coreActions: string[];
  technicalTools: string[];
  quantitativeResults: string[];
};

export type ResumeFactCheck = {
  education: {
    school: string;
    major: string;
    degree: string;
    time: string;
    ranking: string;
    scholarships: string;
  };
  projects: ResumeFactProject[];
  skills: {
    technical: string[];
    data: string[];
    ai: string[];
    product: string[];
  };
  quantitativeData: string[];
  unreferencedCoreProjects: Array<{
    projectName: string;
    reason: string;
  }>;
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

export type EvidenceLevel = "强证据" | "中证据" | "弱证据" | "无证据";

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
  keywordOnlyOrWeakEvidence: string[];
  noEvidenceRequirements: string[];
  transferableCapabilities: string[];
  mainProjectToHighlight: string;
  projectsToDownplay: string[];
  rewriteSuggestionsNeedingConfirmation: string[];
  interviewRiskExpressions: string[];
};

export type MatchEvaluation = {
  overallScore: number;
  dimensions: ScoreDimension[];
};

export type GapAnalysis = {
  missingKeywords: string[];
  underExpressedExperiences: string[];
  unprovenCapabilities: string[];
  likelyInterviewQuestions: string[];
};

export type OptimizationAdvice = {
  moduleOrder: string[];
  skillDescriptions: string[];
  projectExperience: string[];
  portfolioExperience: string[];
  emphasize: string[];
  downplay: string[];
};

export type RewriteItem = {
  originalHint: string;
  rewritten: string;
  safetyNote: string;
};

export type CustomizedResumeProject = {
  projectName: string;
  role: string;
  time: string;
  bullets: string[];
};

export type CustomizedResume = {
  jobIntention: string;
  education: string[];
  skills: string[];
  projects: CustomizedResumeProject[];
  otherInfo: string[];
  beforeAfterComparison: RewriteItem[];
  factBasis: string[];
  confirmationNeeded: string[];
  interviewQuestions: string[];
  notRecommendedExpressions: string[];
};

export type RiskCheck = {
  overPackaging: string[];
  keywordStuffing: string[];
  aiTone: string[];
  interviewRisk: string[];
  saferExpressions: string[];
  userDeniedRemovals?: string[];
  strongExpressionDowngrades?: string[];
  safeExpressionsToKeep?: string[];
};

export type FactConfidence = "confirmed" | "resume_claim_only" | "user_denied" | "needs_confirmation";

export type FactVerificationItem = {
  fact: string;
  category: "tool" | "skill" | "data" | "responsibility" | "result" | "project" | "education" | "other";
  confidence: FactConfidence;
  evidence: string[];
  action: "keep" | "conservative_rewrite" | "remove" | "ask_confirmation";
  safeExpression: string;
};

export type FactVerification = {
  items: FactVerificationItem[];
  needsConfirmationFacts: string[];
  userDeniedRemovals: string[];
  strongExpressionDowngrades: string[];
  safeExpressionsToKeep: string[];
};

export type InformationCompletenessItem = {
  experienceName: string;
  completenessScore: number;
  missingInfo: string[];
  canRewriteDirectly: boolean;
  followUpQuestions: string[];
  riskLevel: "low" | "medium" | "high";
  evidenceSources: string[];
};

export type InformationCompleteness = {
  items: InformationCompletenessItem[];
  questionsToSupplement: string[];
  directlyRewritableExperiences: string[];
  notRecommendedForDirectRewrite: string[];
};

export type SelfAuditStatus = "安全可用" | "需要补充证据" | "有夸大风险" | "不建议使用";

export type SelfAuditItem = {
  sentence: string;
  status: SelfAuditStatus;
  checks: string[];
  reason: string;
  safeVersion: string;
};

export type SelfAudit = {
  checklist: string[];
  items: SelfAuditItem[];
  directlyUsableSentences: string[];
  needEvidenceBeforeUse: string[];
  removedOrDowngradedSentences: string[];
};

export type AnalyzeResponse = {
  jdAnalysis: JDAnalysis;
  resumeFactCheck?: ResumeFactCheck;
  informationCompleteness?: InformationCompleteness;
  resumeAnalysis: ResumeAnalysis;
  evidenceMapping?: EvidenceMapping;
  matchEvaluation: MatchEvaluation;
  gapAnalysis: GapAnalysis;
  optimizationAdvice: OptimizationAdvice;
  customizedResume: CustomizedResume;
  selfAudit?: SelfAudit;
  factVerification?: FactVerification;
  rewrites: RewriteItem[];
  riskCheck: RiskCheck;
  nextActions: string[];
};
