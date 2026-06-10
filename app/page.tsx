"use client";

import { ChangeEvent, ClipboardEvent, DragEvent, SyntheticEvent, useEffect, useRef, useState } from "react";
import { ModelConfigPanel } from "@/components/ModelConfigPanel";
import { BulletList, ResultCard } from "@/components/ResultCard";
import { ScoreCard } from "@/components/ScoreCard";
import type { AnalyzeResponse, DetailedAnalysis, ModelConfig, UploadedImage, UploadedResumeFile } from "@/lib/types";

const resumePlaceholder = `示例：
教育背景：某大学 信息管理与信息系统 本科
项目经历：做过一个 AI 学习助手 Demo，使用 ChatGPT 辅助生成学习计划...
实习经历：参与内容运营，负责选题整理和数据复盘...
技能：ChatGPT、Notion、Figma、SQL 基础...`;

const jdPlaceholder = `示例：
岗位：AI 产品实习生
职责：参与 AI 工具产品调研、Prompt 设计、Workflow 梳理、竞品分析和 Demo 验证...
要求：熟悉 AI 工具，有产品分析能力，能快速学习并推动落地...`;

const personalExperiencePlaceholder = `示例：
1. 短视频账号：具体负责选题、脚本、发布、数据复盘；可补充播放量截图、账号链接、爆款视频链接。
2. AI 工具：具体用过哪些工具，分别用于选题、写脚本、写代码、调试还是整理资料。
3. 业务系统：项目背景、目标用户、核心流程、数据库/后台模块、上线截图、你负责的部分。
4. 面试可讲：遇到的难点、如何解决、有哪些结果数据或复盘结论。`;

const defaultModelConfig: ModelConfig = {
  provider: "openai",
  model: "gpt-5.2",
  apiKey: "",
  baseUrl: ""
};

function readSavedModelConfig() {
  const savedConfig = window.localStorage.getItem("resume-agent-model-config");

  if (!savedConfig) {
    return defaultModelConfig;
  }

  try {
    const parsedConfig = { ...defaultModelConfig, ...(JSON.parse(savedConfig) as Partial<ModelConfig>) };

    if (parsedConfig.provider === "mimo" && !parsedConfig.baseUrl) {
      return { ...parsedConfig, baseUrl: "https://api.xiaomimimo.com/v1" };
    }

    if (parsedConfig.provider === "deepseek" && !parsedConfig.baseUrl) {
      return { ...parsedConfig, baseUrl: "https://api.deepseek.com" };
    }

    return parsedConfig;
  } catch {
    window.localStorage.removeItem("resume-agent-model-config");
    return defaultModelConfig;
  }
}

function readFileAsText(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("文件读取失败，请重试。"));
    reader.readAsText(file, "utf-8");
  });
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("文件读取失败，请重试。"));
    reader.readAsDataURL(file);
  });
}

