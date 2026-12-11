---
name: agent-workspace
description: 說明本工作區（agent-workflow repo）的配置：.claude/agents 的 SASD 多 agent 流程、.claude/skills 的共用 skills、docs/ 的任務中間文件落點與 slug 規則、目標專案的路徑寫法。任何 agent 在此工作區讀寫文件或引用專案路徑前先讀。
---

# agent 工作區配置

本 repo 就是工作區：Claude Code 在這裡啟動，以 `--add-dir ../<project>` 加入同層的目標專案。**工作區不含程式碼**，只放角色定義、skills、票的中間文件、參考文件與審查紀錄；程式碼永遠在 `../<project>/`。

```
<工作區上層目錄>/
├── agent-workflow/                 # 本工作區（git repo，Claude Code 在這裡啟動）
│   ├── CLAUDE.md                   # 總說明：啟動方式、先讀哪些 skill、規則摘要
│   ├── .env.example                # 本機設定範例；複製為 .env（不進 git）設定 DEVELOPER_ROLE
│   ├── README.md                   # 給人看的安裝與協作說明
│   ├── .claude/
│   │   ├── agents/                 # SASD 多 agent 流程的角色定義
│   │   │   ├── orchestrator.md     # 總指揮：定範圍、委派、守 gate、維護 docs/tasks
│   │   │   ├── requirement-analyst.md   # Phase 1 需求
│   │   │   ├── sasd-analyst.md          # Phase 2 結構化分析
│   │   │   ├── system-architect.md      # Phase 3 設計 / ADR
│   │   │   ├── developer.md             # Phase 4 實作（TDD）
│   │   │   ├── qa-engineer.md           # Phase 5 驗證
│   │   │   └── code-reviewer.md         # Phase 5 審查（唯讀）
│   │   ├── skills/
│   │   │   ├── agent-workspace/        # 本檔
│   │   │   ├── project-catalog/        # 各專案簡介、指令、規範檔、彼此關係
│   │   │   ├── jira-ticket-workflow/   # 票號 + 需求 → orchestrator 規劃、實作、驗證
│   │   │   ├── git-commit-convention/  # Conventional Commits + 繁中描述 + 分支與遠端規則
│   │   │   ├── pull-request-convention/ # PR 四段架構與審查紀錄格式
│   │   │   ├── spec-document/          # 規格先行：接到需求先寫 docs/specs/<slug>/spec.md
│   │   │   ├── requesting-code-review/  # 派出唯讀審查 subagent 的方式與 prompt 範本
│   │   │   └── verify-message-center/   # message-center runtime verification recipe（scripts + features；目標 repo 不放 agent 設定）
│   │   └── workflows/
│   │       ├── sasd-ticket.js          # 完整流程：把 orchestrator 流程寫成 Workflow，/workflows 可追蹤各 agent 進度
│   │       └── sasd-change.js          # 變更模式：同一票的 approved CR 只處理差異（D0 定位 → D1 差異設計 → D2 實作 → D3 受影響測試 + 只審 diff）
│   ├── docs/
│   │   ├── specs/<slug>/spec.md        # 規格文件（規格先行；workflow 的輸入；不進 git，之後由外掛套件發布到外部平台）
│   │   ├── requirements/<slug>/requirements.md
│   │   ├── sasd/<slug>/analysis.md、traceability.md
│   │   ├── architecture/<slug>/design.md、decisions/ADR-NNNN-*.md
│   │   ├── tasks/<slug>/tasks.md
│   │   ├── pr-review/              # 進行中 PR 的資深自我審查紀錄 PR-<n>-<票號>-<主題>.md
│   │   ├── reference/              # 人維護的完工後參考文件（as-built 架構、QA 清單等），agent 只讀
│   │   ├── archive/                # 已被取代的舊文件與已處理完的 PR 審查紀錄（archive/pr-review/），開發時不讀
│   │   └── tool/                   # 人工操作手冊（console 查詢等），開發時不讀
├── <project-a>/                    # 目標專案 A（清單與技術棧見 project-catalog）
├── <project-b>/                    # 目標專案 B
└── <project-c>/                    # 目標專案 C
```

## 工作區是 git repo：什麼要 commit

