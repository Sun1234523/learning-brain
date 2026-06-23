import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { getAllMastery, getRecentAnalyses, getMastery, getPracticeCache, setPracticeCache, cleanOldPracticeCache } from "@/lib/db";
import { getUserIdFromHeaders } from "@/lib/user";

async function genQuestions(context: string, count = 5): Promise<unknown[]> {
  const apiKey = process.env.SILICONFLOW_API_KEY;
  if (!apiKey) return [];
  const client = new OpenAI({ apiKey, baseURL: process.env.SILICONFLOW_BASE_URL || "https://api.siliconflow.cn/v1" });
  const resp = await client.chat.completions.create({
    model: "deepseek-ai/DeepSeek-V3", max_tokens: 2048,
    messages: [{ role: "user", content: `生成${count}道练习题，难度递进(基础→进阶→挑战)。

❗ IMMUTABLE语言规则（违反即为失败）：
1. knowledge_point是英文单词（如Present Perfect, Calculus, Newton's Law）→ question必须全英文，answer用中文
2. knowledge_point是中文（如配方法、分数加法、函数、物理）→ question必须全中文（包括题目描述），answer用中文
3. 不允许混用：中文知识点不得出英文题，英文知识点不得出中文题
4. 数学公式符号(x²,=,+)是中性的，但题目描述文字必须与知识点同语言

示例：
- 知识点"配方法" → "用配方法解方程：x²+6x-7=0" ✅
- 知识点"配方法" → "Solve by completing the square: x²+6x-7=0" ❌

${context}

JSON:{"practice_questions":[{"question":"题目文字与知识点同语言","answer":"中文解答","knowledge_point":"知识点","difficulty":"easy|medium|hard"}]}` }],
  });
  const raw = resp.choices[0]?.message?.content?.trim() || "{}";
  const m = raw.match(/\{[\s\S]*\}/);
  return m ? (JSON.parse(m[0]).practice_questions || []) : [];
}

export async function GET(request: NextRequest) {
  try {
    const userId = getUserIdFromHeaders(request);
    const masteries = getAllMastery(userId);
    if (masteries.length === 0) return NextResponse.json({ success: true, data: { practice_questions: [], generated_at: new Date().toISOString(), based_on_records: 0 } });
    const ctx = masteries.sort((a, b) => a.mastery - b.mastery).slice(0, 6).map(m => `${m.knowledge_point}(${Math.round(m.mastery*100)}%)`).join("、");
    const analyses = getRecentAnalyses(userId, 5);
    const questions = await genQuestions(`薄弱点:${ctx}。基于${analyses.length}条记录。`);
    return NextResponse.json({ success: true, data: { practice_questions: questions, generated_at: new Date().toISOString(), based_on_records: analyses.length } });
  } catch (e) { console.error(e); return NextResponse.json({ error: "失败" }, { status: 500 }); }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { knowledge_point, difficulty = "medium", count = 5 } = body;
    if (!knowledge_point) return NextResponse.json({ error: "缺少knowledge_point" }, { status: 400 });

    const today = new Date().toISOString().slice(0, 10);
    const cacheKey = `${today}::${knowledge_point}::${difficulty}`;
    const cached = getPracticeCache(cacheKey);
    if (cached && Array.isArray(cached) && cached.length > 0) {
      return NextResponse.json({ success: true, data: { knowledge_point, practice_questions: cached, generated_at: new Date().toISOString(), cached: true } });
    }

    const userId = getUserIdFromHeaders(request);
    const m = getMastery(userId, knowledge_point);
    const ctx = `知识点:${knowledge_point}，掌握度:${m?Math.round(m.mastery*100):50}%，难度:${difficulty}，出题:基础2→进阶2→挑战1`;
    const questions = await genQuestions(ctx, count);
    if (questions.length > 0) { setPracticeCache(cacheKey, questions); cleanOldPracticeCache(); }

    return NextResponse.json({ success: true, data: { knowledge_point, practice_questions: questions, generated_at: new Date().toISOString(), cached: false } });
  } catch (e) { console.error(e); return NextResponse.json({ error: "失败" }, { status: 500 }); }
}
