---
name: jira-ticket-workflow
description: 使用者給 JIRA 票號（例如 abc-123、ABC-123、XYZ-456）加上需求描述時的標準流程：正規化票號與 slug、定位目標專案、檢查既有文件、以 orchestrator agent 走 SASD 規劃 → 實作 → 驗證，並以固定格式回報。使用者說「abc-123：…」「做這張票」「幫我規劃並實作 X」時使用。
---

# JIRA 票號驅動的開發流程

目標：在本工作區指定票號與需求後，由 `orchestrator` agent 規劃任務、委派實作、驗證結果，文件落在工作區的 `docs/`，程式碼落在目標專案。

## 0. 前提

- 目前**沒有 JIRA 連線**（沒有 MCP server、沒有 `jira` CLI）。票內容必須由使用者提供；若使用者只給票號沒給需求，先問需求再開始，不要猜。
- 先讀 `agent-workspace`（文件落點、slug、路徑規則）與 `project-catalog`（定位專案、指令、規範檔）。
- **`.env` 必須填好才能啟動 workflow**：檢查 `<工作區>/.env` 的 `DEVELOPER_ROLE`（`backend` / `frontend` / `fullstack`）。不存在或不合法時，用 AskUserQuestion 問開發者角色，寫進 `.env`（不存在就 `cp .env.example .env` 再改值），讀回確認後才往下走。workflow 腳本的 `role` 為必填，沒給會直接拋錯。

## 1. 解析輸入

| 項目 | 規則 | 範例 |
|---|---|---|
| 票號 | 正規化為大寫 `<PROJECT>-<N>`；文件標頭用這個 | `abc-123` → `ABC-123` |
| slug | 小寫票號 + kebab-case 功能名 | `abc-123-feature-name` |
| 分支（只在使用者要求時建立） | 依該 repo 慣例；預設 `feat/<小寫票號>/<kebab>`，前後端分工時依開發者角色加 `-backend` / `-frontend` / `-fullstack` 後綴 | `feat/abc-123/feature-name-backend` |
| 開發者角色 | `grep -s '^DEVELOPER_ROLE=' <工作區>/.env`。**缺檔、缺值或值不合法時先停下**：以 AskUserQuestion 問開發者是 backend / frontend / fullstack，寫進 `.env` 後再繼續（見 §0 前提）；決定分支策略（`agent-workspace`「開發者角色與分支策略」），以 `role` 傳給 workflow，並寫進 Phase 0 已確認事實 | `backend` |
| commit footer | `Refs: ABC-123` | |
| 目標專案 | 使用者指定優先；否則依 `project-catalog` 的「定位捷徑」推斷，並在 Phase 0 回報讓使用者確認 | |

票號前綴與目標專案的對應見 `project-catalog`「定位目標專案的捷徑」；一張票常同時碰兩個專案（平台端與 App 端），Phase 0 要分清楚哪一邊改、哪一邊只是契約不變。

## 2. 檢查既有進度

1. **先看 `docs/specs/<slug>/spec.md`**（規格先行）：存在就以它為需求與契約來源，確認版本列為 approved、7.1 待決已清空；標頭「生效變更」列若有 CR，確認都已 approved（建議先依 `spec-document` §2.3 彙整），CR 優先於正文；未定案先請使用者定案，不啟動 workflow。不存在且規模不是 small，先依 `spec-document` skill 與使用者一起寫 spec。
2. `ls docs/*/<slug>/`：存在就接續，不重做已完成階段。
3. `git -C ../<project> branch --show-current` 與 `git status --short`：確認目前分支、是否有未提交改動，寫進 Phase 0 的「已確認事實」。
4. 需要另開分支平行作業時（依 `DEVELOPER_ROLE`：`backend` 角色是 `-backend` 與 `-fullstack`，`frontend` 角色是 `-frontend` 與 `-fullstack`），依 `agent-workspace`「目標專案的 worktree」在同層建 worktree，**建好後先從原始 checkout 複製 `project-catalog` 列出的本機設定檔**（`.env`、`.env.local`），再把路徑放進 `projects` / `workdirs`。

## 3. 執行方式 A（建議）：以 Workflow 跑 `sasd-ticket`，用 `/workflows` 追蹤

腳本在 `.claude/workflows/sasd-ticket.js`，把 orchestrator 的流程寫成確定性的 phase：Phase 0 定範圍 → Phase 1 需求 → Phase 2 分析 → Phase 3 設計 → Phase 4 實作 → Phase 5 驗證與審查 → Commit。每個 agent 都標上角色與任務 ID，`/workflows` 會即時顯示各階段、各 agent 的狀態。