- **要**：`.claude/`（`project-catalog/SKILL.md` 除外）、`CLAUDE.md`、`README.md`、各 `docs/*` 的 README（含 `docs/pr-review`、`docs/archive/pr-review`）。只有流程本身被版本控制。
- **不要**（已在 `.gitignore`）：`.env`（開發者角色等本機設定，範例在 `.env.example`）、規格與票的流程文件 `docs/{specs,requirements,sasd,architecture,tasks}/*`、`docs/pr-review/*`、`docs/reference/*`、`docs/archive/*`、`docs/tool/*`、真實的 `.claude/skills/project-catalog/SKILL.md`（含機器路徑）、`.claude/settings.local.json`、`.DS_Store`、密鑰、目標專案的程式碼。這些是本地開發文件，留在各自的 clone。
- 工作區的 commit 由使用者決定時機；agent 在流程中不 commit 工作區，除非使用者要求。commit 訊息同樣依 `git-commit-convention`（type 常為 `docs`）。

## 開發者角色與分支策略（`.env`）

同一張票前後端要分工時，分支怎麼開取決於**使用這個工作區的人是誰**，不是票本身。角色設定在工作區根目錄的 `.env`（不進 git，範例 `.env.example`）：

```
DEVELOPER_ROLE=backend   # backend | frontend | fullstack
```

- 讀取方式：`grep -s '^DEVELOPER_ROLE=' <工作區>/.env`。**`.env` 不存在、沒有 `DEVELOPER_ROLE`、或值不是三者之一時，不得啟動 workflow**：先用 AskUserQuestion 問開發者的角色（必要時一併問其他 `.env.example` 列出的值），把答案寫進 `<工作區>/.env`（不存在就從 `.env.example` 複製再填），再重新讀取確認後才開始。不要用猜的、不要為了省一步就當成 `backend`。本團隊目前以後端開發為主，`.env.example` 的範例值因此是 `backend`，但那只是範例，不是 fallback。
- 讀取時機：`jira-ticket-workflow` 解析輸入時讀一次，以 `role` 傳給 workflow；spec 第 2 章「相依分支／上線順序」要寫出採用的策略與實際分支名；Phase 0 把角色記進 `tasks.md` 的已確認事實。
- 兩條分支都需要時，用下方「目標專案的 worktree」在同層各開一個 worktree。

| `DEVELOPER_ROLE` | 第一條分支（單獨全綠） | 第二條分支 | 另一端由誰提供 |
|---|---|---|---|
| `backend`（預設） | `<base>-backend`：後端實作、測試、migration；PR 獨立可合 | 自 `-backend` 開 `<base>-fullstack`：在真實後端上做前端整合 | 前端在 fullstack 分支上做；前端 PR 的 base 是 `-backend`（或 `-backend` 合入後改 `main`） |
| `frontend` | `<base>-frontend`：依 spec 第 4 章契約以 MSW / mock 完成前端；PR 獨立可合 | 自 `-frontend` 開 `<base>-fullstack`：接上真實後端（後端分支或 `main`）做整合與 e2e | 後端由後端分支提供；mock 的形狀必須與 spec 第 4 章逐字一致，整合時只換資料來源 |
| `fullstack` | 單一 `<base>`：每個 commit 只碰一個 package | 不另開；要分 PR 時依 README 2.5 用 `cherry-pick -x` 拆 `-backend` / `-frontend` | — |

`<base>` = `feat/<票號>/<kebab-slug>`（各 repo 慣例見 `git-commit-convention`）。不論角色，fullstack 分支都不是上推目標：正式 PR 一律從 `-backend` / `-frontend`（或拆分後的分支）送出。

## 兩種執行方式

- **Workflow（建議）**：`.claude/workflows/sasd-ticket.js`（完整流程）與 `.claude/workflows/sasd-change.js`（同一票之後的 CR 走變更模式，只處理差異），確定性的 phase 控制流，`/workflows` 即時顯示每個 agent；args 契約見腳本開頭與 `jira-ticket-workflow` skill。
- **Agent 委派**：直接啟動 `orchestrator` agent，由它逐階段委派；沒有即時畫面，只能看 `docs/tasks/<slug>/tasks.md` 的 gate 表。

兩者共用同一組 `.claude/agents/*.md` 角色定義與 `docs/` 落點。

## 執行限制（所有 agent 共用）

