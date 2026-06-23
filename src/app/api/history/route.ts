import { NextRequest, NextResponse } from "next/server";
import { getRecentAnalyses, getRecentSessions } from "@/lib/db";
import { getUserIdFromHeaders } from "@/lib/user";

export async function GET(request: NextRequest) {
  try {
    const userId = getUserIdFromHeaders(request);
    const analyses = getRecentAnalyses(userId, 10);
    const sessions = getRecentSessions(userId, 10);
    const sessionMap = new Map(sessions.map(s => [s.id, s]));

    const records = analyses.map(a => {
      const session = sessionMap.get(a.session_id);
      return {
        id: a.id, session_id: a.session_id, created_at: a.created_at,
        wrong_questions: a.wrong_questions.map(q => `${q.question} | ${q.reason}`),
        weakness_summary: a.weakness_summary, knowledge_points: a.knowledge_points,
        model: a.model, mode: a.mode,
        source: session?.source || "unknown",
        image_url: session?.image_url || null,
      };
    });

    return NextResponse.json({ success: true, data: { records, total: records.length } });
  } catch (error) {
    console.error("History error:", error);
    return NextResponse.json({ error: "获取失败" }, { status: 500 });
  }
}
