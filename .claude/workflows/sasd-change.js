export const meta = {
  name: 'sasd-change',
  description: '變更模式（delta）：同一票已跑過完整 sasd-ticket 後，依 approved 的 CR 只處理有調整的部分：D0 差異定位 → D1 差異設計 → D2 實作 → D3 驗證與審查（只跑受影響測試、只審 diff）→ commit（不 push）',
  whenToUse: '票已有 docs/specs/<slug>/spec.md、流程文件與上一輪 commit，使用者定案了一份 changes/CR-NNN-*.md 並要求依 CR 調整實作時。CR 改到契約形狀、相依分支或上線順序，或規模為 high-risk 時，改跑完整的 sasd-ticket。',
  phases: [
    { title: 'D0 差異定位', detail: 'orchestrator：讀 CR 對出受影響 FR / 設計段落 / 檔案 / 測試，寫 docs/tasks/<slug>/cr-NNN.md' },
    { title: 'D1 差異設計', detail: 'system-architect：一次改完 requirements / analysis / design / traceability 受影響段落' },
    { title: 'D2 實作', detail: 'developer 依差異計畫分波次（TDD）' },
    { title: 'D3 驗證與審查', detail: 'qa-engineer（受影響測試 + 全套一次）∥ code-reviewer（只審 baseCommit..HEAD 的 diff）' },
    { title: 'Commit', detail: '全綠且 args.commit 為 true 才 commit；絕不 push' },
  ],
}

// ---------------------------------------------------------------------------
// args 契約（由 jira-ticket-workflow skill「變更模式」組好後傳入）
//   workspace    必填  工作區絕對路徑
//   ticket       必填  'ABC-123'
//   slug         必填  既有 slug（docs/specs、requirements、sasd、architecture、tasks 都已存在）
//   spec         必填  docs/specs/<slug>/spec.md 絕對路徑（CR 已 approved 並登記於標頭「生效變更」，或已彙整進正文）
//   cr           必填  docs/specs/<slug>/changes/CR-NNN-<topic>.md 絕對路徑；狀態必須是 approved 或已併入
//   baseCommit   必填  上一輪 workflow 的 commit（或分支 HEAD）sha；D3 只審 baseCommit..HEAD 的 diff
//   date         必填  'YYYY-MM-DD'
//   projects     必填  目標專案絕對路徑陣列（可為 worktree）
//   branch       選填  程式碼必須落在的分支名；不符就停
//   role         必填  'backend' | 'frontend' | 'fullstack'：開發者角色（工作區 .env 的 DEVELOPER_ROLE；.env 未填好時 skill 先問開發者並寫入）；只影響分支策略的說明
//   facts        選填  已確認事實（字串陣列）；上一輪 tasks.md「已確認事實」仍有效者由 D0 直接沿用
//   excluded     選填  已排除的事 / 限制
//   decisions    選填  使用者對 CR 實作決策的補充（逐字）
//   commit       選填  D3 全綠後是否 commit（預設 false；永不 push）
//   acceptUnverified 選填  FR / NFR id 陣列或 'all'：使用者明示接受這些需求只有 unit-mock 證據仍視為全綠；未列入的證據缺口會讓 D3 停下（evidence gate）
//   customAgents 選填  true 時以 .claude/agents 的自訂 agentType 啟動
//   maxFixRounds 選填  D3 回修輪數上限（預設 1）
//   workdirs     選填  { 原始專案路徑: worktree 路徑 }
// ---------------------------------------------------------------------------

const must = (v, n) => { if (!v) throw new Error(`args.${n} 必填`); return v }
const WS = must(args && args.workspace, 'workspace').replace(/\/+$/, '')
const ROLE = (r) => `${WS}/.claude/agents/${r}.md`

