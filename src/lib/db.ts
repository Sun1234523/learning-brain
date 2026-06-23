import Database from "better-sqlite3";
import path from "path";

// ============================================================
// Singleton
// ============================================================

const DB_PATH = path.join(process.cwd(), "learning_brain.db");
let db: Database.Database | null = null;

function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    initSchema(db);
  }
  return db;
}

// ============================================================
// Schema — 4-layer + multi-user
// ============================================================

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS learning_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT 'default',
      source TEXT NOT NULL DEFAULT 'user_upload',
      type TEXT NOT NULL DEFAULT 'homework',
      image_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS learning_analysis (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      user_id TEXT NOT NULL DEFAULT 'default',
      wrong_questions TEXT NOT NULL DEFAULT '[]',
      knowledge_points TEXT NOT NULL DEFAULT '[]',
      weakness_summary TEXT NOT NULL DEFAULT '[]',
      learning_recommendation TEXT NOT NULL DEFAULT '[]',
      confidence_score REAL DEFAULT 1.0,
      model TEXT DEFAULT '',
      mode TEXT NOT NULL DEFAULT 'real',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES learning_sessions(id)
    );

    CREATE TABLE IF NOT EXISTS student_mastery (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT 'default',
      knowledge_point TEXT NOT NULL,
      mastery REAL NOT NULL DEFAULT 0.0,
      error_rate REAL NOT NULL DEFAULT 0.0,
      total_occurrences INTEGER NOT NULL DEFAULT 0,
      error_count INTEGER NOT NULL DEFAULT 0,
      last_updated TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, knowledge_point)
    );

    CREATE TABLE IF NOT EXISTS learning_plans (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT 'default',
      date TEXT NOT NULL DEFAULT (date('now')),
      today_plan TEXT NOT NULL DEFAULT '[]',
      adaptive_plan TEXT NOT NULL DEFAULT '[]',
      weekly_focus TEXT NOT NULL DEFAULT '[]',
      priority_level TEXT NOT NULL DEFAULT 'medium',
      based_on_sessions INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS practice_cache (
      cache_key TEXT PRIMARY KEY,
      questions TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

  `);

  // Migrations — add user_id to existing tables if missing (ignore if already present)
  for (const table of ["learning_sessions", "learning_analysis", "student_mastery", "learning_plans"]) {
    try { db.exec(`ALTER TABLE ${table} ADD COLUMN user_id TEXT NOT NULL DEFAULT 'default'`); } catch { /* column exists */ }
  }
}

// ============================================================
// Types
// ============================================================

export interface LearningSession {
  id: string; user_id: string;
  source: "user_upload" | "ai_generated" | "system_test";
  type: "homework" | "practice" | "test";
  image_url: string | null; created_at: string;
}

export interface WrongQuestionItem { question: string; reason: string; knowledge_point: string; }

export interface LearningAnalysis {
  id: string; session_id: string; user_id: string;
  wrong_questions: WrongQuestionItem[]; knowledge_points: string[];
  weakness_summary: string[]; learning_recommendation: string[];
  confidence_score: number; model: string; mode: "real" | "demo"; created_at: string;
}

export interface StudentMastery {
  id: string; user_id: string; knowledge_point: string;
  mastery: number; error_rate: number; total_occurrences: number;
  error_count: number; last_updated: string;
}

export interface AdaptiveAction {
  knowledge_point: string; mastery: number;
  action: "intensive_practice" | "normal_practice" | "review_only";
  difficulty: "easy" | "medium" | "hard"; question_count: number; priority: number;
}

export interface LearningPlan {
  id: string; user_id: string; date: string;
  today_plan: string[]; adaptive_plan: AdaptiveAction[];
  weekly_focus: string[]; priority_level: "high" | "medium" | "low";
  based_on_sessions: number; created_at: string;
}

// ============================================================
// Layer 1: Sessions
// ============================================================

export function createSession(params: {
  id: string; user_id: string;
  source?: LearningSession["source"]; type?: LearningSession["type"];
  image_url?: string | null;
}): LearningSession {
  const db = getDb();
  db.prepare("INSERT INTO learning_sessions (id, user_id, source, type, image_url) VALUES (?,?,?,?,?)")
    .run(params.id, params.user_id, params.source || "user_upload", params.type || "homework", params.image_url || null);
  return getSession(params.id)!;
}

export function getSession(id: string): LearningSession | null {
  const row = getDb().prepare("SELECT * FROM learning_sessions WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return { id: row.id as string, user_id: row.user_id as string, source: row.source as LearningSession["source"], type: row.type as LearningSession["type"], image_url: (row.image_url as string) || null, created_at: row.created_at as string };
}

export function getRecentSessions(userId: string, limit = 10): LearningSession[] {
  return (getDb().prepare("SELECT * FROM learning_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?").all(userId, limit) as Record<string, unknown>[]).map(r => ({
    id: r.id as string, user_id: r.user_id as string, source: r.source as LearningSession["source"], type: r.type as LearningSession["type"], image_url: (r.image_url as string) || null, created_at: r.created_at as string,
  }));
}

// ============================================================
// Layer 2: Analysis
// ============================================================

export function createAnalysis(params: {
  id: string; session_id: string; user_id: string;
  wrong_questions: WrongQuestionItem[]; knowledge_points?: string[];
  weakness_summary?: string[]; learning_recommendation?: string[];
  confidence_score?: number; model?: string; mode?: string;
}): LearningAnalysis {
  const db = getDb();
  db.prepare("INSERT INTO learning_analysis (id, session_id, user_id, wrong_questions, knowledge_points, weakness_summary, learning_recommendation, confidence_score, model, mode) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run(params.id, params.session_id, params.user_id, JSON.stringify(params.wrong_questions), JSON.stringify(params.knowledge_points || []), JSON.stringify(params.weakness_summary || []), JSON.stringify(params.learning_recommendation || []), params.confidence_score ?? 1.0, params.model || "", params.mode || "real");
  return getAnalysis(params.id)!;
}

export function getAnalysis(id: string): LearningAnalysis | null {
  const row = getDb().prepare("SELECT * FROM learning_analysis WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return row ? rowToAnalysis(row) : null;
}

export function getRecentAnalyses(userId: string, limit = 10): LearningAnalysis[] {
  return (getDb().prepare("SELECT * FROM learning_analysis WHERE user_id = ? ORDER BY created_at DESC LIMIT ?").all(userId, limit) as Record<string, unknown>[]).map(rowToAnalysis);
}

function rowToAnalysis(row: Record<string, unknown>): LearningAnalysis {
  return {
    id: row.id as string, session_id: row.session_id as string, user_id: row.user_id as string,
    wrong_questions: safeParse(row.wrong_questions as string, []), knowledge_points: safeParse(row.knowledge_points as string, []),
    weakness_summary: safeParse(row.weakness_summary as string, []), learning_recommendation: safeParse(row.learning_recommendation as string, []),
    confidence_score: row.confidence_score as number, model: row.model as string, mode: row.mode as LearningAnalysis["mode"], created_at: row.created_at as string,
  };
}

export function getAnalysisCount(userId: string): number {
  return (getDb().prepare("SELECT COUNT(*) as c FROM learning_analysis WHERE user_id = ?").get(userId) as { c: number }).c;
}

// ============================================================
// Layer 3: Mastery
// ============================================================

export function upsertMastery(userId: string, params: {
  knowledge_point: string; is_correct?: boolean;
  error_count_delta?: number; occurrence_delta?: number;
}): StudentMastery {
  const db = getDb();
  const existing = db.prepare("SELECT * FROM student_mastery WHERE user_id = ? AND knowledge_point = ?").get(userId, params.knowledge_point) as Record<string, unknown> | undefined;

  if (existing) {
    const totalOcc = (existing.total_occurrences as number) + (params.occurrence_delta || 1);
    const errCount = (existing.error_count as number) + (params.error_count_delta || (params.is_correct === false ? 1 : 0));
    const errRate = totalOcc > 0 ? errCount / totalOcc : 0;
    const mastery = Math.max(0, Math.min(1, Math.round((1 - errRate) * 100) / 100));
    db.prepare("UPDATE student_mastery SET mastery=?, error_rate=?, total_occurrences=?, error_count=?, last_updated=datetime('now') WHERE user_id=? AND knowledge_point=?")
      .run(mastery, Math.round(errRate * 100) / 100, totalOcc, errCount, userId, params.knowledge_point);
  } else {
    const errCount = params.is_correct === false ? 1 : 0;
    db.prepare("INSERT INTO student_mastery (id, user_id, knowledge_point, mastery, error_rate, total_occurrences, error_count) VALUES (?,?,?,?,?,1,?)")
      .run(crypto.randomUUID(), userId, params.knowledge_point, params.is_correct === false ? 0.5 : 0.8, errCount, errCount);
  }
  return getMastery(userId, params.knowledge_point)!;
}

export function getMastery(userId: string, knowledgePoint: string): StudentMastery | null {
  const row = getDb().prepare("SELECT * FROM student_mastery WHERE user_id = ? AND knowledge_point = ?").get(userId, knowledgePoint) as Record<string, unknown> | undefined;
  return row ? rowToMastery(row) : null;
}

export function getAllMastery(userId: string): StudentMastery[] {
  return (getDb().prepare("SELECT * FROM student_mastery WHERE user_id = ? ORDER BY mastery ASC").all(userId) as Record<string, unknown>[]).map(rowToMastery);
}

function rowToMastery(row: Record<string, unknown>): StudentMastery {
  return { id: row.id as string, user_id: row.user_id as string, knowledge_point: row.knowledge_point as string, mastery: row.mastery as number, error_rate: row.error_rate as number, total_occurrences: row.total_occurrences as number, error_count: row.error_count as number, last_updated: row.last_updated as string };
}

// ============================================================
// Layer 4: Plans
// ============================================================

export function createPlan(params: {
  id?: string; user_id: string; date?: string; today_plan?: string[];
  adaptive_plan?: AdaptiveAction[]; weekly_focus?: string[];
  priority_level?: LearningPlan["priority_level"]; based_on_sessions?: number;
}): LearningPlan {
  const db = getDb();
  const id = params.id || crypto.randomUUID();
  db.prepare("INSERT OR REPLACE INTO learning_plans (id, user_id, date, today_plan, adaptive_plan, weekly_focus, priority_level, based_on_sessions) VALUES (?,?,?,?,?,?,?,?)")
    .run(id, params.user_id, params.date || new Date().toISOString().slice(0, 10), JSON.stringify(params.today_plan || []), JSON.stringify(params.adaptive_plan || []), JSON.stringify(params.weekly_focus || []), params.priority_level || "medium", params.based_on_sessions || 0);
  return getPlan(id)!;
}

export function getPlan(id: string): LearningPlan | null {
  const row = getDb().prepare("SELECT * FROM learning_plans WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return { id: row.id as string, user_id: row.user_id as string, date: row.date as string, today_plan: safeParse(row.today_plan as string, []), adaptive_plan: safeParse(row.adaptive_plan as string, []), weekly_focus: safeParse(row.weekly_focus as string, []), priority_level: row.priority_level as LearningPlan["priority_level"], based_on_sessions: row.based_on_sessions as number, created_at: row.created_at as string };
}

export function getTodayPlan(userId: string): LearningPlan | null {
  const today = new Date().toISOString().slice(0, 10);
  const row = getDb().prepare("SELECT * FROM learning_plans WHERE user_id = ? AND date = ? ORDER BY created_at DESC LIMIT 1").get(userId, today) as Record<string, unknown> | undefined;
  if (!row) return null;
  return { id: row.id as string, user_id: row.user_id as string, date: row.date as string, today_plan: safeParse(row.today_plan as string, []), adaptive_plan: safeParse(row.adaptive_plan as string, []), weekly_focus: safeParse(row.weekly_focus as string, []), priority_level: row.priority_level as LearningPlan["priority_level"], based_on_sessions: row.based_on_sessions as number, created_at: row.created_at as string };
}

// ============================================================
// Practice Cache
// ============================================================

export function getPracticeCache(cacheKey: string): unknown[] | null {
  const row = getDb().prepare("SELECT questions FROM practice_cache WHERE cache_key = ?").get(cacheKey) as { questions: string } | undefined;
  if (!row) return null;
  return safeParse(row.questions, null);
}

export function setPracticeCache(cacheKey: string, questions: unknown[]): void {
  getDb().prepare("INSERT OR REPLACE INTO practice_cache (cache_key, questions, created_at) VALUES (?,?,datetime('now'))").run(cacheKey, JSON.stringify(questions));
}

export function cleanOldPracticeCache(): void {
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
  getDb().prepare("DELETE FROM practice_cache WHERE cache_key < ?").run(yesterday.toISOString().slice(0, 10));
}

// ============================================================
// Helpers
// ============================================================

function safeParse<T>(raw: string, fallback: T): T {
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}
