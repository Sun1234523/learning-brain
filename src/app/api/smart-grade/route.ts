import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import fs from "fs";
import path from "path";

interface Step {
  text: string;
  is_correct: boolean;
  error_type?: string;
}

interface BoundingBox {
  type: "error" | "correct";
  bbox: [number, number, number, number]; // [x, y, width, height] as % of image
  label: string;
}

interface SmartGradeResult {
  steps: Step[];
  bounding_boxes: BoundingBox[];
  summary: string;
}

// Use VL model to analyze the image
async function analyzeImage(imageBase64: string, mediaType: string): Promise<SmartGradeResult> {
  const apiKey = process.env.SILICONFLOW_API_KEY;
  if (!apiKey) throw new Error("API Key not configured");

  const baseURL = process.env.SILICONFLOW_BASE_URL || "https://api.siliconflow.cn/v1";
  const client = new OpenAI({ apiKey, baseURL });
  const dataUrl = `data:${mediaType};base64,${imageBase64}`;

  const response = await client.chat.completions.create({
    model: "Qwen/Qwen3-VL-32B-Instruct",
    max_tokens: 2048,
    messages: [{
      role: "user",
      content: [
        { type: "image_url", image_url: { url: dataUrl } },
        {
          type: "text",
          text: `你是AI批改老师。分析图片中的作业，拆解题步骤，判断对错，标注错误位置。

## ❗ 输入不可变
- text字段逐字复制图片中的原始文字，不翻译不改写
- 英文题目保持英文，中文题目保持中文
- label用中文解释

## 任务
1. 逐题拆解步骤（text=原始文字不动）
2. 判断每步对错
3. bbox用百分比[x%,y%,w%,h%]估算错误位置
4. 总结批改结果

JSON:{"steps":[{"text":"<<<原文字不动>>>","is_correct":true}],"bounding_boxes":[{"type":"error","bbox":[10,45,80,12],"label":"中文解释"}],"summary":"中文总结"}`,
        },
      ],
    }],
  });

  const raw = response.choices[0]?.message?.content?.trim() || "{}";
  console.log("[Smart Grade Raw]", raw.slice(0, 500));

  let jsonStr = raw;
  const m = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (m) jsonStr = m[1].trim();

  let parsed: Partial<SmartGradeResult>;
  try { parsed = JSON.parse(jsonStr); } catch { parsed = {}; }

  return {
    steps: ((parsed.steps || []) as unknown as Record<string, unknown>[]).map((s) => ({
      text: String(s.text || ""), is_correct: s.is_correct !== false, error_type: s.error_type ? String(s.error_type) : undefined,
    })),
    bounding_boxes: ((parsed.bounding_boxes || []) as unknown as Record<string, unknown>[]).map((b) => {
      const rawBbox = Array.isArray(b.bbox) && b.bbox.length === 4 ? (b.bbox as number[]).map(Number) : [0, 0, 0, 0];
      return {
        type: (b.type === "error" ? "error" : "correct") as "error" | "correct",
        bbox: rawBbox.map((v: number) => Math.max(0, Math.min(100, v))) as [number, number, number, number],
        label: String(b.label || ""),
      };
    }).filter((b) => b.bbox.some((v) => v > 0)),
    summary: parsed.summary || "分析完成",
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { image_url } = body;

    if (!image_url) {
      return NextResponse.json({ error: "缺少 image_url" }, { status: 400 });
    }

    // Read image from public directory
    const imagePath = path.join(process.cwd(), "public", image_url);
    if (!fs.existsSync(imagePath)) {
      return NextResponse.json({ error: "图片不存在" }, { status: 404 });
    }

    const buffer = fs.readFileSync(imagePath);
    const base64 = buffer.toString("base64");
    const ext = path.extname(imagePath).slice(1);
    const mediaType = `image/${ext === "jpg" ? "jpeg" : ext}`;

    const result = await analyzeImage(base64, mediaType);

    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    console.error("Smart grade error:", error);
    return NextResponse.json({ error: "批改失败" }, { status: 500 });
  }
}
