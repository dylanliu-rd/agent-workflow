export const meta = {
  name: 'sasd-ticket',
  description: 'JIRA 票號驅動的 SASD 多 agent 流程：定範圍 → 需求 → 分析 → 設計（high-risk 停下待核准）→ 實作 → 驗證與審查 → commit（不 push）',
  whenToUse: '使用者給 JIRA 票號與需求，要走 orchestrator / SASD 流程並在 /workflows 追蹤各 agent 進度時。',
  phases: [
    { title: 'Phase 0 定範圍', detail: 'orchestrator：定位專案、判規模、建 tasks.md' },
    { title: 'Phase 1 需求', detail: 'requirement-analyst → requirements.md' },
    { title: 'Phase 2 分析', detail: 'sasd-analyst → analysis.md、traceability.md' },
    { title: 'Phase 3 設計', detail: 'system-architect → design.md、ADR；再依 spec-document skill 同步 docs/specs/<slug>/spec.md；high-risk 停下待核准' },
    { title: 'Phase 4 實作', detail: 'orchestrator 拆任務 → developer 依依賴分波次（TDD）' },
    { title: 'Phase 5 驗證與審查', detail: 'qa-engineer ∥ code-reviewer；blocking / major 回修後重驗' },
    { title: 'Commit', detail: '全綠且 args.commit 為 true 才 commit；絕不 push' },
  ],
}

// ---------------------------------------------------------------------------
// args 契約（由 jira-ticket-workflow skill 組好後傳入）
//   workspace    必填  工作區（本 repo 根目錄）絕對路徑；jira-ticket-workflow skill 以目前目錄填入
//   ticket       必填  'ABC-123'
//   requirement  必填  使用者原始需求（逐字）
//   date         必填  'YYYY-MM-DD'（script 內不能用 Date）
//   slug         選填  未給則由 Phase 0 決定
//   spec         選填  規格文件絕對路徑（docs/specs/<slug>/spec.md）；規格先行時必填，agent 只讀、不得推翻其決策；標頭「生效變更」列的 changes/CR-NNN-*.md 優先於正文
//   projects     選填  目標專案絕對路徑陣列；未給則由 Phase 0 決定
//   workdirs     選填  { 原始專案路徑: worktree 路徑 }；Phase 4 起（實作 / 驗證 / 審查 / commit）改在 worktree 執行，Phase 0–3 prompt 不變以命中快取
//   facts        選填  已確認事實（字串陣列，例如目前分支）
//   excluded     選填  已排除的事 / 限制（字串陣列）
//   stopAfter    選填  'phase3' | 'phase5'（預設 phase5）
//   approved     選填  high-risk 的 Phase 3 是否已獲使用者核准（預設 false）
//   decisions    選填  使用者對開放問題 / 核准項目的決策（逐字；只進 Phase 4 之後的 prompt）
//   commit       選填  Phase 5 全綠後是否 commit（預設 false；永不 push）
//   acceptUnverified 選填  FR / NFR id 陣列或 'all'：使用者明示接受這些需求只有 unit-mock 證據（無 runtime / integration）仍視為全綠；未列入的證據缺口會讓 Phase 5 停下（evidence gate）
//   branch       選填  程式碼必須落在的分支名；不符就停
//   role         必填  'backend' | 'frontend' | 'fullstack'：開發者角色，取自工作區 .env 的 DEVELOPER_ROLE（jira-ticket-workflow 讀取後傳入；.env 未填好時 skill 必須先問開發者並寫入，不可猜）。只影響分支策略的說明，不改 phase 流程
//   customAgents 選填  true 時以 .claude/agents 的自訂 agentType 啟動（需在 agent/ 啟動 Claude Code）
//   maxFixRounds 選填  Phase 5 回修輪數上限（預設 2）
// ---------------------------------------------------------------------------

const must = (v, n) => { if (!v) throw new Error(`args.${n} 必填`); return v }
const WS = must(args && args.workspace, 'workspace').replace(/\/+$/, '')
const ROLE = (r) => `${WS}/.claude/agents/${r}.md`

