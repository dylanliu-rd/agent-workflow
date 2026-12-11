# agent-workflow

用 Claude Code 的多 agent 流程做跨專案開發的工作區。**clone 下來就是工作區**：在這個 repo 根目錄啟動 Claude Code、以 `--add-dir` 加入同層的目標專案，就能和團隊用同一套角色、規則、文件落點與七步驟流程（SA → 開發 + SD → 分支切分 → 測試機 → 預審 → PR → 收尾）做票。票的文件、參考文件、審查紀錄放在這個 repo 的目錄裡但**不進 git**（只有流程本身被版本控制）。

本 repo 本身**不相依任何特定專案**：所有檔案只透過 `project-catalog` skill 的章節名稱指涉專案；`project-catalog` 目前是範例，團隊 fork 後改成自己的專案清單。

---

## 1. 內容

```
agent-workflow/                      # 本工作區（git repo）
├── CLAUDE.md                        # 每個 session 自動載入：啟動方式、先讀哪些 skill、規則摘要
├── README.md                        # 本檔
├── .env.example                     # 本機設定範例（DEVELOPER_ROLE）；複製為 .env，不進 git
├── .claude/
│   ├── agents/                      # 七個角色（下表）
│   ├── skills/                      # 六個 skill（下表）
│   └── workflows/sasd-ticket.js     # 票號驅動的 Workflow，/workflows 可追蹤每個 agent
├── docs/
│   ├── requirements/<slug>/         # Phase 1 需求
│   ├── sasd/<slug>/                 # Phase 2 分析與追溯矩陣
│   ├── architecture/<slug>/         # Phase 3 設計與 ADR（SD 也放這裡）
│   ├── tasks/<slug>/                # 任務表、gate、驗證、審查紀錄、QA 清單
│   ├── pr-review/                   # 進行中 PR 的資深自我審查紀錄 PR-<n>-<票號>-<主題>.md
│   ├── reference/                   # 人維護的參考文件（SA、架構、QA 清單…）
│   ├── archive/                     # 已被取代的舊文件；archive/pr-review/ 放已處理完的 PR 審查紀錄
│   └── tool/                        # 人工操作手冊，開發時不讀
```

`<slug>` = 小寫票號 + kebab-case 功能名（例如 `abc-123-feature-name`），同一個 slug 貫穿四個流程目錄，就是「一張票的檔案夾」。

| 角色（`.claude/agents/`） | 階段 | 做什麼 |
|---|---|---|
| `orchestrator` | 全程 | 定位專案、判規模（small / standard / high-risk）、依序委派、守 gate、維護 `docs/tasks/<slug>/tasks.md` |
| `requirement-analyst` | Phase 1 | 需求 → FR / NFR、驗收條件、假設、問題 |
| `sasd-analyst` | Phase 2 | 系統脈絡、DFD、資料字典、業務規則、追溯矩陣骨架 |
| `system-architect` | Phase 3 | 模組、API / event、資料模型與 migration、ADR；high-risk 停下待核准 |
| `developer` | Phase 4 | 在目標專案以 TDD 實作、跑 lint / test、更新任務狀態 |
| `qa-engineer` | Phase 5 | 測試、lint、typecheck、覆蓋檢查、runtime verification、補追溯矩陣 |
| `code-reviewer` | Phase 5 | 唯讀審 diff：正確性、安全、效能、一致性、測試；findings 依嚴重度 |