使用者說「用 workflow 跑」或「要能用 /workflows 追蹤」即視為已明確啟用 Workflow。呼叫方式：

```
Workflow({
  name: "sasd-ticket",
  args: {
    workspace: "<工作區絕對路徑>",            // 必填：本 repo 根目錄，以目前目錄填入
    ticket: "ABC-123",                       // 必填
    requirement: "<使用者原始需求逐字>",       // 必填
    date: "2026-11-19",                      // 必填（腳本內不能取日期）
    slug: "abc-123-xxx",                     // 選填，未給由 Phase 0 決定
    spec: "<工作區絕對路徑>/docs/specs/abc-123-xxx/spec.md",  // 選填，規格先行時必填：agent 只讀、不得推翻其決策
    projects: ["<工作區上層目錄>/<project-b>"],  // 選填
    facts: ["<project-b> 目前分支 feat/abc-123/feature-name，工作樹乾淨"],
    excluded: ["<project-a> 既有端點不得更動"],
    branch: "feat/abc-123/feature-name",      // 選填，不符就停
    role: "backend",                        // 必填：backend | frontend | fullstack，取自工作區 .env 的 DEVELOPER_ROLE；.env 未填好要先問開發者並寫入，不可猜
    stopAfter: "phase5",                     // 或 "phase3"
    approved: false,                         // high-risk 的 Phase 3 核准
    decisions: "",                           // 使用者決策逐字，只進 Phase 4 之後
    commit: false,                           // Phase 5 全綠後 commit；永不 push
    acceptUnverified: [],                    // 使用者明示接受只有 unit-mock 證據的 FR id（或 'all'）；否則 evidence gate 會停在 Phase 5
    customAgents: false                      // 在 agent/ 啟動且 .claude/agents 已載入時可設 true
  }
})
```

- Phase 3 gate 通過後腳本會再跑一步「規格同步」（system-architect 依 `spec-document` skill 同步或建立 `docs/specs/<slug>/spec.md`），結果在 `result.phases.specSync`。腳本會在 high-risk 的 Phase 3 之後停下並回傳 `approvalItems`。把結果整理給使用者；使用者決定後，以同一組 args 加上 `approved: true`、`decisions: "<逐字>"`、需要時 `commit: true`，並帶 `resumeFromRunId` 重跑，Phase 0–3 會直接命中快取（這些階段的 prompt 刻意不含 decisions）。
- Phase 1–3 任一 gate 未過、Phase 4 任務 blocked、Phase 5 回修輪數用盡，腳本都會停下並在 `reason` 說明，不會硬推進。
- 回傳物件含每個階段的結構化結果；仍依本檔第 5 節的格式回報使用者。
- 同一票之後的需求變更不要重跑 `sasd-ticket`，改走第 3c 節的 `sasd-change`。

## 3c. 變更模式：同一票已跑過完整流程後的 CR，以 `sasd-change` 只處理差異

票已有 `docs/specs/<slug>/spec.md`、流程文件與上一輪 commit，之後的需求變更不重跑完整流程：使用者依 `spec-document` skill 開 `changes/CR-NNN-*.md` 並定案（含「實作決策」節）後，跑 `.claude/workflows/sasd-change.js`：

```
Workflow({
  name: "sasd-change",
  args: {
    workspace: "<工作區絕對路徑>",
    ticket: "ABC-123",
    slug: "abc-123-xxx",                                           // 既有 slug
    spec: "<工作區絕對路徑>/docs/specs/abc-123-xxx/spec.md",
    cr: "<工作區絕對路徑>/docs/specs/abc-123-xxx/changes/CR-002-<topic>.md",  // approved 或已併入
    baseCommit: "<上一輪 workflow 的 commit sha>",                    // D3 只審 baseCommit..HEAD
    date: "2026-12-10",
    projects: ["<專案或 worktree 絕對路徑>"],
    branch: "feat/abc-123/xxx",
    facts: [], excluded: [], decisions: "",
    role: "backend",                                              // 必填，同 sasd-ticket：取自 .env 的 DEVELOPER_ROLE
    commit: true, customAgents: true, maxFixRounds: 1,
    acceptUnverified: []                                           // 同 sasd-ticket：evidence gate
  }
})
```

階段：D0 差異定位（orchestrator，沿用上一輪 `tasks.md` 的已確認事實，只核對 `baseCommit..HEAD`，寫 `docs/tasks/<slug>/cr-NNN.md`）→ D1 差異設計（system-architect 一次改 requirements / analysis / design / traceability 受影響段落，以 CR-NNN 標記，不升整份版本）→ D2 實作（developer 依差異計畫）→ D3（qa 只跑受影響測試後全套一次 ∥ code-reviewer 只審 diff）→ Commit。預估 6–8 個 agent。