const ticket = must(args && args.ticket, 'ticket').toUpperCase()
const slug = must(args && args.slug, 'slug')
const spec = must(args && args.spec, 'spec')
const cr = must(args && args.cr, 'cr')
const baseCommit = must(args && args.baseCommit, 'baseCommit')
const date = must(args && args.date, 'date')
const projects = must(args && args.projects && args.projects.length ? args.projects : null, 'projects')
const branch = (args && args.branch) || ''
const role = must(args && args.role, 'role')
if (!['backend', 'frontend', 'fullstack'].includes(role)) throw new Error(`args.role 必須是 backend | frontend | fullstack，收到 ${role}；請先確認工作區 .env 的 DEVELOPER_ROLE`)
const roleNote = `開發者角色：${role}（工作區 .env 的 DEVELOPER_ROLE；分支策略見 agent-workspace skill「開發者角色與分支策略」：backend = -backend 先、再 -fullstack；frontend = -frontend 先（mock 依契約）、再 -fullstack；fullstack = 單一分支）。`
const facts = (args && args.facts) || []
const excluded = (args && args.excluded) || []
const decisions = (args && args.decisions) || ''
const wantCommit = !!(args && args.commit)
const acceptUnverified = (args && args.acceptUnverified) || []
const customAgents = !!(args && args.customAgents)
const maxFixRounds = (args && args.maxFixRounds) || 1
const workdirs = (args && args.workdirs) || {}
const wd = (p) => workdirs[p] || p
const wdNote = Object.keys(workdirs).length
  ? `工作目錄對應（一律在右側 worktree 路徑執行所有指令與 git 操作；左側原始路徑不得 cd 進去、不得改動、不得切換其分支）：\n- ${Object.entries(workdirs).map(([a, b]) => `${a} → ${b}`).join('\n- ')}`
  : ''

const crMatch = /CR-(\d+)/.exec(cr)
const crId = crMatch ? `CR-${crMatch[1]}` : 'CR'
const D = {
  tasks: `${WS}/docs/tasks/${slug}/tasks.md`,
  crPlan: `${WS}/docs/tasks/${slug}/${crId.toLowerCase()}.md`,
  requirements: `${WS}/docs/requirements/${slug}/requirements.md`,
  analysis: `${WS}/docs/sasd/${slug}/analysis.md`,
  traceability: `${WS}/docs/sasd/${slug}/traceability.md`,
  design: `${WS}/docs/architecture/${slug}/design.md`,
  adrDir: `${WS}/docs/architecture/decisions/`,
}

// 共用前言：不含 decisions / commit，讓 D0–D1 在重跑（resume）時命中快取
function preamble(role) {
  return [
    `你要扮演 \`${role}\` agent。先完整讀取並嚴格遵守角色定義：${ROLE(role)}`,
    `再讀 skill：${WS}/.claude/skills/agent-workspace/SKILL.md、${WS}/.claude/skills/project-catalog/SKILL.md`,
    `**這是變更模式（delta）**：本票已跑過完整流程並 commit（基準 ${baseCommit}），本輪只處理 ${crId} 有調整的部分。不重做 Phase 0–3、不整份升版文件、不重核無關的程式錨點；文件只改受影響段落並以「${crId}」標記。`,
    `工作區：${WS}。文件只寫 docs/requirements、docs/sasd、docs/architecture、docs/tasks；docs/specs/<slug>/spec.md 與 ${cr} 只讀；docs/reference/ 只讀；文件內路徑相對於工作區根目錄，程式檔寫 ../<project>/<path>。`,
    `規格：${spec}（標頭「生效變更」列的 CR 優先於正文）。變更請求：${cr}（本輪唯一的需求來源；其「變更內容」表與「實作決策」節是契約，不得推翻、不得擴大）。`,
    `票號：${ticket}；slug：${slug}；今天日期：${date}`,
    roleNote,
    `目標專案（絕對路徑）：${projects.join('、')}`,
    facts.length ? `已確認事實：\n- ${facts.join('\n- ')}` : '',
    excluded.length ? `已排除的事 / 限制：\n- ${excluded.join('\n- ')}` : '',
    `通用限制：不 commit、不 push（絕不以 origin/main 或 staging 為 push 目標）、不碰 production / staging、不跑破壞性 migration；子 agent 跑指令一律 \`cd <專案絕對路徑> && …\`；前端 vitest browser project 與 Playwright 一律 headless（\`--run --browser.headless\`），不開 headed 瀏覽器、不起 dev server、不動使用者已在跑的 port；瀏覽器測試的截圖暫存物（.vitest-attachments、__screenshots__、coverage）完成後刪除且絕不加進 git。`,
    `你的最終文字就是回傳值，用 StructuredOutput 回傳結構化結果，不要寫給人看的敘述。`,
    '',
  ].filter((l) => l !== '').join('\n')
}