function safeDecodeHeader(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function asArray<T>(value: T[] | T | undefined | null): T[] {
  if (Array.isArray(value)) {
    return value;
  }

  return value ? [value] : [];
}

function joinItems(value: unknown, separator = "、") {
  if (Array.isArray(value)) {
    return value.join(separator);
  }

  if (typeof value === "string") {
    return value;
  }

  return "";
}

export default function Home() {
  const [resumeText, setResumeText] = useState("");
  const [jdText, setJdText] = useState("");
  const [personalExperience, setPersonalExperience] = useState("");
  const [modelConfig, setModelConfig] = useState<ModelConfig>(defaultModelConfig);
  const [resumeFileName, setResumeFileName] = useState("");
  const [resumeFile, setResumeFile] = useState<UploadedResumeFile | null>(null);
  const [jdFileName, setJdFileName] = useState("");
  const [jdFile, setJdFile] = useState<UploadedResumeFile | null>(null);
  const [personalExperienceFileName, setPersonalExperienceFileName] = useState("");
  const [personalExperienceFile, setPersonalExperienceFile] = useState<UploadedResumeFile | null>(null);
  const [jdImage, setJdImage] = useState<UploadedImage | null>(null);
  const [activeDropZone, setActiveDropZone] = useState<"resume" | "jd" | "personal" | null>(null);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [detailedAnalysis, setDetailedAnalysis] = useState<DetailedAnalysis | null>(null);
  const [analyzeMeta, setAnalyzeMeta] = useState<{ source: string; fallbackReason: string }>({
    source: "",
    fallbackReason: ""
  });
  const [detailsMeta, setDetailsMeta] = useState<{ source: string; fallbackReason: string }>({
    source: "",
    fallbackReason: ""
  });
  const [isDetailsLoading, setIsDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const hasLoadedSavedConfig = useRef(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setModelConfig(readSavedModelConfig());
      hasLoadedSavedConfig.current = true;
    }, 250);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!hasLoadedSavedConfig.current) {
      return;
    }

    window.localStorage.setItem("resume-agent-model-config", JSON.stringify(modelConfig));
  }, [modelConfig]);

  async function processResumeFile(file: File) {
    const isReadableText =
      file.type.startsWith("text/") || /\.(txt|md|markdown|csv|json)$/i.test(file.name);
    const isImage = file.type.startsWith("image/");
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);

    if (!isReadableText && !isImage && !isPdf) {
      setError("简历文件当前支持 txt、md、csv、json、图片和 PDF。DOCX 后续可接服务端解析。");
      return;
    }

    try {
      if (isReadableText) {
        const content = await readFileAsText(file);
        setResumeText(content);
        setResumeFile(null);
      } else {
        const dataUrl = await readFileAsDataUrl(file);
        setResumeFile({
          name: file.name,
          mimeType: file.type || (isPdf ? "application/pdf" : "image/*"),
          dataUrl,
          kind: isPdf ? "pdf" : "image"
        });
      }

      setResumeFileName(file.name);
      setError("");
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "文件读取失败，请重试。");
    }
  }

  async function handleResumeFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    await processResumeFile(file);
    event.target.value = "";
  }

  async function processJdFile(file: File) {
    const isReadableText =
      file.type.startsWith("text/") || /\.(txt|md|markdown|csv|json)$/i.test(file.name);
    const isImage = file.type.startsWith("image/");
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);

    if (!isReadableText && !isImage && !isPdf) {
      setError("岗位 JD 文件当前支持 txt、md、csv、json、图片和 PDF。");
      return;
    }

    try {
      if (isReadableText) {
        const content = await readFileAsText(file);
        setJdText(content);
        setJdImage(null);
        setJdFile(null);
      } else if (isImage) {
        const dataUrl = await readFileAsDataUrl(file);
        setJdImage({ name: file.name, mimeType: file.type || "image/*", dataUrl });
        setJdFile(null);
      } else {
        const dataUrl = await readFileAsDataUrl(file);
        setJdFile({
          name: file.name,
          mimeType: file.type || "application/pdf",
          dataUrl,
          kind: "pdf"
        });
        setJdImage(null);
      }

      setJdFileName(file.name);
      setError("");
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "JD 文件读取失败，请重试。");
    }
  }

  async function handleJdFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    await processJdFile(file);
    event.target.value = "";
  }

  async function processPersonalExperienceFile(file: File) {
    const isReadableText =
      file.type.startsWith("text/") || /\.(txt|md|markdown|csv|json)$/i.test(file.name);
    const isImage = file.type.startsWith("image/");
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);

    if (!isReadableText && !isImage && !isPdf) {
      setError("个人经历补充文件当前支持 txt、md、csv、json、图片和 PDF。");
      return;
    }

    try {
      if (isReadableText) {
        const content = await readFileAsText(file);
        setPersonalExperience(content);
        setPersonalExperienceFile(null);
      } else {
        const dataUrl = await readFileAsDataUrl(file);
        setPersonalExperienceFile({
          name: file.name,
          mimeType: file.type || (isPdf ? "application/pdf" : "image/*"),
          dataUrl,
          kind: isPdf ? "pdf" : "image"
        });
      }

      setPersonalExperienceFileName(file.name);
      setError("");
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "个人经历补充文件读取失败，请重试。");
    }
  }

  async function handlePersonalExperienceFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    await processPersonalExperienceFile(file);
    event.target.value = "";
  }

  async function handleResumeDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setActiveDropZone(null);

    const file = event.dataTransfer.files?.[0];

    if (!file) {
      setError("没有识别到文件。微信里的内容如果不能拖出，请先复制图片后在这里粘贴。");
      return;
    }

    await processResumeFile(file);
  }

  async function handleJdDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setActiveDropZone(null);

    const file = event.dataTransfer.files?.[0];

    if (!file) {
      setError("没有识别到文件。微信里的内容如果不能拖出，请先复制截图后在这里粘贴。");
      return;
    }

    await processJdFile(file);
  }

  async function handlePersonalExperienceDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setActiveDropZone(null);

    const file = event.dataTransfer.files?.[0];

    if (!file) {
      setError("没有识别到文件。微信里的内容如果不能拖出，请先复制图片后在这里粘贴。");
      return;
    }

    await processPersonalExperienceFile(file);
  }

  async function handleResumePaste(event: ClipboardEvent<HTMLDivElement>) {
    const file = Array.from(event.clipboardData.files).find(
      (item) => item.type.startsWith("image/") || item.type === "application/pdf"
    );

    if (!file) {
      return;
    }

    event.preventDefault();
    await processResumeFile(file);
  }

  async function handleJdPaste(event: ClipboardEvent<HTMLDivElement>) {
    const file = Array.from(event.clipboardData.files).find(
      (item) => item.type.startsWith("image/") || item.type === "application/pdf"
    );

    if (!file) {
      return;
    }

    event.preventDefault();
    await processJdFile(file);
  }

  async function handlePersonalExperiencePaste(event: ClipboardEvent<HTMLDivElement>) {
    const file = Array.from(event.clipboardData.files).find(
      (item) => item.type.startsWith("image/") || item.type === "application/pdf"
    );

    if (!file) {
      return;
    }

    event.preventDefault();
    await processPersonalExperienceFile(file);
  }

  async function handleAnalyze() {
    setError("");
    setResult(null);
    setDetailedAnalysis(null);
    setAnalyzeMeta({ source: "", fallbackReason: "" });
    setDetailsMeta({ source: "", fallbackReason: "" });
    setDetailsError("");

    if ((!resumeText.trim() && !resumeFile) || (!jdText.trim() && !jdImage && !jdFile)) {
      setError("请先提供简历文本、简历图片或简历 PDF，并提供岗位 JD 文本、图片或 PDF。");
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeText,
          jdText,
          personalExperience,
          modelConfig,
          resumeFile,
          jdFile,
          personalExperienceFile,
          jdImage
        })
      });

      if (!response.ok) {
        const payload = (await response.json()) as { message?: string };
        throw new Error(payload.message ?? "分析失败，请稍后重试。");
      }

      const data = (await response.json()) as AnalyzeResponse;
      const source = response.headers.get("x-analyze-source") ?? "";
      const fallbackReason = response.headers.get("x-analyze-fallback-reason") ?? "";
      setAnalyzeMeta({
        source,
        fallbackReason: fallbackReason ? safeDecodeHeader(fallbackReason) : ""
      });
      setResult(data);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : "分析失败，请稍后重试。");
    } finally {
      setIsLoading(false);
    }
  }

  async function loadDetailedAnalysis() {
    if (!result || result.detailedAnalysis || detailedAnalysis || isDetailsLoading) {
      return;
    }

    setDetailsError("");
    setIsDetailsLoading(true);
    setDetailsMeta({ source: "", fallbackReason: "" });

    try {
      const response = await fetch("/api/analyze/details", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resumeText,
          jdText,
          personalExperience,
          modelConfig,
          resumeFile,
          jdFile,
          personalExperienceFile,
          jdImage,
          summaryResult: result.summaryResult
        })
      });

      if (!response.ok) {
        const payload = (await response.json()) as { message?: string };
        throw new Error(payload.message ?? "详细分析生成失败，请稍后重试。");
      }

      const data = (await response.json()) as { detailedAnalysis: DetailedAnalysis };
      const source = response.headers.get("x-analyze-source") ?? "";
      const fallbackReason = response.headers.get("x-analyze-fallback-reason") ?? "";

      setDetailedAnalysis(data.detailedAnalysis);
      setDetailsMeta({
        source,
        fallbackReason: fallbackReason ? safeDecodeHeader(fallbackReason) : ""
      });
    } catch (caughtError) {
      setDetailsError(caughtError instanceof Error ? caughtError.message : "详细分析生成失败，请稍后重试。");
    } finally {
      setIsDetailsLoading(false);
    }
  }

  function handleDetailsToggle(event: SyntheticEvent<HTMLDetailsElement>) {
    if (!event.currentTarget.open) {
      return;
    }

    void loadDetailedAnalysis();
  }

  const activeDetailedAnalysis = detailedAnalysis ?? result?.detailedAnalysis ?? null;

  return (
    <main className="min-h-screen px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-ink/60">AI Resume Agent MVP</p>
            <h1 className="mt-2 text-3xl font-bold tracking-normal text-ink sm:text-4xl">AI 简历优化 Agent</h1>
          </div>
          <p className="max-w-xl text-sm leading-6 text-ink/68">
            粘贴原始简历和目标 JD，生成岗位解析、匹配度评分、岗位定制简历正文、事实依据和风险检查。
          </p>
        </header>

        <ModelConfigPanel value={modelConfig} onChange={setModelConfig} />

        <section className="mb-4 rounded-lg border border-ink/10 bg-white p-4 shadow-soft">
          <p className="text-sm font-semibold text-ink">提速建议</p>
          <ul className="mt-2 grid gap-2 text-xs leading-5 text-ink/62 md:grid-cols-2">
            <li>优先粘贴 JD 文本，截图会触发视觉识别，通常会明显变慢。</li>
            <li>先看精简结果页；展开详细分析时，系统才会单独二次调用模型。</li>
            <li>真实模型最长等待 180 秒；无 API Key 或接口失败时才回退本地 fallback / mock。</li>
            <li>个人经历补充尽量写项目事实、数据、链接和负责范围，少放整段闲聊式描述。</li>
          </ul>
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <div
            onDrop={handleResumeDrop}
            onDragOver={(event) => {
              event.preventDefault();
              setActiveDropZone("resume");
            }}
            onDragLeave={() => setActiveDropZone(null)}
            onPaste={handleResumePaste}
            className={`block rounded-lg border bg-white p-4 shadow-soft transition ${
              activeDropZone === "resume" ? "border-ink bg-mint/45" : "border-ink/10"
            }`}
          >
            <span className="text-sm font-semibold text-ink">简历文本</span>
            <div className="mt-3 rounded-md border border-dashed border-ink/20 bg-paper/55 p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-ink/78">拖拽或粘贴简历文件</p>
                  <p className="mt-1 text-xs leading-5 text-ink/55">支持文本、图片、PDF；也可以点击选择文件。</p>
                </div>
              <input
                type="file"
                accept=".txt,.md,.markdown,.csv,.json,.pdf,text/plain,text/markdown,text/csv,application/json,application/pdf,image/png,image/jpeg,image/webp,image/gif"
                onChange={handleResumeFileChange}
                className="block w-full text-sm text-ink/70 file:mr-3 file:rounded-md file:border-0 file:bg-ink file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-ink/90 sm:w-auto"
              />
              </div>
              {resumeFileName ? (
                <button
                  type="button"
                  onClick={() => {
                    setResumeFile(null);
                    setResumeFileName("");
                  }}
                  className="w-fit rounded-md border border-ink/15 px-3 py-2 text-xs font-semibold text-ink/70 transition hover:bg-paper"
                >
                  清除文件
                </button>
              ) : null}
            </div>
            {resumeFileName ? <p className="mt-2 text-xs text-ink/55">已添加：{resumeFileName}</p> : null}
            {resumeFile ? (
              <div className="mt-3 rounded-md border border-ink/10 bg-paper/60 p-3">
                <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-ink/55">
                    {resumeFile.kind === "pdf" ? "已上传简历 PDF" : "已上传简历图片"}：{resumeFile.name}
                  </p>
                  {resumeFile.kind === "pdf" ? (
                    <a
                      href={resumeFile.dataUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="w-fit rounded-md border border-ink/15 px-3 py-2 text-xs font-semibold text-ink/70 transition hover:bg-white"
                    >
                      单独打开预览
                    </a>
                  ) : null}
                </div>
                {resumeFile.kind === "image" ? (
                  <>
                    {/* Local data URL previews do not need Next.js image optimization. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resumeFile.dataUrl}
                      alt="简历图片预览"
                      className="max-h-56 w-full rounded-md object-contain"
                    />
                  </>
                ) : (
                  <div className="overflow-hidden rounded-md border border-ink/10 bg-white">
                    <object
                      data={resumeFile.dataUrl}
                      type="application/pdf"
                      title="简历 PDF 预览"
                      className="h-[640px] w-full"
                    >
                      <p className="p-4 text-sm text-ink/65">
                        当前浏览器无法内嵌预览 PDF，请使用上方按钮单独打开预览。
                      </p>
                    </object>
                  </div>
                )}
              </div>
            ) : null}
            <textarea
              value={resumeText}
              onChange={(event) => setResumeText(event.target.value)}
              placeholder={resumePlaceholder}
              className="mt-3 h-80 w-full resize-y rounded-md border border-ink/12 bg-paper/60 p-4 text-sm leading-6 text-ink outline-none transition focus:border-ink/45 focus:bg-white"
            />
          </div>

          <div
            onDrop={handleJdDrop}
            onDragOver={(event) => {
              event.preventDefault();
              setActiveDropZone("jd");
            }}
            onDragLeave={() => setActiveDropZone(null)}
            onPaste={handleJdPaste}
            className={`block rounded-lg border bg-white p-4 shadow-soft transition ${
              activeDropZone === "jd" ? "border-ink bg-coral/45" : "border-ink/10"
            }`}
          >
            <span className="text-sm font-semibold text-ink">岗位 JD 文本粘贴</span>
            <div className="mt-3 rounded-md border border-dashed border-ink/20 bg-paper/55 p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-ink/78">优先把 JD 原文粘贴到下方</p>
                  <p className="mt-1 text-xs leading-5 text-ink/55">截图和 PDF 仍可作为兜底，但会增加识别和模型分析时间。</p>
                </div>
              <input
                type="file"
                accept=".txt,.md,.markdown,.csv,.json,.pdf,text/plain,text/markdown,text/csv,application/json,application/pdf,image/png,image/jpeg,image/webp,image/gif"
                onChange={handleJdFileChange}
                className="block w-full text-sm text-ink/70 file:mr-3 file:rounded-md file:border-0 file:bg-ink file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-ink/90 sm:w-auto"
              />
              </div>
              {jdFileName ? (
                <button
                  type="button"
                  onClick={() => {
                    setJdImage(null);
                    setJdFile(null);
                    setJdFileName("");
                  }}
                  className="w-fit rounded-md border border-ink/15 px-3 py-2 text-xs font-semibold text-ink/70 transition hover:bg-paper"
                >
                  清除文件
                </button>
              ) : null}
            </div>
            {jdFileName ? <p className="mt-2 text-xs text-ink/55">已添加：{jdFileName}</p> : null}
            {jdImage ? (
              <div className="mt-3 rounded-md border border-ink/10 bg-paper/60 p-3">
                <p className="mb-2 text-xs text-ink/55">已上传 JD 截图：{jdImage.name}</p>
                {/* Local data URL previews do not need Next.js image optimization. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={jdImage.dataUrl} alt="岗位 JD 截图预览" className="max-h-56 w-full rounded-md object-contain" />
              </div>
            ) : null}
            {jdFile?.kind === "pdf" ? (
              <div className="mt-3 rounded-md border border-ink/10 bg-paper/60 p-3">
                <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-ink/55">已上传 JD PDF：{jdFile.name}</p>
                  <a
                    href={jdFile.dataUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-fit rounded-md border border-ink/15 px-3 py-2 text-xs font-semibold text-ink/70 transition hover:bg-white"
                  >
                    单独打开预览
                  </a>
                </div>
                <div className="overflow-hidden rounded-md border border-ink/10 bg-white">
                  <object data={jdFile.dataUrl} type="application/pdf" title="JD PDF 预览" className="h-[420px] w-full">
                    <p className="p-4 text-sm text-ink/65">当前浏览器无法内嵌预览 PDF，请使用上方按钮单独打开预览。</p>
                  </object>
                </div>
              </div>
            ) : null}
            <textarea
              value={jdText}
              onChange={(event) => setJdText(event.target.value)}
              placeholder={jdPlaceholder}
              className="mt-3 h-80 w-full resize-y rounded-md border border-ink/12 bg-paper/60 p-4 text-sm leading-6 text-ink outline-none transition focus:border-ink/45 focus:bg-white"
            />
          </div>
        </section>

        <section
          onDrop={handlePersonalExperienceDrop}
          onDragOver={(event) => {
            event.preventDefault();
            setActiveDropZone("personal");
          }}
          onDragLeave={() => setActiveDropZone(null)}
          onPaste={handlePersonalExperiencePaste}
          className={`mt-4 rounded-lg border bg-white p-4 shadow-soft transition ${
            activeDropZone === "personal" ? "border-ink bg-mint/45" : "border-ink/10"
          }`}
        >
          <div className="flex flex-col gap-1">
            <span className="text-sm font-semibold text-ink">个人经历补充</span>
            <p className="text-xs leading-5 text-ink/55">
              请补充简历中没有写清楚的项目细节、AI 工具使用经历、作品数据、账号运营经历、项目结果、作品链接和面试可讲内容。这里的信息会用于完整度判断和定制简历，但不确定内容不会直接写成事实。
            </p>
          </div>
          <div className="mt-3 rounded-md border border-dashed border-ink/20 bg-paper/55 p-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-ink/78">拖拽或粘贴个人经历补充文件</p>
                <p className="mt-1 text-xs leading-5 text-ink/55">支持文本、图片、PDF；文字内容也可直接粘贴到下方。</p>
              </div>
              <input
                type="file"
                accept=".txt,.md,.markdown,.csv,.json,.pdf,text/plain,text/markdown,text/csv,application/json,application/pdf,image/png,image/jpeg,image/webp,image/gif"
                onChange={handlePersonalExperienceFileChange}
                className="block w-full text-sm text-ink/70 file:mr-3 file:rounded-md file:border-0 file:bg-ink file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-ink/90 sm:w-auto"
              />
            </div>
            {personalExperienceFileName ? (
              <button
                type="button"
                onClick={() => {
                  setPersonalExperienceFile(null);
                  setPersonalExperienceFileName("");
                }}
                className="w-fit rounded-md border border-ink/15 px-3 py-2 text-xs font-semibold text-ink/70 transition hover:bg-paper"
              >
                清除文件
              </button>
            ) : null}
          </div>
          {personalExperienceFileName ? <p className="mt-2 text-xs text-ink/55">已添加：{personalExperienceFileName}</p> : null}
          {personalExperienceFile?.kind === "image" ? (
            <div className="mt-3 rounded-md border border-ink/10 bg-paper/60 p-3">
              <p className="mb-2 text-xs text-ink/55">已上传个人经历补充图片：{personalExperienceFile.name}</p>
              {/* Local data URL previews do not need Next.js image optimization. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={personalExperienceFile.dataUrl} alt="个人经历补充图片预览" className="max-h-56 w-full rounded-md object-contain" />
            </div>
          ) : null}
          {personalExperienceFile?.kind === "pdf" ? (
            <div className="mt-3 rounded-md border border-ink/10 bg-paper/60 p-3">
              <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-ink/55">已上传个人经历补充 PDF：{personalExperienceFile.name}</p>
                <a
                  href={personalExperienceFile.dataUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-fit rounded-md border border-ink/15 px-3 py-2 text-xs font-semibold text-ink/70 transition hover:bg-white"
                >
                  单独打开预览
                </a>
              </div>
              <div className="overflow-hidden rounded-md border border-ink/10 bg-white">
                <object
                  data={personalExperienceFile.dataUrl}
                  type="application/pdf"
                  title="个人经历补充 PDF 预览"
                  className="h-[420px] w-full"
                >
                  <p className="p-4 text-sm text-ink/65">当前浏览器无法内嵌预览 PDF，请使用上方按钮单独打开预览。</p>
                </object>
              </div>
            </div>
          ) : null}
          <textarea
            value={personalExperience}
            onChange={(event) => setPersonalExperience(event.target.value)}
            placeholder={personalExperiencePlaceholder}
            className="mt-3 h-48 w-full resize-y rounded-md border border-ink/12 bg-paper/60 p-4 text-sm leading-6 text-ink outline-none transition focus:border-ink/45 focus:bg-white"
          />
        </section>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={isLoading}
            className="inline-flex min-h-12 items-center justify-center rounded-md bg-ink px-6 text-sm font-semibold text-white transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:bg-ink/45"
          >
            {isLoading ? "主结果生成中..." : "开始分析"}
          </button>
          {error ? <p className="text-sm font-medium text-red-700">{error}</p> : null}
        </div>

        {result ? (
          <div className="mt-8 space-y-5">
            {analyzeMeta.source ? (
              <div className="rounded-md border border-ink/10 bg-white px-4 py-3 text-sm text-ink/70">
                当前分析来源：
                <strong className="text-ink">{analyzeMeta.source === "llm" ? " LLM 真实分析" : " 本地 fallback / mock"}</strong>
                {analyzeMeta.fallbackReason ? (
                  <span className="ml-2 text-ink/55">原因：{analyzeMeta.fallbackReason}</span>
                ) : null}
              </div>
            ) : null}
            <section className="rounded-lg border border-ink/10 bg-ink p-5 text-white shadow-soft">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="text-lg font-semibold"># 匹配度结果</h2>
                  <p className="mt-2 text-3xl font-bold">{result.summaryResult.recommendation}</p>
                </div>
                <div className="text-5xl font-bold">{result.summaryResult.matchScore}</div>
              </div>
            </section>

            <ResultCard title="# 核心原因">
              <BulletList items={result.summaryResult.coreReasons} />
            </ResultCard>

            <ResultCard title="# 最应该主打的经历">
              <p>{result.summaryResult.mainExperience}</p>
            </ResultCard>

            <section className="grid gap-5 lg:grid-cols-2">
              <ResultCard title="# 最大岗位缺口">
                <BulletList items={result.summaryResult.roleGaps} />
              </ResultCard>

              <ResultCard title="# 立刻修改建议">
                <BulletList items={result.summaryResult.immediateFixes} />
              </ResultCard>
            </section>

            <ResultCard title="# 岗位定制简历正文">
              <pre className="max-h-[720px] overflow-auto whitespace-pre-wrap rounded-md border border-ink/10 bg-paper/70 p-4 font-sans text-sm leading-7 text-ink">{result.summaryResult.tailoredResume.plainText}</pre>
            </ResultCard>

            <ResultCard title="# 面试风险">
              <BulletList items={result.summaryResult.interviewRisks} />
            </ResultCard>

            {result.summaryResult.expressionRiskWarnings?.length ? (
              <ResultCard title="# 表达风险提示">
                <BulletList items={result.summaryResult.expressionRiskWarnings} />
              </ResultCard>
            ) : null}

            <details className="rounded-lg border border-ink/10 bg-white p-5 shadow-soft" onToggle={handleDetailsToggle}>
              <summary className="cursor-pointer text-lg font-semibold text-ink">
                # 详细分析
                <span className="ml-2 text-xs font-medium text-ink/50">展开后单独生成</span>
              </summary>

              <div className="mt-5 space-y-5">
                {isDetailsLoading ? (
                  <div className="rounded-md border border-ink/10 bg-paper/70 px-4 py-3 text-sm text-ink/65">
                    详细分析生成中，这一步会单独调用模型，不影响上方主结果使用。
                  </div>
                ) : null}

                {detailsMeta.source ? (
                  <div className="rounded-md border border-ink/10 bg-paper/70 px-4 py-3 text-sm text-ink/65">
                    详细分析来源：
                    <strong className="text-ink">{detailsMeta.source === "llm" ? " LLM 真实分析" : " 本地 fallback / mock"}</strong>
                    {detailsMeta.fallbackReason ? (
                      <span className="ml-2 text-ink/55">原因：{detailsMeta.fallbackReason}</span>
                    ) : null}
                  </div>
                ) : null}

                {detailsError ? <p className="text-sm font-medium text-red-700">{detailsError}</p> : null}

                {!activeDetailedAnalysis && !isDetailsLoading && !detailsError ? (
                  <div className="rounded-md border border-dashed border-ink/15 bg-paper/60 px-4 py-3 text-sm text-ink/60">
                    展开后会生成 JD 解析、完整 Rubric、能力证据映射、信息来源风险表和完整风险审查。
                  </div>
                ) : null}

                {activeDetailedAnalysis ? (
                  <>
                    <ResultCard title="# JD 解析">
                      <p>
                        <strong>岗位名称：</strong>
                        {activeDetailedAnalysis.jdAnalysis.title}
                      </p>
                      <div>
                        <strong>岗位职责</strong>
                        <BulletList items={activeDetailedAnalysis.jdAnalysis.responsibilities} />
                      </div>
                      <div>
                        <strong>必备能力</strong>
                        <BulletList items={activeDetailedAnalysis.jdAnalysis.requiredSkills} />
                      </div>
                      <div>
                        <strong>加分项</strong>
                        <BulletList items={activeDetailedAnalysis.jdAnalysis.niceToHave} />
                      </div>
                      <p>
                        <strong>高频关键词：</strong>
                        {joinItems(activeDetailedAnalysis.jdAnalysis.keywords)}
                      </p>
                      <div className="grid gap-4 md:grid-cols-2">
                        <div>
                          <strong>产品关键词</strong>
                          <BulletList items={activeDetailedAnalysis.jdAnalysis.productKeywords} />
                        </div>
                        <div>
                          <strong>技术关键词</strong>
                          <BulletList items={activeDetailedAnalysis.jdAnalysis.technicalKeywords} />
                        </div>
                        <div>
                          <strong>工具关键词</strong>
                          <BulletList items={activeDetailedAnalysis.jdAnalysis.toolKeywords} />
                        </div>
                        <div>
                          <strong>交付物关键词</strong>
                          <BulletList items={activeDetailedAnalysis.jdAnalysis.deliverableKeywords} />
                        </div>
                        <div>
                          <strong>能力关键词</strong>
                          <BulletList items={activeDetailedAnalysis.jdAnalysis.capabilityKeywords} />
                        </div>
                        <div>
                          <strong>隐含要求</strong>
                          <BulletList items={activeDetailedAnalysis.jdAnalysis.implicitRequirements} />
                        </div>
                      </div>
                      <p>
                        <strong>真正想招的人：</strong>
                        {activeDetailedAnalysis.jdAnalysis.idealCandidate}
                      </p>
                    </ResultCard>

                    <ScoreCard evaluation={activeDetailedAnalysis.rubric} />

                    <ResultCard title="# 能力证据映射">
                      <p>
                        <strong>主打项目：</strong>
                        {activeDetailedAnalysis.evidenceMapping.mainProjectToHighlight}
                      </p>
                      <div className="space-y-3">
                        {asArray(activeDetailedAnalysis.evidenceMapping.competencyEvidence).map((item) => (
                          <article key={item.competency} className="rounded-md border border-ink/10 bg-paper/60 p-4">
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                              <p className="font-semibold text-ink">{item.competency}</p>
                              <span className="w-fit rounded-full bg-white px-3 py-1 text-xs font-semibold text-ink/65">
                                {item.evidenceLevel}
                              </span>
                            </div>
                            <div className="mt-2">
                              <strong>简历证据</strong>
                              <BulletList items={item.resumeEvidence} />
                            </div>
                            <p className="mt-2">
                              <strong>判断：</strong>
                              {item.assessment}
                            </p>
                            <p className="mt-2">
                              <strong>建议：</strong>
                              {item.improvementSuggestion}
                            </p>
                          </article>
                        ))}
                      </div>
                      <div>
                        <strong>可采用内容</strong>
                        <BulletList items={activeDetailedAnalysis.evidenceMapping.strongestEvidence} />
                      </div>
                      <div>
                        <strong>建议补充 / 禁止写入</strong>
                        <BulletList items={activeDetailedAnalysis.evidenceMapping.attentionItems} />
                      </div>
                      <div>
                        <strong>可迁移能力</strong>
                        <BulletList items={activeDetailedAnalysis.evidenceMapping.transferableCapabilities} />
                      </div>
                    </ResultCard>

                    <ResultCard title="# 信息来源与表达风险表">
                      <div className="space-y-3">
                        {asArray(activeDetailedAnalysis.sourceRiskTable).map((item) => (
                          <article key={`${item.expression}-${item.status}`} className="rounded-md border border-ink/10 bg-paper/60 p-4">
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                              <p className="font-semibold text-ink">{item.expression}</p>
                              <span className="w-fit rounded-full bg-white px-3 py-1 text-xs font-semibold text-ink/65">
                                {item.source} · {item.status}
                              </span>
                            </div>
                            <p className="mt-2">{item.reason}</p>
                            <p className="mt-2 text-ink/65">安全写法：{item.safeExpression}</p>
                          </article>
                        ))}
                      </div>
                    </ResultCard>

                    <ResultCard title="# 完整风险审查">
                      <div>
                        <strong>过度包装</strong>
                        <BulletList items={activeDetailedAnalysis.fullRiskReview.overPackaging} />
                      </div>
                      <div>
                        <strong>无依据添加</strong>
                        <BulletList items={activeDetailedAnalysis.fullRiskReview.unsupportedAdditions} />
                      </div>
                      <div>
                        <strong>强表达降级</strong>
                        <BulletList items={activeDetailedAnalysis.fullRiskReview.strongExpressionDowngrades} />
                      </div>
                      <div>
                        <strong>面试追问</strong>
                        <BulletList items={activeDetailedAnalysis.fullRiskReview.interviewRisk} />
                      </div>
                      <div>
                        <strong>安全表达规则</strong>
                        <BulletList items={activeDetailedAnalysis.fullRiskReview.safeExpressionRules} />
                      </div>
                      <div>
                        <strong>已从正式简历排除</strong>
                        <BulletList items={activeDetailedAnalysis.fullRiskReview.removedFromResume} />
                      </div>
                    </ResultCard>
                  </>
                ) : null}
              </div>
            </details>
          </div>
        ) : null}
      </div>
    </main>
  );
}