| skill（`.claude/skills/`） | 什麼時候被讀 | 內容 |
|---|---|---|
| `agent-workspace` | 任何 agent 在工作區讀寫文件、引用專案路徑前 | 目錄樹、什麼要 commit、slug 規則、文件落點、程式碼連結規範、執行限制（headless 測試、不動使用者的 port、前端只跑觸及檔案）、`docs/reference` 只讀、`docs/archive` / `docs/tool` 不讀 |
| `project-catalog` | 要判斷「改哪個專案、先讀哪些檔」時 | 每個目標專案的簡介、技術棧、指令、規範檔位置、本機位址、彼此關係、票號前綴對應。repo 只有範例 `SKILL.example.md`；真實的 `SKILL.md` 每台機器自建、不進 git |
| `jira-ticket-workflow` | 使用者給票號加需求時 | 票號與 slug 正規化、檢查既有進度、`Workflow({ name: 'sasd-ticket', args })` 的參數契約、直接委派 orchestrator 的 prompt 範本、固定回報格式 |
| `git-commit-convention` | 寫任何 commit message 前 | Conventional Commits + 繁中描述、`Refs: <票號>`、**Branch & Remote Rules**（絕不 push `main`、新分支 upstream 同名、不把 `staging` 合進任何分支） |
| `pull-request-convention` | 建立或改寫 PR 時 | PR 四段固定架構（目標 / 架構說明 / Reviewer 須知 / 驗證）、Mermaid 驗證、審查紀錄格式、`gh pr` 指令 |
| `requesting-code-review` | 任務完成後、合併前 | 派出只拿到 diff 範圍與需求、不帶對話歷史的審查 subagent；`code-reviewer.md` 是 prompt 範本 |

---

## 2. 安裝到自己的開發環境

### 2.1 位置

把本 repo clone 到目標專案的同層；工作區內所有對專案的引用都是 `../<project>/`。

```
<上層目錄>/
├── agent-workflow/      # 本 repo
├── <project-a>/
└── <project-b>/
```

### 2.2 步驟

1. clone：

   ```bash
   cd <上層目錄>
   git clone <本 repo 的 URL> agent-workflow
   cd agent-workflow
   ```

2. 啟動 Claude Code，以 `--add-dir` 加入要改的專案（不加，agents / skills 不會載入）：

   ```bash
   claude --add-dir ../<project-a> --add-dir ../<project-b>
   ```

3. 第一次使用請建立自己的 `project-catalog`（真實版本含機器路徑與公司專案，**不進 git**；repo 只提供範例 `SKILL.example.md`）：

   ```bash
   cp .claude/skills/project-catalog/SKILL.example.md .claude/skills/project-catalog/SKILL.md
   ```

   然後請 agent 依你的專案重寫它，貼上：

   ```
   請讀 .claude/skills/project-catalog/SKILL.md，它目前是範例。依我的目標專案重寫它：
   - <專案A 絕對路徑>（<技術棧，例如 Rails>）
   - <專案B 絕對路徑>（<技術棧，例如 NestJS + React>）
   票號前綴：<例如 ABC-、XYZ->；分支慣例：feat/<小寫票號>/<kebab-case 功能名>
   內容實際讀各專案的 README / CLAUDE.md / package.json / Gemfile 後再填，不要猜；保留「一眼對照」「規範檔位置」「本機位址」「定位目標專案的捷徑」章節名稱，其他 skill 與 agents 會引用它們。
   改完只列出變更摘要，不要 commit，不要碰目標專案的程式碼。
   ```

   每台機器各做一次；這個檔案在 `.gitignore` 內，不會被 commit。

4. 驗收：

   | 檢查 | 怎麼做 |
   |---|---|
   | skills 與 agents 有載入 | 重新啟動後問「列出可用 skills」，應有六個 |
   | project-catalog 是你的專案 | 開啟 `.claude/skills/project-catalog/SKILL.md` |
   | 試跑 | `abc-000：<一句話需求>，用 workflow 跑到 phase3 就停`；`docs/*/<slug>/` 有產出，`/workflows` 看得到各 agent |

5. 在每個目標專案 repo 設定，讓分支規則自動成立：

   ```bash
   git config push.default current
   git config push.autoSetupRemote true
   ```

6. 設定自己的開發者角色（決定前後端分工時的分支策略，見 `agent-workspace`「開發者角色與分支策略」）：

   ```bash
   cp .env.example .env
   # 編輯 .env：DEVELOPER_ROLE=backend | frontend | fullstack
   ```

   `.env` 不進 git。沒填好就要求啟動 workflow 時，agent 會先問你角色並寫入，不會用猜的。

機器相關的路徑（工作區絕對路徑）由 `jira-ticket-workflow` skill 在呼叫 Workflow 時以 `args.workspace` 填入，檔案裡沒有任何需要替換的佔位符。