會自動停下改走完整流程的情況：CR 改到 spec 第 2 章（相依分支、上線順序）或第 4 章契約形狀（只增加合法值不算）、新增不可逆 migration、觸及認證 / 授權 / 租戶 / 金流 / webhook（D0 回 `needsFullWorkflow`）；D1 發現契約必須變（`contractChanged`）。升級規則：只有契約形狀、租戶 / 安全、不可逆資料操作才會變成「待使用者決定」；實作層取捨依 CR「實作決策」或既有專案模式由 orchestrator 在 D0 裁定並寫進差異計畫。

## 3b. 執行方式 B：直接委派 orchestrator agent（沒有 Workflow 時）

用 Agent tool 啟動 `orchestrator`，prompt 必須包含：

```
票號：ABC-123
slug：abc-123-feature-name
目標專案（絕對路徑）：<工作區上層目錄>/<project-a>（主要）、<工作區上層目錄>/<project-b>（契約不變，確認是否需配合）
使用者原始需求（逐字）：
> …
驗收目標 / 使用者給的 URL、情境：
> …
已確認事實：目前分支、既有文件路徑、已知受影響檔案
開發者角色：backend（取自工作區 .env 的 DEVELOPER_ROLE；分支策略見 agent-workspace「開發者角色與分支策略」）
已排除的事：例如「既有 API 不得更動」
規格文件：docs/specs/<slug>/spec.md（只讀、不得推翻其決策；標頭「生效變更」列的 changes/CR-NNN-*.md 優先於正文；Phase 3 後由 system-architect 依 spec-document skill 同步並彙整 CR）
限制：文件只寫工作區的 docs/*；docs/reference 只讀；不 commit；不碰 production / staging
```

orchestrator 會依 `.claude/agents/orchestrator.md` 走：Phase 0 定範圍與規模 → Phase 1–3（需求、分析、設計，各有 gate）→ Phase 4 實作 → Phase 5 驗證與審查。**high-risk**（認證、授權、租戶資料、金流、庫存、webhook、不可逆 migration）在設計與審查階段必須停下來給使用者核准。

## 4. 驗證標準

- 每個目標專案的測試、lint、typecheck 指令見 `project-catalog`；qa-engineer 要貼出實際指令與結果，失敗原文不改寫。
- `project-catalog` 標明有 runtime verification recipe 的專案另做 runtime verification：有對應 recipe 才做，另起 port，不碰開發者正在跑的 server。
- 跨專案的契約（例如 SSO 回跳 URL、token 格式、API 回應）要在 `traceability.md` 標明哪一邊驗證過。
- 驗收條件未全過不得宣稱完成；部分完成要寫明缺哪些。
- **Evidence gate**：涉及 DB 查詢、HTTP 端點、socket 推播、migration、跨專案契約的需求，只有 mock 單元測試（`unit-mock`）證據時不算通過；qa 列入 `evidenceGaps`，workflow 停在 Phase 5 / D3 且不 commit，回報列為「待人工驗證」。使用者人工驗過或明示接受後，以 `acceptUnverified: ["FR-002", …]`（或 `'all'`）加 `resumeFromRunId` 重跑才會 commit。有 recipe 的專案（cyberbiz.co `verify-cyberbiz`、message-center `verify-message-center`）qa 必須做 runtime 驗證，缺口才會自然消失。

## 5. 回報格式（每次回到使用者）

1. **票號與 slug**、開發者角色與分支策略、目前階段與 gate 狀態
2. **已產出文件**（`docs/...` 路徑；Phase 3 之後必含 `docs/specs/<slug>/spec.md` 的版本與狀態）
3. **程式改動**（`../<project>/...` 檔案清單）與測試證據（指令 + 結果）
4. **待使用者決定**（只列真的需要人決定的）
5. **下一步**

## 6. 不做的事

- 不自動建分支、不自動 commit、不 push、不開 PR，除非使用者明說。要 commit 時遵守 `git-commit-convention`。
- **絕不以 `origin/main` 為 push 目標**（含 `<branch>:main` refspec 與任何 force push）；`main` 只能經 PR 更新。
- 建立新分支時 upstream 必須是同名遠端分支：`git push -u origin <同名分支>`（或各 repo 設 `push.default current` + `push.autoSetupRemote true`）。規則全文見 `git-commit-convention` 的「Branch & Remote Rules」。
- 不在 `docs/reference/` 寫東西。`docs/specs/<slug>/spec.md` 只在 Phase 3 後由 system-architect 依 `spec-document` skill 同步，其他 agent 只讀。
- 不發明票內容、利害關係人、效能目標；沒依據的列為假設或開放問題。
