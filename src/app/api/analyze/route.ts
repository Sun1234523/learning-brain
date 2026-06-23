import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { createSession, createAnalysis, upsertMastery } from "@/lib/db";
import { validateAIResponse } from "@/lib/validate";
import { getUserIdFromHeaders } from "@/lib/user";
import fs from "fs";
import path from "path";

interface AnalysisResult {
  subject?: string;
  wrong_questions: { question: string; reason: string; knowledge_point: string; error_type?: string }[];
  weakness_summary: string[];
  learning_recommendation: string[];
  mode: "real" | "demo";
}

const VL_MODEL = "Qwen/Qwen3-VL-32B-Instruct";
const MATH_MODEL = "deepseek-ai/DeepSeek-V3";

async function analyzeImage(imageBase64: string, mediaType: string): Promise<AnalysisResult> {
  const apiKey = process.env.SILICONFLOW_API_KEY;
  if (!apiKey) return demoResult();
  const baseURL = process.env.SILICONFLOW_BASE_URL || "https://api.siliconflow.cn/v1";
  const client = new OpenAI({ apiKey, baseURL });
  const dataUrl = `data:${mediaType};base64,${imageBase64}`;

  const s1 = await client.chat.completions.create({
    model: VL_MODEL, max_tokens: 1024,
    messages: [{ role: "user", content: [{ type: "image_url", image_url: { url: dataUrl } }, { type: "text", text: "提取题目和学生答案。返回JSON:{\"problems\":[{\"num\":1,\"question\":\"...\",\"student_answer\":\"...\"}]}" }] }],
  });
  const ocrText = s1.choices[0]?.message?.content?.trim() || "";

  const s2 = await client.chat.completions.create({
    model: MATH_MODEL, max_tokens: 2048,
    messages: [{ role: "user", content: `你是AI学习导师，不是翻译器。你的职责是讲解，不是翻译。

## ❗ 输入不可变（IMMUTABLE INPUT）
- question 字段 = 原始输入，逐字复制，禁止任何修改
- 英文题目必须保持英文，中文题目必须保持中文
- 禁止翻译、改写、转述、或修改任何一个字

## 角色定义
- 你是讲解者，不是翻译者
- 只解释，不翻译
- 输入=数据(不可动)，输出=解释(用中文)

## 学科适配
数学→严格逻辑步骤+公式验算 | 英语→语法+语义分析 | 物理→公式+单位 | 化学→方程式配平 | 生物→概念 | 历史→因果 | 地理→空间推理 | 语文→文本分析

## 错误类型
calculation_error | concept_error | reading_error | logic_error | spelling_error

## JSON格式
{
  "subject": "自动识别",
  "wrong_questions": [
    {"question": "<<< 原题逐字复制，不翻译不改写 >>>", "reason": "中文讲解+正确答案", "knowledge_point": "知识点", "error_type": "错误类型"}
  ],
  "weakness_summary": [],
  "learning_recommendation": []
}

${ocrText}` }],
  });
  const raw = s2.choices[0]?.message?.content?.trim() || "";
  const m = raw.match(/\{[\s\S]*\}/);
  const validated = validateAIResponse(m ? JSON.parse(m[0]) : {});
  return { ...validated, mode: "real" };
}

function demoResult(): AnalysisResult {
  return { wrong_questions: [], weakness_summary: ["Demo模式"], learning_recommendation: ["配置API Key启用AI分析"], mode: "demo" };
}

export async function POST(request: NextRequest) {
  try {
    const userId = getUserIdFromHeaders(request);
    const formData = await request.formData();
    const imageFile = formData.get("image");
    if (!imageFile || !(imageFile instanceof File)) return NextResponse.json({ error: "请上传图片" }, { status: 400 });
    if (imageFile.size > 10 * 1024 * 1024) return NextResponse.json({ error: "图片不超过10MB" }, { status: 400 });

    const buffer = Buffer.from(await imageFile.arrayBuffer());
    const base64 = buffer.toString("base64");

    const sessionId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    // Save image to disk
    let imageUrl: string | null = null;
    try {
      const ext = imageFile.type.split("/")[1] || "png";
      const uploadDir = path.join(process.cwd(), "public", "uploads");
      if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
      const filename = `${sessionId}.${ext}`;
      fs.writeFileSync(path.join(uploadDir, filename), buffer);
      imageUrl = `/uploads/${filename}`;
    } catch (e) { console.error("Image save failed:", e); }

    createSession({ id: sessionId, user_id: userId, source: "user_upload", type: "homework", image_url: imageUrl });

    let result: AnalysisResult;
    try { result = await analyzeImage(base64, imageFile.type); } catch { result = demoResult(); }

    const analysisId = crypto.randomUUID();
    const kps = result.wrong_questions.map(q => q.knowledge_point).filter(Boolean);
    createAnalysis({ id: analysisId, session_id: sessionId, user_id: userId, wrong_questions: result.wrong_questions, knowledge_points: kps, weakness_summary: result.weakness_summary, learning_recommendation: result.learning_recommendation, model: result.mode === "real" ? `${VL_MODEL}+${MATH_MODEL}` : "demo", mode: result.mode });

    for (const kp of kps) upsertMastery(userId, { knowledge_point: kp, is_correct: false, occurrence_delta: 1 });

    return NextResponse.json({ success: true, data: { session_id: sessionId, analysis_id: analysisId, subject: result.subject || "未知", wrong_questions: result.wrong_questions, weakness_summary: result.weakness_summary, learning_recommendation: result.learning_recommendation, mode: result.mode, meta: { file_name: imageFile.name, file_size: imageFile.size, file_type: imageFile.type, analyzed_at: new Date().toISOString(), model: result.mode === "real" ? `${VL_MODEL}+${MATH_MODEL}` : "demo" } } });
  } catch (error) {
    console.error("Analyze error:", error);
    return NextResponse.json({ error: "分析失败" }, { status: 500 });
  }
}