### 2.3 worktree 切換：`gwt`

一張票常同時有兩條分支（例如 `-backend` 與 `-fullstack`），每條各一個 worktree 放在專案同層（`../<project>-<短名>`，見 `agent-workspace`「目標專案的 worktree」）。worktree 一多，`cd` 來 `cd` 去容易切錯，團隊本機用一個 shell function `gwt`（git worktree switch）以 fzf 選單切換。

**安裝**（macOS，zsh）：

1. 安裝 fzf：

   ```bash
   brew install fzf
   ```

2. 把下面這段加進 `~/.zshrc`（bash 使用者放 `~/.bashrc`，內容相同）。它必須是 function 而不是獨立腳本，`cd` 才會作用在目前的 shell：

   ```bash
   # Git Worktree Switch
   gwt() {
     local worktree
     worktree=$(git worktree list | fzf \
       --height=40% \
       --reverse \
       --prompt="Worktree > ") || return

     cd "${worktree%%  *}"
   }
   ```

3. 重新載入：`source ~/.zshrc`，確認 `type gwt` 顯示 `gwt is a shell function`。

**使用**：

| 操作 | 做法 |
|---|---|
| 切換 | 在任一 worktree 或主 checkout 內輸入 `gwt`，上下鍵或打字過濾（fzf 模糊比對分支名、路徑），Enter 進入；Esc 取消不動 |
| 看有哪些 | 選單內容就是 `git worktree list`：`<路徑>  <HEAD sha> [<分支>]`，第一欄是路徑 |
| 新增 | `git worktree add ../<project>-<短名> <branch>`（新分支加 `-b`）；建好後**先從主 checkout 複製被 gitignore 的本機設定檔**（`.env`、`.env.local`），否則 migration、測試會因缺憑證失敗 |
| 移除 | `git worktree remove ../<project>-<短名>`，再 `git worktree prune`；分支本身不會被刪 |
| 跨 repo | `gwt` 只列目前所在 repo 的 worktree；要切到另一個專案，先 `cd` 進那個專案再 `gwt` |

**注意**：

- `gwt` 是互動式指令，只給人用；agent 跑指令時用絕對路徑或 `git -C <路徑>`，不會呼叫它。
- 兩個 worktree 不能 checkout 同一條分支；要在第二個 worktree 看同一分支，先開新分支或用 `git worktree add --detach`。
- 刪除 worktree 目錄前先 `git worktree remove`，直接 `rm -rf` 會留下壞掉的紀錄，需 `git worktree prune` 清理。

---

## 3. 用 workflow 協作開發

### 3.0 全貌

一張票從開工到收尾經過七個步驟；每個步驟結束時由人或 agent 守一道 gate。綠色是人的決定，灰色是 agent 的自動驗證。

```mermaid
flowchart LR
  classDef human fill:#d9f2d9,stroke:#2e7d32,color:#000
  classDef agent fill:#eeeeee,stroke:#616161,color:#000
  classDef doc fill:#fff8e1,stroke:#f9a825,color:#000

  S0["0 開工準備<br/>feat/&lt;ticket&gt;/&lt;topic&gt; + worktree"]
  G0{"人：範圍、專案、分工"}:::human
  S1["1 SA 系統分析"]
  D1[("docs/sasd/&lt;slug&gt;/SA.md")]:::doc
  G1{"人：簽核方案與決策 D-xxx"}:::human
  S2["2 開發 + SD<br/>（sasd-ticket workflow）"]
  D2[("程式碼、spec<br/>docs/architecture/&lt;slug&gt;/SD.md")]:::doc
  G2a{"agent：build / lint / test 全綠"}:::agent
  G2b{"人：依 SD 人工檢查 → tasks.md"}:::human
  S25["2.5 分支切分（有分工時）<br/>依 DEVELOPER_ROLE：-backend / -frontend 先，再 -fullstack"]
  G25{"agent：第一條分支單獨全綠"}:::agent
  S3["3 測試機<br/>merge 進 staging"]
  G3{"人：實測通過、push staging"}:::human
  S4["4 本地預審<br/>七類逐項"]
  D4[("docs/pr-review/PR-&lt;n&gt;-….md")]:::doc
  G4{"人：決定哪些不處理"}:::human
  S5["5 正式 PR<br/>四段式本文 + QA 清單"]
  D5[("PR、docs/tasks/&lt;slug&gt;/qa.md")]:::doc
  G5{"人：push、開 PR"}:::human
  S6["6 收尾<br/>追蹤項目、記憶、封存"]

  S0 --> G0 --> S1 --> D1 --> G1 --> S2 --> D2 --> G2a --> G2b --> S25 --> G25 --> S3 --> G3 --> S4 --> D4 --> G4 --> S5 --> D5 --> G5 --> S6
  G2b -. 檢查不過：回到 workflow 修正 .-> S2
  G4 -. 要修的項目 .-> S4
```

