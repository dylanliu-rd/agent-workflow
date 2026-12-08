# docs — 開發任務的中間文件

跨專案共用。每個任務一個 `<slug>`（規則見 `agent-workspace` skill），同一個 slug 貫穿四個目錄：

| 目錄 | 階段 | 負責 agent | 範本 |
|---|---|---|---|
| `requirements/<slug>/requirements.md` | Phase 1 需求 | requirement-analyst | `requirements/README.md` |
| `sasd/<slug>/analysis.md`、`traceability.md` | Phase 2 分析與追溯 | sasd-analyst（後續 agent 補欄位） | `sasd/README.md` |
| `architecture/<slug>/design.md`、`decisions/ADR-NNNN-*.md` | Phase 3 設計與 ADR | system-architect | `architecture/README.md` |
| `tasks/<slug>/tasks.md` | Phase 0 / 4 / 5 任務、驗證、審查紀錄 | orchestrator | `tasks/README.md` |
| `pr-review/<PR-n-票號-主題>.md` | 步驟 4 本地預審 | code-reviewer / orchestrator（使用者要求時） | `pr-review/README.md` |
| `reference/` | 人維護的參考文件（SA、架構、QA 清單等） | 無（agent 只讀；使用者指示時才寫） | `reference/README.md` |
| `archive/`（含 `archive/pr-review/`）、`tool/` | 舊版文件、已處理完的 PR 審查紀錄、人工操作手冊 | 無（開發時不讀入 context，僅使用者指名時開啟） | `archive/README.md`（封存步驟） |

程式碼不放這裡，落在 `../<project>/`。
