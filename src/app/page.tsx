"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { Cursor, Card, Button, Title, Footer, Divider, Loading, Icon } from "animal-island-ui";
import { fetchWithUser } from "@/lib/user-client";

type WrongQuestionItem = { question: string; reason: string; knowledge_point: string };
type AnalysisData = { subject?: string; wrong_questions: WrongQuestionItem[]; weakness_summary: string[]; learning_recommendation: string[]; mode: "real" | "demo"; meta: { file_name: string; file_size: number; file_type: string; analyzed_at: string; model: string } };
type PlanData = { today_plan: string[]; weekly_focus: string[]; priority_level: string; based_on_records: number };
type PracticeQuestion = { question: string; answer: string; knowledge_point: string; difficulty: string };
type PracticeData = { practice_questions: PracticeQuestion[]; based_on_records: number };
type AdaptiveAction = { knowledge_point: string; mastery: number; action: string; difficulty: string; question_count: number; priority: number };
type AdaptivePlanData = { adaptive_plan: AdaptiveAction[]; summary: { total_points: number; needs_improvement: number; mastered: number; tip?: string } };
type EvalResult = { is_correct: boolean; feedback: string; knowledge_point: string; mistake_type: string | null; suggestion: string | null };
type TabKey = "home" | "upload" | "practice" | "history" | "brain";

function formatFileSize(b: number) { return b < 1024 ? `${b}B` : b < 1048576 ? `${(b/1024).toFixed(1)}KB` : `${(b/1048576).toFixed(1)}MB`; }

const TABS: { key: TabKey; icon: string; label: string }[] = [
  { key: "home", icon: "🏠", label: "首页" }, { key: "upload", icon: "📤", label: "上传批改" },
  { key: "practice", icon: "✏️", label: "练习" }, { key: "history", icon: "📚", label: "记录" },
  { key: "brain", icon: "🧠", label: "学习大脑" },
];