- **瀏覽器測試一律 silence mode**：前端專案的 vitest / playwright browser project必須以 `--run --browser.headless` 執行，不得用 watch 模式、不得讓它開出瀏覽器視窗；Playwright 腳本一律 `headless: true`。runtime 驗證用 curl、socket.io-client 或 headless 瀏覽器，不開 headed 瀏覽器、不為了展示起 dev server。
- **不動使用者的服務**：使用者已在跑的 port（各專案的本機位址見 `project-catalog`）與 docker 容器不得關閉、重啟或占用；自己要 runtime 實例一律另起 port（例如 backend 3001、mock 8001），任務結束前全部關閉並以 `lsof` 證明。
- **前端不跑整套測試**：前端專案若其規範檔指示只跑觸及的檔案，就只跑觸及的檔案（例如 `yarn test:jsdom <file>` / `yarn test:browser <file>`）。
- **測試指令以 `project-catalog` 為準，含本機包裝指令**：若 `project-catalog` 為某專案指定了本機 shell 函式（例如包了 worker 上限的 jest 包裝），一律用它；執行前先 `type <函式名>`，查不到就退回 `project-catalog` 寫的等效原始指令與旗標，並在回報中告知使用者包裝指令未定義。不得只因為自己的 shell 沒有該函式就改跑未加限制的全套測試。

## 文件落點（所有 agent 共用）

路徑一律**相對於工作區根目錄**。

| 階段 | 負責 agent | 產出位置 |
|---|---|---|
| 規格（規格先行，workflow 之前） | 使用者 + `spec-document` skill；Phase 3 後 system-architect 同步 | `docs/specs/<slug>/spec.md` |
| 需求 | requirement-analyst | `docs/requirements/<slug>/requirements.md` |
| 結構化分析 | sasd-analyst | `docs/sasd/<slug>/analysis.md`、`docs/sasd/<slug>/traceability.md` |
| 設計 | system-architect | `docs/architecture/<slug>/design.md`、`docs/architecture/decisions/ADR-NNNN-*.md` |
| 任務 | orchestrator | `docs/tasks/<slug>/tasks.md`；變更模式另有 `docs/tasks/<slug>/cr-NNN.md`（差異計畫） |
| 實作 | developer | 目標專案的程式碼與測試；更新 `docs/tasks/<slug>/tasks.md` |
| 驗證 | qa-engineer | 寫回 `docs/sasd/<slug>/traceability.md` |
| 審查 | code-reviewer | 由 orchestrator 寫進 `docs/tasks/<slug>/tasks.md` 的「審查紀錄」 |

每個子目錄都有 `README.md` 放範本與 ID 規則，產出前先讀對應的 README。

### `docs/specs/` 是規格先行的輸入

`docs/specs/<slug>/spec.md` 在接到需求時由使用者與 `spec-document` skill 一起寫，是盤點相依、方案、API 與待決的規格文件，approved 後才啟動 workflow。workflow 中所有 agent **只讀** spec、不得推翻其決策（衝突停下回報）；唯一可寫的時機是 Phase 3 gate 通過後，orchestrator 委派 system-architect 依 `spec-document` skill 同步待決／決策／API。沒有 spec 的票在 Phase 3 後依同一 skill 建立。

### `docs/reference/` 只讀

`docs/reference/` 存放人維護的**完工後**參考文件：as-built 架構文件、QA 測試項目、修正項目評估、連線架構等。任何 agent 只能讀、不能新增、修改或搬移檔案；流程產出一律落在上表的位置。只有使用者明確說「寫到 docs/reference」時才在這裡新增或修改，且要遵守 `docs/reference/README.md` 的命名與索引規則。覺得需要補參考文件時回報使用者，不代寫。

### `docs/archive/` 與 `docs/tool/` 不讀入 context

這兩個目錄在開發任務（規劃、實作、驗證、審查）時**一律不讀**，也不要拿來當參考文件來源或在流程文件裡引用：

- `docs/archive/`：已被合併或取代的舊版文件，以及已處理完（合併或關閉）的 PR 審查紀錄（`docs/archive/pr-review/`），只為保留歷史。封存步驟見 `docs/archive/README.md`，只在使用者要求時執行。
- `docs/tool/`：給人看的操作手冊（console 查詢、資料修補步驟等），不是需求或設計依據。

只有使用者明確指名某個檔案時才開啟。

## Slug 規則

- kebab-case 英文；有票號則前綴小寫票號：`abc-123-feature-name`、`xyz-456-another-feature`。
- 同一個 slug 貫穿 `requirements`、`sasd`、`architecture`、`tasks` 四個目錄。
- 一張票跨多個專案時仍用**同一個 slug、同一組文件**，在 `tasks.md`、`design.md` 內以「專案」欄位區分改動落在哪個 repo。
- 開始前先檢查 `docs/*/<slug>/` 是否已存在，存在就接續，不重做已完成的階段。

## 目標專案的路徑寫法

