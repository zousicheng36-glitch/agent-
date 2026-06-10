import { NextResponse } from "next/server";
import { analyzeResumeDetailsWithLLM, normalizeInputForAnalysis } from "@/lib/llm-analyzer";
import { analyzeResumeDetailsWithAgent } from "@/lib/mock-analyzer";
import type { DetailedAnalyzeRequest } from "@/lib/types";

const MAX_BODY_SIZE = 10 * 1024 * 1024; // 10MB

const rateLimitWindowMs = 60_000;
const rateLimitMaxRequests = 10;
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + rateLimitWindowMs });
    return true;
  }

  if (entry.count >= rateLimitMaxRequests) {
    return false;
  }

  entry.count += 1;
  return true;
}

if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of rateLimitMap) {
      if (now > entry.resetAt) {
        rateLimitMap.delete(key);
      }
    }
  }, 60_000);
}

export async function POST(request: Request) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      ?? request.headers.get("x-real-ip")
      ?? "unknown";

    if (!checkRateLimit(ip)) {
      return NextResponse.json(
        { message: "请求过于频繁，请稍后再试。" },
        { status: 429 }
      );
    }

    const contentLength = parseInt(request.headers.get("content-length") ?? "0", 10);
    if (contentLength > MAX_BODY_SIZE) {
      return NextResponse.json(
        { message: "请求体过大，请压缩文件后重试。" },
        { status: 413 }
      );
    }

    const body = (await request.json()) as DetailedAnalyzeRequest;
    const jobDescription = body.jobDescription ?? body.jdText ?? "";
    let fallbackReason = "missing-api-key-or-empty-llm-result";

    if ((!body.resumeText?.trim() && !body.resumeFile) || (!jobDescription.trim() && !body.jdImage && !body.jdFile)) {
      return NextResponse.json(
        { message: "请提供简历文本、简历图片或简历 PDF，并提供岗位 JD 文本或 JD 文件。" },
        { status: 400 }
      );
    }

    const input = await normalizeInputForAnalysis({
      resumeText: body.resumeText?.trim() ?? "",
      jdText: jobDescription.trim(),
      personalExperience: body.personalExperience?.trim() ?? "",
      jobDescription: jobDescription.trim(),
      modelConfig: body.modelConfig,
      resumeFile: body.resumeFile,
      jdFile: body.jdFile,
      personalExperienceFile: body.personalExperienceFile,
      jdImage: body.jdImage
    });

    try {
      const detailedAnalysis = await analyzeResumeDetailsWithLLM(input, body.summaryResult);

      if (detailedAnalysis) {
        return NextResponse.json({ detailedAnalysis }, { headers: { "x-analyze-source": "llm" } });
      }
    } catch (error) {
      fallbackReason = error instanceof Error ? error.message : "unknown-llm-error";
      console.error("LLM detailed analyze failed, falling back to local mock result. Reason:", fallbackReason);
    }

    const detailedAnalysis = await analyzeResumeDetailsWithAgent(input);

    return NextResponse.json(
      { detailedAnalysis },
      {
        headers: {
          "x-analyze-source": "mock",
          "x-analyze-fallback-reason": encodeURIComponent(fallbackReason.slice(0, 300))
        }
      }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "详细分析失败，请稍后重试。";
    console.error("Detailed analyze API failed:", message);

    return NextResponse.json({ message }, { status: 500 });
  }
}
