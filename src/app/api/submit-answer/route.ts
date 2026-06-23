import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { upsertMastery } from "@/lib/db";
import { getUserIdFromHeaders } from "@/lib/user";

interface SubmitRequest {
  user_id?: string;
  session_id: string;
  question_id?: string;
  question: string;
  answer: string;
  correct_answer: string;
  knowledge_point?: string;
}

function quickCheck(question: string, student: string, correct: string) {
  const s = student.trim().replace(/\s+/g, ""), c = correct.trim().replace(/\s+/g, "");
  if (s === c) return { correct: true, analysis: "回答正确，与标准答案完全一致！", mistake_type: null as string | null };
  const sNums = s.match(/[-]?\d+\.?\d*/g) || [], cNums = c.match(/[-]?\d+\.?\d*/g) || [];
  if (sNums.length && cNums.length && Math.abs(parseFloat(sNums[sNums.length - 1]) - parseFloat(cNums[cNums.length - 1])) < 0.001)
    return { correct: true, analysis: "数值答案正确！", mistake_type: null };
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const userId = getUserIdFromHeaders(request);
    const body: SubmitRequest = await request.json();

    if (!body.question || !body.answer || !body.correct_answer) {
      return NextResponse.json({ error: "缺少必填字段: question, answer, correct_answer" }, { status: 400 });
    }

    // Quick check first
    const quick = quickCheck(body.question, body.answer, body.correct_answer);
    let result: { correct: boolean; analysis: string; mistake_type: string | null };

    if (quick) {
      result = quick;
    } else {
      // AI evaluation
      const apiKey = process.env.SILICONFLOW_API_KEY;
      if (apiKey) {
        const client = new OpenAI({ apiKey, baseURL: process.env.SILICONFLOW_BASE_URL || "https://api.siliconflow.cn/v1" });
        const resp = await client.chat.completions.create({
          model: "deepseek-ai/DeepSeek-V3", max_tokens: 512,
          messages: [{
            role: "user",
            content: `批改答题。题目保持原语言。题目:${body.question}，学生:${body.answer}，标准:${body.correct_answer}。JSON:{"correct":bool,"analysis":"中文分析","mistake_type":"计算错误|概念错误|null"}`,
          }],
        });
        const raw = resp.choices[0]?.message?.content?.trim() || "{}";
        const m = raw.match(/\{[\s\S]*\}/);
        if (m) {
          const p = JSON.parse(m[0]);
          result = { correct: !!p.correct, analysis: p.analysis || "", mistake_type: p.mistake_type || null };
        } else {
          result = { correct: false, analysis: "批改解析失败", mistake_type: null };
        }
      } else {
        result = { correct: false, analysis: "AI未配置，无法批改", mistake_type: null };
      }
    }

    // Update mastery
    let updated_mastery: Record<string, unknown> | null = null;
    if (body.knowledge_point) {
      const m = upsertMastery(userId, {
        knowledge_point: body.knowledge_point,
        is_correct: result.correct,
        occurrence_delta: 1,
      });
      updated_mastery = {
        knowledge_point: m.knowledge_point,
        mastery: m.mastery,
        error_rate: m.error_rate,
        total_occurrences: m.total_occurrences,
      };
    }

    return NextResponse.json({
      success: true,
      data: {
        correct: result.correct,
        analysis: result.analysis,
        mistake_type: result.mistake_type,
        updated_mastery,
        session_id: body.session_id || "",
        question_id: body.question_id || "",
      },
    });
  } catch (error) {
    console.error("Submit answer error:", error);
    return NextResponse.json({ error: "提交失败" }, { status: 500 });
  }
}