const ticket = must(args && args.ticket, 'ticket').toUpperCase()
const requirement = must(args && args.requirement, 'requirement')
const date = must(args && args.date, 'date')
const stopAfter = (args && args.stopAfter) || 'phase5'
const approved = !!(args && args.approved)
const decisions = (args && args.decisions) || ''
const wantCommit = !!(args && args.commit)
const acceptUnverified = (args && args.acceptUnverified) || []
const branch = (args && args.branch) || ''
const customAgents = !!(args && args.customAgents)
const maxFixRounds = (args && args.maxFixRounds) || 2
const ROLE_STRATEGY = {
  backend: '後端工程師：先開 <base>-backend 完成後端並單獨全綠（正式 PR 由它送出），再自它開 <base>-fullstack 在真實後端上整合前端；前端任務落在 fullstack 分支',
  frontend: '前端工程師：先開 <base>-frontend 依 spec 第 4 章契約以 MSW / mock 完成前端並單獨全綠（正式 PR 由它送出），再自它開 <base>-fullstack 接上真實後端整合；mock 形狀須與契約逐字一致',
  fullstack: '同一人做前後端：單一 <base> 分支，每個 commit 只碰一個 package，要分 PR 時依 README 2.5 以 cherry-pick 拆 -backend / -frontend',
}
const role = must(args && args.role, 'role')
if (!ROLE_STRATEGY[role]) throw new Error(`args.role 必須是 backend | frontend | fullstack，收到 ${role}；請先確認工作區 .env 的 DEVELOPER_ROLE`)
const roleNote = `開發者角色：${role}（取自工作區 .env 的 DEVELOPER_ROLE）。分支策略：${ROLE_STRATEGY[role]}。<base> = feat/<票號>/<kebab-slug>；fullstack 分支不是上推目標。詳見 agent-workspace skill「開發者角色與分支策略」。`

let slug = (args && args.slug) || ''
const spec = (args && args.spec) || ''
let projects = (args && args.projects) || []
const facts = (args && args.facts) || []
const excluded = (args && args.excluded) || []
const workdirs = (args && args.workdirs) || {}
const wd = (p) => workdirs[p] || p
const wdNote = Object.keys(workdirs).length
  ? `工作目錄對應（本階段一律在右側 worktree 路徑執行所有指令與 git 操作；左側原始路徑是使用者正在用的其他分支，不得 cd 進去、不得改動、不得切換其分支；驗收條件、tasks.md、已確認事實中出現的左側路徑一律讀成右側路徑）：\n- ${Object.entries(workdirs).map(([a, b]) => `${a} → ${b}`).join('\n- ')}`
  : ''

const docs = () => ({
  tasks: `${WS}/docs/tasks/${slug}/tasks.md`,
  requirements: `${WS}/docs/requirements/${slug}/requirements.md`,
  analysis: `${WS}/docs/sasd/${slug}/analysis.md`,
  traceability: `${WS}/docs/sasd/${slug}/traceability.md`,
  design: `${WS}/docs/architecture/${slug}/design.md`,
  adrDir: `${WS}/docs/architecture/decisions/`,
})

// 共用前言：刻意不含 decisions / approved / commit，讓 Phase 0–3 的 prompt 在重跑（resume）時命中快取
function preamble(role) {
  return [
    `你要扮演 \`${role}\` agent。先完整讀取並嚴格遵守角色定義：${ROLE(role)}`,
    `再讀 skill：${WS}/.claude/skills/agent-workspace/SKILL.md、${WS}/.claude/skills/project-catalog/SKILL.md`,
    `工作區：${WS}。文件只寫 docs/requirements、docs/sasd、docs/architecture、docs/tasks；docs/specs/<slug>/spec.md 只讀（唯一例外：被明確指名依 spec-document skill 同步）；docs/reference/ 只讀；文件內路徑相對於工作區根目錄，程式檔寫 ../<project>/<path>。`,
    spec ? `規格文件（規格先行，最高優先的需求與契約來源；不得推翻其已定案決策，衝突停下回報）：${spec}。標頭「生效變更」列若登記了 changes/CR-NNN-*.md，必須一併讀取且 CR 優先於正文（同一章節以 CR 的「變更後」為準；多個 CR 以編號大者為準）；狀態仍為「提案」的 CR 不是契約。需要調整 spec 時不得自行修改，停下回報由使用者開 CR。` : '',
    `票號：${ticket}`,
    `slug：${slug || '（由 Phase 0 決定）'}`,
    `今天日期：${date}`,
    roleNote,
    `目標專案（絕對路徑）：${projects.length ? projects.join('、') : '（由 Phase 0 決定）'}`,
    `使用者原始需求（逐字）：\n> ${requirement.split('\n').join('\n> ')}`,
    facts.length ? `已確認事實：\n- ${facts.join('\n- ')}` : '',
    excluded.length ? `已排除的事 / 限制：\n- ${excluded.join('\n- ')}` : '',
    `通用限制：不 commit、不 push（尤其絕不以 origin/main 或 staging 為 push 目標，含 <branch>:main refspec 與 force push；新分支 upstream 必為同名遠端分支）、不碰 production / staging、不跑破壞性 migration；子 agent 跑指令一律 \`cd <專案絕對路徑> && …\`；agent/ 不是 git repo，不用 worktree；前端 vitest browser project（Chrome for Testing）與 Playwright 一律 headless（\`--run --browser.headless\`），不開 headed 瀏覽器、不為展示起 dev server、不動使用者已在跑的 port（見 agent-workspace skill「執行限制」）。`,
    `你的最終文字就是回傳值，用 StructuredOutput 回傳結構化結果，不要寫給人看的敘述。`,
    '',
  ].filter((l) => l !== '').join('\n')
}

