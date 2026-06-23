import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { getAllMastery } from "@/lib/db";
import { getUserIdFromHeaders } from "@/lib/user";

export async function GET(request: NextRequest) {
  try {
    const userId = getUserIdFromHeaders(request);
    const masteries = getAllMastery(userId);
    if (masteries.length === 0) return NextResponse.json({ success: true, data: { adaptive_plan: [], summary: { total_points: 0, needs_improvement: 0, mastered: 0, tip: "上传作业后自动计算掌握度" }, generated_at: new Date().toISOString() } });

    const plan = masteries.map(m => {
      let action: "intensive_practice" | "normal_practice" | "review_only", difficulty: "easy" | "medium" | "hard", qc: number, pri: number;
      if (m.mastery < 0.5) { action = "intensive_practice"; difficulty = "easy"; qc = 8; pri = Math.round((0.5 - m.mastery) * 20); }
      else if (m.mastery < 0.85) { action = "normal_practice"; difficulty = "medium"; qc = 5; pri = Math.round((0.85 - m.mastery) * 10); }
      else { action = "review_only"; difficulty = "hard"; qc = 2; pri = 1; }
      return { knowledge_point: m.knowledge_point, mastery: m.mastery, action, difficulty, question_count: qc, priority: pri };
    }).sort((a, b) => b.priority - a.priority);

    const summary: Record<string, unknown> = { total_points: masteries.length, needs_improvement: masteries.filter(m => m.mastery < 0.5).length, mastered: masteries.filter(m => m.mastery >= 0.85).length };

    const apiKey = process.env.SILICONFLOW_API_KEY;
    if (apiKey) {
      try {
        const client = new OpenAI({ apiKey, baseURL: process.env.SILICONFLOW_BASE_URL || "https://api.siliconflow.cn/v1" });
        const weak = masteries.filter(m => m.mastery < 0.5).map(m => m.knowledge_point);
        const resp = await client.chat.completions.create({
          model: "deepseek-ai/DeepSeek-V3", max_tokens: 200,
          messages: [{ role: "user", content: `学习建议(中文一句话)。弱点:${weak.join("、")||"无"}。JSON:{"tip":"建议..."}` }],
        });
        const raw = resp.choices[0]?.message?.content?.trim() || "";
        const m = raw.match(/\{[\s\S]*\}/);
        if (m) { const p = JSON.parse(m[0]); if (p.tip) summary.tip = p.tip; }
      } catch {}
    }

    return NextResponse.json({ success: true, data: { adaptive_plan: plan, summary, generated_at: new Date().toISOString() } });
  } catch (error) {
    console.error("Adaptive error:", error);
    return NextResponse.json({ error: "失败" }, { status: 500 });
  }
}
