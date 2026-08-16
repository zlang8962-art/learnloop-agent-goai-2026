(function (root) {
  "use strict";

  root.LEARNLOOP_SCENARIOS = [
    {
      id: "student-a",
      graphKey: "fraction",
      student: {
        name: "学生 A",
        avatar: "A",
        grade: "七年级",
        classLabel: "七年级（3）班",
        studyPattern: "计算细心，但容易机械套步骤",
      },
      theme: "indigo",
      targetId: "fraction-equation",
      goal: "理解分式方程的去分母依据，并能主动检验增根",
      goalShort: "分式方程 · 去分母与验根",
      context: "最近 6 次作业中，去分母正确率 50%，验根步骤漏写 4 次。",
      skillNodes: [
        { id: "fraction-meaning", label: "分式与定义域", prior: 0.72, prerequisites: [], x: 12, y: 66 },
        { id: "common-denominator", label: "最简公分母", prior: 0.46, prerequisites: ["fraction-meaning"], x: 35, y: 28 },
        { id: "equivalent-transform", label: "等式同解变形", prior: 0.61, prerequisites: [], x: 35, y: 80 },
        { id: "fraction-equation", label: "分式方程求解", prior: 0.41, prerequisites: ["common-denominator", "equivalent-transform"], x: 64, y: 52 },
        { id: "root-check", label: "验根与增根", prior: 0.34, prerequisites: ["fraction-equation"], x: 88, y: 52 },
      ],
      diagnosisPools: [
        [
          {
            id: "lx-d1",
            skillId: "fraction-meaning",
            prompt: "分式 2/(x−3) 有意义时，x 应满足什么条件？",
            choices: ["x ≠ 3", "x = 3", "x ≠ −3", "任意实数"],
            answer: 0,
            misconception: "把分母非零条件与分子混淆",
          },
          {
            id: "lx-d1v2",
            skillId: "fraction-meaning",
            prompt: "分式 5/(2x+4) 有意义时，x 应满足什么条件？",
            choices: ["x ≠ −2", "x = −2", "x ≠ 2", "x > −2"],
            answer: 0,
            misconception: "解分母为零时移项出错",
          },
        ],
        [
          {
            id: "lx-d2",
            skillId: "common-denominator",
            prompt: "方程 1/x + 1/(2x) = 3 的最简公分母是？",
            choices: ["x", "2x", "3x", "2x²"],
            answer: 1,
            misconception: "把分母相加或无必要地升次",
          },
          {
            id: "lx-d2v2",
            skillId: "common-denominator",
            prompt: "方程 2/x − 1/(x+1) = 1 的最简公分母是？",
            choices: ["x(x+1)", "x+1", "2x(x+1)", "x²+1"],
            answer: 0,
            misconception: "漏掉某个分母的因式",
          },
        ],
        [
          {
            id: "lx-d3",
            skillId: "root-check",
            prompt: "解分式方程后，为什么必须把解代回原方程检验？",
            choices: ["让过程更完整", "去分母可能产生增根", "检查计算速度", "所有方程都必须验两次"],
            answer: 1,
            misconception: "未理解去分母并非永远同解",
          },
          {
            id: "lx-d3v2",
            skillId: "root-check",
            prompt: "分式方程去分母后产生增根的原因是？",
            choices: [
              "去分母时扩大了未知数的取值范围",
              "计算顺序不对",
              "分式写法不规范",
              "方程次数变高了",
            ],
            answer: 0,
            misconception: "把增根当成纯粹的计算失误",
          },
        ],
      ],
      adaptivePool: [
        {
          id: "lx-a1",
          skillId: "fraction-equation",
          prompt: "解方程：2/(x−1) = 3/(x+1)。第一步最合适的是？",
          choices: ["两边同乘 (x−1)(x+1)", "两边同时加 1", "分子分母分别相乘", "直接令两个分母相等"],
          answer: 0,
          hints: [
            "先找能同时消去两个分母的表达式。",
            "分母是 x−1 与 x+1，它们的公分母是 (x−1)(x+1)。",
            "两边同乘 (x−1)(x+1)，得到 2(x+1)=3(x−1)，最后别忘了检查 x≠±1。",
          ],
        },
        {
          id: "lx-a1v2",
          skillId: "fraction-equation",
          prompt: "解方程：5/(x+2) = 1。第一步最合适的是？",
          choices: ["两边同乘 (x+2)", "两边同时平方", "分子分母同减 2", "先算出 x+2 的值"],
          answer: 0,
          hints: [
            "找一个能一次消去分母的因式。",
            "分母是 x+2，两边同乘 (x+2) 就得到整式方程。",
            "两边同乘 (x+2) 得 5 = x+2，解得 x=−3；代回检验分母 x+2=−1≠0，是有效解。",
          ],
        },
      ],
      retestPools: [
        [
          {
            id: "lx-r1",
            skillId: "common-denominator",
            prompt: "方程 3/(x+2) − 1/x = 1 的公分母是？",
            choices: ["x+2", "x(x+2)", "2x", "x²+2"],
            answer: 1,
          },
          {
            id: "lx-r1v2",
            skillId: "common-denominator",
            prompt: "方程 x/(x−1) = 2/(x−1) 的解的情况是？",
            choices: ["x=2，是有效解", "x=1，需舍去", "无解", "x=2 和 x=1 都是解"],
            answer: 0,
          },
        ],
        [
          {
            id: "lx-r2",
            skillId: "root-check",
            prompt: "若计算得到 x=1，而原方程分母含 x−1，应如何处理？",
            choices: ["保留 x=1", "舍去，它使原分母为 0", "改成 x=−1", "再乘一次分母"],
            answer: 1,
          },
          {
            id: "lx-r2v2",
            skillId: "root-check",
            prompt: "方程 1/(x−1) = 2/(x²−1) 去分母后得 x+1=2，即 x=1。应如何处理？",
            choices: ["x=1 使原分母为 0，舍去，原方程无解", "保留 x=1", "改为 x=−1", "两边再除以 x−1"],
            answer: 0,
          },
        ],
      ],
      recommendation:
        "明天安排 8 分钟“公分母→去分母→定义域检验”双栏练习；若连续两组均超过 80%，再进入含参数分式方程。",
      conflictingSignals: 0,
    },
    {
      id: "student-b",
      graphKey: "triangle",
      student: {
        name: "学生 B",
        avatar: "B",
        grade: "八年级",
        classLabel: "八年级（1）班",
        studyPattern: "图形直觉较强，证明语言与条件调用不稳定",
      },
      theme: "amber",
      targetId: "triangle-proof",
      goal: "从题设中提取条件，选择全等判定并写出完整证明链",
      goalShort: "三角形全等 · 证明链",
      context: "课堂口答往往正确，但书面证明的条件缺失；作业与课堂表现存在冲突。",
      skillNodes: [
        { id: "symbol-language", label: "图形符号语言", prior: 0.58, prerequisites: [], x: 12, y: 35 },
        { id: "condition-extract", label: "题设条件提取", prior: 0.44, prerequisites: ["symbol-language"], x: 38, y: 28 },
        { id: "congruence-rules", label: "全等判定规则", prior: 0.67, prerequisites: [], x: 38, y: 78 },
        { id: "triangle-proof", label: "完整证明链", prior: 0.39, prerequisites: ["condition-extract", "congruence-rules"], x: 68, y: 52 },
        { id: "transfer", label: "变式迁移", prior: 0.31, prerequisites: ["triangle-proof"], x: 89, y: 52 },
      ],
      diagnosisPools: [
        [
          {
            id: "cz-d1",
            skillId: "symbol-language",
            prompt: "“AB 与 CD 长度相等”应规范写作？",
            choices: ["AB // CD", "AB = CD", "∠AB = ∠CD", "AB ⟂ CD"],
            answer: 1,
            misconception: "线段、直线位置关系符号混用",
          },
          {
            id: "cz-d1v2",
            skillId: "symbol-language",
            prompt: "“∠ABC 与 ∠ABD 互余”应规范写作？",
            choices: ["∠ABC + ∠ABD = 90°", "∠ABC = ∠ABD", "∠ABC ⟂ ∠ABD", "∠ABC + ∠ABD = 180°"],
            answer: 0,
            misconception: "互余与互补的符号表达混淆",
          },
        ],
        [
          {
            id: "cz-d2",
            skillId: "congruence-rules",
            prompt: "以下哪一组条件不能单独判定两个三角形全等？",
            choices: ["SSS", "SAS", "AAA", "ASA"],
            answer: 2,
            misconception: "将相似条件 AAA 误作全等条件",
          },
          {
            id: "cz-d2v2",
            skillId: "congruence-rules",
            prompt: "两个直角三角形中，斜边和一条直角边对应相等，能否判定全等？",
            choices: ["能，依据 HL 定理", "不能，还缺一个角", "只能判定相似", "取决于图形位置"],
            answer: 0,
            misconception: "不了解直角三角形的专用判定",
          },
        ],
        [
          {
            id: "cz-d3",
            skillId: "condition-extract",
            prompt: "已知 M 是线段 AB 的中点，可以直接得到？",
            choices: ["AM = MB", "AM ⟂ MB", "AB = AM", "∠A = ∠B"],
            answer: 0,
            misconception: "不能把自然语言题设转为可用等量条件",
          },
          {
            id: "cz-d3v2",
            skillId: "condition-extract",
            prompt: "已知 AB∥CD，可以直接得到的角关系是？",
            choices: ["同位角相等", "AB = CD", "∠A = ∠B", "AC = BD"],
            answer: 0,
            misconception: "把位置关系误当数量关系",
          },
        ],
      ],
      adaptivePool: [
        {
          id: "cz-a1",
          skillId: "triangle-proof",
          prompt: "已知 AB=AC，AD 平分∠BAC。证明 △ABD≌△ACD，还缺少的公共条件是？",
          choices: ["BD=CD", "AD=AD", "∠B=∠C", "AB∥AC"],
          answer: 1,
          hints: [
            "观察两个三角形重合的那条边。",
            "同一条线段既属于 △ABD，也属于 △ACD。",
            "补充 AD=AD；结合 AB=AC、∠BAD=∠CAD，可用 SAS 判定全等。",
          ],
        },
        {
          id: "cz-a1v2",
          skillId: "triangle-proof",
          prompt: "已知 AB=AC，BD=CD。证明 △ABD≌△ACD，最直接的判据是？",
          choices: ["SSS：三边对应相等", "AAA：三角对应相等", "缺少角条件，无法判定", "只能用全等定义"],
          answer: 0,
          hints: [
            "数一数三条对应边是否都相等。",
            "AB=AC、BD=CD 已给出，再找第三条边。",
            "AD 是两个三角形的公共边，三边对应相等，用 SSS。",
          ],
        },
      ],
      retestPools: [
        [
          {
            id: "cz-r1",
            skillId: "condition-extract",
            prompt: "若 O 是 AC 与 BD 的交点，证明相关三角形时可直接使用的角关系是？",
            choices: ["邻补角相等", "对顶角相等", "任意角相等", "同旁内角互补"],
            answer: 1,
          },
          {
            id: "cz-r1v2",
            skillId: "condition-extract",
            prompt: "“点 C 在线段 AB 上，且 C 是 AB 的中点”等价于？",
            choices: ["AC = CB = AB/2", "AC ⟂ CB", "C 在 AB 的延长线上", "AB = 2AC + CB"],
            answer: 0,
          },
        ],
        [
          {
            id: "cz-r2",
            skillId: "triangle-proof",
            prompt: "AB=DE、∠A=∠D、AC=DF，应用哪种判定？",
            choices: ["SSS", "SAS", "ASA", "AAA"],
            answer: 1,
          },
          {
            id: "cz-r2v2",
            skillId: "triangle-proof",
            prompt: "△ABC 与 △DEF 中，AB=DE、BC=EF、∠B=∠E，应用哪种判定？",
            choices: ["SAS", "SSS", "ASA", "AAS"],
            answer: 0,
          },
        ],
      ],
      recommendation:
        "先让教师核对课堂口答与书面作业的差异来源；确认后再安排“圈条件—标图—写依据”的 3 题微练习，不据此贴能力标签。",
      conflictingSignals: 1,
    },
  ];
})(typeof globalThis !== "undefined" ? globalThis : this);