function run(role, body, opts) {
  const o = { label: opts.label || role, phase: opts.phase }
  if (opts.schema) o.schema = opts.schema
  if (opts.effort) o.effort = opts.effort
  if (customAgents) o.agentType = role
  return agent(preamble(role) + body, o)
}

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------
const STR_ARR = { type: 'array', items: { type: 'string' } }

const SCOPE = {
  type: 'object',
  properties: {
    slug: { type: 'string' },
    scale: { type: 'string', enum: ['small', 'standard', 'high-risk'] },
    projects: STR_ARR,
    affectedFiles: STR_ARR,
    facts: STR_ARR,
    excluded: STR_ARR,
    tasksPath: { type: 'string' },
    blocked: { type: 'boolean' },
    blockedReason: { type: 'string' },
    summary: { type: 'string' },
  },
  required: ['slug', 'scale', 'projects', 'tasksPath', 'blocked', 'summary'],
}

const GATE = {
  type: 'object',
  properties: {
    files: STR_ARR,
    gatePassed: { type: 'boolean' },
    gateNotes: { type: 'string' },
    openQuestions: STR_ARR,
    needsUserApproval: { type: 'boolean' },
    approvalItems: STR_ARR,
    adrs: STR_ARR,
    summary: { type: 'string' },
  },
  required: ['files', 'gatePassed', 'summary'],
}

const PLAN = {
  type: 'object',
  properties: {
    tasks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          project: { type: 'string' },
          files: STR_ARR,
          deps: STR_ARR,
          acceptance: { type: 'string' },
        },
        required: ['id', 'title', 'project', 'files', 'deps'],
      },
    },
    notes: { type: 'string' },
  },
  required: ['tasks'],
}

const DEV = {
  type: 'object',
  properties: {
    taskId: { type: 'string' },
    status: { type: 'string', enum: ['done', 'blocked'] },
    files: STR_ARR,
    commands: STR_ARR,
    gaps: STR_ARR,
    summary: { type: 'string' },
  },
  required: ['taskId', 'status', 'files', 'summary'],
}

const QA = {
  type: 'object',
  properties: {
    commands: { type: 'array', items: { type: 'object', properties: { cmd: { type: 'string' }, result: { type: 'string' } }, required: ['cmd', 'result'] } },
    failed: { type: 'boolean' },
    bugs: STR_ARR,
    uncovered: STR_ARR,
    unverifiable: STR_ARR,
    evidenceGaps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          category: { type: 'string', enum: ['db', 'http', 'socket', 'migration', 'integration', 'other'] },
          reason: { type: 'string' },
        },
        required: ['id', 'category', 'reason'],
      },
    },
    summary: { type: 'string' },
  },
  required: ['commands', 'failed', 'bugs', 'evidenceGaps', 'summary'],
}

const REVIEW = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['可合併', '需修正後再審'] },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          severity: { type: 'string', enum: ['blocking', 'major', 'minor'] },
          location: { type: 'string' },
          problem: { type: 'string' },
          suggestion: { type: 'string' },
        },
        required: ['severity', 'location', 'problem'],
      },
    },
    summary: { type: 'string' },
  },
  required: ['verdict', 'findings', 'summary'],
}

const COMMIT = {
  type: 'object',
  properties: {
    committed: { type: 'boolean' },
    hash: { type: 'string' },
    message: { type: 'string' },
    summary: { type: 'string' },
  },
  required: ['committed', 'summary'],
}

