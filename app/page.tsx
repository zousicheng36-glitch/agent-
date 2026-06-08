"use client";

import { ChangeEvent, ClipboardEvent, DragEvent, useEffect, useRef, useState } from "react";
import { ModelConfigPanel } from "@/components/ModelConfigPanel";
import { BulletList, ResultCard } from "@/components/ResultCard";
import { ScoreCard } from "@/components/ScoreCard";
import type { AnalyzeResponse, ModelConfig, UploadedImage, UploadedResumeFile } from "@/lib/types";

const resumePlaceholder = `示例：
教育背景：某大学 信息管理与信息系统 本科
项目经历：做过一个 AI 学习助手 Demo，使用 ChatGPT 辅助生成学习计划...
实习经历：参与内容运营，负责选题整理和数据复盘...
技能：ChatGPT、Notion、Figma、SQL 基础...`;

const jdPlaceholder = `示例：
岗位：AI 产品实习生
职责：参与 AI Agent 产品调研、Prompt 设计、Workflow 梳理、竞品分析和 Demo 验证...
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
  const [analyzeMeta, setAnalyzeMeta] = useState<{ source: string; fallbackReason: string }>({
    source: "",
    fallbackReason: ""
  });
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
    setAnalyzeMeta({ source: "", fallbackReason: "" });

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
            <span className="text-sm font-semibold text-ink">岗位 JD 文本</span>
            <div className="mt-3 rounded-md border border-dashed border-ink/20 bg-paper/55 p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-ink/78">拖拽或粘贴 JD 文件</p>
                  <p className="mt-1 text-xs leading-5 text-ink/55">支持文本、图片、PDF；文本 JD 也可直接粘贴到下方。</p>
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
            {isLoading ? "分析中..." : "开始分析"}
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
            <ResultCard title="# 岗位核心要求">
              <p>
                <strong>岗位名称：</strong>
                {result.jdAnalysis.title}
              </p>
              <div>
                <strong>岗位职责</strong>
                <BulletList items={result.jdAnalysis.responsibilities} />
              </div>
              <div>
                <strong>必备能力</strong>
                <BulletList items={result.jdAnalysis.requiredSkills} />
              </div>
              <div>
                <strong>加分项</strong>
                <BulletList items={result.jdAnalysis.niceToHave} />
              </div>
              <p>
                <strong>高频关键词：</strong>
                    {joinItems(result.jdAnalysis.keywords)}
              </p>
              <div>
                <strong>产品关键词</strong>
                <BulletList items={result.jdAnalysis.productKeywords?.length ? result.jdAnalysis.productKeywords : ["未识别"]} />
              </div>
              <div>
                <strong>技术关键词</strong>
                <BulletList items={result.jdAnalysis.technicalKeywords?.length ? result.jdAnalysis.technicalKeywords : ["未识别"]} />
              </div>
              <div>
                <strong>工具关键词</strong>
                <BulletList items={result.jdAnalysis.toolKeywords?.length ? result.jdAnalysis.toolKeywords : ["未识别"]} />
              </div>
              <div>
                <strong>交付物关键词</strong>
                <BulletList items={result.jdAnalysis.deliverableKeywords?.length ? result.jdAnalysis.deliverableKeywords : ["未识别"]} />
              </div>
              <div>
                <strong>能力关键词</strong>
                <BulletList items={result.jdAnalysis.capabilityKeywords?.length ? result.jdAnalysis.capabilityKeywords : ["未识别"]} />
              </div>
              <div>
                <strong>隐含要求</strong>
                <BulletList items={result.jdAnalysis.implicitRequirements} />
              </div>
              <p>
                <strong>真正想招的人：</strong>
                {result.jdAnalysis.idealCandidate}
              </p>
              {result.jdAnalysis.coreCompetencies?.length ? (
                <div>
                  <strong>核心能力</strong>
                  <BulletList items={result.jdAnalysis.coreCompetencies} />
                </div>
              ) : null}
              {result.jdAnalysis.secondaryCompetencies?.length ? (
                <div>
                  <strong>次要能力</strong>
                  <BulletList items={result.jdAnalysis.secondaryCompetencies} />
                </div>
              ) : null}
              {result.jdAnalysis.bonusItems?.length ? (
                <div>
                  <strong>加分项判断</strong>
                  <BulletList items={result.jdAnalysis.bonusItems} />
                </div>
              ) : null}
            </ResultCard>

            {result.resumeFactCheck ? (
              <ResultCard title="# 简历事实核对表">
                <div>
                  <strong>教育背景</strong>
                  <p>
                    学校：{result.resumeFactCheck.education.school}；专业：{result.resumeFactCheck.education.major}；学历：
                    {result.resumeFactCheck.education.degree}；时间：{result.resumeFactCheck.education.time}；排名：
                    {result.resumeFactCheck.education.ranking}；奖学金：{result.resumeFactCheck.education.scholarships}
                  </p>
                </div>
                <div>
                  <strong>项目经历</strong>
                  <div className="mt-2 space-y-3">
                    {asArray(result.resumeFactCheck.projects).map((project) => (
                      <article key={`${project.projectName}-${project.time}`} className="rounded-md border border-ink/10 bg-paper/60 p-4">
                        <p className="font-semibold text-ink">{project.projectName}</p>
                        <p className="mt-1">角色：{project.role}；时间：{project.time}</p>
                        <div className="mt-2">
                          <strong>核心动作</strong>
                          <BulletList items={project.coreActions} />
                        </div>
                        <div className="mt-2">
                          <strong>技术工具</strong>
                          <BulletList items={project.technicalTools} />
                        </div>
                        <div className="mt-2">
                          <strong>量化结果</strong>
                          <BulletList items={project.quantitativeResults} />
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
                <div>
                  <strong>专业技能</strong>
                  <p className="mt-1">技术能力：{joinItems(result.resumeFactCheck.skills?.technical) || "未识别"}</p>
                  <p>数据能力：{joinItems(result.resumeFactCheck.skills?.data) || "未识别"}</p>
                  <p>AI 能力：{joinItems(result.resumeFactCheck.skills?.ai) || "未识别"}</p>
                  <p>产品能力：{joinItems(result.resumeFactCheck.skills?.product) || "未识别"}</p>
                </div>
                <div>
                  <strong>所有量化数据</strong>
                  <BulletList items={asArray(result.resumeFactCheck.quantitativeData).length ? result.resumeFactCheck.quantitativeData : ["未识别"]} />
                </div>
                <div>
                  <strong>未引用核心项目说明</strong>
                  <BulletList
                    items={
                      asArray(result.resumeFactCheck.unreferencedCoreProjects).length
                        ? asArray(result.resumeFactCheck.unreferencedCoreProjects).map((item) => `${item.projectName}：${item.reason}`)
                        : ["无未引用核心项目，或未识别到更多项目。"]
                    }
                  />
                </div>
              </ResultCard>
            ) : null}

            {result.informationCompleteness ? (
              <ResultCard title="# 信息完整度评估">
                <div className="space-y-3">
                  {asArray(result.informationCompleteness.items).map((item) => (
                    <article key={item.experienceName} className="rounded-md border border-ink/10 bg-paper/60 p-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <p className="font-semibold text-ink">{item.experienceName}</p>
                        <span className="w-fit rounded-full bg-white px-3 py-1 text-xs font-semibold text-ink/65">
                          完整度 {item.completenessScore}/100 · 风险 {item.riskLevel}
                        </span>
                      </div>
                      <p className="mt-2">
                        <strong>是否可直接改写：</strong>
                        {item.canRewriteDirectly ? "可以" : "不建议直接改写"}
                      </p>
                      <div className="mt-2">
                        <strong>缺少信息</strong>
                        <BulletList items={item.missingInfo} />
                      </div>
                      <div className="mt-2">
                        <strong>证据来源</strong>
                        <BulletList items={item.evidenceSources} />
                      </div>
                    </article>
                  ))}
                </div>
              </ResultCard>
            ) : null}

            {result.informationCompleteness ? (
              <ResultCard title="# 需要补充的问题">
                <BulletList items={result.informationCompleteness.questionsToSupplement} />
              </ResultCard>
            ) : null}

            {result.informationCompleteness ? (
              <ResultCard title="# 可直接改写的经历">
                <BulletList items={result.informationCompleteness.directlyRewritableExperiences} />
              </ResultCard>
            ) : null}

            {result.informationCompleteness ? (
              <ResultCard title="# 不建议直接改写的经历">
                <BulletList items={result.informationCompleteness.notRecommendedForDirectRewrite} />
              </ResultCard>
            ) : null}

            <ResultCard title="# 简历核心亮点">
              <BulletList items={result.resumeAnalysis.relevantHighlights} />
              <div>
                <strong>当前表达问题</strong>
                <BulletList items={result.resumeAnalysis.expressionProblems} />
              </div>
            </ResultCard>

            <ScoreCard evaluation={result.matchEvaluation} />

            <ResultCard title="# 匹配点分析">
              <div>
                <strong>教育背景</strong>
                <BulletList items={result.resumeAnalysis.education} />
              </div>
              <div>
                <strong>技能栈</strong>
                <BulletList items={result.resumeAnalysis.skills} />
              </div>
              <div>
                <strong>项目经历</strong>
                <BulletList items={result.resumeAnalysis.projects} />
              </div>
              <div>
                <strong>实习 / 实践经历</strong>
                <BulletList items={result.resumeAnalysis.internships} />
              </div>
              <div>
                <strong>内容作品 / 账号运营经历</strong>
                <BulletList items={result.resumeAnalysis.contentOrOperations} />
              </div>
            </ResultCard>

            {result.evidenceMapping ? (
              <ResultCard title="# 能力证据映射">
                <p>
                  <strong>最应该主打的项目：</strong>
                  {result.evidenceMapping.mainProjectToHighlight}
                </p>
                <div>
                  <strong>应该弱化的项目</strong>
                  <BulletList items={result.evidenceMapping.projectsToDownplay} />
                </div>
                <div className="space-y-3">
                  {asArray(result.evidenceMapping.competencyEvidence).map((item) => (
                    <article key={item.competency} className="rounded-md border border-ink/10 bg-paper/60 p-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <p className="font-semibold text-ink">{item.competency}</p>
                        <span className="w-fit rounded-full bg-white px-3 py-1 text-xs font-semibold text-ink/65">
                          {item.evidenceLevel}
                        </span>
                      </div>
                      <p className="mt-2">
                        <strong>JD 要求：</strong>
                        {item.jdRequirement}
                      </p>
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
                  <strong>强证据能力</strong>
                  <BulletList items={result.evidenceMapping.strongestEvidence} />
                </div>
                <div>
                  <strong>只是关键词但证据不足</strong>
                  <BulletList items={result.evidenceMapping.keywordOnlyOrWeakEvidence} />
                </div>
                <div>
                  <strong>无证据核心要求</strong>
                  <BulletList items={result.evidenceMapping.noEvidenceRequirements} />
                </div>
                <div>
                  <strong>可迁移能力</strong>
                  <BulletList items={result.evidenceMapping.transferableCapabilities} />
                </div>
              </ResultCard>
            ) : null}

            <ResultCard title="# 缺口分析">
              <div>
                <strong>缺少岗位关键词</strong>
                <BulletList items={result.gapAnalysis.missingKeywords} />
              </div>
              <div>
                <strong>未充分表达的经历</strong>
                <BulletList items={result.gapAnalysis.underExpressedExperiences} />
              </div>
              <div>
                <strong>暂时无法证明的能力</strong>
                <BulletList items={result.gapAnalysis.unprovenCapabilities} />
              </div>
              <div>
                <strong>容易被追问的问题</strong>
                <BulletList items={result.gapAnalysis.likelyInterviewQuestions} />
              </div>
            </ResultCard>

            <ResultCard title="# 优先优化建议">
              <p>
                <strong>模块排序：</strong>
                  {joinItems(result.optimizationAdvice.moduleOrder, " -> ")}
              </p>
              <div>
                <strong>技能描述优化</strong>
                <BulletList items={result.optimizationAdvice.skillDescriptions} />
              </div>
              <div>
                <strong>项目经历优化</strong>
                <BulletList items={result.optimizationAdvice.projectExperience} />
              </div>
              <div>
                <strong>作品经历优化</strong>
                <BulletList items={result.optimizationAdvice.portfolioExperience} />
              </div>
              <p>
                <strong>应该突出：</strong>
                  {joinItems(result.optimizationAdvice.emphasize)}
              </p>
              <p>
                <strong>应该弱化：</strong>
                  {joinItems(result.optimizationAdvice.downplay)}
              </p>
            </ResultCard>

            {result.customizedResume ? (
              <>
                <ResultCard title="# 岗位定制简历正文">
                  <div>
                    <strong>求职意向 / 个人定位</strong>
                    <p className="mt-1">{result.customizedResume.jobIntention}</p>
                  </div>
                  <div>
                    <strong>教育背景</strong>
                    <BulletList items={result.customizedResume.education} />
                  </div>
                  <div>
                    <strong>专业技能</strong>
                    <BulletList items={result.customizedResume.skills} />
                  </div>
                  <div className="space-y-3">
                    <strong>项目经历</strong>
                    {asArray(result.customizedResume.projects).map((project) => (
                      <article key={`${project.projectName}-${project.time}`} className="rounded-md border border-ink/10 bg-paper/60 p-4">
                        <p className="font-semibold text-ink">{project.projectName}</p>
                        <p className="mt-1 text-sm text-ink/65">
                          角色：{project.role}；时间：{project.time}
                        </p>
                        <BulletList items={project.bullets} />
                      </article>
                    ))}
                  </div>
                  <div>
                    <strong>其他信息</strong>
                    <BulletList items={result.customizedResume.otherInfo} />
                  </div>
                </ResultCard>

                {result.selfAudit ? (
                  <ResultCard title="# 自我审查结果">
                    <div>
                      <strong>审查清单</strong>
                      <BulletList items={result.selfAudit.checklist} />
                    </div>
                    <div className="space-y-3">
                      {asArray(result.selfAudit.items).map((item) => (
                        <article key={item.sentence} className="rounded-md border border-ink/10 bg-paper/60 p-4">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <p className="font-semibold text-ink">{item.status}</p>
                            <span className="w-fit rounded-full bg-white px-3 py-1 text-xs font-semibold text-ink/65">
                              风险审查
                            </span>
                          </div>
                          <p className="mt-2 text-ink/80">{item.sentence}</p>
                          <p className="mt-2 text-xs text-ink/55">{item.reason}</p>
                          {item.safeVersion ? <p className="mt-2 text-sm text-ink/70">安全版本：{item.safeVersion}</p> : null}
                        </article>
                      ))}
                    </div>
                    <div>
                      <strong>可直接使用</strong>
                      <BulletList items={result.selfAudit.directlyUsableSentences} />
                    </div>
                    <div>
                      <strong>需补充证据后使用</strong>
                      <BulletList items={result.selfAudit.needEvidenceBeforeUse} />
                    </div>
                    <div>
                      <strong>已删除或降级</strong>
                      <BulletList items={result.selfAudit.removedOrDowngradedSentences} />
                    </div>
                  </ResultCard>
                ) : null}

                <ResultCard title="# 改写前后对照">
                  <div className="space-y-3">
                    {asArray(result.customizedResume.beforeAfterComparison).map((rewrite) => (
                      <article key={rewrite.originalHint} className="rounded-md border border-ink/10 bg-paper/60 p-4">
                        <p className="font-semibold text-ink">{rewrite.originalHint}</p>
                        <p className="mt-2 text-ink/80">{rewrite.rewritten}</p>
                        <p className="mt-2 text-xs text-ink/55">{rewrite.safetyNote}</p>
                      </article>
                    ))}
                  </div>
                </ResultCard>

                <ResultCard title="# 事实依据">
                  <BulletList items={result.customizedResume.factBasis} />
                </ResultCard>

                <ResultCard title="# 需用户确认后才能加入">
                  <BulletList items={result.customizedResume.confirmationNeeded} />
                </ResultCard>

                <ResultCard title="# 面试追问准备">
                  <BulletList items={result.customizedResume.interviewQuestions} />
                </ResultCard>
              </>
            ) : null}

            <ResultCard title="# 风险检查 / 风险表达替换建议">
              <div>
                <strong>过度包装</strong>
                <BulletList items={result.riskCheck.overPackaging} />
              </div>
              <div>
                <strong>关键词堆砌</strong>
                <BulletList items={result.riskCheck.keywordStuffing} />
              </div>
              <div>
                <strong>AI 味表达</strong>
                <BulletList items={result.riskCheck.aiTone} />
              </div>
              <div>
                <strong>面试问穿风险</strong>
                <BulletList items={result.riskCheck.interviewRisk} />
              </div>
              <div>
                <strong>更安全表达</strong>
                <BulletList items={result.riskCheck.saferExpressions} />
              </div>
              {result.customizedResume?.notRecommendedExpressions ? (
                <div>
                  <strong>不建议写入简历的表达</strong>
                  <BulletList items={result.customizedResume.notRecommendedExpressions} />
                </div>
              ) : null}
            </ResultCard>

            <ResultCard title="# 下一步行动建议">
              <BulletList items={result.nextActions} />
            </ResultCard>
          </div>
        ) : null}
      </div>
    </main>
  );
}