文件之間單向引用：SA → SD → PR 本文 / QA 清單 / 審查紀錄。下游只連結上游，不重寫；上游改了，下游跟著改。

### 3.1 一張票的七個步驟

| 步驟 | 做什麼 | 產出 | Gate |
|---|---|---|---|
| 0 開工準備 | 從最新 `origin/main` 開 `feat/<ticket>/<topic>`，每票一個 worktree，upstream 設同名遠端；有分工時先定「正式上推的分支只含哪個 package」 | 分支、worktree、`docs/tasks/<slug>/tasks.md` 的已確認事實 | 人：範圍、目標專案、分工 |
| 1 SA | 讀者不開 codebase 也能懂的系統分析：背景與問題、需求與驗收（FR / NFR）、現況分析（附程式連結）、方案比較與決策（D-xxx）、目標架構、API 規格、資料規格、失敗模式、風險與未決（Q-xx）、不做的事 | `docs/sasd/<slug>/SA.md`（或以 Phase 1–3 文件取代） | 人：簽核方案與決策 |
| 2 開發 + SD | 以 `sasd-ticket` workflow 實作（§3.2）；SD 記「實際做成什麼、與 SA 差異、人要怎麼驗」：差異、最終架構、改動地圖、資料與部署、失敗模式與觀測、測試對照、人工檢查清單（S- / F- / R-）、已知限制、設計取捨、前端交接 | 程式碼、spec、`docs/architecture/<slug>/SD.md` | agent：build / lint / test 全綠；人：依 SD 第 7 章做人工檢查，結果寫回 tasks.md |
| 2.5 分支切分（有分工時） | 依工作區 `.env` 的 `DEVELOPER_ROLE`（`agent-workspace`「開發者角色與分支策略」）：`backend`（本團隊預設）先開 `-backend` 完成後端並單獨 PR，再自它開 `-fullstack` 做前端整合；`frontend` 先開 `-frontend` 以 mock 依契約完成前端並單獨 PR，再開 `-fullstack` 接真實後端；`fullstack` 單一分支、**每個 commit 只碰一個 package**，要分 PR 時從最新 `main` 各開 `-backend` / `-frontend` 以 `git cherry-pick -x` 整顆搬入 | 兩條各自獨立的分支 | agent：第一條分支單獨 build / lint / test 全綠（驗「可單獨上線」） |
| 3 測試機 | 在 staging worktree `merge --ff-only origin/staging`，先 `git merge-tree --write-tree origin/staging <分支>` 乾跑看衝突，再 `--no-ff` 合併；衝突以功能分支為準、staging 獨有內容保留；既有失敗用乾淨 `origin/staging` 重跑確認並記為非本票 | staging merge commit、人工檢查回報 | 人：測試機實測、push staging |
| 4 本地預審 | 七類逐項審（§3.4） | `docs/pr-review/PR-<n>-<ticket>-<主題>.md`、修正 commit | 人：決定哪些不處理 |
| 5 正式 PR | 四段式 PR 本文從 SD 抽；QA 清單 `docs/tasks/<slug>/qa.md` 從 SD 第 7 章抽 | PR、QA 清單 | 人：push、開 PR |
| 6 收尾 | SD 的後續追蹤轉票或監控；agent 記憶更新（分支落點、未 push 的 commit、未決事項）；SA 決策回填；臨時分支清掉 | — | 人 |