// ---------------------------------------------------------------------------
// 工具
// ---------------------------------------------------------------------------
function waves(tasks) {
  // 依賴若指向清單外的 ID（例如使用者已完成、orchestrator 未列出的 T-00），視為已滿足；
  // 只有清單內的 ID 才參與排序，避免「引用不存在的 ID」把整個 Phase 4 擋下。
  const ids = new Set(tasks.map((t) => t.id))
  const done = new Set()
  const out = []
  let rest = tasks.slice()
  while (rest.length) {
    const ready = rest.filter((t) => (t.deps || []).every((d) => done.has(d) || !ids.has(d)))
    if (!ready.length) throw new Error('任務依賴有環或引用不存在的 ID：' + rest.map((t) => t.id).join(', '))
    out.push(ready)
    ready.forEach((t) => done.add(t.id))
    rest = rest.filter((t) => !ready.includes(t))
  }
  return out
}

function filesOverlap(tasks) {
  const seen = new Set()
  for (const t of tasks) for (const f of t.files || []) { if (seen.has(f)) return true; seen.add(f) }
  return false
}

const result = { ticket, slug, scale: null, phases: {}, stoppedAt: null, reason: null }

// ---------------------------------------------------------------------------
// Phase 0 — 定範圍
// ---------------------------------------------------------------------------
log(`${ticket}：Phase 0 定範圍`)
const scope = await run('orchestrator', [
  '## 本次只做 Phase 0',
  '1. 依 project-catalog 判斷目標專案（可多個），用 Grep / Glob 確認受影響檔案與既有測試；跨專案時區分「要改的專案」與「只需契約不變的專案」。',
  '2. 判定規模 small / standard / high-risk（認證、授權、租戶資料、金流、庫存、webhook、不可逆 migration、跨專案契約變更 → high-risk）。',
  `3. 決定 slug（${slug ? `使用者指定：${slug}` : '小寫票號 + kebab-case 功能名'}）。先 \`ls ${WS}/docs/*/\` 檢查是否已有同票 slug；有就沿用並讀完既有文件，把已完成階段記為事實。`,
  branch ? `4. 對每個要改的專案執行 \`git -C <專案> branch --show-current\` 與 \`git status --short\`。使用者要求分支為 \`${branch}\`；若主要改動專案不在該分支或工作樹有未提交改動，回傳 blocked=true 並說明，不要自行切分支或 stash。` : '4. 對每個要改的專案執行 `git branch --show-current` 與 `git status --short`，記為已確認事實。',
  `5. 依 ${WS}/docs/tasks/README.md 範本建立（或更新）docs/tasks/<slug>/tasks.md：票號、目標專案、規模、受影響範圍、已確認事實、已排除的事、階段 Gate 表（Phase 0 done，其餘 todo）。`,
  '6. 回傳：slug、scale、projects（絕對路徑）、affectedFiles、facts、excluded、tasksPath、blocked、summary。',
].join('\n'), { phase: 'Phase 0 定範圍', schema: SCOPE })

if (!scope) throw new Error('Phase 0 沒有回傳結果')
slug = scope.slug
projects = scope.projects
result.slug = slug
result.scale = scope.scale
result.phases.phase0 = scope
if (scope.blocked) {
  result.stoppedAt = 'phase0'
  result.reason = scope.blockedReason || scope.summary
  log(`Phase 0 停止：${result.reason}`)
  return result
}
log(`Phase 0 完成：slug=${slug}，規模=${scope.scale}，專案=${projects.join('、')}`)

const small = scope.scale === 'small'
const highRisk = scope.scale === 'high-risk'
const D = docs()

