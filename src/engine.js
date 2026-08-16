(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.LearnLoopEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULT_BKT = Object.freeze({ slip: 0.1, guess: 0.2, learn: 0.12 });

  function clamp(value, min = 0, max = 1) {
    return Math.min(max, Math.max(min, value));
  }

  function round(value, digits = 4) {
    const scale = 10 ** digits;
    return Math.round((value + Number.EPSILON) * scale) / scale;
  }

  /**
   * A transparent weighted Bayesian Knowledge Tracing update.
   *
   * `weight` controls how strongly one observation is trusted. A normal answer
   * has weight 1; a scaffolded or uncertain answer can use a smaller value.
   */
  function bktUpdate(prior, correct, options = {}) {
    const slip = clamp(options.slip ?? DEFAULT_BKT.slip, 0.001, 0.499);
    const guess = clamp(options.guess ?? DEFAULT_BKT.guess, 0.001, 0.499);
    const learn = clamp(options.learn ?? DEFAULT_BKT.learn, 0, 0.5);
    const weight = clamp(options.weight ?? 1, 0.1, 2);
    const safePrior = clamp(prior, 0.001, 0.999);

    const likelihoodKnown = correct ? 1 - slip : slip;
    const likelihoodUnknown = correct ? guess : 1 - guess;
    const likelihoodRatio = likelihoodKnown / likelihoodUnknown;
    const priorOdds = safePrior / (1 - safePrior);
    const posteriorOdds = priorOdds * likelihoodRatio ** weight;
    const posterior = posteriorOdds / (1 + posteriorOdds);
    const afterLearning = posterior + (1 - posterior) * learn;

    return {
      prior: round(safePrior),
      posterior: round(posterior),
      afterLearning: round(clamp(afterLearning)),
      delta: round(afterLearning - safePrior),
      evidence: correct ? "correct" : "incorrect",
      parameters: { slip, guess, learn, weight },
      explanation: correct
        ? `答对使“已掌握”的相对可能性乘以 ${round(likelihoodRatio, 2)}，再计入本轮学习增益。`
        : `答错使“已掌握”的相对可能性乘以 ${round(likelihoodRatio, 2)}，仍保留失误概率。`,
    };
  }

  function deriveConfidence(evidenceCount, conflictingSignals = 0) {
    const count = Math.max(0, Number(evidenceCount) || 0);
    const conflicts = Math.max(0, Number(conflictingSignals) || 0);
    return round(clamp(0.35 + Math.min(count, 5) * 0.12 - conflicts * 0.18, 0.2, 0.92));
  }

  function estimateMastery(skills, responses, options = {}) {
    const mastery = {};
    const history = [];

    for (const skill of skills) {
      mastery[skill.id] = clamp(skill.prior ?? 0.5, 0.001, 0.999);
    }

    for (const response of responses) {
      if (!(response.skillId in mastery)) continue;
      const update = bktUpdate(mastery[response.skillId], Boolean(response.correct), {
        ...options,
        weight: response.weight ?? 1,
      });
      mastery[response.skillId] = update.afterLearning;
      history.push({
        skillId: response.skillId,
        questionId: response.questionId ?? null,
        ...update,
      });
    }

    return {
      mastery: Object.fromEntries(
        Object.entries(mastery).map(([id, value]) => [id, round(value)])
      ),
      history,
      confidence: deriveConfidence(responses.length, options.conflictingSignals ?? 0),
    };
  }

  /** Return prerequisite-first nodes that still need work, then the target. */
  function buildPlan(nodes, targetId, mastery, threshold = 0.72) {
    const byId = Object.fromEntries(nodes.map((node) => [node.id, node]));
    if (!byId[targetId]) throw new Error(`Unknown target skill: ${targetId}`);

    const ordered = [];
    const visiting = new Set();
    const visited = new Set();

    function visit(id, isTarget = false) {
      if (visited.has(id)) return;
      if (visiting.has(id)) throw new Error("Knowledge graph contains a cycle");
      const node = byId[id];
      if (!node) throw new Error(`Unknown prerequisite skill: ${id}`);
      visiting.add(id);
      for (const prerequisite of node.prerequisites || []) visit(prerequisite, false);
      visiting.delete(id);
      visited.add(id);

      const score = clamp(mastery[id] ?? node.prior ?? 0.5);
      if (isTarget || score < threshold) {
        ordered.push({
          id,
          label: node.label,
          mastery: round(score),
          reason: isTarget
            ? "目标技能，安排在前置补强之后"
            : `掌握度 ${Math.round(score * 100)}%，低于 ${Math.round(threshold * 100)}% 阈值`,
        });
      }
    }

    visit(targetId, true);
    return ordered;
  }

  function assessSafety(input = {}) {
    const reasons = [];
    const confidence = clamp(input.confidence ?? 0);
    const evidenceCount = Math.max(0, Number(input.evidenceCount) || 0);
    const conflictingSignals = Math.max(0, Number(input.conflictingSignals) || 0);
    const sensitiveDecision = Boolean(input.sensitiveDecision);

    if (confidence < 0.6) reasons.push("模型置信度低于 60%");
    if (evidenceCount < 3) reasons.push("有效证据少于 3 条");
    if (conflictingSignals > 0) reasons.push("存在互相矛盾的学习证据");
    if (sensitiveDecision) reasons.push("涉及诊断标签、成绩处分或升学等高风险决定");

    return {
      requiresHuman: reasons.length > 0,
      level: sensitiveDecision ? "high" : reasons.length ? "review" : "normal",
      reasons,
      permittedAction: reasons.length
        ? "仅提供练习建议并请求教师复核，不自动下诊断或作成绩决定"
        : "可自动推荐低风险练习，教师可随时覆盖",
    };
  }

  function buildReport(input) {
    const before = input.before || {};
    const after = input.after || {};
    const gains = {};
    for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
      gains[id] = round((after[id] ?? before[id] ?? 0) - (before[id] ?? 0));
    }
    return {
      schemaVersion: "1.0",
      generatedAt: input.generatedAt || new Date().toISOString(),
      student: input.student,
      goal: input.goal,
      masteryBefore: before,
      masteryAfter: after,
      masteryGains: gains,
      learningPath: input.learningPath || [],
      evidence: input.evidence || [],
      safety: input.safety || assessSafety({}),
      recommendation: input.recommendation || "继续进行低风险练习，并由教师结合课堂表现复核。",
      privacy: "报告由浏览器本地生成；演示版不上传任何个人数据。",
    };
  }

  return {
    DEFAULT_BKT,
    clamp,
    round,
    bktUpdate,
    deriveConfidence,
    estimateMastery,
    buildPlan,
    assessSafety,
    buildReport,
  };
});