每一步的結束條件都要可執行：不是「做完了」，而是「這些指令綠了、這份清單每項都有狀態」。

### 3.2 Workflow 指令

`sasd-ticket.js` 把步驟 2 的「開發」寫成確定性的 phase 控制流，每個 phase 啟動對應角色、檢查 gate；`/workflows` 可以即時看到每個 agent 在做什麼。

```mermaid
flowchart TD
  classDef role fill:#e3f2fd,stroke:#1565c0,color:#000
  classDef stop fill:#ffebee,stroke:#c62828,color:#000
  classDef doc fill:#fff8e1,stroke:#f9a825,color:#000

  A["Phase 0 定範圍<br/>orchestrator"]:::role --> A1[("tasks.md：專案、規模、已確認事實")]:::doc
  A1 --> B["Phase 1 需求<br/>requirement-analyst"]:::role --> B1[("requirements.md")]:::doc
  B1 --> C["Phase 2 分析<br/>sasd-analyst"]:::role --> C1[("analysis.md、traceability.md")]:::doc
  C1 --> D["Phase 3 設計<br/>system-architect"]:::role --> D1[("design.md、ADR")]:::doc
  D1 --> HR{"high-risk？"}
  HR -- 是且未核准 --> STOP1["停下，回傳 approvalItems<br/>人核准後帶 approved + decisions + resumeFromRunId 重跑"]:::stop
  HR -- "否 / 已核准" --> E["Phase 4 實作<br/>orchestrator 拆任務 → developer 依依賴分波次（TDD）"]:::role
  STOP1 -. Phase 0–3 命中快取 .-> E
  E --> F["Phase 5 驗證與審查<br/>qa-engineer ∥ code-reviewer"]:::role
  F --> FX{"blocking / major？"}
  FX -- 有，且未超過 maxFixRounds --> E
  FX -- 無 --> G{"args.commit？"}
  G -- true --> H["Commit（絕不 push）"]
  G -- false --> I["結束，回報五段"]
  H --> I
  STOP2["任一 gate 未過 / 任務 blocked / 回修輪數用盡：停下並在 reason 說明"]:::stop
  F -.-> STOP2
```

在本 repo 根目錄啟動的 Claude Code 對話裡：

| 想做 | 怎麼說 |
|---|---|
| 開一張票（規劃到設計就停） | `abc-123：<需求>，用 workflow 跑到 phase3 就停` |
| 全程跑到驗證與審查 | `abc-123：<需求>，用 workflow 跑` |
| high-risk 核准後接續 | 把決策逐字告訴 agent，它會以同一組 args 加 `approved: true`、`decisions: "<逐字>"`、`resumeFromRunId` 重跑；Phase 0–3 命中快取 |
| 全綠後 commit | 要求 `commit: true`；agent 永不 push |
| 在 worktree 執行實作 | 給 `workdirs: { "<原始專案路徑>": "<worktree 路徑>" }`，Phase 4 起在 worktree 跑 |
| 沒有 Workflow tool 的環境 | 說「用 orchestrator 走 SASD 流程」，由 orchestrator 逐階段委派 |

`args` 完整契約（`workspace`、`ticket`、`requirement`、`date` 必填；`slug`、`projects`、`workdirs`、`facts`、`excluded`、`stopAfter`、`approved`、`decisions`、`commit`、`branch`、`customAgents`、`maxFixRounds` 選填；`role` 必填，取自 `.env` 的 `DEVELOPER_ROLE`，未填好要先問開發者）見 `jira-ticket-workflow` skill 與 `sasd-ticket.js` 開頭。

### 3.3 追蹤進度

| 看什麼 | 在哪 |
|---|---|
| 每個 phase、每個 agent 的即時狀態 | `/workflows` |
| 一張票進行到哪、gate 過了沒、人要決定什麼 | `docs/tasks/<slug>/tasks.md`（任務表、gate 表、驗證紀錄、審查紀錄、人工檢查回報） |
| 需求、分析、設計 | `docs/requirements/<slug>/`、`docs/sasd/<slug>/`、`docs/architecture/<slug>/` |
| FR 到測試的對應 | `docs/sasd/<slug>/traceability.md` |