export default function Home() {
  const [tab, setTab] = useState<TabKey>("home");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisData | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [plan, setPlan] = useState<PlanData | null>(null);
  const [practice, setPractice] = useState<PracticeData | null>(null);
  const [adaptive, setAdaptive] = useState<AdaptivePlanData | null>(null);
  const [history, setHistory] = useState<{ id: string; session_id: string; created_at: string; wrong_questions: string[]; weakness_summary: string[]; mode: string }[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const fetchAll = useCallback(() => {
    fetchWithUser("/api/history").then(r => r.json()).then(j => j.success && setHistory(j.data.records)).catch(() => {});
    fetchWithUser("/api/plan").then(r => r.json()).then(j => j.success && setPlan(j.data)).catch(() => {});
    fetchWithUser("/api/practice").then(r => r.json()).then(j => j.success && setPractice(j.data)).catch(() => {});
    fetchWithUser("/api/adaptive-plan").then(r => r.json()).then(j => j.success && setAdaptive(j.data)).catch(() => {});
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const handleFile = useCallback(async (file: File) => {
    setSelectedFile(file); setResult(null); setErrorMsg(""); setAnalyzing(true);
    const r = new FileReader(); r.onload = () => setPreview(r.result as string); r.readAsDataURL(file);
    try {
      const fd = new FormData(); fd.append("image", file);
      const res = await fetchWithUser("/api/analyze", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || "失败");
      setResult(json.data); setTab("upload");
    } catch (e) { setErrorMsg(e instanceof Error ? e.message : "错误"); }
    finally { setAnalyzing(false); fetchAll(); }
  }, []);

  const reset = () => { setSelectedFile(null); setPreview(null); setResult(null); setErrorMsg(""); setAnalyzing(false); };

  return (
    <Cursor>
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <div style={{ textAlign: "center", padding: "32px 20px 0" }}>
          <Title size="large">AI 作业分析系统</Title>
          <p style={{ marginTop: 4, fontSize: 14, color: "#9a835a" }}>拍照上传 · AI 批改 · 智能出题 · 学习大脑</p>
        </div>

        {/* Tab bar */}
        <div style={{ display: "flex", justifyContent: "center", gap: 4, padding: "14px 16px 10px" }}>
          {TABS.map(t => {
            const on = tab === t.key;
            return (
              <div key={t.key} onClick={() => setTab(t.key)} style={{
                display: "flex", alignItems: "center", gap: 5, padding: "8px 16px", borderRadius: 24,
                cursor: "pointer", fontSize: 13, fontWeight: on ? 700 : 500,
                background: on ? "#19c8b9" : "transparent",
                color: on ? "#fff" : "#725d42", transition: "all 0.15s",
              }}>{t.icon} {t.label}</div>
            );
          })}
        </div>
        <Divider type="wave-yellow" />

        <main style={{ flex: 1, maxWidth: 720, margin: "0 auto", padding: "20px 24px 60px", width: "100%" }}>
          <input ref={fileInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
          <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />

          {/* ===== HOME ===== */}
          {tab === "home" && (<div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px,1fr))", gap: 12 }}>
              <Card><div style={{ textAlign: "center", padding: "8px 0" }}><p style={{ fontSize: 32, fontWeight: 700, color: "#19c8b9", margin: 0 }}>{history.length}</p><p style={{ fontSize: 12, color: "#9a835a", margin: "4px 0 0" }}>分析次数</p></div></Card>
              <Card color="app-pink"><div style={{ textAlign: "center", padding: "8px 0" }}><p style={{ fontSize: 32, fontWeight: 700, color: "#fff", margin: 0 }}>{adaptive?.summary?.needs_improvement ?? 0}</p><p style={{ fontSize: 12, color: "#fff", opacity: 0.8, margin: "4px 0 0" }}>待强化</p></div></Card>
              <Card color="app-green"><div style={{ textAlign: "center", padding: "8px 0" }}><p style={{ fontSize: 32, fontWeight: 700, color: "#fff", margin: 0 }}>{adaptive?.summary?.mastered ?? 0}</p><p style={{ fontSize: 12, color: "#fff", opacity: 0.8, margin: "4px 0 0" }}>已掌握</p></div></Card>
            </div>

            {plan && (
              <Card color="app-yellow">
                <p style={{ fontSize: 15, fontWeight: 700, color: "#725d42", marginBottom: 10 }}>📅 今日学习计划</p>
                {plan.today_plan.map((t, i) => (<div key={i} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", background: "rgba(255,255,255,0.4)", borderRadius: 8, fontSize: 14, color: "#725d42", marginBottom: 6 }}><input type="checkbox" style={{ width: 16, height: 16, accentColor: "#19c8b9" }} /> {t}</div>))}
              </Card>
            )}

            {(() => { const tip = (adaptive?.summary as unknown as Record<string,unknown>)?.tip; return tip && typeof tip === "string" ? <Card style={{ background: "#FFFDE7" }}><p style={{ fontSize: 13, color: "#F57F17", margin: 0, lineHeight: 1.6 }}>💡 {tip}</p></Card> : null; })()}

            {history.length > 0 && (<>
              <p style={{ fontSize: 15, fontWeight: 700, color: "#725d42", margin: "4px 0 0" }}>最近记录</p>
              {history.slice(0, 3).map(r => (<Card key={r.id} style={{ cursor: "pointer" }} onClick={() => window.open(`/history/${r.session_id}`, "_self")}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, color: "#725d42" }}><span>🕐 {new Date(r.created_at).toLocaleString("zh-CN")}</span><span>❌{r.wrong_questions.length}题 📊{r.weakness_summary.length}项</span></div></Card>))}
              <div style={{ textAlign: "center" }}><a href="/history"><Button type="text" size="small">查看全部 →</Button></a></div>
            </>)}
          </div>)}

          {/* ===== UPLOAD ===== */}
          {tab === "upload" && (<div style={{ maxWidth: 520, margin: "0 auto" }}>
            {!analyzing && !result && !errorMsg && (
              <Card type="dashed" style={{ textAlign: "center", padding: "48px 32px", marginTop: 20 }}>
                <Icon name="icon-camera" size={52} bounce />
                <p style={{ marginTop: 16, fontSize: 16, fontWeight: 600, color: "#725d42" }}>上传作业图片，即时批改</p>
                <p style={{ marginTop: 6, fontSize: 13, color: "#9a835a" }}>拍照或选择图片，自动开始分析</p>
                <div style={{ display: "flex", gap: 12, justifyContent: "center", marginTop: 20 }}>
                  <Button type="primary" size="large" onClick={() => cameraInputRef.current?.click()}>📷 拍照上传</Button>
                  <Button type="dashed" size="large" onClick={() => fileInputRef.current?.click()}>📁 相册上传</Button>
                </div>
              </Card>
            )}

            {analyzing && (
              <Card color="app-teal" style={{ marginTop: 20, textAlign: "center", padding: "32px" }}>
                <p style={{ fontSize: 17, fontWeight: 700, color: "#fff" }}>AI 正在批改作业...</p>
                {preview && <img src={preview} alt="" style={{ maxWidth: 180, maxHeight: 120, borderRadius: 12, objectFit: "contain", marginTop: 16 }} />}
                <p style={{ marginTop: 8, fontSize: 13, color: "#fff", opacity: 0.8 }}>{selectedFile?.name}</p>
                <Loading active />
              </Card>
            )}

            {errorMsg && (<Card color="app-pink" style={{ marginTop: 20, textAlign: "center" }}><p style={{ color: "#fff", fontWeight: 700 }}>⚠️ {errorMsg}</p><div style={{ display: "flex", gap: 12, justifyContent: "center", marginTop: 12 }}><Button type="primary" onClick={() => cameraInputRef.current?.click()}>📷 重拍</Button><Button type="dashed" onClick={() => fileInputRef.current?.click()}>📁 重选</Button></div></Card>)}

            {result && (<div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <Card style={{ padding: "12px 20px" }}><div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px", fontSize: 13, color: "#725d42" }}><span>📄 {result.meta.file_name}</span><span>📦 {formatFileSize(result.meta.file_size)}</span><span>🕐 {new Date(result.meta.analyzed_at).toLocaleTimeString("zh-CN")}</span>{result.subject && <span style={{ padding: "2px 8px", borderRadius: 10, background: "#E8F5E9", color: "#2E7D32", fontWeight: 600 }}>{result.subject}</span>}<span style={{ marginLeft: "auto", padding: "2px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700, background: result.mode === "real" ? "rgba(25,200,185,0.2)" : "rgba(255,152,0,0.2)", color: result.mode === "real" ? "#00695C" : "#E65100" }}>{result.mode === "real" ? "🤖 AI分析" : "🎮 Demo"}</span></div></Card>
              <Card color="app-pink"><p style={{ fontSize: 16, fontWeight: 700, color: "#fff", marginBottom: 12 }}>❌ 错题记录 · {result.wrong_questions.length} 题</p>{result.wrong_questions.length === 0 ? <p style={{ color: "#fff", textAlign: "center", fontSize: 14 }}>✅ 全部正确！</p> : result.wrong_questions.map((q, i) => (<div key={i} style={{ padding: "12px 14px", background: "rgba(255,255,255,0.2)", borderRadius: 10, marginBottom: 8, color: "#fff", fontSize: 14, lineHeight: 1.6 }}><div style={{ fontWeight: 700, marginBottom: 4 }}>{q.question}</div>{q.reason && <div style={{ opacity: 0.9 }}>💡 {q.reason}</div>}{q.knowledge_point && <div style={{ opacity: 0.7, fontSize: 12, marginTop: 4 }}>🏷️ {q.knowledge_point}</div>}</div>))}</Card>
              {result.weakness_summary.length > 0 && (<Card color="app-orange"><p style={{ fontSize: 16, fontWeight: 700, color: "#fff", marginBottom: 10 }}>📊 薄弱项 · {result.weakness_summary.length} 项</p>{result.weakness_summary.map((w, i) => <div key={i} style={{ padding: "8px 12px", background: "rgba(255,255,255,0.2)", borderRadius: 8, marginBottom: 6, color: "#fff", fontSize: 13 }}>{w}</div>)}</Card>)}
              {result.learning_recommendation?.length > 0 && (<Card color="app-teal"><p style={{ fontSize: 16, fontWeight: 700, color: "#fff", marginBottom: 10 }}>🎯 学习建议 · {result.learning_recommendation.length} 条</p>{result.learning_recommendation.map((r, i) => <div key={i} style={{ padding: "8px 12px", background: "rgba(255,255,255,0.2)", borderRadius: 8, marginBottom: 6, color: "#fff", fontSize: 13 }}>{i + 1}. {r}</div>)}</Card>)}
              <div style={{ textAlign: "center" }}><Button type="primary" onClick={reset}>🔄 分析新作业</Button></div>
            </div>)}
          </div>)}

          {/* ===== PRACTICE ===== */}
          {tab === "practice" && (<div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 600, margin: "0 auto" }}>
            <PracticeCard data={practice} />
            <AdaptivePracticeCard data={adaptive} />
            {!practice && !adaptive && <Card type="dashed" style={{ textAlign: "center", padding: "40px" }}><p style={{ fontSize: 15, fontWeight: 600, color: "#725d42" }}>暂无练习题</p><p style={{ fontSize: 13, color: "#9a835a", marginTop: 4 }}>先上传作业分析，系统会自动生成针对性练习</p></Card>}
          </div>)}

          {/* ===== HISTORY ===== */}
          {tab === "history" && (<div>
            <div style={{ textAlign: "center", marginBottom: 16 }}><Title size="large">📚 学习记录</Title></div>
            {history.length === 0 ? <Card type="dashed" style={{ textAlign: "center", padding: "40px" }}><p style={{ fontSize: 15, fontWeight: 600, color: "#725d42" }}>暂无记录</p></Card> : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {history.map((r, i) => (<Card key={r.id} color={r.mode === "real" ? (i === 0 ? "app-green" : "app-blue") : "warm-peach-pink"} style={{ cursor: "pointer" }} onClick={() => window.open(`/history/${r.session_id}`, "_self")}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}><span style={{ fontSize: 13, color: "#fff", fontWeight: 600 }}>🕐 {new Date(r.created_at).toLocaleString("zh-CN")}</span><span style={{ fontSize: 13, color: "#fff" }}>❌{r.wrong_questions.length}题 📊{r.weakness_summary.length}项</span><span style={{ padding: "2px 8px", borderRadius: 12, fontSize: 10, fontWeight: 600, background: "rgba(255,255,255,0.3)", color: "#fff" }}>{r.mode === "real" ? "🤖AI" : "Demo"}</span></div></Card>))}
                <div style={{ textAlign: "center", marginTop: 8 }}><a href="/history"><Button type="text" size="small">查看全部 →</Button></a></div>
              </div>
            )}
          </div>)}

          {/* ===== BRAIN ===== */}
          {tab === "brain" && (<div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 600, margin: "0 auto" }}>
            <div style={{ textAlign: "center" }}><Title size="large">🧠 学习大脑</Title><p style={{ marginTop: 4, fontSize: 13, color: "#9a835a" }}>知识点掌握度深度分析</p></div>
            {adaptive && adaptive.adaptive_plan.length > 0 ? (<>
              {/* Mastery summary grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
                <Card color="app-pink"><div style={{ textAlign: "center", padding: "4px 0" }}><p style={{ fontSize: 28, fontWeight: 700, color: "#fff", margin: 0 }}>{adaptive.summary.needs_improvement}</p><p style={{ fontSize: 11, color: "#fff", opacity: 0.8, margin: "2px 0 0" }}>需强化</p></div></Card>
                <Card color="app-yellow"><div style={{ textAlign: "center", padding: "4px 0" }}><p style={{ fontSize: 28, fontWeight: 700, color: "#725d42", margin: 0 }}>{adaptive.summary.total_points - adaptive.summary.needs_improvement - adaptive.summary.mastered}</p><p style={{ fontSize: 11, color: "#725d42", opacity: 0.8, margin: "2px 0 0" }}>进行中</p></div></Card>
                <Card color="app-green"><div style={{ textAlign: "center", padding: "4px 0" }}><p style={{ fontSize: 28, fontWeight: 700, color: "#fff", margin: 0 }}>{adaptive.summary.mastered}</p><p style={{ fontSize: 11, color: "#fff", opacity: 0.8, margin: "2px 0 0" }}>已掌握</p></div></Card>
              </div>

              {/* Knowledge graph — mastery bars with details */}
              <Card>
                <p style={{ fontSize: 15, fontWeight: 700, color: "#725d42", marginBottom: 14 }}>📊 知识图谱</p>
                {adaptive.adaptive_plan
                  .sort((a, b) => a.mastery - b.mastery)
                  .map((item, i) => {
                    const pct = Math.round(item.mastery * 100);
                    const level = item.mastery < 0.5 ? "weak" : item.mastery < 0.85 ? "medium" : "strong";
                    const levelLabel = level === "weak" ? "弱" : level === "medium" ? "中" : "强";
                    const levelColor = level === "weak" ? "#fc736d" : level === "medium" ? "#f7cd67" : "#19c8b9";
                    const barWidth = Math.max(pct, 8);
                    return (
                      <div key={i} style={{ marginBottom: 12, padding: "10px 14px", background: "#faf8f2", borderRadius: 10 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontSize: 14, fontWeight: 600, color: "#725d42" }}>{item.knowledge_point}</span>
                            <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 8, background: level === "weak" ? "#FCE4EC" : level === "medium" ? "#FFF3E0" : "#E8F5E9", color: levelColor, fontWeight: 600 }}>{levelLabel}</span>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <span style={{ fontSize: 11, color: "#9a835a" }}>优先级 #{item.priority} · {item.question_count}题</span>
                            <span style={{ fontSize: 14, fontWeight: 700, color: levelColor }}>{pct}%</span>
                          </div>
                        </div>
                        <div style={{ height: 10, borderRadius: 5, background: "#f0ece2", overflow: "hidden" }}>
                          <div style={{ height: "100%", width: `${barWidth}%`, background: `linear-gradient(90deg, ${levelColor}cc, ${levelColor})`, borderRadius: 5, transition: "width 0.6s ease" }} />
                        </div>
                      </div>
                    );
                  })}
              </Card>

              {/* AI deep insight */}
              {(() => { const tip = (adaptive.summary as unknown as Record<string,unknown>)?.tip; return tip && typeof tip === "string" ? <Card style={{ background: "#F0FAF8", border: "1px solid #B2DFDB" }}><p style={{ fontSize: 13, color: "#00695C", margin: 0, lineHeight: 1.7 }}>🧠 <strong>AI 深度分析：</strong>{tip}</p></Card> : null; })()}

              {/* Growth trend */}
              <Card>
                <p style={{ fontSize: 14, fontWeight: 700, color: "#725d42", marginBottom: 10 }}>📈 掌握度趋势</p>
                <div style={{ display: "flex", justifyContent: "space-around", alignItems: "flex-end", gap: 6, height: 100, padding: "8px 0" }}>
                  {adaptive.adaptive_plan.slice(0, 8).map((item, i) => {
                    const pct = Math.round(item.mastery * 100);
                    const barH = Math.max(pct * 0.7, 12);
                    const barC = item.mastery < 0.5 ? "#fc736d" : item.mastery < 0.85 ? "#f7cd67" : "#19c8b9";
                    return (
                      <div key={i} style={{ textAlign: "center", flex: 1 }}>
                        <div style={{ height: `${barH}px`, background: `linear-gradient(180deg, ${barC}, ${barC}44)`, borderRadius: "4px 4px 0 0", width: "100%", maxWidth: 36, margin: "0 auto" }} />
                        <p style={{ fontSize: 9, color: "#9a835a", margin: "4px 0 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.knowledge_point.slice(0, 4)}</p>
                      </div>
                    );
                  })}
                </div>
                <p style={{ fontSize: 10, color: "#B2BEC3", marginTop: 4, textAlign: "center" }}>柱状高度 = 知识点掌握度</p>
              </Card>
            </>) : (
              <Card type="dashed" style={{ textAlign: "center", padding: "40px" }}><p style={{ fontSize: 15, fontWeight: 600, color: "#725d42" }}>学习大脑正在成长中</p><p style={{ fontSize: 12, color: "#9a835a", marginTop: 4 }}>完成作业分析后，系统会构建知识图谱</p></Card>
            )}
          </div>)}
        </main>
        <Footer type="sea" />
      </div>
    </Cursor>
  );
}

