import type { MatchEvaluation } from "@/lib/types";

function asArray<T>(value: T[] | T | undefined | null): T[] {
  if (Array.isArray(value)) {
    return value;
  }

  return value ? [value] : [];
}

function asTextArray(value: unknown, fallback: string[]) {
  if (Array.isArray(value)) {
    return value.map((item) => (typeof item === "string" ? item : JSON.stringify(item))).filter(Boolean);
  }

  if (typeof value === "string" && value.trim()) {
    return [value];
  }

  return fallback;
}

export function ScoreCard({ evaluation }: { evaluation: MatchEvaluation }) {
  const dimensions = asArray(evaluation.dimensions);

  return (
    <section className="rounded-lg border border-ink/10 bg-ink p-5 text-white shadow-soft">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold"># 匹配度评分</h2>
          <p className="mt-1 text-sm text-white/70">固定 Rubric 100 分制，严格基于 JD 要求和简历证据评分。</p>
        </div>
        <div className="text-5xl font-bold">{evaluation.overallScore}</div>
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {dimensions.map((dimension) => (
          <article key={dimension.name} className="rounded-md bg-white/9 p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-white">{dimension.name}</h3>
              <span className="rounded-full bg-saffron px-3 py-1 text-sm font-bold text-ink">
                {dimension.score}/{dimension.maxScore || 100}
              </span>
            </div>
            <div className="mt-3 h-2 rounded-full bg-white/15">
              <div
                className="h-2 rounded-full bg-saffron"
                style={{ width: `${Math.max(0, Math.min(100, (dimension.score / (dimension.maxScore || 100)) * 100))}%` }}
              />
            </div>
            <div className="mt-3 space-y-2 text-sm leading-6 text-white/76">
              <p>
                <strong className="text-white">JD 要求：</strong>
                {dimension.jdRequirement || "模型未返回对应 JD 要求。"}
              </p>
              <div>
                <strong className="text-white">简历证据：</strong>
                <ul className="mt-1 space-y-1">
                  {asTextArray(dimension.evidence, ["未发现直接证据"]).map((item) => (
                    <li key={item} className="flex gap-2">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-saffron" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <p>
                <strong className="text-white">扣分原因：</strong>
                {dimension.deductionReason || "模型未返回扣分原因。"}
              </p>
              <p>
                <strong className="text-white">优化建议：</strong>
                {dimension.improvementSuggestion || "建议补充与 JD 直接对应的证据。"}
              </p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
