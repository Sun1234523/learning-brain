// ============================================================
// AI Response Validator — enforces data contract between AI and frontend
// ============================================================

export interface WrongQuestionItem {
  question: string;
  reason: string;
  knowledge_point: string;
  error_type?: string;
}

export interface ValidatedAnalysis {
  subject?: string;
  wrong_questions: WrongQuestionItem[];
  weakness_summary: string[];
  learning_recommendation: string[];
}

/**
 * Validate and normalize AI response into a guaranteed-safe structure.
 * Handles ALL known AI output quirks:
 * - string instead of array
 * - array of strings instead of objects
 * - missing fields
 * - completely malformed data
 */
export function validateAIResponse(raw: unknown): ValidatedAnalysis {
  // ---- wrong_questions ----
  let questions: unknown[] = [];

  if (Array.isArray(raw)) {
    questions = raw;
  } else if (typeof raw === "object" && raw !== null) {
    const obj = raw as Record<string, unknown>;

    // Try known array keys first
    const qRaw =
      obj.wrong_questions ||
      obj["错题列表"] ||
      obj["错题"] ||
      obj["错题分析"] ||
      obj["题目"] ||
      obj["problems"] ||
      obj["questions"] ||
      obj["wrong_questions"];

    if (Array.isArray(qRaw)) {
      questions = qRaw;
    } else {
      // Detect flat question keys: 题目1, 题目2, Q1, 第1题, 1, 2, etc.
      const questionKeys = Object.keys(obj).filter(
        (k) =>
          /^题目\d+$/.test(k) ||
          /^第\d+题$/.test(k) ||
          /^Q\d+$/i.test(k) ||
          /^question_\d+$/i.test(k) ||
          (/^\d+$/.test(k) && typeof obj[k] === "object") // plain numbers like "1", "2"
      );

      if (questionKeys.length > 0) {
        // Collect all numbered questions as array items
        questions = questionKeys
          .sort((a, b) => {
            const na = parseInt(a.replace(/\D/g, ""), 10);
            const nb = parseInt(b.replace(/\D/g, ""), 10);
            return na - nb;
          })
          .map((k) => obj[k]);

        // Filter: keep questions with error indicators
        questions = questions.filter((q) => {
          if (typeof q === "object" && q !== null) {
            const o = q as Record<string, unknown>;
            const verdict = String(
              o.状态 || o.判断 || o.正确性 || o.verdict || o["正确/错误"] || ""
            ).trim();
            // Also check boolean correct field
            const correctBool = o.correct;
            const isCorrect =
              (typeof correctBool === "boolean" && correctBool === true) ||
              /正确|✓|✔|✅|correct|true/i.test(verdict);
            const isWrong =
              (typeof correctBool === "boolean" && correctBool === false) ||
              /错误|×|✗|错|incorrect|wrong|false/i.test(verdict);
            // Explicitly marked wrong → keep
            if (isWrong) return true;
            // Explicitly marked correct → skip
            if (isCorrect) return false;

            // No verdict: search all string fields for error-related keywords
            const allText = Object.values(o)
              .filter((v) => typeof v === "string")
              .join(" ");
            if (/配方错误|计算错误|答案错误|错误|有误|不对|不正确|incorrect|wrong/i.test(allText)) return true;

            // No verdict, no error keywords → skip (assume correct)
            return false;
          }
          return false;
        });
      } else {
        // Last resort: collect all top-level object values that look like questions
        const values = Object.entries(obj)
          .filter(([k]) => !/^(wrong|weakness|meta|model|mode)/i.test(k))
          .map(([, v]) => v);
        if (values.length > 0) questions = values;
      }
    }
  } else if (typeof raw === "string") {
    questions = [raw];
  }

  // Normalize each item to WrongQuestionItem
  const wrong_questions: WrongQuestionItem[] = [];
  for (const item of questions) {
    const normalized = normalizeQuestionItem(item);
    if (normalized) {
      wrong_questions.push(normalized);
    }
  }

  // ---- weakness_summary ----
  let weaknesses: unknown[] = [];
  if (typeof raw === "object" && raw !== null) {
    const obj = raw as Record<string, unknown>;
    const wRaw =
      obj.weakness_summary ||
      obj["薄弱知识点总结"] ||
      obj["薄弱知识点"] ||
      obj["weakness_summary"] ||
      [];
    weaknesses = Array.isArray(wRaw) ? wRaw : [];
  }

  const weakness_summary: string[] = [];
  for (const item of weaknesses) {
    if (typeof item === "string" && item.trim().length > 0) {
      weakness_summary.push(item.trim());
    } else if (typeof item === "object" && item !== null) {
      const s = extractString(item as Record<string, unknown>);
      if (s) weakness_summary.push(s);
    }
  }

  // ---- learning_recommendation ----
  let recommendations: unknown[] = [];
  if (typeof raw === "object" && raw !== null) {
    const obj = raw as Record<string, unknown>;
    const rRaw =
      obj.learning_recommendation ||
      obj["学习建议"] ||
      obj["learning_recommendation"] ||
      [];
    recommendations = Array.isArray(rRaw) ? rRaw : [];
  }

  const learning_recommendation: string[] = [];
  for (const item of recommendations) {
    if (typeof item === "string" && item.trim().length > 0) {
      learning_recommendation.push(item.trim());
    }
  }

  // ---- subject ----
  let subject: string | undefined;
  if (typeof raw === "object" && raw !== null) {
    subject = (raw as Record<string, unknown>).subject as string || undefined;
  }

  return { subject, wrong_questions, weakness_summary, learning_recommendation };
}

