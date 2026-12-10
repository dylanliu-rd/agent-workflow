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

## 差異計畫 `cr-NNN.md`（變更模式，`sasd-change.js` 的 D0 產出）

同一票跑過完整流程並 commit 後，需求變更以 approved 的 `docs/specs/<slug>/changes/CR-NNN-*.md` 為輸入，走 `sasd-change.js`（D0 差異定位 → D1 差異設計 → D2 實作 → D3 驗證與審查 → Commit）。D0 由 orchestrator 寫一份差異計畫，與 `tasks.md` 同目錄：

```
docs/tasks/<slug>/
├── tasks.md        # 完整流程的任務與 gate；變更模式在 gate 表加「CR-NNN D0 ~ Commit」列
└── cr-NNN.md       # 該 CR 的差異計畫（範本如下）
```

```markdown
# CR-NNN — 差異計畫

- 票號 / slug：
- CR：`docs/specs/<slug>/changes/CR-NNN-<topic>.md`（狀態：approved / 已併入）
- 基準 commit：`<baseCommit>`（上一輪 workflow 的 commit）
- 建立：YYYY-MM-DD
- 自基準以來的變化：`git log <baseCommit>..HEAD` 摘要；工作樹乾淨

## 1. CR 摘要
（引用 CR「變更內容」表的章節列；不重抄 spec）

## 2. 受影響範圍
| 類別 | 項目 |
|---|---|
| 需求（FR / NFR） | FR-004 作廢；新增 FR-020 ~ FR-025 |
| 設計段落 | design.md §4.1、§4.5（移除）、§14 |
| 程式檔 | ../<project>/… |
| 測試檔 | ../<project>/… |

## 3. 實作決策（D0 裁定，不停下）
| 項目 | 決定 | 依據（CR「實作決策」/ 既有專案模式） |
|---|---|---|

## 4. 任務
| ID | 任務 | 專案 | 可改檔案 | 對應測試 | 依賴 | 驗收條件 | 狀態 |
|---|---|---|---|---|---|---|---|
| X-001 | | | | | | | todo |

## 5. 驗證範圍
- 受影響測試檔：…
- 全套回歸：該專案全套測試跑一次（前端依規範只跑觸及檔案）
- migration：有改時 run → 檢查 → revert 一輪

## 6. 驗證紀錄（qa-engineer）

## 7. 審查紀錄（code-reviewer）

## 8. Commit
```

差異計畫只列**會動的**東西；不升整份文件版本、不重核無關錨點。
