import type { ModelConfig, ModelProvider } from "@/lib/types";

const providerOptions: Array<{ label: string; value: ModelProvider }> = [
  { label: "OpenAI", value: "openai" },
  { label: "Gemini", value: "gemini" },
  { label: "Claude", value: "claude" },
  { label: "DeepSeek", value: "deepseek" },
  { label: "小米 Mimo", value: "mimo" },
  { label: "自定义接口", value: "custom" }
];

const modelOptions: Record<ModelProvider, string[]> = {
  openai: ["gpt-5.2", "gpt-5.1", "gpt-4.1"],
  gemini: ["gemini-3-pro", "gemini-2.5-pro", "gemini-2.5-flash"],
  claude: ["claude-sonnet-4.5", "claude-opus-4.1", "claude-haiku-4.5"],
  deepseek: ["deepseek-v4-flash", "deepseek-v4-pro"],
  mimo: ["mimo-v2.5", "mimo-v2.5-pro", "mimo-v2-pro", "mimo-v2-flash", "mimo-v2-omni"],
  custom: ["自定义模型"]
};

const defaultBaseUrls: Partial<Record<ModelProvider, string>> = {
  deepseek: "https://api.deepseek.com",
  mimo: "https://api.xiaomimimo.com/v1"
};

type ModelConfigPanelProps = {
  value: ModelConfig;
  onChange: (nextValue: ModelConfig) => void;
};

export function ModelConfigPanel({ value, onChange }: ModelConfigPanelProps) {
  const providerModels = modelOptions[value.provider];

  function updateProvider(provider: ModelProvider) {
    onChange({
      ...value,
      provider,
      model: modelOptions[provider][0],
      baseUrl: provider === "custom" ? value.baseUrl : defaultBaseUrls[provider] ?? ""
    });
  }

  return (
    <section className="mb-5 rounded-lg border border-ink/10 bg-white p-4 shadow-soft">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-ink">大模型配置</h2>
          <p className="mt-1 text-xs leading-5 text-ink/55">优先使用服务端环境变量；没有环境变量时使用这里填写的模型配置。</p>
        </div>
        <span className="w-fit rounded-full bg-mint px-3 py-1 text-xs font-semibold text-ink/70">真实模型优先</span>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_1fr_2fr]">
        <label className="block">
          <span className="text-xs font-semibold text-ink/70">服务商</span>
          <select
            value={value.provider}
            onChange={(event) => updateProvider(event.target.value as ModelProvider)}
            className="mt-2 h-11 w-full rounded-md border border-ink/12 bg-paper/60 px-3 text-sm text-ink outline-none transition focus:border-ink/45 focus:bg-white"
          >
            {providerOptions.map((provider) => (
              <option key={provider.value} value={provider.value}>
                {provider.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-xs font-semibold text-ink/70">模型</span>
          {value.provider === "custom" ? (
            <input
              value={value.model}
              onChange={(event) => onChange({ ...value, model: event.target.value })}
              placeholder="例如：deepseek-chat"
              className="mt-2 h-11 w-full rounded-md border border-ink/12 bg-paper/60 px-3 text-sm text-ink outline-none transition focus:border-ink/45 focus:bg-white"
            />
          ) : (
            <select
              value={value.model}
              onChange={(event) => onChange({ ...value, model: event.target.value })}
              className="mt-2 h-11 w-full rounded-md border border-ink/12 bg-paper/60 px-3 text-sm text-ink outline-none transition focus:border-ink/45 focus:bg-white"
            >
              {providerModels.map((model) => (
                <option key={model} value={model}>
                  {model}
                </option>
              ))}
            </select>
          )}
        </label>

        <label className="block">
          <span className="text-xs font-semibold text-ink/70">API Key</span>
          <input
            type="password"
            value={value.apiKey}
            onChange={(event) => onChange({ ...value, apiKey: event.target.value })}
            placeholder="sk-... / AIza... / ant-..."
            className="mt-2 h-11 w-full rounded-md border border-ink/12 bg-paper/60 px-3 text-sm text-ink outline-none transition focus:border-ink/45 focus:bg-white"
          />
        </label>
      </div>

      {value.provider === "custom" || value.provider === "mimo" || value.provider === "deepseek" ? (
        <label className="mt-3 block">
          <span className="text-xs font-semibold text-ink/70">Base URL</span>
          <input
            value={value.baseUrl ?? ""}
            onChange={(event) => onChange({ ...value, baseUrl: event.target.value })}
            placeholder={
              value.provider === "mimo"
                ? "https://api.xiaomimimo.com/v1"
                : value.provider === "deepseek"
                  ? "https://api.deepseek.com"
                  : "https://api.example.com/v1"
            }
            className="mt-2 h-11 w-full rounded-md border border-ink/12 bg-paper/60 px-3 text-sm text-ink outline-none transition focus:border-ink/45 focus:bg-white"
          />
        </label>
      ) : null}
    </section>
  );
}