// ===== Sub-components =====

function PracticeCard({ data }: { data: PracticeData | null }) {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [evals, setEvals] = useState<Record<number, EvalResult>>({});
  const [sub, setSub] = useState<Record<number, boolean>>({});
  if (!data?.practice_questions?.length) return null;

  const submit = async (i: number, q: PracticeQuestion) => {
    const a = answers[i]?.trim(); if (!a) return;
    setSub(p => ({ ...p, [i]: true }));
    try { const r = await fetchWithUser("/api/submit-answer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session_id: "", question: q.question, answer: a, correct_answer: q.answer, knowledge_point: q.knowledge_point }) }); const j = await r.json(); if (j.success) setEvals(p => ({ ...p, [i]: { is_correct: j.data.correct, feedback: j.data.analysis, knowledge_point: q.knowledge_point, mistake_type: j.data.mistake_type, suggestion: null } })); } catch {}
    finally { setSub(p => ({ ...p, [i]: false })); }
  };

  return (<Card color="app-teal"><p style={{ fontSize: 16, fontWeight: 700, color: "#fff", marginBottom: 12 }}>✏️ 错题练习 · {data.practice_questions.length} 题</p>
    {Object.keys(evals).length > 0 && <div style={{ marginBottom: 12, padding: "8px 14px", borderRadius: 10, background: "rgba(255,255,255,0.2)", display: "flex", gap: 20, fontSize: 13, color: "#fff", fontWeight: 600 }}><span>✅{Object.values(evals).filter(e => e.is_correct).length}</span><span>❌{Object.values(evals).filter(e => !e.is_correct).length}</span><span>📝{data.practice_questions.length - Object.keys(evals).length}</span></div>}
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>{data.practice_questions.map((q, i) => { const ev = evals[i]; return (<div key={i} style={{ padding: "12px 14px", background: ev ? (ev.is_correct ? "rgba(46,125,50,0.3)" : "rgba(198,40,40,0.3)") : "rgba(255,255,255,0.2)", borderRadius: 10 }}><div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}><span style={{ width: 24, height: 24, borderRadius: "50%", background: ev ? (ev.is_correct ? "#4CAF50" : "#F44336") : "rgba(255,255,255,0.35)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: "#fff", flexShrink: 0 }}>{ev ? (ev.is_correct ? "✓" : "✗") : i + 1}</span><span style={{ fontSize: 11, color: "#fff", opacity: 0.7 }}>{q.knowledge_point}</span></div><p style={{ fontSize: 14, color: "#fff", lineHeight: 1.55, margin: "0 0 6px" }}>{q.question}</p>{ev && <div style={{ marginBottom: 6, fontSize: 13, color: "#fff", background: "rgba(0,0,0,0.15)", padding: "6px 10px", borderRadius: 6 }}>{ev.feedback}</div>}{!ev && <div style={{ display: "flex", gap: 8 }}><input type="text" placeholder="输入答案..." value={answers[i] || ""} onChange={e => setAnswers(p => ({ ...p, [i]: e.target.value }))} onKeyDown={e => { if (e.key === "Enter") submit(i, q); }} style={{ flex: 1, padding: "8px 14px", borderRadius: 8, border: "none", fontSize: 14, outline: "none", background: "rgba(255,255,255,0.9)", color: "#2D3436" }} /><Button type="primary" size="small" onClick={() => submit(i, q)} loading={sub[i]} disabled={!answers[i]?.trim()}>提交</Button></div>}</div>); })}</div></Card>);
}

function AdaptivePracticeCard({ data }: { data: AdaptivePlanData | null }) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [cache, setCache] = useState<Record<string, PracticeQuestion[]>>({});
  const [loading, setLoading] = useState<Set<string>>(new Set());
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [evals, setEvals] = useState<Record<string, EvalResult>>({});
  const [sub, setSub] = useState<Record<string, boolean>>({});
  if (!data?.adaptive_plan?.length) return null;
  const today = new Date().toISOString().slice(0, 10);

  const toggle = async (item: AdaptiveAction) => { const ck = `${today}::${item.knowledge_point}`; setExpanded(p => { const n = new Set(p); if (n.has(ck)) { n.delete(ck); return n; } n.add(ck); if (!cache[ck]) { setLoading(s => new Set(s).add(ck)); fetchQ(item, ck); } return n; }); };
  const fetchQ = async (item: AdaptiveAction, ck: string) => { try { const r = await fetchWithUser("/api/practice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ knowledge_point: item.knowledge_point, difficulty: item.difficulty, count: item.question_count }) }); const j = await r.json(); if (j.success) setCache(p => ({ ...p, [ck]: j.data.practice_questions || [] })); } catch {} finally { setLoading(s => { const n = new Set(s); n.delete(ck); return n; }); } };

  return (<Card><p style={{ fontSize: 16, fontWeight: 700, color: "#725d42", marginBottom: 12 }}>🧠 专项练习 · {data.summary.mastered}/{data.summary.total_points} 已掌握</p>
    {data.adaptive_plan.map((item, i) => { const ck = `${today}::${item.knowledge_point}`, isOpen = expanded.has(ck); const pct = Math.round(item.mastery * 100), barC = item.mastery < 0.5 ? "#fc736d" : item.mastery < 0.85 ? "#f7cd67" : "#19c8b9"; const label = { intensive_practice: "🔥强化", normal_practice: "📝正常", review_only: "✅复习" }[item.action] || "📝"; return (<div key={i} style={{ marginBottom: 8 }}><div onClick={() => toggle(item)} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderRadius: isOpen ? "12px 12px 0 0" : 12, background: isOpen ? "#f0fdf4" : "#faf8f2", border: `1px solid ${isOpen ? "#19c8b9" : "#e8dcc8"}`, cursor: "pointer" }}><span style={{ fontWeight: 600, fontSize: 14, color: "#725d42", flex: 1 }}>{item.knowledge_point}</span><div style={{ flex: 1, maxWidth: 100, height: 6, borderRadius: 3, background: "#f5f0e8", overflow: "hidden" }}><div style={{ height: "100%", width: `${pct}%`, background: barC, borderRadius: 3 }} /></div><span style={{ fontSize: 12, fontWeight: 700, color: barC }}>{pct}%</span><span style={{ fontSize: 11, color: "#9a835a" }}>{label}·{item.question_count}题</span><span style={{ fontSize: 12, color: "#9a835a" }}>{isOpen ? "▲" : "▼"}</span></div>{isOpen && <div style={{ padding: "14px 18px", borderRadius: "0 0 12px 12px", border: "1px solid #19c8b9", borderTop: "none" }}>{loading.has(ck) ? <p style={{ textAlign: "center", color: "#9a835a", fontSize: 13 }}>⏳ 生成中...</p> : (cache[ck] || []).map((q, qi) => { const ak = `${ck}::${qi}`, ev = evals[ak]; return (<div key={qi} style={{ padding: "10px 14px", background: ev ? (ev.is_correct ? "#E8F5E9" : "#FFEBEE") : "#faf8f2", borderRadius: 10, marginBottom: 8 }}><p style={{ fontSize: 13, fontWeight: 600, color: "#725d42", margin: "0 0 4px" }}>Q{qi + 1}. {q.question}</p>{ev && <p style={{ fontSize: 12, color: ev.is_correct ? "#2E7D32" : "#C62828", margin: "0 0 6px" }}>{ev.feedback}</p>}{!ev && <div style={{ display: "flex", gap: 8, marginTop: 6 }}><input type="text" placeholder="输入答案..." value={answers[ak] || ""} onChange={e => setAnswers(p => ({ ...p, [ak]: e.target.value }))} style={{ flex: 1, padding: "6px 12px", borderRadius: 6, border: "1px solid #e8dcc8", fontSize: 13, outline: "none", color: "#725d42", background: "#fff" }} /><Button type="primary" size="small" onClick={async () => { const a = answers[ak]?.trim(); if (!a) return; setSub(p => ({ ...p, [ak]: true })); try { const r = await fetchWithUser("/api/submit-answer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session_id: "", question: q.question, answer: a, correct_answer: q.answer, knowledge_point: q.knowledge_point }) }); const j = await r.json(); if (j.success) setEvals(p => ({ ...p, [ak]: { is_correct: j.data.correct, feedback: j.data.analysis, knowledge_point: q.knowledge_point, mistake_type: j.data.mistake_type, suggestion: null } })); } catch {} finally { setSub(p => ({ ...p, [ak]: false })); } }} loading={sub[ak]} disabled={!answers[ak]?.trim()}>提交</Button></div>}<details style={{ cursor: "pointer", marginTop: 4 }}><summary style={{ fontSize: 11, color: "#19c8b9", fontWeight: 600 }}>查看解答</summary><p style={{ marginTop: 4, fontSize: 12, color: "#9a835a", whiteSpace: "pre-wrap" }}>{q.answer}</p></details></div>); })}</div>}</div>); })}
  </Card>);
}