// ---------------------------------------------------------------------------
// Phase 1–3 — 需求、分析、設計（small 跳過）
// ---------------------------------------------------------------------------
if (!small) {
  log(`${ticket}：Phase 1 需求`)
  const req = await run('requirement-analyst', [
    `## Phase 1`,
    `受影響檔案：${(scope.affectedFiles || []).join('、') || '（見 tasks.md）'}`,
    `Phase 0 已確認事實：\n- ${(scope.facts || []).join('\n- ')}`,
    `已排除的事：\n- ${(scope.excluded || []).join('\n- ')}`,
    `範本：${WS}/docs/requirements/README.md；產出：${D.requirements}`,
    `完成後把 ${D.tasks} 的「Phase 1 需求」gate 列改為 done 或 blocked 並註明 FR / NFR 數量。`,
    '回傳：files、gatePassed（角色定義的 gate 自檢三項都過才 true）、gateNotes、openQuestions、summary。',
  ].join('\n'), { phase: 'Phase 1 需求', schema: GATE })
  result.phases.phase1 = req
  if (!req || !req.gatePassed) {
    result.stoppedAt = 'phase1'
    result.reason = req ? req.gateNotes || req.summary : 'requirement-analyst 沒有回傳結果'
    log(`Phase 1 gate 未過：${result.reason}`)
    return result
  }
  log(`Phase 1 完成：${req.summary}`)

  log(`${ticket}：Phase 2 分析`)
  const ana = await run('sasd-analyst', [
    `## Phase 2`,
    `需求：${D.requirements}`,
    `範本：${WS}/docs/sasd/README.md；產出：${D.analysis}、${D.traceability}`,
    `完成後把 ${D.tasks} 的「Phase 2 分析」gate 列改為 done 或 blocked。程式碼與需求文件不一致處列在 analysis.md 的獨立章節，不要自行改需求文件。`,
    '回傳：files、gatePassed、gateNotes、openQuestions（本階段新增或仍開放者）、summary。',
  ].join('\n'), { phase: 'Phase 2 分析', schema: GATE })
  result.phases.phase2 = ana
  if (!ana || !ana.gatePassed) {
    result.stoppedAt = 'phase2'
    result.reason = ana ? ana.gateNotes || ana.summary : 'sasd-analyst 沒有回傳結果'
    log(`Phase 2 gate 未過：${result.reason}`)
    return result
  }
  log(`Phase 2 完成：${ana.summary}`)

  log(`${ticket}：Phase 3 設計`)
  const des = await run('system-architect', [
    `## Phase 3`,
    `需求：${D.requirements}；分析：${D.analysis}；追溯：${D.traceability}`,
    `範本：${WS}/docs/architecture/README.md；產出：${D.design}、ADR 寫到 ${D.adrDir}（編號接續現有最大號）`,
    `規模：${scope.scale}。${highRisk ? '**high-risk：design.md 狀態必須標「待使用者核准」，ADR 狀態 proposed，並在 design.md 末段彙整「需使用者核准的決策」表（含主案 / 替代案）。**' : ''}`,
    `完成後填 ${D.traceability} 的「設計元件」欄，把 ${D.tasks} 的「Phase 3 設計」gate 列改為 done（high-risk 註明待核准）或 blocked。`,
    '回傳：files、gatePassed、gateNotes、openQuestions、needsUserApproval、approvalItems（每項一行：編號、決策、主案、替代案）、adrs、summary。',
  ].join('\n'), { phase: 'Phase 3 設計', schema: GATE })
  result.phases.phase3 = des
  if (!des || !des.gatePassed) {
    result.stoppedAt = 'phase3'
    result.reason = des ? des.gateNotes || des.summary : 'system-architect 沒有回傳結果'
    log(`Phase 3 gate 未過：${result.reason}`)
    return result
  }
  log(`Phase 3 完成：${des.summary}`)

  // Phase 3 gate 通過後、進入實作前：同步（或建立）規格文件 docs/specs/<slug>/spec.md（small 規模跳過）
  if (scope.scale !== 'small') {
    log(`${ticket}：規格文件同步`)
    const specPath = spec || `${WS}/docs/specs/${slug}/spec.md`
    const specSync = await run('system-architect', [
      `## Phase 3 之後：規格文件同步`,
      `先完整讀取 skill：${WS}/.claude/skills/spec-document/SKILL.md，並依它的七章結構與寫法規則執行。`,
      `規格文件：${specPath}。${spec ? '它已存在：只同步版本列、7.1 待決 / 7.2 決策紀錄、第 4 章 API 的微調與標頭「流程文件」列；標頭「生效變更」列若有 approved 的 CR，依 skill §2.3 彙整（正文寫最終狀態、7.2 加列、CR 狀態改已併入、清空生效變更列、cp 出 spec.v<N+1>.md 快照）；不得推翻其已定案決策，衝突回報。' : '它不存在：依 skill 建立第一版，並在 ' + WS + '/docs/specs/README.md 索引表加一列。'}`,
      `來源：需求 ${D.requirements}；分析 ${D.analysis}；設計 ${D.design}。只從這三份整理，不得下新結論。`,
      `程式連結用四層相對路徑 ../../../../<project>/<path>#L<n>，行號當下核對，寫完跑 skill 內的連結檢查，不得有 MISSING。`,
      `${highRisk ? '設計仍待使用者核准：7.1 待決表要列出 approvalItems 的每一項。' : ''}`,
      '回傳：files、gatePassed（連結檢查通過且索引已登記）、gateNotes、summary（路徑、版本與狀態）。',
    ].join('\n'), { phase: 'Phase 3 設計', label: 'system-architect：規格同步', schema: GATE })
    result.phases.specSync = specSync
    if (!specSync || !specSync.gatePassed) {
      result.stoppedAt = 'phase3'
      result.reason = specSync ? `規格文件未同步：${specSync.gateNotes || specSync.summary}` : 'system-architect 沒有回傳規格同步結果'
      log(result.reason)
      return result
    }
    log(`規格文件同步完成：${specSync.summary}`)
  }

  if (stopAfter === 'phase3') {
    result.stoppedAt = 'phase3'
    result.reason = 'args.stopAfter = phase3'
    return result
  }
  if ((highRisk || des.needsUserApproval) && !approved) {
    result.stoppedAt = 'phase3'
    result.reason = 'high-risk：設計待使用者核准。請回覆 approvalItems 的決策後，以 approved=true、decisions=<決策逐字> 重跑（resumeFromRunId 可讓 Phase 0–3 直接命中快取）。'
    result.approvalItems = des.approvalItems || []
    result.openQuestions = des.openQuestions || []
    log('Phase 3 停下：high-risk 待使用者核准')
    return result
  }
} else {
  log('規模 small：跳過 Phase 1–3')
}