function run(role, body, opts) {
  const o = { label: opts.label || role, phase: opts.phase }
  if (opts.schema) o.schema = opts.schema
  if (customAgents) o.agentType = role
  return agent(preamble(role) + body, o)
}

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------
const STR_ARR = { type: 'array', items: { type: 'string' } }
const TASK = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    title: { type: 'string' },
    project: { type: 'string' },
    files: STR_ARR,
    tests: STR_ARR,
    deps: STR_ARR,
    acceptance: { type: 'string' },
  },
  required: ['id', 'title', 'project', 'files', 'deps'],
}
const DELTA = {
  type: 'object',
  properties: {
    crStatus: { type: 'string' },
    needsFullWorkflow: { type: 'boolean' },
    fullWorkflowReason: { type: 'string' },
    needsUserApproval: { type: 'boolean' },
    approvalItems: STR_ARR,
    blocked: { type: 'boolean' },
    blockedReason: { type: 'string' },
    affectedRequirements: STR_ARR,
    affectedDesignSections: STR_ARR,
    affectedFiles: STR_ARR,
    affectedTests: STR_ARR,
    tasks: { type: 'array', items: TASK },
    facts: STR_ARR,
    crPlanPath: { type: 'string' },
    summary: { type: 'string' },
  },
  required: ['crStatus', 'needsFullWorkflow', 'needsUserApproval', 'blocked', 'affectedFiles', 'tasks', 'crPlanPath', 'summary'],
}
const GATE = {
  type: 'object',
  properties: {
    files: STR_ARR,
    gatePassed: { type: 'boolean' },
    gateNotes: { type: 'string' },
    contractChanged: { type: 'boolean' },
    needsUserApproval: { type: 'boolean' },
    approvalItems: STR_ARR,
    tasks: { type: 'array', items: TASK },
    summary: { type: 'string' },
  },
  required: ['files', 'gatePassed', 'summary'],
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

const result = { ticket, slug, cr: crId, baseCommit, phases: {}, stoppedAt: null, reason: null }

// ---------------------------------------------------------------------------
// D0 — 差異定位
// ---------------------------------------------------------------------------
log(`${ticket} ${crId}：D0 差異定位`)
const delta = await run('orchestrator', [
  '## 本次只做 D0 差異定位（不改程式、不改 requirements / design）',
  `1. 讀 ${cr}：確認狀態為 approved 或已併入；「待決／決策」節若有未定案項目 → blocked。讀其「變更內容」表、「影響」節、「實作決策」節（若有）。`,
  `2. 沿用上一輪事實：讀 ${D.tasks} 的「已確認事實」與「已排除的事」，只核對自 ${baseCommit} 以來有無變化（每個專案 \`git log --oneline ${baseCommit}..HEAD\`、\`git status --short\`、\`git branch --show-current\`${branch ? `，分支必須是 \`${branch}\`` : ''}）。工作樹有未提交改動或分支不符 → blocked，不要自行 stash 或切分支。不重做專案盤點、工具鏈核對。`,
  `3. 判斷是否該走完整流程（needsFullWorkflow=true 並說明）：CR 改到 spec 第 2 章（相依分支、上線順序）或第 4 章契約形狀（新端點、request / response / socket payload 變形；只增加合法值不算）、新增不可逆 migration、觸及認證 / 授權 / 租戶 / 金流 / webhook。是的話直接回傳，不往下做。`,
  `4. 對出差異：用 Grep / Glob 在各專案找出受影響的程式檔與測試檔；對出 ${D.requirements} 受影響的 FR（作廢 / 新增 / 修改）、${D.design} 受影響的段落、${D.traceability} 受影響的列。只列真的會動的，不列整份。`,
  `5. 依 ${WS}/docs/tasks/README.md 的「差異計畫」範本寫 ${D.crPlan}：CR 摘要、受影響需求 / 設計段落 / 檔案 / 測試、任務 X-001…（每個含 專案絕對路徑、可改檔案、對應測試檔、依賴、驗收條件；改同一檔的任務合併或設依賴）、驗證範圍（受影響的測試檔清單 + 最後全套一次）。並在 ${D.tasks} 的 gate 表加「${crId} D0 差異定位 done、D1 ~ Commit todo」列。`,
  `6. 升級規則：只有契約形狀、租戶 / 安全、不可逆資料操作才列為 needsUserApproval（approvalItems 每項一行）；實作層取捨（migration 寫法、SQL 形式、檔案落點、命名）依 CR「實作決策」節或既有專案模式由你裁定並寫進 ${D.crPlan}「實作決策」節，不停下。`,
  '回傳：crStatus、needsFullWorkflow、fullWorkflowReason、needsUserApproval、approvalItems、blocked、blockedReason、affectedRequirements、affectedDesignSections、affectedFiles、affectedTests、tasks（id、title、project、files、tests、deps、acceptance）、facts（本輪新增或變更的事實）、crPlanPath、summary。',
].join('\n'), { phase: 'D0 差異定位', schema: DELTA })

if (!delta) throw new Error('D0 沒有回傳結果')
result.phases.d0 = delta
if (delta.blocked) {
  result.stoppedAt = 'd0'
  result.reason = delta.blockedReason || delta.summary
  log(`D0 停止：${result.reason}`)
  return result
}
if (delta.needsFullWorkflow) {
  result.stoppedAt = 'd0'
  result.reason = `此 CR 超出變更模式範圍，請改跑完整 sasd-ticket：${delta.fullWorkflowReason || delta.summary}`
  log(result.reason)
  return result
}
if (delta.needsUserApproval) {
  result.stoppedAt = 'd0'
  result.reason = '差異定位發現需使用者核准的項目；請決定後以 decisions 帶入並 resumeFromRunId 續跑。'
  result.approvalItems = delta.approvalItems || []
  log(result.reason)
  return result
}
if (!delta.tasks || !delta.tasks.length) {
  result.stoppedAt = 'd0'
  result.reason = 'D0 沒有拆出任務'
  return result
}
log(`D0 完成：${delta.tasks.length} 個任務，受影響檔案 ${delta.affectedFiles.length} 個`)

// ---------------------------------------------------------------------------
// D1 — 差異設計（一個 agent 改完所有受影響段落）
// ---------------------------------------------------------------------------
log(`${ticket} ${crId}：D1 差異設計`)
const des = await run('system-architect', [
  '## 本次只做 D1 差異設計（不改程式）',
  `差異計畫：${delta.crPlanPath || D.crPlan}（受影響需求：${(delta.affectedRequirements || []).join('、') || '（見計畫）'}；受影響設計段落：${(delta.affectedDesignSections || []).join('、') || '（見計畫）'}）`,
  `只改受影響段落，每處加「${crId}」標記：${D.requirements}（作廢的 FR 標 status: dropped 並註明 ${crId}，新增 FR 接續編號，驗收條件逐條）、${D.analysis}（狀態圖 / BR 只改受影響者）、${D.design}（受影響小節改寫為最終狀態；需要時新增小節，不重寫整章）、${D.traceability}（只改受影響的列）。文末各加一行變更紀錄；**不升整份版本號、不重核無關錨點、不改 spec、不開新 ADR**（若認為非開 ADR 不可，needsUserApproval=true 並說明，不要自行採主案）。`,
  `契約核對：D0 已判定本 CR 不改契約形狀；若你在此發現 request / response / socket payload 形狀或相依分支必須變，contractChanged=true 回傳並停下，不要繼續改文件。`,
  `可依文件結果微調 ${D.crPlan} 的任務清單（files / tests / acceptance），並把 ${D.tasks} 的「${crId} D1」gate 改 done。`,
  '回傳：files、gatePassed、gateNotes、contractChanged、needsUserApproval、approvalItems、tasks（微調後的完整任務清單，無微調就原樣回傳）、summary。',
].join('\n'), { phase: 'D1 差異設計', schema: GATE })
result.phases.d1 = des
if (!des || !des.gatePassed || des.contractChanged || des.needsUserApproval) {
  result.stoppedAt = 'd1'
  result.reason = !des ? 'system-architect 沒有回傳結果'
    : des.contractChanged ? `D1 發現契約變更，請改跑完整 sasd-ticket：${des.gateNotes || des.summary}`
    : des.needsUserApproval ? `D1 需使用者核准：${(des.approvalItems || []).join('；') || des.summary}`
    : des.gateNotes || des.summary
  result.approvalItems = des.approvalItems || []
  log(`D1 停止：${result.reason}`)
  return result
}
log(`D1 完成：${des.summary}`)

// ---------------------------------------------------------------------------
// D2 — 實作（依差異計畫分波次）
// ---------------------------------------------------------------------------
const tasks = (des.tasks && des.tasks.length) ? des.tasks : delta.tasks
const taskWaves = waves(tasks)
log(`D2：${tasks.length} 個任務，分 ${taskWaves.length} 波`)
const devResults = []
const devPrompt = (t) => [
  `## D2 任務 ${t.id} ${t.title}`,
  `專案：${wd(t.project)}`,
  wdNote,
  `可改檔案（只准改這些，含對應測試）：${(t.files || []).join('、') || '（見差異計畫）'}；對應測試檔：${(t.tests || []).join('、') || '（見差異計畫）'}`,
  `驗收條件：${t.acceptance || '（見差異計畫）'}`,
  `文件：${D.crPlan}、${D.design}（只看 ${crId} 標記的段落）、${D.requirements}`,
  decisions ? `使用者決策（逐字）：\n> ${decisions.split('\n').join('\n> ')}` : '',
  branch ? `分支必須是 \`${branch}\`；不是就回傳 blocked。` : '',
  'TDD：先改 / 寫對應測試看紅燈，再實作到綠燈；只跑對應測試檔與該專案的 build / lint（指令見 project-catalog），不跑整套。完成後更新差異計畫的任務狀態與 traceability 受影響列。不 commit。',
  '回傳：taskId、status、files、commands（含結果摘要）、gaps、summary。',
].filter(Boolean).join('\n')

for (let w = 0; w < taskWaves.length; w++) {
  const wave = taskWaves[w]
  const seq = wave.length === 1 || filesOverlap(wave)
  log(`D2 第 ${w + 1}/${taskWaves.length} 波：${wave.map((t) => t.id).join('、')}（${seq ? '依序' : '平行'}）`)
  let rs
  if (seq) {
    rs = []
    for (const t of wave) rs.push(await run('developer', devPrompt(t), { phase: 'D2 實作', label: `developer：${t.id}`, schema: DEV }))
  } else {
    rs = await parallel(wave.map((t) => () => run('developer', devPrompt(t), { phase: 'D2 實作', label: `developer：${t.id}`, schema: DEV })))
  }
  devResults.push(...rs.filter(Boolean))
  const blocked = rs.filter((r) => !r || r.status === 'blocked')
  if (blocked.length) {
    result.phases.d2 = devResults
    result.stoppedAt = 'd2'
    result.reason = '任務 blocked：' + blocked.map((r) => (r ? `${r.taskId}（${(r.gaps || []).join('；') || r.summary}）` : '（developer 無回傳）')).join('、')
    log(`D2 停止：${result.reason}`)
    return result
  }
}
result.phases.d2 = devResults
log('D2 完成')

// ---------------------------------------------------------------------------
// D3 — qa-engineer（受影響測試 + 全套一次）∥ code-reviewer（只審 diff）
// ---------------------------------------------------------------------------
const changedFiles = devResults.flatMap((r) => r.files || [])
const affectedTests = Array.from(new Set([...(delta.affectedTests || []), ...tasks.flatMap((t) => t.tests || [])]))
const qaPrompt = (round) => [
  `## D3 驗證（第 ${round} 輪，變更模式）`,
  wdNote,
  `改動檔案：${changedFiles.join('、')}`,
  `受影響測試檔：${affectedTests.join('、') || '（見差異計畫）'}`,
  `文件：${D.crPlan}、${D.requirements}（${crId} 標記的 FR）、${D.traceability}`,
  '只跑：受影響的測試檔、該專案的 build / lint / typecheck（指令見 project-catalog）；全部綠後**全套測試跑一次**作回歸（前端例外：依專案規範只跑觸及檔案，不跑整套）。逐條核對 CR 對應的 FR 驗收條件；migration 有改時 run → 檢查 → revert 一輪即可。不重驗上一輪已驗過、本 CR 未動的 FR。',
  '受影響的 FR / NFR 在 traceability「驗證狀態」欄標證據等級：unit-mock / integration / runtime / manual。project-catalog 標明有 runtime verification recipe 的專案**必須**依其 skill 對本 CR 改到的端點 / 查詢 / 推播做 runtime 驗證（另起 port、不動使用者的服務、結束 teardown）。',
  '**Evidence gate**：本 CR 改到的 DB 查詢 / SQL、HTTP 端點、socket 推播、migration、跨專案契約，若最高證據只有 unit-mock，列入 evidenceGaps（id、category=db|http|socket|migration|integration|other、reason），不得標 done；純前端元件 / 純函式邏輯不算缺口。',
  `更新 ${D.traceability} 受影響列的「測試」「驗證狀態」欄與 ${D.crPlan} 的驗證紀錄。`,
  'failed 只在「本輪改動導致」的測試 / lint / build 失敗時為 true；既有失敗寫在 summary 並註明乾淨工作樹可重現。',
  '回傳：commands（cmd、result）、failed、bugs、uncovered、unverifiable、evidenceGaps、summary。',
].filter(Boolean).join('\n')
const reviewPrompt = (round) => [
  `## D3 審查（第 ${round} 輪，變更模式）`,
  wdNote,
  `只審 \`git diff ${baseCommit}\`（含未提交改動）的內容；改動檔案：${changedFiles.join('、')}`,
  `對照：${cr}（變更內容與實作決策）、${D.design}（${crId} 標記的段落）、${D.crPlan}`,
  '依角色定義的審查軸輸出 findings，只報有具體失敗情境的問題。升級規則：只有契約形狀、租戶 / 安全、不可逆資料操作的問題才可標 blocking / major 並寫「待使用者決定」；實作層取捨（CR「實作決策」已定者、或差異計畫「實作決策」節已裁定者）不得再提為 major，有疑慮以 minor 附建議。',
  '回傳：verdict、findings（severity、location、problem、suggestion）、summary。',
].filter(Boolean).join('\n')

let qa = null
let review = null
for (let round = 1; round <= maxFixRounds + 1; round++) {
  log(`${ticket} ${crId}：D3 第 ${round} 輪（qa-engineer ∥ code-reviewer）`)
  const pair = await parallel([
    () => run('qa-engineer', qaPrompt(round), { phase: 'D3 驗證與審查', label: `qa-engineer：第 ${round} 輪`, schema: QA }),
    () => run('code-reviewer', reviewPrompt(round), { phase: 'D3 驗證與審查', label: `code-reviewer：第 ${round} 輪`, schema: REVIEW }),
  ])
  qa = pair[0]
  review = pair[1]
  const mustFix = review ? review.findings.filter((f) => f.severity !== 'minor') : []
  const bugs = qa ? qa.bugs : []
  if (qa && review && !qa.failed && !bugs.length && !mustFix.length) break
  if (round > maxFixRounds) {
    log('D3：回修輪數用盡，仍有未解問題')
    break
  }
  log(`D3：${mustFix.length} 個 blocking/major、${bugs.length} 個 bug，回 developer 修正`)
  const fix = await run('developer', [
    `## D3 回修（第 ${round} 輪）`,
    wdNote,
    `文件：${D.crPlan}`,
    mustFix.length ? `審查 findings：\n- ${mustFix.map((f) => `[${f.severity}] ${f.location} — ${f.problem}（${f.suggestion || ''}）`).join('\n- ')}` : '',
    bugs.length ? `qa 發現的 bug：\n- ${bugs.join('\n- ')}` : '',
    qa && qa.failed ? `qa 指令失敗摘要：${qa.summary}` : '',
    '只修列出的問題，不擴大範圍；TDD；完成後只跑對應測試並更新差異計畫。回傳：taskId="fix"、status、files、commands、gaps、summary。',
  ].filter(Boolean).join('\n'), { phase: 'D3 驗證與審查', label: `developer：回修 ${round}`, schema: DEV })
  if (fix && fix.files) fix.files.forEach((f) => { if (!changedFiles.includes(f)) changedFiles.push(f) })
}
result.phases.d3 = { qa, review }
// Evidence gate：同 sasd-ticket.js——只有 unit-mock 證據的 DB / HTTP / socket / migration 需求未被 args.acceptUnverified 接受時不算全綠
const evidenceGaps = (qa && qa.evidenceGaps) || []
const openGaps = acceptUnverified === 'all' ? [] : evidenceGaps.filter((g) => !acceptUnverified.includes(g.id))
result.evidenceGaps = evidenceGaps
result.unverified = openGaps
const green = !!(qa && review && !qa.failed && !qa.bugs.length && !review.findings.some((f) => f.severity !== 'minor') && !openGaps.length)
log(`D3 ${green ? '全綠' : '未全綠'}：qa failed=${qa ? qa.failed : 'n/a'}，review=${review ? review.verdict : 'n/a'}，證據缺口=${openGaps.length}${evidenceGaps.length && !openGaps.length ? '（使用者已接受）' : ''}`)
if (openGaps.length) log(`待人工驗證：${openGaps.map((g) => `${g.id}[${g.category}] ${g.reason}`).join('；')}`)
const gapReason = openGaps.length ? `；evidence gate：${openGaps.map((g) => `${g.id}[${g.category}]`).join('、')} 只有 unit-mock 證據，待人工驗證或以 args.acceptUnverified 明示接受後 resume` : ''

// ---------------------------------------------------------------------------
// Commit（不 push）
// ---------------------------------------------------------------------------
if (!wantCommit) {
  result.stoppedAt = 'd3'
  result.reason = (green ? 'args.commit=false，未 commit' : 'D3 未全綠，未 commit') + gapReason
  return result
}
if (!green) {
  result.stoppedAt = 'd3'
  result.reason = 'D3 未全綠，不 commit' + gapReason
  return result
}
log(`${ticket} ${crId}：commit`)
const commit = await run('orchestrator', [
  '## 只做 commit，絕對不可 push',
  `專案：${projects.map(wd).join('、')}；改動檔案：${changedFiles.join('、')}`,
  wdNote,
  branch ? `先確認分支為 \`${branch}\`，不是就 committed=false 回報。` : '',
  `只 \`git add\` 本輪改動的程式與測試檔（不用 -A；絕不加 .vitest-attachments、__screenshots__、coverage 等暫存物）；訊息遵守 ${WS}/.claude/skills/git-commit-convention/SKILL.md：Conventional Commits、繁中描述、內文註明 ${crId}、footer \`Refs: ${ticket}\`，最後一行 \`Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>\`。`,
  `commit 後在 ${D.crPlan} 與 ${D.tasks} 記錄 hash，並把 ${D.tasks} 的「${crId} Commit」gate 改 done。回傳：committed、hash、message、summary。`,
].filter(Boolean).join('\n'), { phase: 'Commit', label: 'orchestrator：commit', schema: COMMIT })
result.phases.commit = commit
result.stoppedAt = 'done'
result.reason = commit && commit.committed ? `已 commit ${commit.hash}，未 push` : `未 commit：${commit ? commit.summary : '無回傳'}`
log(result.reason)
return result
