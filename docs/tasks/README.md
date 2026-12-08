# docs/tasks — 任務與進度

SASD 流程 **Phase 0 / 4 / 5** 的工作清單，由 `orchestrator` agent（`.claude/agents/orchestrator.md`）建立與維護；`developer`、`qa-engineer` 更新各自任務狀態，`code-reviewer` 的結果由 orchestrator 寫入審查紀錄。

## 目錄結構

```
docs/tasks/
└── <slug>/
    └── tasks.md
```

## 跨專案

一張票跨多個 repo 時仍共用同一個 slug 與同一份 `tasks.md`；每個任務用「專案」欄位標明改動落在哪個 repo。工作區與目標專案是不同的 git repo，平行派工時以互不重疊的檔案清單分工，不用 worktree。

## 任務狀態

`todo` → `in_progress` → `done`；另有 `blocked`（寫原因）與 `dropped`。

## tasks.md 範本

```markdown
# <功能名稱> — 任務

- Slug：`<slug>`
- 票號：
- 目標專案：（可多個；路徑相對於工作區根目錄，例如 `../<project-a>`、`../<project-b>`）
- 規模：small / standard / high-risk
- 建立：YYYY-MM-DD
- 相關文件：
  - `docs/requirements/<slug>/requirements.md`
  - `docs/sasd/<slug>/analysis.md`、`traceability.md`
  - `docs/architecture/<slug>/design.md`

## 階段 Gate

| 階段 | 負責 agent | 狀態 | 備註 |
|---|---|---|---|
| Phase 1 需求 | requirement-analyst | todo | |
| Phase 2 分析 | sasd-analyst | todo | |
| Phase 3 設計 | system-architect | todo | high-risk 需使用者核准 |
| Phase 4 實作 | developer | todo | |
| Phase 5 驗證 | qa-engineer | todo | |
| Phase 5 審查 | code-reviewer | todo | |

## 受影響範圍

- 專案：
- 檔案 / 模組（寫 `../<project>/<path>`）：
- 資料表：
- 外部系統：

## 任務清單

### T-001 <標題>
- 狀態：todo
- 專案：`../<project>`
- 依賴：
- 對應 FR：
- 對應設計元件：
- 驗收條件：
- 改動檔案：
- 測試指令與結果：
- 備註 / 設計缺口：

## 驗證紀錄（qa-engineer）

| 指令 | 結果 | 日期 |
|---|---|---|

## 審查紀錄（code-reviewer）

| 嚴重度 | 位置 | 問題 | 處理狀態 |
|---|---|---|---|

## 待使用者決定
```
