"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  bktUpdate,
  estimateMastery,
  buildPlan,
  assessSafety,
  buildReport,
} = require("../src/engine.js");

test("正确证据提高掌握度，错误证据降低掌握度", () => {
  const correct = bktUpdate(0.5, true);
  const incorrect = bktUpdate(0.5, false);
  assert.ok(correct.afterLearning > 0.5);
  assert.ok(incorrect.afterLearning < 0.5);
  assert.equal(correct.evidence, "correct");
  assert.equal(incorrect.evidence, "incorrect");
});

test("使用提示后的低权重证据产生更小的掌握度变化", () => {
  const independent = bktUpdate(0.45, true, { weight: 1 });
  const scaffolded = bktUpdate(0.45, true, { weight: 0.4 });
  assert.ok(independent.afterLearning > scaffolded.afterLearning);
  assert.ok(independent.delta > scaffolded.delta);
});

test("多技能估计只更新证据对应节点并返回可解释历史", () => {
  const result = estimateMastery(
    [
      { id: "a", prior: 0.4 },
      { id: "b", prior: 0.7 },
    ],
    [{ questionId: "q1", skillId: "a", correct: true, weight: 1 }]
  );
  assert.ok(result.mastery.a > 0.4);
  assert.equal(result.mastery.b, 0.7);
  assert.equal(result.history.length, 1);
  assert.match(result.history[0].explanation, /答对/);
});

test("规划器跳过已掌握前置，并保持必要节点前置优先", () => {
  const nodes = [
    { id: "base", label: "基础", prerequisites: [] },
    { id: "gap", label: "缺口", prerequisites: ["base"] },
    { id: "target", label: "目标", prerequisites: ["gap"] },
  ];
  const plan = buildPlan(nodes, "target", { base: 0.86, gap: 0.42, target: 0.51 }, 0.72);
  assert.deepEqual(plan.map((item) => item.id), ["gap", "target"]);
  assert.match(plan[0].reason, /低于 72%/);
});

test("规划器拒绝循环知识依赖", () => {
  const cyclic = [
    { id: "a", label: "A", prerequisites: ["b"] },
    { id: "b", label: "B", prerequisites: ["a"] },
  ];
  assert.throws(() => buildPlan(cyclic, "a", { a: 0.2, b: 0.3 }), /cycle/i);
});

test("低置信度、冲突证据和高风险决定均触发人工确认", () => {
  const low = assessSafety({ confidence: 0.55, evidenceCount: 3 });
  const conflict = assessSafety({ confidence: 0.82, evidenceCount: 5, conflictingSignals: 1 });
  const sensitive = assessSafety({ confidence: 0.9, evidenceCount: 8, sensitiveDecision: true });
  assert.equal(low.requiresHuman, true);
  assert.equal(conflict.requiresHuman, true);
  assert.equal(sensitive.requiresHuman, true);
  assert.equal(sensitive.level, "high");
  assert.match(sensitive.permittedAction, /不自动下诊断/);
});

test("证据充分且无冲突时仅开放低风险自动练习推荐", () => {
  const result = assessSafety({ confidence: 0.82, evidenceCount: 5, conflictingSignals: 0 });
  assert.equal(result.requiresHuman, false);
  assert.equal(result.level, "normal");
  assert.match(result.permittedAction, /低风险练习/);
});

test("报告准确计算技能增益并带有本地隐私声明", () => {
  const report = buildReport({
    student: { alias: "学生 A" },
    goal: "示例目标",
    before: { skill: 0.41 },
    after: { skill: 0.68 },
  });
  assert.equal(report.masteryGains.skill, 0.27);
  assert.match(report.privacy, /本地生成/);
  assert.equal(report.schemaVersion, "1.0");
});

test("静态入口满足 file:// 与 GitHub Pages 的离线约束", () => {
  const root = path.resolve(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const app = fs.readFileSync(path.join(root, "src", "app.js"), "utf8");
  assert.match(html, /src="src\/engine\.js"/);
  assert.match(html, /src="src\/data\.js"/);
  assert.match(html, /src="src\/app\.js"/);
  assert.doesNotMatch(html, /https?:\/\//i);
  assert.doesNotMatch(html, /type=["']module["']/i);
  assert.doesNotMatch(app, /\bfetch\s*\(/);
});
