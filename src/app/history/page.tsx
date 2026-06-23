"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Cursor, Card, Button, Title, Footer, Divider } from "animal-island-ui";
import { fetchWithUser } from "@/lib/user-client";

type HistoryItem = {
  id: string; session_id: string; created_at: string;
  wrong_questions: string[]; weakness_summary: string[];
  model: string; mode: string; image_url?: string | null;
};

export default function HistoryPage() {
  const router = useRouter();
  const [records, setRecords] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWithUser("/api/history");
      const json = await res.json();
      if (json.success) { setRecords(json.data.records); setTotal(json.data.total); }
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchHistory(); }, [fetchHistory]);

  return (
    <Cursor>
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <main style={{ flex: 1, maxWidth: 680, margin: "0 auto", padding: "40px 20px 60px", width: "100%" }}>
          <div style={{ textAlign: "center", marginBottom: 8 }}>
            <Title size="large">📚 学习成长轨迹</Title>
            <p style={{ marginTop: 12, fontSize: 15, color: "#725d42", opacity: 0.75 }}>共 {total} 条分析记录</p>
          </div>
          <Divider type="wave-yellow" />
          <div style={{ textAlign: "center", marginTop: 20, marginBottom: 16 }}>
            <a href="/"><Button type="default">🏠 返回首页</Button></a>
          </div>

          {loading && <Card style={{ marginTop: 24, textAlign: "center", padding: "40px" }}><p style={{ fontSize: 16, color: "#9a835a" }}>加载中...</p></Card>}

          {!loading && records.length === 0 && (
            <Card type="dashed" style={{ marginTop: 24, textAlign: "center", padding: "40px" }}>
              <p style={{ fontSize: 32, marginBottom: 8 }}>📭</p>
              <p style={{ fontSize: 16, color: "#725d42", fontWeight: 600 }}>暂无学习记录</p>
              <p style={{ fontSize: 13, color: "#9a835a", marginTop: 8 }}>上传作业并完成分析后，记录会出现在这里</p>
            </Card>
          )}

          {!loading && records.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 8 }}>
              {records.map((r, i) => {
                const dateStr = new Date(r.created_at).toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric" });
                const timeStr = new Date(r.created_at).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
                return (
                  <Card
                    key={r.id}
                    color={r.mode === "real" ? (i === 0 ? "app-green" : "app-blue") : (i === 0 ? "warm-peach-pink" : "default")}
                    style={{ transition: "none", cursor: "pointer" }}
                    onClick={() => router.push(`/history/${r.session_id}`)}
                  >
                    <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                      {r.image_url && (
                        <img src={r.image_url} alt="" style={{ width: 56, height: 56, borderRadius: 10, objectFit: "cover", flexShrink: 0 }} />
                      )}
                      <div style={{ flex: 1 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                          <span style={{ fontSize: 15, fontWeight: 700, color: "inherit" }}>📅 {dateStr}</span>
                          <span style={{ fontSize: 12, opacity: 0.7, marginLeft: 10 }}>🕐 {timeStr}</span>
                        </div>
                        <span style={{ fontSize: 11, padding: "2px 10px", borderRadius: 20, backgroundColor: r.mode === "real" ? "rgba(255,255,255,0.3)" : "rgba(255,200,100,0.4)", color: "#fff", fontWeight: 600 }}>{r.mode === "real" ? "🤖 AI" : "🎮 Demo"}</span>
                        <div style={{ display: "flex", gap: 24, fontSize: 14, fontWeight: 600, marginTop: 8 }}>
                          <span>❌ {r.wrong_questions.length} 道错题</span>
                          <span>📊 {r.weakness_summary.length} 个薄弱项</span>
                        </div>
                        {r.weakness_summary.length > 0 && (
                          <div style={{ marginTop: 8, padding: "8px 12px", backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 8, fontSize: 13, lineHeight: 1.6 }}>
                            {r.weakness_summary.slice(0, 3).map((w, j) => <div key={j}>• {w}</div>)}
                            {r.weakness_summary.length > 3 && <div style={{ opacity: 0.7 }}>...还有 {r.weakness_summary.length - 3} 项</div>}
                          </div>
                        )}
                        {r.model && <div style={{ marginTop: 8, fontSize: 11, opacity: 0.6 }}>🧠 {r.model}</div>}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          {!loading && records.length > 0 && (
            <div style={{ textAlign: "center", marginTop: 32 }}><a href="/"><Button type="primary">🔍 分析新作业</Button></a></div>
          )}
        </main>
        <Footer type="sea" />
      </div>
    </Cursor>
  );
}
