import { NextRequest, NextResponse } from "next/server";
import { getSession, getRecentAnalyses, getAllMastery, getAnalysisCount } from "@/lib/db";
import { getUserIdFromHeaders } from "@/lib/user";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: sessionId } = await params;
    const userId = getUserIdFromHeaders(request);

    // Layer 1: Session
    const session = getSession(sessionId);
    if (!session) {
      return NextResponse.json({ error: "记录不存在" }, { status: 404 });
    }

    // Layer 2: Analysis — find by session_id
    const allAnalyses = getRecentAnalyses(userId, 50);
    const analysis = allAnalyses.find((a) => a.session_id === sessionId) || null;

    // Layer 3: Mastery for this user
    const allMastery = getAllMastery(userId);

    // Build response
    const detail: Record<string, unknown> = {
      session: {
        id: session.id,
        user_id: session.user_id,
        source: session.source,
        type: session.type,
        image_url: session.image_url,
        created_at: session.created_at,
      },
      analysis: analysis
        ? {
            id: analysis.id,
            wrong_questions: analysis.wrong_questions,
            knowledge_points: analysis.knowledge_points,
            weakness_summary: analysis.weakness_summary,
            learning_recommendation: analysis.learning_recommendation,
            confidence_score: analysis.confidence_score,
            model: analysis.model,
            mode: analysis.mode,
            created_at: analysis.created_at,
          }
        : {
            status: "processing",
            message: "AI 正在分析该作业，请稍候...",
          },
      mastery: allMastery.map((m) => ({
        knowledge_point: m.knowledge_point,
        mastery: m.mastery,
        error_rate: m.error_rate,
        total_occurrences: m.total_occurrences,
        last_updated: m.last_updated,
      })),
      total_records: getAnalysisCount(userId),
    };

    return NextResponse.json({ success: true, data: detail });
  } catch (error) {
    console.error("Session detail error:", error);
    return NextResponse.json({ error: "获取详情失败" }, { status: 500 });
  }
}