agent 每次回報固定五段：票號與階段、已產出文件、程式改動與測試證據、待使用者決定、下一步。

### 3.4 PR 與 code review

```mermaid
flowchart LR
  classDef role fill:#e3f2fd,stroke:#1565c0,color:#000
  classDef doc fill:#fff8e1,stroke:#f9a825,color:#000
  classDef human fill:#d9f2d9,stroke:#2e7d32,color:#000

  subgraph L1["① 流程內：Phase 5"]
    CR["code-reviewer agent<br/>唯讀審 diff，五軸"]:::role --> F1["findings<br/>blocking / major / minor"]
    F1 -- "blocking / major" --> DEV["developer 修 → qa 重驗"]:::role
    F1 --> T[("tasks.md 審查紀錄")]:::doc
  end
  subgraph L2["② 任務之間：requesting-code-review"]
    SUB["審查 subagent<br/>只拿 BASE..HEAD、描述、需求"]:::role --> F2["Critical / Important / Minor"]
    F2 -- Critical 立即修、Important 修完才往下 --> NEXT["下一個任務"]
  end
  subgraph L3["③ 步驟 4 本地預審"]
    PRE["七類逐項掃"]:::role --> PR1[("docs/pr-review/PR-&lt;n&gt;-….md<br/>總覽表 → 逐項 → 無問題")]:::doc
    PR1 --> HD{"人：哪些不處理"}:::human --> FIX["修正 commit，同一檔標狀態 §B §C"]
  end
  L1 --> L2 --> L3 --> PRB["PR 本文四段<br/>目標 / 架構說明 / Reviewer 須知 / 驗證"]:::doc --> PUSH{"人：push、gh pr create"}:::human
  PUSH --> MERGED["合併或關閉後<br/>審查紀錄 → docs/archive/pr-review/"]:::doc
```

**三層審查**

1. **流程內（Phase 5）**：`code-reviewer` agent 唯讀審 diff，五個軸：正確性、安全（租戶、授權、注入、secret、webhook 簽章）、效能（N+1）、與設計一致、測試。findings 依 `blocking / major / minor` 排序，格式 `[severity] ../<project>/<file>:<line> — 問題 / 情境 / 建議`；blocking 與 major 回到 developer 修後重驗，orchestrator 記進 tasks.md。
2. **任務之間**：`requesting-code-review` skill。每個任務完成、合併前，派出一個只拿到 `BASE_SHA..HEAD_SHA`、描述與需求的審查 subagent（prompt 範本 `code-reviewer.md`），不給對話歷史。回報 Strengths / Issues（Critical / Important / Minor）/ Assessment；Critical 立即修、Important 修完才往下、Minor 記下；reviewer 錯了就以程式與測試證據反駁。
3. **本地預審（步驟 4）**：七類逐項掃，每項標「問題 / 無問題 / 不適用」：系統風險（租戶、授權、密鑰、競態、外部失敗、部署順序、回滾）、與 SA / SD 一致、效能、程式碼風格與慣例、spec 品質（套套邏輯、重複斷言、殘留 mock、缺的邊界案例）、可觀測性、文件。產出 `docs/pr-review/PR-<n>-<ticket>-<主題>.md`：總覽表 → 逐項（位置連結、程式片段、疑慮、建議）→ 確認無問題；修正後在同一份標狀態（✅ 已解決 / ⏸ 不調整 / 審查誤判），後續輪次以 §B、§C 往下接。

**PR 本文**（`pull-request-convention` skill）固定四段：`## 目標`（摘要、背景與預期行為、需求與驗收 AC-xx、需求來源、範圍與非目標、跨專案契約表）→ `## 架構說明`（角色與職責、Mermaid 圖、Before / After）→ `## Reviewer 須知`（設計取捨、不變條件、影響範圍、已知風險、補充說明）→ `## 驗證`（實際執行的指令與結果：Pass / Fail / Partial / Not Run / Blocked）。以最終設計撰寫，不逐輪疊加；審查紀錄只放連結；Mermaid 要實際渲染驗證。有分工時在 Reviewer 須知寫「前端由 X 負責、契約見 SA、本 PR 可獨立上線」。

