# agent-workflow — 跨專案開發工作區

這個 repo 不是程式專案，而是放**跨專案共用的 agent 定義、skills、開發任務中間文件與參考文件**的工作區。程式碼都在同層的目標專案（`../<project-a>`、`../<project-b>`、…，清單見 `project-catalog`）。

## 啟動方式

在本資料夾啟動 Claude Code，並把要改的專案加進可存取目錄，`.claude/agents` 與 `.claude/skills` 才會被載入：

```bash
cd <工作區根目錄>   # 本 repo
claude --add-dir ../<project-a> --add-dir ../<project-b>   # 專案清單見 project-catalog
```

## 先讀哪些 skill

| 想知道 | 讀 |
|---|---|
| 本資料夾的配置、文件落點、slug 與路徑規則 | `agent-workspace` skill |
| 各專案簡介、技術棧、指令、規範檔位置、彼此關係 | `project-catalog` skill |
| 指定 JIRA 票號 + 需求 → 規劃、實作、驗證的流程 | `jira-ticket-workflow` skill |
| commit 訊息格式 | `git-commit-convention` skill |
| 建立或改寫 PR 的固定架構、資深審查文件落點 | `pull-request-convention` skill |
| **規格先行**：接到需求先寫 `docs/specs/<slug>/spec.md`（盤點相依、方案、API、待決），approved 後才啟動 workflow | `spec-document` skill |
| 任務完成後派出唯讀審查 subagent | `requesting-code-review` skill |
| 用 `/workflows` 追蹤整個流程 | `.claude/workflows/sasd-ticket.js`（呼叫方式見 `jira-ticket-workflow`） |
| 同一票之後的需求變更（CR）只處理差異 | `.claude/workflows/sasd-change.js`（變更模式；呼叫方式見 `jira-ticket-workflow` 第 3c 節） |

## 規則摘要

- **規格先行**：接到需求先依 `spec-document` skill 產出 `docs/specs/<slug>/spec.md`，待決定案（approved）後才跑 workflow；workflow 中 agent 只讀 spec、不得推翻其決策，Phase 3 後由 system-architect 同步。流程文件一律寫到 `docs/requirements`、`docs/sasd`、`docs/architecture`、`docs/tasks`；`docs/reference/` 只放完工後文件且只讀（使用者明確指示時才寫）；`docs/archive/` 與 `docs/tool/` 開發時不讀入 context，封存只在使用者要求時依 `docs/archive/README.md` 操作。
- 程式碼改動只落在目標專案；改之前先讀該專案自己的 `CLAUDE.md`／`AGENTS.md`／規範檔（見 `project-catalog`）。
- 不自行 commit、不碰 production / staging、不跑破壞性 migration。
- **嚴禁把 `staging` 合併進任何其他分支**；功能分支需要別票的改動時，合併那張票的功能分支。
- **絕不把 `origin/main` 當 push 目標**（`git push origin main`、`<branch>:main`、force push 都禁止），`main` 只經 PR 更新；新分支的 upstream 必須是同名遠端分支（`git push -u origin <同名分支>`，建議各 repo 設 `push.default current` 與 `push.autoSetupRemote true`）。見 `git-commit-convention`。
- **開發者角色**：工作區根目錄 `.env` 的 `DEVELOPER_ROLE`（`backend` / `frontend` / `fullstack`，不進 git，範例 `.env.example`）決定前後端分工時的分支策略。**`.env` 沒填好不得啟動 workflow**：先用 AskUserQuestion 問開發者角色、寫進 `.env` 再開始，不可猜；本團隊目前以後端開發為主，所以範例值是 `backend`。規則見 `agent-workspace`「開發者角色與分支策略」。
- 與使用者溝通用繁體中文；程式識別字保留英文。
