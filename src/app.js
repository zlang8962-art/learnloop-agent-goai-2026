(function () {
  "use strict";

  const Engine = globalThis.LearnLoopEngine;
  const scenarios = globalThis.LEARNLOOP_SCENARIOS;

  if (!Engine || !Array.isArray(scenarios)) {
    document.body.innerHTML =
      '<main style="max-width:720px;margin:80px auto;padding:24px;font-family:sans-serif"><h1>Demo 资源未完整加载</h1><p>请确认 index.html、styles.css 与 src 文件夹保持在同一目录中。</p></main>';
    return;
  }

  // 运行时场景列表：内置场景 + 通过本地档案导入追加的场景，仅存在于页面内存。
  const runtimeScenarios = scenarios.slice();
  // 已完成闭环的会话摘要，供教师视图聚合；刷新页面即清空，不写入任何存储。
  const sessionArchive = [];

  const STEPS = [
    { id: "goal", label: "理解目标", caption: "读取学习情境" },
    { id: "diagnosis", label: "诊断答题", caption: "收集最小证据" },
    { id: "mastery", label: "掌握度估计", caption: "可解释更新" },
    { id: "graph", label: "图谱规划", caption: "定位前置缺口" },
    { id: "task", label: "自适应任务", caption: "匹配最近发展区" },
    { id: "hint", label: "分层提示", caption: "最少必要帮助" },
    { id: "retest", label: "复测验证", caption: "确认是否迁移" },
    { id: "report", label: "结果报告", caption: "沉淀下一步" },
  ];

  const dom = {
    scenarioGrid: document.querySelector("#scenario-grid"),
    stepper: document.querySelector("#stepper"),
    progress: document.querySelector("#overall-progress"),
    stage: document.querySelector("#stage-panel"),
    trace: document.querySelector("#trace-list"),
    boundary: document.querySelector("#boundary-card"),
    mastery: document.querySelector("#mastery-content"),
    graph: document.querySelector("#graph-content"),
    reset: document.querySelector("#reset-button"),
    privacy: document.querySelector("#privacy-button"),
    algorithm: document.querySelector("#algorithm-button"),
    modal: document.querySelector("#info-modal"),
    modalTitle: document.querySelector("#modal-title"),
    modalKicker: document.querySelector("#modal-kicker"),
    modalBody: document.querySelector("#modal-body"),
    modalClose: document.querySelector("#modal-close"),
    toast: document.querySelector("#toast"),
    teacher: document.querySelector("#teacher-content"),
    importButton: document.querySelector("#import-button"),
    importInput: document.querySelector("#import-input"),
  };

  let toastTimer = null;
  let state = createInitialState(0);

  /** 从每个变式题池中随机抽取一题，保持 3 诊断 / 1 自适应 / 2 复测 的题量不变。 */
  function pickFromPool(pool) {
    if (!Array.isArray(pool) || pool.length === 0) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function buildSessionQuestions(scenario) {
    const diagnosis = (scenario.diagnosisPools || [])
      .map(pickFromPool)
      .filter(Boolean);
    const retest = (scenario.retestPools || [])
      .map(pickFromPool)
      .filter(Boolean);
    const adaptive = pickFromPool(scenario.adaptivePool) || null;
    return {
      diagnosis: diagnosis.length === 3 ? diagnosis : scenario.diagnosisQuestions || diagnosis,
      retest: retest.length === 2 ? retest : scenario.retestQuestions || retest,
      adaptive: adaptive || scenario.adaptiveTask || null,
      fromPool: Boolean(scenario.diagnosisPools && scenario.adaptivePool && scenario.retestPools),
    };
  }

  function createInitialState(scenarioIndex) {
    const scenario = runtimeScenarios[scenarioIndex];
    return {
      scenarioIndex,
      scenario,
      active: buildSessionQuestions(scenario),
      stageIndex: 0,
      diagnosisIndex: 0,
      diagnosisSelections: {},
      diagnosisResults: [],
      masteryResult: null,
      masteryBefore: Object.fromEntries(scenario.skillNodes.map((skill) => [skill.id, skill.prior])),
      currentMastery: null,
      plan: [],
      adaptiveSelection: null,
      adaptiveAttempts: [],
      adaptiveCorrect: null,
      hintLevel: 0,
      retestIndex: 0,
      retestSelections: {},
      retestResults: [],
      report: null,
      traces: [
        {
          kind: "event",
          icon: "01",
          title: "会话已在本地初始化",
          summary: `已载入匿名的${scenario.student.grade}数学学习场景`,
          tool: "session.local.init()",
          time: nowTime(),
        },
      ],
      safety: Engine.assessSafety({ confidence: 0, evidenceCount: 0 }),
    };
  }

  function nowTime() {
    return new Intl.DateTimeFormat("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date());
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function percent(value) {
    return `${Math.round(Engine.clamp(value) * 100)}%`;
  }

  function addTrace(kind, title, summary, tool) {
    state.traces.push({
      kind,
      icon: String(state.traces.length + 1).padStart(2, "0"),
      title,
      summary,
      tool,
      time: nowTime(),
    });
  }

  function showToast(message) {
    dom.toast.textContent = message;
    dom.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.remove("show"), 2600);
  }

  function switchScenario(index) {
    if (index === state.scenarioIndex && state.stageIndex === 0) return;
    state = createInitialState(index);
    addTrace("event", "学习场景已切换", "旧会话状态已从内存清除，未写入网络", "session.local.reset()");
    renderAll();
    showToast(`已切换到${state.scenario.student.name}场景，本轮记录已重置`);
  }

  function resetCurrent() {
    const index = state.scenarioIndex;
    state = createInitialState(index);
    addTrace("event", "演示已重置", "保留场景选择，清空本轮作答与推断", "session.local.reset()");
    renderAll();
    showToast("当前演示已重置；没有删除或上传任何文件");
  }

  function setStage(index) {
    state.stageIndex = Math.max(0, Math.min(STEPS.length - 1, index));
    renderAll();
    dom.stage.focus({ preventScroll: true });
  }

  function renderAll() {
    renderScenarios();
    renderStepper();
    renderStage();
    renderTrace();
    renderBoundary();
    renderMastery();
    renderGraph();
    renderTeacher();
  }

  function renderScenarios() {
    dom.scenarioGrid.innerHTML = runtimeScenarios
      .map((scenario, index) => {
        const active = index === state.scenarioIndex;
        return `
          <button
            class="scenario-card ${active ? "active" : ""}"
            type="button"
            role="radio"
            aria-checked="${active}"
            data-scenario="${index}"
            data-theme="${escapeHtml(scenario.theme)}"
          >
            <span class="student-avatar" aria-hidden="true">${escapeHtml(scenario.student.avatar)}</span>
            <span>
              <strong>${escapeHtml(scenario.student.name)} · ${escapeHtml(scenario.student.grade)}${scenario.imported ? '<em class="imported-tag">本地导入</em>' : ""}</strong>
              <small>${escapeHtml(scenario.goalShort)}</small>
            </span>
            <span>
              <em>${active ? "当前场景" : "切换场景"}</em>
              <span class="radio-check" aria-hidden="true">${active ? "✓" : ""}</span>
            </span>
          </button>`;
      })
      .join("");
  }

  function renderStepper() {
    dom.progress.style.width = `${((state.stageIndex + 1) / STEPS.length) * 100}%`;
    dom.stepper.innerHTML = STEPS.map((step, index) => {
      const status = index < state.stageIndex ? "complete" : index === state.stageIndex ? "active" : "";
      return `
        <li class="step-item ${status}" ${index === state.stageIndex ? 'aria-current="step"' : ""}>
          <span class="step-index">${index < state.stageIndex ? "✓" : String(index + 1).padStart(2, "0")}</span>
          <span class="step-label">
            <strong>${escapeHtml(step.label)}</strong>
            <small>${escapeHtml(step.caption)}</small>
          </span>
        </li>`;
    }).join("");
  }

  function stageHeader(title, description, time = "约 1 分钟") {
    return `
      <div class="stage-topline">
        <span class="stage-number">STEP ${String(state.stageIndex + 1).padStart(2, "0")} · ${escapeHtml(STEPS[state.stageIndex].label)}</span>
        <span class="stage-time"><span aria-hidden="true">◷</span>${escapeHtml(time)}</span>
      </div>
      <div class="stage-heading">
        <h2 id="stage-title">${escapeHtml(title)}</h2>
        <p>${escapeHtml(description)}</p>
      </div>`;
  }

  function renderStage() {
    const renderers = [
      renderGoalStage,
      renderDiagnosisStage,
      renderMasteryStage,
      renderGraphStage,
      renderTaskStage,
      renderHintStage,
      renderRetestStage,
      renderReportStage,
    ];
    dom.stage.setAttribute("tabindex", "-1");
    dom.stage.innerHTML = renderers[state.stageIndex]();
  }

  function renderGoalStage() {
    const scenario = state.scenario;
    return `
      ${stageHeader("先理解学生，而不是先给答案", "Agent 只读取完成本轮学习所需的最少情境，和学生共同确认一个可验证目标。", "约 30 秒")}
      <div class="profile-panel">
        <span class="student-avatar" aria-hidden="true">${escapeHtml(scenario.student.avatar)}</span>
        <div class="profile-meta">
          <h3>${escapeHtml(scenario.student.name)} · ${escapeHtml(scenario.student.classLabel)}</h3>
          <p>${escapeHtml(scenario.student.studyPattern)}。${escapeHtml(scenario.context)}</p>
        </div>
      </div>
      <div class="goal-box">
        <span>本轮可验证目标</span>
        <strong>${escapeHtml(scenario.goal)}</strong>
      </div>
      <div class="evidence-strip">
        <div><span>计划证据</span><strong>3 题诊断</strong></div>
        <div><span>闭环任务</span><strong>1 题自适应</strong></div>
        <div><span>迁移验证</span><strong>2 题复测</strong></div>
      </div>
      <div class="stage-actions">
        <span class="support-text">不采集真实姓名、联系方式或设备标识<br />点击后开始匿名演示</span>
        <button class="primary-button" type="button" data-action="start-diagnosis">目标确认，开始诊断 <span aria-hidden="true">→</span></button>
      </div>`;
  }

  function renderQuestionProgress(total, current, completed) {
    return `<div class="question-progress" aria-label="题目进度">${Array.from({ length: total }, (_, index) => {
      const className = index < completed ? "complete" : index === current ? "active" : "";
      return `<span class="${className}"></span>`;
    }).join("")}</div>`;
  }

  function renderChoices(question, selected, namespace, locked = false, result = null) {
    return `<div class="choice-list">${question.choices.map((choice, index) => {
      let className = selected === index ? "selected" : "";
      if (locked && index === question.answer) className += " correct";
      if (locked && selected === index && index !== question.answer) className += " incorrect";
      return `
        <label class="choice-option ${className}">
          <input type="radio" name="${escapeHtml(namespace)}" value="${index}" ${selected === index ? "checked" : ""} ${locked ? "disabled" : ""} />
          <span class="choice-letter">${String.fromCharCode(65 + index)}</span>
          <span>${escapeHtml(choice)}</span>
        </label>`;
    }).join("")}</div>${result ? `
      <div class="feedback-box ${result.correct ? "correct" : ""}">
        <span aria-hidden="true">${result.correct ? "✓" : "!"}</span>
        <span>${result.correct ? "回答正确，已记录为一条正向证据。" : `这条证据提示：${escapeHtml(result.misconception || "需要进一步确认该技能。")}`}</span>
      </div>` : ""}`;
  }

  function renderDiagnosisStage() {
    const questions = state.active.diagnosis;
    const question = questions[state.diagnosisIndex];
    const selected = state.diagnosisSelections[question.id];
    return `
      ${stageHeader("用少量问题定位“卡在哪里”", "诊断题覆盖目标技能及其关键前置，不以一次答错给学生贴标签。", `第 ${state.diagnosisIndex + 1}/${questions.length} 题`)}
      ${renderQuestionProgress(questions.length, state.diagnosisIndex, state.diagnosisResults.length)}
      <div class="question-card">
        <div class="question-label"><span>DIAGNOSTIC EVIDENCE</span><span>${escapeHtml(skillLabel(question.skillId))}</span></div>
        <h3>${escapeHtml(question.prompt)}</h3>
        ${renderChoices(question, selected, "diagnosis-choice")}
      </div>
      <div class="stage-actions">
        <span class="support-text">题目从变式题池随机抽取；当前选择只保存在页面内存中</span>
        <button class="primary-button" type="button" data-action="submit-diagnosis" ${selected === undefined ? "disabled" : ""}>
          ${state.diagnosisIndex === questions.length - 1 ? "完成诊断并估计掌握度" : "记录证据，下一题"} <span aria-hidden="true">→</span>
        </button>
      </div>`;
  }

  function renderMasteryStage() {
    const result = state.masteryResult;
    const values = Object.values(result.mastery);
    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    const weakest = state.scenario.skillNodes
      .slice()
      .sort((a, b) => result.mastery[a.id] - result.mastery[b.id])[0];
    return `
      ${stageHeader("把作答证据变成可解释的掌握度", "采用加权贝叶斯知识追踪：保留“会但失误”和“不会但猜对”的可能，不把分数当作绝对真相。", "已完成计算")}
      <div class="analysis-summary">
        <div class="metric"><span>当前平均掌握度</span><strong>${percent(average)}</strong><p>覆盖 ${values.length} 个相关技能节点</p></div>
        <div class="metric"><span>首要缺口</span><strong style="font-size:16px">${escapeHtml(weakest.label)}</strong><p>掌握度 ${percent(result.mastery[weakest.id])}</p></div>
        <div class="metric"><span>证据置信度</span><strong>${percent(result.confidence)}</strong><p>${state.safety.requiresHuman ? "建议教师复核" : "可用于低风险练习推荐"}</p></div>
      </div>
      <div class="explain-panel">
        <strong>为什么这样更新：</strong> 初始掌握度来自预置的匿名历史摘要；每次答对或答错会按猜测率 20%、失误率 10%、学习转移率 12% 更新。右下方条形图保留更新前后对照。
      </div>
      <div class="stage-actions">
        <button class="ghost-button" type="button" data-action="open-algorithm">查看公式与限制</button>
        <button class="primary-button" type="button" data-action="build-plan">生成知识图谱路径 <span aria-hidden="true">→</span></button>
      </div>`;
  }

  function renderGraphStage() {
    return `
      ${stageHeader("先补前置缺口，再攻目标技能", "Agent 在知识依赖图中向前追溯，只选择低于 72% 阈值且确实阻塞目标的节点。", "路径已生成")}
      <div class="path-list">
        ${state.plan.map((item, index) => `
          <div class="path-item">
            <span class="path-order">${String(index + 1).padStart(2, "0")}</span>
            <span><strong>${escapeHtml(item.label)}</strong><small>${escapeHtml(item.reason)}</small></span>
            <span class="path-score">${percent(item.mastery)}</span>
          </div>`).join("")}
      </div>
      <div class="explain-panel"><strong>规划原则：</strong> 路径由依赖关系和当前证据共同决定；已经跨过阈值的非目标节点会被跳过，避免重复刷题。</div>
      <div class="stage-actions">
        <span class="support-text">右下方图谱中的红色序号即本轮路径顺序</span>
        <button class="primary-button" type="button" data-action="start-task">领取自适应任务 <span aria-hidden="true">→</span></button>
      </div>`;
  }

  function renderTaskStage() {
    const task = state.active.adaptive;
    const selected = state.adaptiveSelection;
    return `
      ${stageHeader("给出“刚好够难”的下一题", "任务紧贴本轮首要缺口；答错时先给方向提示，不直接暴露完整答案。", `第 ${state.adaptiveAttempts.length + 1} 次尝试`)}
      <div class="question-card">
        <div class="question-label"><span>ADAPTIVE MISSION</span><span>${escapeHtml(skillLabel(task.skillId))}</span></div>
        <h3>${escapeHtml(task.prompt)}</h3>
        ${renderChoices(task, selected, "adaptive-choice")}
      </div>
      <div class="stage-actions">
        <button class="secondary-button" type="button" data-action="request-hint"><span aria-hidden="true">✦</span> 我需要一点提示</button>
        <button class="primary-button" type="button" data-action="submit-task" ${selected === null ? "disabled" : ""}>提交作答 <span aria-hidden="true">→</span></button>
      </div>`;
  }

  function renderHintStage() {
    const task = state.active.adaptive;
    const solved = state.adaptiveCorrect === true;
    const fullHint = state.hintLevel >= task.hints.length;
    const headline = solved ? "先确认策略，再逐层揭示帮助" : "只给当前真正需要的帮助";
    const description = solved
      ? "本题已独立完成。提示仍可用于归纳方法，但不会计作新的正确证据。"
      : "提示分为方向、关键线索、完整脚手架三层；层级越高，后续掌握度更新权重越低。";
    return `
      ${stageHeader(headline, description, `已打开 ${state.hintLevel}/3 层`)}
      ${solved ? '<div class="report-banner"><span class="report-icon">✓</span><div><h3>独立完成</h3><p>已记录为正向证据。接下来用不同表述的题目验证是否真正迁移。</p></div></div>' : ""}
      <div class="hint-stack">
        ${task.hints.map((hint, index) => {
          const open = index < state.hintLevel;
          const available = index === state.hintLevel;
          const labels = ["方向提示", "关键线索", "完整脚手架"];
          return `
            <div class="hint-item ${open ? "" : "locked"}">
              <span class="hint-level">L${index + 1}</span>
              <div><h4>${labels[index]}</h4><p>${open ? escapeHtml(hint) : "尚未展开；先尝试使用上一层信息。"}</p></div>
              ${open ? '<span aria-hidden="true">✓</span>' : `<button class="hint-open" type="button" data-action="reveal-hint" data-level="${index + 1}" ${available ? "" : "disabled"}>展开</button>`}
            </div>`;
        }).join("")}
      </div>
      <div class="stage-actions">
        <span class="support-text">提示使用会进入报告，避免把“在帮助下完成”误判成独立掌握</span>
        ${solved || fullHint
          ? '<button class="primary-button" type="button" data-action="start-retest">进入迁移复测 <span aria-hidden="true">→</span></button>'
          : '<button class="primary-button" type="button" data-action="retry-task">带着当前提示重试 <span aria-hidden="true">↻</span></button>'}
      </div>`;
  }

  function renderRetestStage() {
    const questions = state.active.retest;
    const question = questions[state.retestIndex];
    const selected = state.retestSelections[question.id];
    return `
      ${stageHeader("换一种问法，验证是否真正学会", "复测不会原题重做；只有在新情境中仍能作答，才把学习增益写入最终报告。", `第 ${state.retestIndex + 1}/${questions.length} 题`)}
      ${renderQuestionProgress(questions.length, state.retestIndex, state.retestResults.length)}
      <div class="question-card">
        <div class="question-label"><span>TRANSFER CHECK</span><span>${escapeHtml(skillLabel(question.skillId))}</span></div>
        <h3>${escapeHtml(question.prompt)}</h3>
        ${renderChoices(question, selected, "retest-choice")}
      </div>
      <div class="stage-actions">
        <span class="support-text">复测结果只用于本轮练习建议，不作成绩或分班依据</span>
        <button class="primary-button" type="button" data-action="submit-retest" ${selected === undefined ? "disabled" : ""}>
          ${state.retestIndex === questions.length - 1 ? "生成本轮结果报告" : "记录结果，下一题"} <span aria-hidden="true">→</span>
        </button>
      </div>`;
  }

  function renderMasteryRing(before, after) {
    const circumferenceOuter = 2 * Math.PI * 46;
    const circumferenceInner = 2 * Math.PI * 37;
    const outer = (Engine.clamp(before) * circumferenceOuter).toFixed(1);
    const inner = (Engine.clamp(after) * circumferenceInner).toFixed(1);
    return `
      <svg class="mastery-ring" viewBox="0 0 110 110" role="img" aria-label="目标技能掌握度从 ${percent(before)} 变为 ${percent(after)}">
        <circle class="ring-track" cx="55" cy="55" r="46"></circle>
        <circle class="ring-before" cx="55" cy="55" r="46" stroke-dasharray="${outer} ${circumferenceOuter.toFixed(1)}"></circle>
        <circle class="ring-track inner" cx="55" cy="55" r="37"></circle>
        <circle class="ring-after" cx="55" cy="55" r="37" stroke-dasharray="${inner} ${circumferenceInner.toFixed(1)}"></circle>
        <text x="55" y="52" class="ring-value">${percent(after)}</text>
        <text x="55" y="66" class="ring-caption">当前 · 外环 ${percent(before)}</text>
      </svg>`;
  }

  function renderCompareList() {
    return state.scenario.skillNodes.map((skill) => {
      const before = state.report.masteryBefore[skill.id] ?? skill.prior;
      const after = state.report.masteryAfter[skill.id] ?? before;
      const gain = after - before;
      const isTarget = skill.id === state.scenario.targetId;
      return `
        <div class="compare-row ${isTarget ? "target" : ""}">
          <span class="compare-label">${escapeHtml(skill.label)}${isTarget ? "<em>目标</em>" : ""}</span>
          <span class="compare-bars" aria-hidden="true">
            <span class="compare-bar before"><i style="width:${percent(before)}"></i></span>
            <span class="compare-bar after"><i style="width:${percent(after)}"></i></span>
          </span>
          <span class="compare-value">${percent(before)} → ${percent(after)}<b class="${gain >= 0 ? "" : "negative"}">${gain >= 0 ? "+" : ""}${Math.round(gain * 100)}pt</b></span>
        </div>`;
    }).join("");
  }

  function renderReportStage() {
    const report = state.report;
    const correctRetest = state.retestResults.filter((item) => item.correct).length;
    const target = state.scenario.targetId;
    const before = report.masteryBefore[target] || 0;
    const after = report.masteryAfter[target] || 0;
    const safetyLabel = report.safety.requiresHuman ? "教师复核后执行" : "可自动推荐低风险练习";
    return `
      ${stageHeader("学习闭环已完成，下一步有据可依", "报告同时保留进步、未确定性、提示使用和人工确认边界，可下载为结构化 JSON。", "本轮完成")}
      <div class="report-banner">
        <span class="report-icon">✓</span>
        <div><h3>已完成“诊断 → 学习 → 复测”闭环</h3><p>${escapeHtml(state.scenario.recommendation)}</p></div>
      </div>
      <div class="report-grid">
        <div class="report-box"><span>目标技能掌握度</span><strong>${percent(before)} → ${percent(after)}（${after >= before ? "+" : ""}${Math.round((after - before) * 100)} 个百分点）</strong></div>
        <div class="report-box"><span>迁移复测</span><strong>${correctRetest}/${state.retestResults.length} 题正确</strong></div>
        <div class="report-box"><span>提示使用</span><strong>${state.hintLevel === 0 ? "独立完成，未调用提示" : `调用到 L${state.hintLevel}，已降低证据权重`}</strong></div>
        <div class="report-box"><span>自动化边界</span><strong>${escapeHtml(safetyLabel)}</strong></div>
      </div>
      <div class="compare-panel">
        <div class="compare-ring">${renderMasteryRing(before, after)}</div>
        <div class="compare-main">
          <h3>技能掌握度：更新前 → 更新后</h3>
          <p class="compare-note">浅色为诊断前的初始估计，深色为包含本轮全部证据后的估计；环形图中内环为最新掌握度。</p>
          <div class="compare-list">${renderCompareList()}</div>
        </div>
      </div>
      <div class="stage-actions">
        <button class="ghost-button" type="button" data-action="restart">再演示一次</button>
        <button class="primary-button" type="button" data-action="export-report"><span aria-hidden="true">⇩</span> 导出 JSON 报告</button>
      </div>`;
  }

  function renderTrace() {
    dom.trace.innerHTML = state.traces.slice().reverse().map((item) => `
      <div class="trace-item ${item.kind === "tool" ? "tool" : ""}">
        <span class="trace-icon">${escapeHtml(item.icon)}</span>
        <span class="trace-copy">
          <strong>${escapeHtml(item.title)}</strong>
          <small>${escapeHtml(item.time)} · ${escapeHtml(item.summary)}</small>
          <code>${escapeHtml(item.tool)}</code>
        </span>
      </div>`).join("");
  }

  function renderBoundary() {
    const safety = state.safety;
    const confidence = state.masteryResult
      ? (state.report ? state.report.safetyConfidence : state.masteryResult.confidence)
      : 0;
    const review = safety.requiresHuman;
    const title = state.masteryResult
      ? (review ? "需要教师确认" : "低风险自动推荐")
      : "等待诊断证据";
    const copy = state.masteryResult
      ? safety.permittedAction
      : "证据形成前不输出能力结论；当前仅允许开始匿名练习。";
    dom.boundary.className = `boundary-card ${review ? "review" : ""}`;
    dom.boundary.innerHTML = `
      <div class="boundary-head">
        <span class="boundary-icon" aria-hidden="true">${review ? "!" : "◇"}</span>
        <div><h2 id="boundary-title">${escapeHtml(title)}</h2><span>置信度与高风险边界</span></div>
      </div>
      <div class="confidence-row"><span class="bar"><span style="width:${percent(confidence)}"></span></span><strong>${state.masteryResult ? percent(confidence) : "待评估"}</strong></div>
      <p class="boundary-copy">${escapeHtml(copy)}</p>`;
  }

  function renderMastery() {
    if (!state.currentMastery) {
      dom.mastery.innerHTML = '<div class="mastery-placeholder"><div><span>◌</span><p>完成 3 道诊断题后<br />这里会显示掌握度与证据变化</p></div></div>';
      return;
    }
    dom.mastery.innerHTML = state.scenario.skillNodes.map((skill) => {
      const value = state.currentMastery[skill.id] ?? skill.prior;
      const before = state.masteryBefore[skill.id] ?? skill.prior;
      const gain = value - before;
      const level = value >= 0.72 ? "high" : value < 0.5 ? "low" : "";
      return `
        <div class="mastery-row ${level}">
          <span class="mastery-label"><strong>${escapeHtml(skill.label)}</strong><small>初始 ${percent(before)}</small></span>
          <span class="mastery-bar" aria-label="${escapeHtml(skill.label)}掌握度 ${percent(value)}"><span style="width:${percent(value)}"></span></span>
          <span class="mastery-value">${percent(value)}${Math.abs(gain) >= 0.005 ? `<i>${gain > 0 ? "+" : ""}${Math.round(gain * 100)}pt</i>` : ""}</span>
        </div>`;
    }).join("");
  }

  function renderGraph() {
    const nodes = state.scenario.skillNodes;
    const mastery = state.currentMastery || state.masteryBefore;
    const pathOrder = Object.fromEntries(state.plan.map((item, index) => [item.id, index + 1]));
    const nodeMap = Object.fromEntries(nodes.map((node) => [node.id, node]));
    const lines = [];
    for (const node of nodes) {
      for (const prerequisiteId of node.prerequisites || []) {
        const from = nodeMap[prerequisiteId];
        if (!from) continue;
        lines.push(`<line x1="${from.x}%" y1="${from.y}%" x2="${node.x}%" y2="${node.y}%"></line>`);
      }
    }
    dom.graph.className = "graph-content has-graph";
    dom.graph.innerHTML = `
      <svg class="graph-lines" aria-hidden="true" preserveAspectRatio="none">${lines.join("")}</svg>
      ${nodes.map((node) => {
        const score = mastery[node.id] ?? node.prior;
        const isTarget = node.id === state.scenario.targetId;
        const status = isTarget ? "target" : score >= 0.72 ? "mastered" : "focus";
        const order = pathOrder[node.id];
        return `<div class="graph-node ${status} ${order ? "path" : ""}" data-order="${order || ""}" style="left:${node.x}%;top:${node.y}%"><strong>${escapeHtml(node.label)}</strong><small>${percent(score)}</small></div>`;
      }).join("")}`;
  }

  function skillLabel(id) {
    return state.scenario.skillNodes.find((skill) => skill.id === id)?.label || id;
  }

  function renderTeacher() {
    const node = dom.teacher;
    if (!node) return;
    const badge = document.querySelector("#teacher-count");
    if (badge) badge.textContent = `${sessionArchive.length} 个闭环`;
    if (sessionArchive.length === 0) {
      node.innerHTML = `
        <div class="teacher-empty">
          <span aria-hidden="true">◫</span>
          <p><strong>还没有可汇总的班级数据</strong><br />完成至少一个“诊断 → 学习 → 复测”闭环后，这里会聚合共性薄弱点、复核队列与干预建议。数据仅在当前页面内存中汇总，关闭页面即清空。</p>
        </div>`;
      return;
    }

    const skillStats = new Map();
    for (const session of sessionArchive) {
      for (const [skillId, value] of Object.entries(session.after)) {
        const stat = skillStats.get(skillId) || { label: session.labels[skillId] || skillId, total: 0, count: 0 };
        stat.total += value;
        stat.count += 1;
        skillStats.set(skillId, stat);
      }
    }
    const weakList = [...skillStats.entries()]
      .map(([skillId, stat]) => ({ skillId, label: stat.label, average: stat.total / stat.count, count: stat.count }))
      .sort((a, b) => a.average - b.average)
      .slice(0, 3);
    const reviewQueue = sessionArchive.filter((session) => session.requiresHuman);
    const incompleteRetest = sessionArchive.filter((session) => session.retestCorrect < session.retestTotal);

    const advice = [];
    if (weakList.length > 0) {
      advice.push(`针对「${weakList[0].label}」安排 15 分钟小步微课，配合 3 道变式练习与 1 次即时复测；该技能在 ${weakList[0].count} 份已完成档案中平均掌握度仅 ${percent(weakList[0].average)}。`);
    }
    if (reviewQueue.length > 0) {
      advice.push(`复核队列中有 ${reviewQueue.length} 名学生证据置信度不足或存在冲突信号，建议先人工确认作答情况，再执行后续练习推荐。`);
    }
    if (incompleteRetest.length > 0) {
      advice.push(`${incompleteRetest.length} 名学生迁移复测未全部通过，下一轮建议从 L1 方向提示重新进入，而不是直接加大题量。`);
    }
    if (advice.length === 0) {
      advice.push("本轮所有会话均通过迁移验证且无需人工复核，可按现有路径继续低风险练习。");
    }

    node.innerHTML = `
      <div class="teacher-grid">
        <div class="teacher-block">
          <h3>共性薄弱点</h3>
          <ul class="weak-list">
            ${weakList.map((item, index) => `
              <li>
                <span class="weak-rank">${index + 1}</span>
                <div class="weak-main">
                  <strong>${escapeHtml(item.label)}</strong>
                  <span class="weak-bar"><i style="width:${percent(item.average)}"></i></span>
                </div>
                <span class="weak-value">${percent(item.average)}<small>均分 · ${item.count} 份</small></span>
              </li>`).join("")}
          </ul>
        </div>
        <div class="teacher-block">
          <h3>教师复核队列</h3>
          ${reviewQueue.length === 0
            ? '<p class="review-empty">本轮暂无待复核项，全部会话可自动推荐低风险练习。</p>'
            : `<ul class="review-list">${reviewQueue.map((session) => `
                <li>
                  <strong>${escapeHtml(session.alias)} · ${escapeHtml(session.grade)}</strong>
                  <span>${escapeHtml(session.goalShort)}</span>
                  <small>${session.conflict ? "证据存在冲突信号，保持人工确认" : `置信度 ${percent(session.confidence)}，低于自动执行阈值`}</small>
                </li>`).join("")}</ul>`}
        </div>
      </div>
      <div class="teacher-advice">
        <h3>干预建议 <em>由规则自动生成 · 仅供参考，最终由教师决定</em></h3>
        <ol>${advice.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ol>
      </div>
      <p class="teacher-note">汇总范围：本页 ${sessionArchive.length} 个已完成闭环 · 数据不出浏览器</p>`;
  }

  function beginDiagnosis() {
    addTrace("event", "学习目标已确认", state.scenario.goalShort, "goal.confirm()");
    addTrace("tool", "生成诊断探针", "选择 3 个最小覆盖问题，不读取无关信息", "assessment.selectProbes(count:3)");
    setStage(1);
  }

  function submitDiagnosis() {
    const questions = state.active.diagnosis;
    const question = questions[state.diagnosisIndex];
    const selected = state.diagnosisSelections[question.id];
    if (selected === undefined) return showToast("请先选择一个答案");
    const correct = selected === question.answer;
    state.diagnosisResults.push({
      questionId: question.id,
      skillId: question.skillId,
      selected,
      correct,
      weight: 1,
      misconception: question.misconception,
    });
    addTrace(
      "tool",
      `诊断证据 ${state.diagnosisIndex + 1} 已评分`,
      `${skillLabel(question.skillId)} · ${correct ? "正向证据" : "发现待确认缺口"}`,
      `assessment.score(${correct ? "correct" : "incorrect"})`
    );

    if (state.diagnosisIndex < questions.length - 1) {
      state.diagnosisIndex += 1;
      renderAll();
      return;
    }

    state.masteryResult = Engine.estimateMastery(
      state.scenario.skillNodes,
      state.diagnosisResults,
      { conflictingSignals: state.scenario.conflictingSignals }
    );
    state.currentMastery = { ...state.masteryResult.mastery };
    state.safety = Engine.assessSafety({
      confidence: state.masteryResult.confidence,
      evidenceCount: state.diagnosisResults.length,
      conflictingSignals: state.scenario.conflictingSignals,
    });
    addTrace(
      "tool",
      "技能掌握度已更新",
      `BKT 更新 ${state.masteryResult.history.length} 条证据 · 置信度 ${percent(state.masteryResult.confidence)}`,
      "mastery.updateWeightedBKT()"
    );
    addTrace(
      "tool",
      "安全边界已检查",
      state.safety.requiresHuman ? "存在低置信度或冲突信号，转教师复核" : "仅开放低风险练习推荐",
      "safety.checkHumanBoundary()"
    );
    setStage(2);
  }

  function buildLearningPlan() {
    state.plan = Engine.buildPlan(
      state.scenario.skillNodes,
      state.scenario.targetId,
      state.currentMastery,
      0.72
    );
    addTrace(
      "tool",
      "个性化路径已生成",
      `从 ${state.scenario.skillNodes.length} 个节点中选择 ${state.plan.length} 个必要节点`,
      "knowledgeGraph.plan(threshold:0.72)"
    );
    setStage(3);
  }

  function startAdaptiveTask() {
    addTrace(
      "tool",
      "自适应任务已匹配",
      `目标技能：${skillLabel(state.active.adaptive.skillId)} · 难度：最近发展区`,
      "task.select(zone:proximal)"
    );
    setStage(4);
  }

  function requestHint() {
    state.hintLevel = Math.max(1, state.hintLevel);
    state.adaptiveCorrect = false;
    addTrace("tool", "已调用 L1 方向提示", "只给方向，不直接给答案", "tutor.hint(level:1)");
    setStage(5);
  }

  function submitAdaptiveTask() {
    const task = state.active.adaptive;
    if (state.adaptiveSelection === null) return showToast("请先选择一个答案");
    const correct = state.adaptiveSelection === task.answer;
    const attempt = {
      questionId: task.id,
      skillId: task.skillId,
      selected: state.adaptiveSelection,
      correct,
      hintLevel: state.hintLevel,
      weight: Math.max(0.35, 1 - state.hintLevel * 0.2),
    };
    state.adaptiveAttempts.push(attempt);
    state.adaptiveCorrect = correct;
    addTrace(
      "tool",
      `自适应任务第 ${state.adaptiveAttempts.length} 次作答`,
      `${correct ? "完成" : "未完成"} · 证据权重 ${attempt.weight.toFixed(2)}`,
      "assessment.scoreAdaptive()"
    );
    if (!correct) {
      state.hintLevel = Math.max(1, state.hintLevel);
      addTrace("tool", "启用最小必要提示", "从 L1 开始，避免直接展示完整过程", "tutor.hint(level:1)");
    }
    setStage(5);
  }

  function revealHint(level) {
    if (level !== state.hintLevel + 1 || level > 3) return;
    state.hintLevel = level;
    const labels = ["方向", "关键线索", "完整脚手架"];
    addTrace(
      "tool",
      `已调用 L${level} ${labels[level - 1]}提示`,
      level === 3 ? "提供完整脚手架，后续证据将降低权重" : "仍保留学生主动完成空间",
      `tutor.hint(level:${level})`
    );
    renderAll();
  }

  function retryTask() {
    state.adaptiveSelection = null;
    addTrace("event", "返回自适应任务", `保留 L${state.hintLevel} 提示使用记录`, "task.retry()");
    setStage(4);
  }

  function startRetest() {
    addTrace(
      "tool",
      "迁移复测已生成",
      "替换题面与情境，避免原题记忆造成假进步",
      "assessment.buildTransferCheck(count:2)"
    );
    setStage(6);
  }

  function submitRetest() {
    const questions = state.active.retest;
    const question = questions[state.retestIndex];
    const selected = state.retestSelections[question.id];
    if (selected === undefined) return showToast("请先选择一个答案");
    const correct = selected === question.answer;
    state.retestResults.push({
      questionId: question.id,
      skillId: question.skillId,
      selected,
      correct,
      weight: 1.15,
    });
    addTrace(
      "tool",
      `迁移证据 ${state.retestIndex + 1} 已评分`,
      `${skillLabel(question.skillId)} · ${correct ? "通过迁移验证" : "仍需巩固"}`,
      "assessment.scoreTransfer()"
    );

    if (state.retestIndex < questions.length - 1) {
      state.retestIndex += 1;
      renderAll();
      return;
    }

    finalizeReport();
    setStage(7);
  }

  function finalizeReport() {
    const adaptiveEvidence = state.adaptiveAttempts.length
      ? [state.adaptiveAttempts[state.adaptiveAttempts.length - 1]]
      : [];
    const updateEvidence = [...adaptiveEvidence, ...state.retestResults];
    const skillsWithUpdatedPrior = state.scenario.skillNodes.map((skill) => ({
      ...skill,
      prior: state.currentMastery[skill.id],
    }));
    const finalEstimate = Engine.estimateMastery(skillsWithUpdatedPrior, updateEvidence, {
      conflictingSignals: state.scenario.conflictingSignals,
    });
    state.currentMastery = { ...finalEstimate.mastery };
    const combinedConfidence = Engine.deriveConfidence(
      state.diagnosisResults.length + updateEvidence.length,
      state.scenario.conflictingSignals
    );
    state.safety = Engine.assessSafety({
      confidence: combinedConfidence,
      evidenceCount: state.diagnosisResults.length + updateEvidence.length,
      conflictingSignals: state.scenario.conflictingSignals,
    });
    state.report = Engine.buildReport({
      student: {
        alias: state.scenario.student.name,
        grade: state.scenario.student.grade,
        scenarioId: state.scenario.id,
      },
      goal: state.scenario.goal,
      before: state.masteryBefore,
      after: state.currentMastery,
      learningPath: state.plan,
      evidence: [...state.diagnosisResults, ...state.adaptiveAttempts, ...state.retestResults],
      safety: state.safety,
      recommendation: state.scenario.recommendation,
    });
    state.report.safetyConfidence = combinedConfidence;
    state.report.hintLevelUsed = state.hintLevel;
    state.report.executionTrace = state.traces.map(({ time, title, tool }) => ({ time, title, tool }));
    addTrace(
      "tool",
      "本轮报告已在浏览器生成",
      `汇总 ${state.report.evidence.length} 条证据 · ${state.safety.requiresHuman ? "标记教师复核" : "可继续低风险练习"}`,
      "report.buildLocalJSON()"
    );
    sessionArchive.push({
      scenarioId: state.scenario.id,
      imported: Boolean(state.scenario.imported),
      alias: state.scenario.student.name,
      grade: state.scenario.student.grade,
      goalShort: state.scenario.goalShort,
      targetId: state.scenario.targetId,
      targetLabel: skillLabel(state.scenario.targetId),
      labels: Object.fromEntries(state.scenario.skillNodes.map((skill) => [skill.id, skill.label])),
      before: { ...state.masteryBefore },
      after: { ...state.currentMastery },
      requiresHuman: state.safety.requiresHuman,
      confidence: combinedConfidence,
      conflict: state.scenario.conflictingSignals > 0,
      retestCorrect: state.retestResults.filter((item) => item.correct).length,
      retestTotal: state.retestResults.length,
      hintLevel: state.hintLevel,
    });
  }

  function exportReport() {
    if (!state.report) return;
    const report = {
      ...state.report,
      executionTrace: state.traces.map(({ time, title, summary, tool }) => ({ time, title, summary, tool })),
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `learnloop-report-${state.scenario.id}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    addTrace("tool", "JSON 报告已导出", "文件仅由当前浏览器生成，未发送到服务器", "report.download(local)");
    renderTrace();
    showToast("JSON 报告已下载到浏览器默认下载位置");
  }

  function findBestTemplate(skillIds) {
    let best = null;
    let bestOverlap = 0;
    for (const template of scenarios) {
      const overlap = skillIds.filter((id) => template.skillNodes.some((node) => node.id === id)).length;
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        best = template;
      }
    }
    return bestOverlap >= 4 ? best : null;
  }

  function importStudentProfiles(profile) {
    if (!profile || typeof profile !== "object" || !Array.isArray(profile.students)) {
      showToast("档案格式不符：需要包含 students 数组（参考 sample-data/students.json）");
      return { added: 0, firstIndex: -1 };
    }
    let added = 0;
    let firstIndex = -1;
    for (const entry of profile.students) {
      if (!entry || typeof entry !== "object" || !entry.initialMastery) continue;
      const template = findBestTemplate(Object.keys(entry.initialMastery));
      if (!template) continue;
      const scenarioId = `imported-${entry.id || String(runtimeScenarios.length)}`;
      if (runtimeScenarios.some((item) => item.id === scenarioId)) continue;
      const alias = entry.alias || "导入学生";
      const scenario = {
        ...template,
        id: scenarioId,
        imported: true,
        student: {
          ...template.student,
          name: alias,
          avatar: alias.trim().slice(-1) || "档",
          grade: entry.grade || template.student.grade,
          studyPattern: entry.safetyExpectation
            ? `${template.student.studyPattern.replace(/。+$/, "")}；档案标注：${entry.safetyExpectation.replace(/。+$/, "")}`
            : template.student.studyPattern,
        },
        goal: entry.goal || template.goal,
        goalShort: entry.goal ? `${entry.goal.slice(0, 14)}${entry.goal.length > 14 ? "…" : ""}` : template.goalShort,
        context: `来自本地导入的匿名学习档案（schema ${profile.schemaVersion || "1.0"}），初始掌握度取档案记录值，题目复用匹配场景的变式题池。`,
        skillNodes: template.skillNodes.map((node) => ({
          ...node,
          prior: typeof entry.initialMastery[node.id] === "number" ? entry.initialMastery[node.id] : node.prior,
        })),
        conflictingSignals: entry.conflictingSignals || 0,
      };
      runtimeScenarios.push(scenario);
      if (firstIndex === -1) firstIndex = runtimeScenarios.length - 1;
      added += 1;
    }
    return { added, firstIndex };
  }

  function handleImportFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      let profile = null;
      try {
        profile = JSON.parse(reader.result);
      } catch {
        showToast("档案解析失败：文件不是合法 JSON");
        return;
      }
      const { added, firstIndex } = importStudentProfiles(profile);
      if (added === 0) {
        showToast("没有新增档案：学生已导入过，或技能与内置场景匹配不足");
        return;
      }
      if (firstIndex >= 0) switchScenario(firstIndex);
      addTrace(
        "event",
        "本地学习档案已导入",
        `新增 ${added} 个匿名学生场景，文件内容仅保留在页面内存中`,
        "archive.importLocal(file:json)"
      );
      renderAll();
      showToast(`已导入 ${added} 份匿名档案，可像内置场景一样完成闭环`);
    };
    reader.onerror = () => showToast("档案读取失败，请重试");
    reader.readAsText(file, "utf-8");
  }

  function showModal(type) {
    if (type === "algorithm") {
      dom.modalKicker.textContent = "算法说明";
      dom.modalTitle.textContent = "掌握度如何更新？";
      dom.modalBody.innerHTML = `
        <h3>1. 初始值不是定论</h3>
        <p>预置场景给每个技能一个初始掌握度 P(K)。它只代表进入本轮前的估计，并非学生能力标签。</p>
        <h3>2. 加权贝叶斯更新</h3>
        <div class="formula-box">后验优势比 = 先验优势比 × (证据似然比 ^ 证据权重)<br />答对似然比 = (1 − 失误率) / 猜测率<br />答错似然比 = 失误率 / (1 − 猜测率)</div>
        <p>Demo 使用：失误率 10%、猜测率 20%、学习转移率 12%。使用提示后，证据权重会降低，避免“在帮助下完成”被当作独立掌握。</p>
        <h3>3. 可解释，但仍有边界</h3>
        <ul><li>少量作答不能代表完整能力；</li><li>课堂表现、语言理解、情绪等因素可能造成冲突证据；</li><li>掌握度仅用于推荐低风险练习，不用于诊断、分班、处分或升学。</li></ul>`;
    } else {
      dom.modalKicker.textContent = "负责任 AI";
      dom.modalTitle.textContent = "隐私与人工确认边界";
      dom.modalBody.innerHTML = `
        <h3>本地优先</h3>
        <p>本 Demo 不需要登录、不发起网络请求。学生场景、作答、掌握度与报告都只在当前页面内存中处理；关闭或刷新页面即清空。导出 JSON 只会触发本地文件下载。</p>
        <h3>最小必要数据</h3>
        <p>演示使用虚构别名，不采集真实姓名、联系方式、学校、精确地址、设备标识或生物特征。真实产品应由学校配置保存周期、访问控制和删除机制。</p>
        <h3>必须由人确认的情况</h3>
        <ul><li>置信度低于 60%、有效证据少于 3 条，或证据互相矛盾；</li><li>任何学习障碍、心理或医学诊断标签；</li><li>成绩处分、分班、升学、资源剥夺等高风险决定。</li></ul>
        <h3>Agent 可以做什么</h3>
        <p>在边界内选择低风险练习、逐层提供提示、汇总学习证据；教师与学生可以覆盖建议，所有关键动作均在“执行轨迹”中可见。</p>`;
    }
    if (typeof dom.modal.showModal === "function") dom.modal.showModal();
    else dom.modal.setAttribute("open", "");
  }

  dom.scenarioGrid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-scenario]");
    if (button) switchScenario(Number(button.dataset.scenario));
  });

  dom.stage.addEventListener("change", (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || input.type !== "radio") return;
    const value = Number(input.value);
    if (input.name === "diagnosis-choice") {
      const question = state.active.diagnosis[state.diagnosisIndex];
      state.diagnosisSelections[question.id] = value;
    } else if (input.name === "adaptive-choice") {
      state.adaptiveSelection = value;
    } else if (input.name === "retest-choice") {
      const question = state.active.retest[state.retestIndex];
      state.retestSelections[question.id] = value;
    }
    renderStage();
  });

  dom.stage.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button || button.disabled) return;
    const action = button.dataset.action;
    const actions = {
      "start-diagnosis": beginDiagnosis,
      "submit-diagnosis": submitDiagnosis,
      "open-algorithm": () => showModal("algorithm"),
      "build-plan": buildLearningPlan,
      "start-task": startAdaptiveTask,
      "request-hint": requestHint,
      "submit-task": submitAdaptiveTask,
      "reveal-hint": () => revealHint(Number(button.dataset.level)),
      "retry-task": retryTask,
      "start-retest": startRetest,
      "submit-retest": submitRetest,
      "export-report": exportReport,
      restart: resetCurrent,
    };
    actions[action]?.();
  });

  dom.reset.addEventListener("click", resetCurrent);
  dom.privacy.addEventListener("click", () => showModal("privacy"));
  dom.algorithm.addEventListener("click", () => showModal("algorithm"));
  if (dom.importButton && dom.importInput) {
    dom.importButton.addEventListener("click", () => dom.importInput.click());
    dom.importInput.addEventListener("change", () => {
      const file = dom.importInput.files && dom.importInput.files[0];
      if (file) handleImportFile(file);
      dom.importInput.value = "";
    });
  }
  dom.modalClose.addEventListener("click", () => dom.modal.close());
  dom.modal.addEventListener("click", (event) => {
    const rect = dom.modal.getBoundingClientRect();
    const outside = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
    if (outside) dom.modal.close();
  });

  renderAll();
})();