// ---------------------------------------------------------------------------
// Phase 4 — 拆任務 → developer 依波次實作
// ---------------------------------------------------------------------------
log(`${ticket}：Phase 4 拆任務`)
const plan = await run('orchestrator', [
  '## 本次只做 Phase 4 的拆任務（不寫程式）',
  small ? '規模 small：沒有需求 / 設計文件，直接依使用者需求與 Phase 0 的受影響檔案拆 1–3 個任務。' : `先依使用者決策收尾文件：${D.requirements} §決策紀錄補上結論並把相關 FR / 假設標 resolved；${D.design} 狀態改 approved、已結案風險標明；${D.adrDir} 內本票 ADR 狀態改 accepted；${D.tasks} 的 Phase 3 gate 改 done、「待使用者決定」寫入結論。`,
  decisions ? `使用者決策（逐字）：\n> ${decisions.split('\n').join('\n> ')}` : '使用者未另給決策：一律採設計主案。',
  `接著依 ${small ? 'Phase 0 範圍' : D.design} 在 ${D.tasks} 的「任務清單」拆 T-001…：每個任務含 專案（絕對路徑）、改動檔案（相對該專案）、依賴 ID、對應 FR、驗收條件。改同一批檔案或有改名 / 介面變更的任務要合併為一個或設依賴，避免中途 build 壞掉。`,
  '回傳：tasks（id、title、project、files、deps、acceptance）、notes。',
].join('\n'), { phase: 'Phase 4 實作', label: 'orchestrator：拆任務', schema: PLAN })
if (!plan || !plan.tasks || !plan.tasks.length) {
  result.stoppedAt = 'phase4'
  result.reason = '沒有拆出任務'
  return result
}
result.phases.plan = plan
const taskWaves = waves(plan.tasks)
log(`Phase 4：${plan.tasks.length} 個任務，分 ${taskWaves.length} 波`)

const devResults = []
const devPrompt = (t) => [
  `## Phase 4 任務 ${t.id} ${t.title}`,
  `專案：${wd(t.project)}`,
  wdNote,
  `可改檔案（只准改這些，含對應測試）：${(t.files || []).join('、') || '（見 tasks.md）'}`,
  `驗收條件：${t.acceptance || '（見 tasks.md）'}`,
  `文件：${D.tasks}${small ? '' : `、${D.design}、${D.requirements}、${D.traceability}`}`,
  decisions ? `使用者決策（逐字）：\n> ${decisions.split('\n').join('\n> ')}` : '',
  branch ? `分支必須是 \`${branch}\`；不是就回傳 blocked。` : '',
  'TDD：先寫 / 改測試看紅燈，再實作到綠燈；完成後跑該專案的 build / lint / 測試（指令見 project-catalog），更新 tasks.md 該任務狀態與 traceability 的「程式」「測試」欄。不 commit。',
  '回傳：taskId、status、files、commands（含結果摘要）、gaps、summary。',
].filter(Boolean).join('\n')

