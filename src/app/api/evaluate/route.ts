import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { upsertMastery } from "@/lib/db";
import { getUserIdFromHeaders } from "@/lib/user";

function quickCheck(req: { student_answer: string; correct_answer: string; knowledge_point?: string }) {
  const s = req.student_answer.trim().replace(/\s+/g, ""), c = req.correct_answer.trim().replace(/\s+/g, "");
  if (s === c) return { is_correct: true, feedback: "完全正确！", knowledge_point: req.knowledge_point || "综合", mistake_type: null as string | null, suggestion: null as string | null };
  const sNums = s.match(/[-]?\d+\.?\d*/g) || [], cNums = c.match(/[-]?\d+\.?\d*/g) || [];
  if (sNums.length && cNums.length && Math.abs(parseFloat(sNums[sNums.length-1]) - parseFloat(cNums[cNums.length-1])) < 0.001)
    return { is_correct: true, feedback: "数值正确！", knowledge_point: req.knowledge_point || "综合", mistake_type: null, suggestion: null };
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const userId = getUserIdFromHeaders(request);
    const body = await request.json();
    if (!body.question || !body.student_answer || !body.correct_answer) return NextResponse.json({ error: "缺少字段" }, { status: 400 });

    const result = quickCheck(body) || await (async () => {
      const apiKey = process.env.SILICONFLOW_API_KEY;
      if (!apiKey) return { is_correct: false, feedback: "AI未配置", knowledge_point: body.knowledge_point || "综合", mistake_type: null, suggestion: null };
      const client = new OpenAI({ apiKey, baseURL: process.env.SILICONFLOW_BASE_URL || "https://api.siliconflow.cn/v1" });
      const resp = await client.chat.completions.create({
        model: "deepseek-ai/DeepSeek-V3", max_tokens: 512,
        messages: [{ role: "user", content: `批改答题。❗题目保持原语言不要翻译。题目:${body.question}，学生答案:${body.student_answer}，标准答案:${body.correct_answer}。JSON:{"is_correct":bool,"feedback":"用中文反馈","knowledge_point":"","mistake_type":"计算错误|概念错误|审题不清|null","suggestion":"中文建议|null"}` }],
      });
      const raw = resp.choices[0]?.message?.content?.trim() || "{}";
      const m = raw.match(/\{[\s\S]*\}/);
      if (m) { const p = JSON.parse(m[0]); return { is_correct: !!p.is_correct, feedback: p.feedback || "", knowledge_point: p.knowledge_point || body.knowledge_point || "综合", mistake_type: p.mistake_type || null, suggestion: p.suggestion || null }; }
      return { is_correct: false, feedback: "解析失败", knowledge_point: body.knowledge_point || "综合", mistake_type: null, suggestion: null };
    })();

    if (body.knowledge_point) upsertMastery(userId, { knowledge_point: body.knowledge_point, is_correct: result.is_correct, occurrence_delta: 1 });

    return NextResponse.json({ success: true, data: result });
  } catch (e) { console.error(e); return NextResponse.json({ error: "失败" }, { status: 500 }); }
}