// ---- Internal helpers ----

function normalizeQuestionItem(item: unknown): WrongQuestionItem | null {
  // String → treat as full description
  if (typeof item === "string") {
    const trimmed = item.trim();
    if (trimmed.length === 0 || trimmed.length <= 2) return null; // skip single chars like "在", "解"
    if (/^[a-zA-Z0-9\s+\-*/=<>()^%!@#$^&*]+$/.test(trimmed) && trimmed.length < 6) return null; // skip short math fragments
    return { question: trimmed, reason: "", knowledge_point: "", error_type: undefined };
  }

  // Object → extract fields
  if (typeof item === "object" && item !== null) {
    const o = item as Record<string, unknown>;

    // For flat format: build question from 原式/题目/题目内容, reason from 判断/配方法结果/etc.
    const question = extractString(o, [
      "question", "Question", "original_equation", "原题", "原式", "题目",
      "题目内容", "错误内容", "错误点", "错误详情", "错误原因",
      "错误分析", "解析", "description", "content", "text",
    ]);
    const reason = extractString(o, [
      "reason", "correctAnswer", "状态", "判断", "factored_form", "配方法结果",
      "conclusion", "结论", "vertex", "顶点坐标", "错误原因", "原因",
      "分析", "错误分析", "评语", "note", "解题步骤", "answer",
    ]);
    const knowledge_point = extractString(o, [
      "knowledge_point", "知识点", "考点", "topic", "tag", "note",
    ]);

    // Build a meaningful question line from number + equation
    const num = o.编号 || o.number || o.题号 || "";
    const eq = question;
    const compositeQuestion = num
      ? `第${num}题：${eq}`
      : eq;

    // Also try to build a composite description from all non-meta fields
    const finalQuestion = compositeQuestion || question;
    if (!finalQuestion || finalQuestion.length <= 2) {
      const desc = extractString(o); // fallback: all string fields
      if (desc.length <= 2) return null;
      return { question: desc, reason: "", knowledge_point: "", error_type: undefined };
    }

    const error_type = extractString(o, ["error_type", "错误类型"]);
    return { question: finalQuestion, reason, knowledge_point, error_type: error_type || undefined };
  }

  return null;
}

function extractString(
  obj: Record<string, unknown>,
  keys?: string[]
): string {
  if (keys) {
    for (const k of keys) {
      const v = obj[k];
      if (typeof v === "string" && v.trim().length > 0) return v.trim();
      // Handle array fields like 解题步骤: ["step1", "step2"]
      if (Array.isArray(v)) {
        const joined = v.filter((x) => typeof x === "string").join("；");
        if (joined.length > 0) return joined;
      }
    }
  }
  // Fallback: concatenate all string values except meta keys
  const metaKeys = new Set(["题号", "number", "id", "正确性", "判断"]);
  const parts: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (!metaKeys.has(k) && typeof v === "string" && v.trim().length > 0) {
      parts.push(v.trim());
    }
  }
  return parts.join("。");
}