for (let w = 0; w < taskWaves.length; w++) {
  const wave = taskWaves[w]
  const seq = wave.length === 1 || filesOverlap(wave)
  log(`Phase 4 第 ${w + 1}/${taskWaves.length} 波：${wave.map((t) => t.id).join('、')}（${seq ? '依序' : '平行'}）`)
  let rs
  if (seq) {
    rs = []
    for (const t of wave) rs.push(await run('developer', devPrompt(t), { phase: 'Phase 4 實作', label: `developer：${t.id}`, schema: DEV }))
  } else {
    rs = await parallel(wave.map((t) => () => run('developer', devPrompt(t), { phase: 'Phase 4 實作', label: `developer：${t.id}`, schema: DEV })))
  }
  devResults.push(...rs.filter(Boolean))
  const blocked = rs.filter((r) => !r || r.status === 'blocked')
  if (blocked.length) {
    result.phases.phase4 = devResults
    result.stoppedAt = 'phase4'
    result.reason = '任務 blocked：' + blocked.map((r) => (r ? `${r.taskId}（${(r.gaps || []).join('；') || r.summary}）` : '（developer 無回傳）')).join('、')
    log(`Phase 4 停止：${result.reason}`)
    return result
  }
}
result.phases.phase4 = devResults
log('Phase 4 完成')

// ---------------------------------------------------------------------------
// Phase 5 — qa-engineer ∥ code-reviewer，blocking / major 回修
// ---------------------------------------------------------------------------
const changedFiles = devResults.flatMap((r) => r.files || [])
const qaPrompt = (round) => [
  `## Phase 5 驗證（第 ${round} 輪）`,
  wdNote,
  `改動檔案：${changedFiles.join('、')}`,
  `文件：${D.tasks}${small ? '' : `、${D.requirements}、${D.traceability}`}`,
  '跑該專案完整的 build / lint / 測試（指令見 project-catalog），逐條驗收條件核對。',
  '每條 FR / NFR 在 traceability「驗證狀態」欄標證據等級：unit-mock（只有 mock 外部依賴的單元測試）/ integration（真 DB 或真 HTTP 的自動化測試）/ runtime（依 recipe 對跑起來的實例驗證）/ manual（人工）。project-catalog 標明有 runtime verification recipe 的專案**必須**依其 skill 做 runtime 驗證（另起 port、不動使用者的服務、結束 teardown）；沒有 recipe 的專案不自行加。',
  '**Evidence gate**：凡涉及 DB 查詢 / SQL、HTTP 端點、socket 推播、migration、跨專案契約的需求，若最高證據只有 unit-mock，一律列入 evidenceGaps（id、category=db|http|socket|migration|integration|other、reason=缺什麼），不得標 done；純前端元件 / 純函式邏輯不算缺口。本機無法跑的其他項目標 unverifiable 並寫原因。',
  `更新 ${D.traceability} 的「測試」「驗證狀態」欄與 ${D.tasks} 的驗證紀錄。`,
  'failed 只在「本票改動導致」的測試 / lint / build 失敗時為 true；既有失敗寫在 summary 並註明乾淨工作樹可重現。',
  '回傳：commands（cmd、result）、failed、bugs、uncovered、unverifiable、evidenceGaps、summary。',
].filter(Boolean).join('\n')
const reviewPrompt = (round) => [
  `## Phase 5 審查（第 ${round} 輪）`,
  wdNote,
  `改動檔案：${changedFiles.join('、')}；用 git diff 讀取。`,
  `文件：${D.tasks}${small ? '' : `、${D.design}、${D.requirements}`}`,
  '依角色定義的五個審查軸輸出 findings；只報有具體失敗情境的問題。',
  '回傳：verdict、findings（severity、location、problem、suggestion）、summary。',
].filter(Boolean).join('\n')