```bash
gh pr create --base main --head feat/abc-123/feature-name --title "feat(scope): 標題" --body-file pr-body.md
gh pr edit <n> --body-file pr-body.md
```

push 與開 PR 由人執行；agent 只提供指令。

### 3.5 agent 不會做的事

不 push、不開 PR、不 commit（除非你說）；**絕不 push `main`**（含 `<branch>:main` 與 force push），新分支 upstream 必須是同名遠端；**絕不把 `staging` 合進任何分支**，功能分支要別票的改動就合那張票的分支或 cherry-pick；基底不同的分支（例如 staging 血統）不 merge 進 `main` 基底分支，改 `cherry-pick -x`；不寫 `docs/docs`、不讀 `archive/` 與 `docs/tool/`；不碰 production、不跑破壞性 migration；不讀密鑰；不發明票內容。全文在 `templates/CLAUDE.md` 與各 skill。

---

## 4. 參考文件與封存

| 目錄 | 誰寫 | agent 讀不讀 | 說明 |
|---|---|---|---|
| `docs/reference/` | 人，或使用者明確指示「寫到 docs/reference」時由 agent 寫 | 讀 | 正式參考文件：SA 文件、架構文件、QA 測試項目、修正項目、連線架構等。命名 `<票號> <類型>：<主題>.md`，索引表在 `docs/reference/INDEX.md`（不進 git） |
| `docs/archive/` | 人（或使用者要求時由 agent 依 README 步驟封存） | 不讀 | 被取代的舊文件與已處理完的 PR 審查紀錄：`git mv` 過去、檔頭加「已於 <日期> 被《新文件》取代」、更新索引、修掉舊連結。步驟見 `docs/archive/README.md` |
| `docs/tool/` | 人 | 不讀 | 操作手冊，失效直接改或刪，不封存 |
| `docs/{requirements,sasd,architecture,tasks}/<slug>/` | 流程中的 agent | 讀寫 | 票的中間文件，不封存，完成與否看 `tasks.md` |
| `docs/pr-review/` | agent（步驟 4 預審） | 讀寫 | 進行中 PR 的審查紀錄，每份 PR 一檔，後續輪次在同一檔往下接 |
| `docs/archive/pr-review/` | 人（或使用者要求時由 agent） | 不讀 | PR 合併或關閉後，審查紀錄 `git mv` 過去並在檔頭註記結果；步驟見 `docs/archive/README.md` |

## 5. 維護規則

- 這個 repo 就是工作區，改流程就是改這裡的 `.claude/`、`CLAUDE.md`、README，commit 後團隊同步生效。
- **進 git 的只有流程本身**：`.claude/`（`project-catalog/SKILL.md` 除外）、`CLAUDE.md`、`README.md`、各目錄的 README。
- **不進 git**（已在 `.gitignore`）：票的流程文件 `docs/{requirements,sasd,architecture,tasks}/*`、參考文件 `docs/reference/*`、封存 `docs/archive/*`、操作手冊 `docs/tool/*`、PR 審查紀錄 `docs/pr-review/*`、真實的 `project-catalog/SKILL.md`、`.claude/settings.local.json`、`.DS_Store`。這些是本地開發文件，各自保留在自己的 clone。
- `project-catalog` 以外的檔案不得出現具體專案名稱或機器路徑；新增 agent / skill 時用 `project-catalog` 的章節名稱引用專案。檢查：`grep -rli '<專案關鍵字>' .claude CLAUDE.md docs/README.md | grep -v project-catalog` 應為空。
- 工作區的 commit 由人決定時機；agent 在流程中不 commit 工作區，除非使用者要求。

最近整理：2026-12-08（改為「repo 即工作區」：`agents/`、`skills/`、`workflows/` 移到 `.claude/`，`docs/docs` 改為 `docs/reference`，`archive` 改為 `docs/archive`，Workflow 的工作區路徑改由 `args.workspace` 傳入）。
