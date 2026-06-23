import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { getAllMastery, getRecentAnalyses, createPlan } from "@/lib/db";
import { getUserIdFromHeaders } from "@/lib/user";

export async function GET(request: NextRequest) {
  try {
    const userId = getUserIdFromHeaders(request);
    const masteries = getAllMastery(userId);
    const analyses = getRecentAnalyses(userId, 5);

    if (masteries.length === 0) {
      return NextResponse.json({ success: true, data: { today_plan: ["上传第一份作业"], weekly_focus: [], priority_level: "low", generated_at: new Date().toISOString(), based_on_records: 0 } });
    }

    const weakPoints = masteries.filter(m => m.mastery < 0.5).map(m => m.knowledge_point);
    const medPoints = masteries.filter(m => m.mastery >= 0.5 && m.mastery < 0.85).map(m => m.knowledge_point);
    const strongPoints = masteries.filter(m => m.mastery >= 0.85).map(m => m.knowledge_point);
    const context = `需强化:${weakPoints.join("、")||"无"}，进行中:${medPoints.join("、")||"无"}，已掌握:${strongPoints.join("、")||"无"}。基于${analyses.length}条记录。`;

    let todayPlan: string[] = [], weeklyFocus: string[] = [], priority: "high" | "medium" | "low" = "medium";
    const apiKey = process.env.SILICONFLOW_API_KEY;
    if (apiKey) {
      try {
        const client = new OpenAI({ apiKey, baseURL: process.env.SILICONFLOW_BASE_URL || "https://api.siliconflow.cn/v1" });
        const resp = await client.chat.completions.create({
          model: "deepseek-ai/DeepSeek-V3", max_tokens: 512,
          messages: [{ role: "user", content: `生成学习计划(中文)。\n${context}\nJSON:{"today_plan":["任务"],"weekly_focus":["重点"],"priority_level":"high|medium|low"}` }],
        });
        const raw = resp.choices[0]?.message?.content?.trim() || "{}";
        const m = raw.match(/\{[\s\S]*\}/);
        if (m) { const p = JSON.parse(m[0]); todayPlan = p.today_plan || []; weeklyFocus = p.weekly_focus || []; priority = ["high","medium","low"].includes(p.priority_level) ? p.priority_level : "medium"; }
      } catch {}
    }

    if (todayPlan.length === 0) {
      todayPlan = weakPoints.length > 0 ? [`5道${weakPoints[0]}专项练习`, "订正错题"] : ["复习典型例题", "3道综合练习"];
      weeklyFocus = [...weakPoints.slice(0,2), ...medPoints.slice(0,1)];
      priority = weakPoints.length > 2 ? "high" : "medium";
    }

    const plan = createPlan({ user_id: userId, today_plan: todayPlan, weekly_focus: weeklyFocus, priority_level: priority, based_on_sessions: analyses.length });
    return NextResponse.json({ success: true, data: { today_plan: todayPlan, weekly_focus: weeklyFocus, priority_level: priority, generated_at: new Date().toISOString(), based_on_records: analyses.length, plan_id: plan.id } });
  } catch (error) {
    console.error("Plan error:", error);
    return NextResponse.json({ error: "失败" }, { status: 500 });
  }
}
