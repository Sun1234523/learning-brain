"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { Cursor, Card, Button, Title, Footer, Divider, Modal } from "animal-island-ui";
import { fetchWithUser } from "@/lib/user-client";

// Types
type WrongQuestionItem = { question: string; reason: string; knowledge_point: string };

type SessionDetail = {
  session: { id: string; user_id: string; source: string; type: string; image_url?: string | null; created_at: string };
  analysis: {
    id?: string; status?: string; message?: string;
    wrong_questions?: WrongQuestionItem[]; knowledge_points?: string[];
    weakness_summary?: string[]; learning_recommendation?: string[];
    confidence_score?: number; model?: string; mode?: string; created_at?: string;
  } | null;
  mastery: { knowledge_point: string; mastery: number; error_rate: number; total_occurrences: number; last_updated: string }[];
  total_records?: number;
};

export default function SessionDetailPage() {
  const params = useParams();
  const sessionId = params?.id as string;
  const [data, setData] = useState<SessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [smartGrade, setSmartGrade] = useState<{
    steps: { text: string; is_correct: boolean; error_type?: string }[];
    bounding_boxes: { type: "error" | "correct"; bbox: [number, number, number, number]; label: string }[];
    summary: string;
  } | null>(null);
  const [gradeLoading, setGradeLoading] = useState(false);
  const [hoverBox, setHoverBox] = useState<number | null>(null);

  const runSmartGrade = async () => {
    if (!data?.session?.image_url) return;
    setGradeLoading(true);
    try {
      const res = await fetchWithUser("/api/smart-grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image_url: data.session.image_url }),
      });
      const json = await res.json();
      if (json.success) setSmartGrade(json.data);
    } catch { /* silent */ }
    finally { setGradeLoading(false); }
  };

  useEffect(() => {
    if (!sessionId) return;
    (async () => {
      setLoading(true);
      try {
        const res = await fetchWithUser(`/api/session/${sessionId}`);
        const json = await res.json();
        if (json.success) setData(json.data);
        else setError(json.error || "加载失败");
      } catch {
        setError("网络错误");
      } finally {
        setLoading(false);
      }
    })();
  }, [sessionId]);

  return (
    <Cursor>
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <main style={{ flex: 1, maxWidth: 720, margin: "0 auto", padding: "40px 24px 60px", width: "100%" }}>
          {/* Header */}
          <div style={{ textAlign: "center", marginBottom: 8 }}>
            <Title size="large">📋 学习详情</Title>
          </div>
          <Divider type="wave-yellow" />

          <div style={{ marginTop: 16 }}>
            <a href="/history"><Button type="text" size="small">← 返回历史记录</Button></a>
          </div>

          {/* Loading */}
          {loading && (
            <Card style={{ marginTop: 24, textAlign: "center", padding: "40px" }}>
              <p style={{ fontSize: 16, color: "#9a835a" }}>加载中...</p>
            </Card>
          )}

          {/* Error */}
          {error && (
            <Card color="app-pink" style={{ marginTop: 24, textAlign: "center" }}>
              <p style={{ color: "#fff" }}>⚠️ {error}</p>
            </Card>
          )}

          {/* Detail */}
          {data && (
            <>
              {/* Session info */}
              <Card color="app-blue" style={{ marginTop: 20 }}>
                <p style={{ fontSize: 15, fontWeight: 700, color: "#fff", marginBottom: 10 }}>
                  📄 会话信息
                </p>
                <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "flex-start" }}>
                  {/* Image preview */}
                  {data.session.image_url && (
                    <div
                      style={{
                        flexShrink: 0, width: 160, height: 120, borderRadius: 12,
                        overflow: "hidden", cursor: "pointer", background: "rgba(255,255,255,0.15)",
                      }}
                      onClick={() => setModalOpen(true)}
                    >
                      <img
                        src={data.session.image_url}
                        alt="作业原图"
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    </div>
                  )}

                  {/* Meta info */}
                  <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 16px", fontSize: 13, color: "#fff", opacity: 0.9, flex: 1 }}>
                    <span>时间:</span><span>{new Date(data.session.created_at).toLocaleString("zh-CN")}</span>
                    <span>来源:</span><span>{data.session.source}</span>
                    <span>类型:</span><span>{data.session.type}</span>
                    <span>总记录:</span><span>{data.total_records ?? "-"} 条</span>
                  </div>
                </div>
              </Card>

              {/* Full-size image modal */}
              {data.session.image_url && (
                <Modal open={modalOpen} title="原始作业图片" onClose={() => setModalOpen(false)} typewriter={false}>
                  <div style={{ textAlign: "center" }}>
                    <img
                      src={data.session.image_url}
                      alt="作业原图"
                      style={{ maxWidth: "100%", maxHeight: "70vh", borderRadius: 8 }}
                    />
                  </div>
                </Modal>
              )}

              {/* Smart Grade */}
              {data.session.image_url && (
                <Card color="app-teal" style={{ marginTop: 16, transition: "none" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: smartGrade ? 14 : 0 }}>
                    <span style={{ fontSize: 15, fontWeight: 700, color: "#fff" }}>🔍 智能批改定位</span>
                    <Button type="primary" size="small" onClick={runSmartGrade} loading={gradeLoading}>
                      {smartGrade ? "重新批改" : "开始智能批改"}
                    </Button>
                  </div>

                  {smartGrade && (
                    <>
                      {/* Image with overlay boxes */}
                      <div style={{ position: "relative", display: "inline-block", width: "100%", borderRadius: 12, overflow: "hidden", marginBottom: 14 }}>
                        <img src={data.session.image_url!} alt="" style={{ width: "100%", display: "block" }} />
                        {smartGrade.bounding_boxes.map((box, i) => (
                          <div
                            key={i}
                            onMouseEnter={() => setHoverBox(i)}
                            onMouseLeave={() => setHoverBox(null)}
                            style={{
                              position: "absolute",
                              left: `${box.bbox[0]}%`,
                              top: `${box.bbox[1]}%`,
                              width: `${box.bbox[2]}%`,
                              height: `${box.bbox[3]}%`,
                              border: `3px solid ${box.type === "error" ? "#FF4444" : "#4CAF50"}`,
                              borderRadius: 4,
                              background: box.type === "error" ? "rgba(255,68,68,0.15)" : "rgba(76,175,80,0.10)",
                              cursor: "pointer",
                              zIndex: 2,
                              transition: "background 0.15s",
                            }}
                          />
                        ))}
                        {/* Hover tooltip */}
                        {hoverBox !== null && smartGrade.bounding_boxes[hoverBox] && (
                          <div style={{
                            position: "absolute",
                            left: `${Math.min(smartGrade.bounding_boxes[hoverBox].bbox[0] + smartGrade.bounding_boxes[hoverBox].bbox[2] + 1, 85)}%`,
                            top: `${smartGrade.bounding_boxes[hoverBox].bbox[1]}%`,
                            background: smartGrade.bounding_boxes[hoverBox].type === "error" ? "#FF4444" : "#4CAF50",
                            color: "#fff", padding: "8px 12px", borderRadius: 8,
                            fontSize: 12, maxWidth: 220, zIndex: 10,
                            boxShadow: "0 4px 12px rgba(0,0,0,0.3)", lineHeight: 1.5,
                          }}>
                            {smartGrade.bounding_boxes[hoverBox].label}
                          </div>
                        )}
                      </div>

                      {/* Steps breakdown */}
                      <p style={{ fontSize: 13, fontWeight: 700, color: "#fff", marginBottom: 8 }}>📝 步骤拆解</p>
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        {smartGrade.steps.map((s, i) => (
                          <div key={i} style={{
                            display: "flex", alignItems: "center", gap: 10,
                            padding: "8px 14px", borderRadius: 8,
                            background: s.is_correct ? "rgba(76,175,80,0.25)" : "rgba(255,68,68,0.25)",
                            fontSize: 13, color: "#fff",
                          }}>
                            <span style={{ fontWeight: 700, fontSize: 16 }}>
                              {s.is_correct ? "✓" : "✗"}
                            </span>
                            <span style={{ flex: 1 }}>{s.text}</span>
                            {s.error_type && (
                              <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 8, background: "rgba(255,255,255,0.25)" }}>
                                {s.error_type}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Summary */}
                      <div style={{ marginTop: 12, padding: "10px 14px", borderRadius: 8, background: "rgba(255,255,255,0.2)", fontSize: 13, color: "#fff" }}>
                        📋 {smartGrade.summary}
                      </div>
                    </>
                  )}
                </Card>
              )}

              {/* Analysis */}
              {data.analysis && !data.analysis.status && (
                <Card color="app-pink" style={{ marginTop: 16, transition: "none" }}>
                  <p style={{ fontSize: 15, fontWeight: 700, color: "#fff", marginBottom: 12 }}>
                    ❌ 错题记录 · {data.analysis.wrong_questions?.length || 0} 题
                  </p>
                  {(data.analysis.wrong_questions || []).map((q, i) => (
                    <div key={i} style={{
                      padding: "12px 14px", background: "rgba(255,255,255,0.22)",
                      borderRadius: 10, marginBottom: 8, fontSize: 14, color: "#fff", lineHeight: 1.6,
                    }}>
                      <div style={{ fontWeight: 700, marginBottom: 4 }}>📝 {q.question}</div>
                      {q.reason && <div style={{ opacity: 0.92, marginBottom: 2 }}>💡 {q.reason}</div>}
                      {q.knowledge_point && <div style={{ opacity: 0.75, fontSize: 12 }}>🏷️ {q.knowledge_point}</div>}
                    </div>
                  ))}
                  {(data.analysis.wrong_questions?.length || 0) === 0 && (
                    <p style={{ textAlign: "center", color: "#fff", fontSize: 14 }}>✅ 全部正确</p>
                  )}
                </Card>
              )}

              {/* Weakness */}
              {data.analysis && !data.analysis.status && (data.analysis.weakness_summary || []).length > 0 && (
                <Card color="app-orange" style={{ marginTop: 16, transition: "none" }}>
                  <p style={{ fontSize: 15, fontWeight: 700, color: "#fff", marginBottom: 12 }}>
                    📊 薄弱项
                  </p>
                  {data.analysis.weakness_summary!.map((w, i) => (
                    <div key={i} style={{
                      padding: "10px 14px", background: "rgba(255,255,255,0.22)",
                      borderRadius: 10, marginBottom: 6, fontSize: 14, color: "#fff",
                    }}>{w}</div>
                  ))}
                </Card>
              )}

              {/* Processing state */}
              {data.analysis?.status === "processing" && (
                <Card color="app-yellow" style={{ marginTop: 16, textAlign: "center" }}>
                  <p style={{ fontSize: 16, color: "#725d42" }}>⏳ {data.analysis.message}</p>
                </Card>
              )}

              {/* Learning recommendations */}
              {data.analysis && !data.analysis.status && (data.analysis.learning_recommendation || []).length > 0 && (
                <Card color="app-teal" style={{ marginTop: 16, transition: "none" }}>
                  <p style={{ fontSize: 15, fontWeight: 700, color: "#fff", marginBottom: 12 }}>
                    🎯 学习建议
                  </p>
                  {data.analysis.learning_recommendation!.map((r, i) => (
                    <div key={i} style={{
                      padding: "10px 14px", background: "rgba(255,255,255,0.22)",
                      borderRadius: 10, marginBottom: 6, fontSize: 14, color: "#fff",
                    }}>{i + 1}. {r}</div>
                  ))}
                </Card>
              )}

              {/* Mastery */}
              {data.mastery.length > 0 && (
                <Card style={{ marginTop: 16, transition: "none" }}>
                  <p style={{ fontSize: 15, fontWeight: 700, color: "#2D3436", marginBottom: 12 }}>
                    🧠 掌握度变化
                  </p>
                  {data.mastery.map((m) => {
                    const pct = Math.round(m.mastery * 100);
                    const color = m.mastery < 0.5 ? "#FF6B6B" : m.mastery < 0.85 ? "#FF9800" : "#4CAF50";
                    return (
                      <div key={m.knowledge_point} style={{ marginBottom: 8 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 4 }}>
                          <span style={{ fontWeight: 600, color: "#2D3436" }}>{m.knowledge_point}</span>
                          <span style={{ color }}>{pct}%</span>
                        </div>
                        <div style={{ height: 6, borderRadius: 3, background: "#F0F0F0", overflow: "hidden" }}>
                          <div style={{ height: "100%", width: `${pct}%`, background: color, borderRadius: 3 }} />
                        </div>
                      </div>
                    );
                  })}
                </Card>
              )}
            </>
          )}
        </main>
        <Footer type="sea" />
      </div>
    </Cursor>
  );
}