let qa = null
let review = null
for (let round = 1; round <= maxFixRounds + 1; round++) {
  log(`${ticket}：Phase 5 第 ${round} 輪（qa-engineer ∥ code-reviewer）`)
  const pair = await parallel([
    () => run('qa-engineer', qaPrompt(round), { phase: 'Phase 5 驗證與審查', label: `qa-engineer：第 ${round} 輪`, schema: QA }),
    () => run('code-reviewer', reviewPrompt(round), { phase: 'Phase 5 驗證與審查', label: `code-reviewer：第 ${round} 輪`, schema: REVIEW }),
  ])
  qa = pair[0]
  review = pair[1]
  const mustFix = review ? review.findings.filter((f) => f.severity !== 'minor') : []
  const bugs = qa ? qa.bugs : []
  if (qa && review && !qa.failed && !bugs.length && !mustFix.length) break
  if (round > maxFixRounds) {
    log('Phase 5：回修輪數用盡，仍有未解問題')
    break
  }
  log(`Phase 5：${mustFix.length} 個 blocking/major、${bugs.length} 個 bug，回 developer 修正`)
  const fix = await run('developer', [
    `## Phase 5 回修（第 ${round} 輪）`,
    wdNote,
    `文件：${D.tasks}`,
    mustFix.length ? `審查 findings：\n- ${mustFix.map((f) => `[${f.severity}] ${f.location} — ${f.problem}（${f.suggestion || ''}）`).join('\n- ')}` : '',
    bugs.length ? `qa 發現的 bug：\n- ${bugs.join('\n- ')}` : '',
    qa && qa.failed ? `qa 指令失敗摘要：${qa.summary}` : '',
    '只修列出的問題，不擴大範圍；TDD；完成後跑對應測試並更新 tasks.md。回傳：taskId="fix"、status、files、commands、gaps、summary。',
  ].filter(Boolean).join('\n'), { phase: 'Phase 5 驗證與審查', label: `developer：回修 ${round}`, schema: DEV })
  if (fix && fix.files) fix.files.forEach((f) => { if (!changedFiles.includes(f)) changedFiles.push(f) })
}
result.phases.phase5 = { qa, review }
// Evidence gate：qa 列出的證據缺口（只有 unit-mock 證據的 DB / HTTP / socket / migration 需求）除非使用者以 args.acceptUnverified 明示接受，否則視為未全綠、不 commit
const evidenceGaps = (qa && qa.evidenceGaps) || []
const openGaps = acceptUnverified === 'all' ? [] : evidenceGaps.filter((g) => !acceptUnverified.includes(g.id))
result.evidenceGaps = evidenceGaps
result.unverified = openGaps
const green = !!(qa && review && !qa.failed && !qa.bugs.length && !review.findings.some((f) => f.severity !== 'minor') && !openGaps.length)
log(`Phase 5 ${green ? '全綠' : '未全綠'}：qa failed=${qa ? qa.failed : 'n/a'}，review=${review ? review.verdict : 'n/a'}，證據缺口=${openGaps.length}${evidenceGaps.length && !openGaps.length ? '（使用者已接受）' : ''}`)
if (openGaps.length) log(`待人工驗證：${openGaps.map((g) => `${g.id}[${g.category}] ${g.reason}`).join('；')}`)

// ---------------------------------------------------------------------------
// Commit（不 push）
// ---------------------------------------------------------------------------
const gapReason = openGaps.length ? `；evidence gate：${openGaps.map((g) => `${g.id}[${g.category}]`).join('、')} 只有 unit-mock 證據，待人工驗證或以 args.acceptUnverified 明示接受後 resume` : ''
if (!wantCommit) {
  result.stoppedAt = 'phase5'
  result.reason = (green ? 'args.commit=false，未 commit' : 'Phase 5 未全綠，未 commit') + gapReason
  return result
}
if (!green) {
  result.stoppedAt = 'phase5'
  result.reason = 'Phase 5 未全綠，不 commit' + gapReason
  return result
}
log(`${ticket}：commit`)
const commit = await run('orchestrator', [
  '## 只做 commit，絕對不可 push',
  `專案：${projects.map(wd).join('、')}；改動檔案：${changedFiles.join('、')}`,
  wdNote,
  branch ? `先確認分支為 \`${branch}\`，不是就 committed=false 回報。` : '',
  `只 \`git add\` 本票改動的檔案（不用 -A）；訊息遵守 ${WS}/.claude/skills/git-commit-convention/SKILL.md：Conventional Commits、繁中描述、footer \`Refs: ${ticket}\`，最後一行 \`Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>\`。`,
  `commit 後在 ${D.tasks} 記錄 hash。回傳：committed、hash、message、summary。`,
].filter(Boolean).join('\n'), { phase: 'Commit', label: 'orchestrator：commit', schema: COMMIT })
result.phases.commit = commit
result.stoppedAt = 'done'
result.reason = commit && commit.committed ? `已 commit ${commit.hash}，未 push` : `未 commit：${commit ? commit.summary : '無回傳'}`
log(result.reason)
return result