- 文件裡引用專案檔案時寫 `../<project>/<path>`，例如 `../<project-a>/app/controllers/admin/oauth_controller.rb`。
- 子 agent 跑指令時用 `cd <工作區上層目錄>/<project> && <cmd>`，或直接用絕對路徑；每次 Bash 呼叫的 cwd 不保證延續。
- 工作區與目標專案是不同的 git repo，**`isolation: worktree` 不適用**（只會切工作區本身）；要平行派多個 developer 時，改以「互不重疊的檔案清單」分工。
- **目標專案的 worktree**：同一張票要同時開兩條分支（依「開發者角色與分支策略」，例如 `backend` 角色的 `-backend` 與 `-fullstack`）時，由主 session 用 `git -C <工作區上層目錄>/<project> worktree add ../<project>-<短名> <branch>` 建在同層，再以 `workdirs` 傳給 workflow。**從 `origin/main` 開新分支時必須加 `--no-track`**（`git worktree add ../<project>-<短名> -b <branch> --no-track origin/main`），再 `git push -u origin <branch>` 讓 upstream 是同名遠端分支；不加 `--no-track` 時 git 會把 upstream 設成 `origin/main`，之後任何「push 到 upstream」或 IDE 的同步按鈕都會直接推上 `main`（2026-12-11 MC-441 因此誤推三個 commit 到 `main`）。建完立刻以 `git rev-parse --abbrev-ref <branch>@{upstream}` 確認不是 `origin/main`。**建好後必須立刻從原始 checkout 複製被 gitignore 的本機設定檔**（各專案清單見 `project-catalog` 的「本機設定檔」），否則 worktree 只有 `.env.example`，migration、測試、dev server 會因缺少密碼或 URL 失敗（例如 pg 的 `SASL: client password must be a string`）。例：
  ```bash
  cp ../<project>/backend/.env ../<project>-<短名>/backend/.env
  cp ../<project>/frontend/.env.local ../<project>-<短名>/frontend/.env.local
  ```
  這些檔案含憑證，只在本機之間複製，不得寫進文件或 commit。
  使用者本機以 shell function `gwt`（`git worktree list` 丟給 fzf 的互動選單，安裝與用法見 README §2.3）切換 worktree；它是互動式指令，**agent 不得呼叫**，一律用 `git -C <絕對路徑>` 或 `cd <絕對路徑> &&`。建好 worktree 後回報絕對路徑與分支名，使用者用 `gwt` 就能切過去。
- 各專案自己的規範檔（`CLAUDE.md`、`AGENTS.md`、`.claude/rules/`、`docs/`）位置見 `project-catalog` skill；改該專案前必讀。

## 文件內的程式碼連結規範

任何寫進 `docs/` 的文件（含 `docs/specs/` 規格、`docs/reference/` 參考文件與 requirements / sasd / architecture / tasks 流程文件），只要提到程式中的類別、方法、常數、端點或設定檔，**一律用 Markdown 連結指向該檔案與行號**，讓讀者點一下就能跳到程式碼，不要只寫純文字的 `path:line`。

- 格式：`` [`MessageCommentObserver`](../../../<project-a>/app/observers/message_comment_observer.rb#L4) ``。連結文字用反引號包住程式名稱，網址是**相對於該文件所在目錄**的路徑，結尾加 `#L<行號>`；整個檔案就不加行號。
- 相對路徑基準：`docs/reference/<file>.md` 與 `docs/architecture/decisions/<file>.md` 在工作區 `docs/` 下兩層，指到同層專案用 **三層** `../../../<project>/<path>`；`docs/<kind>/<slug>/<file>.md`（specs / requirements / sasd / architecture / tasks）在三層，要用 **四層** `../../../../<project>/<path>`。寫完一律跑下方的連結檢查，`MISSING` 就是層數錯了。
- 行號必須在寫文件當下用 `grep -n` 重新核對，不得沿用記憶或舊文件；文件開頭註明行號依據的 repo 分支與日期，並提醒讀者分支變動後以檔案內搜尋為主。
- 流程圖（Mermaid）節點不能放連結，改在圖下方附一張「步驟 → 程式」對照表，表內每個程式名稱都是連結。
- 檔案索引表的路徑欄也用連結，指到整個檔案。
- 寫完後檢查每個連結目標都存在，例如在文件目錄執行：
  ```bash
  grep -oE '\]\((\.\./){3}[^)#]+' <file>.md | sed 's/^](//' | sort -u | while read p; do [ -e "$p" ] || echo "MISSING $p"; done
  ```
- 連結只指向本機 checkout；若讀者要在 GitHub 上看，再另外附 `https://github.com/<org>/<repo>/blob/<branch>/<path>#L<n>`，但那是補充，不取代本機連結。
