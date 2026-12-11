# message-center verification map

這個目錄是在本機驗證 message-center backend 真實行為（HTTP、socket 推播、DB）的維護來源。先讀這份索引，再用對應的 feature 檔當 recipe。Launch、doctor、登入、API 呼叫、socket 監聽、DB 回讀與 teardown 都寫在 `../SKILL.md`。

## Baseline preconditions

每位開發者的 dev DB 都不同：business host、agent email、conversation id 與數量都不固定，feature 檔不可寫死，要用 `psql.sh` 讀取。本 skill 放在 agent-workflow 工作區（agent / skill 一律集中於此，目標 repo 不放設定）；所有指令從工作區根目錄執行，`V=.claude/skills/verify-message-center/scripts`，並以 `VERIFY_MC_ROOT` 指定要驗的 message-center checkout 或 worktree（預設 `../message-center`）。

```bash
export PATH="$HOME/.nvm/versions/node/v22.23.5/bin:$PATH"
export VERIFY_MC_ROOT=/abs/path/to/message-center-or-worktree
$V/doctor.sh                                   # exit 0 才往下
RUN_DIR=$($V/launch.sh); PORT=$(cat "$RUN_DIR/port")
$V/login.sh "$RUN_DIR" <既有 agent email> <business host>   # 選店方式見 ../SKILL.md「Choosing a business」
```

## 操作慣例

- 被測行為一律經 `api.sh`（HTTP）或 `socket_listen.mjs`（推播）觸發；`psql.sh` 只用於讀取前值、回讀結果與必要的 fixture，不用它執行被測行為。
- 改到既有資料前先用 `psql.sh` 記錄前值到 `$RUN_DIR/`，情境做完**在 teardown 之前**經同一個 API 或 SQL 還原；自己建的資料命名 `verify-<RUN_ID>`。
- 不跑 `migration:revert`、不 `TRUNCATE`、不改別的 business 的資料。migration 的 run / revert 驗證不屬於本 skill，由 qa 在流程文件規定的方式另做。
- 每個情境要有兩個視角：HTTP 回應（狀態碼 + body）與 DB 回讀；推播情境再加 socket 的 JSON line。
- 預期值來自本次讀到的資料，不用你在自己 DB 看到的值。

## 證據與略過的回報

- `$RUN_DIR/http.log`、`socket-*.jsonl`、`psql` 輸出就是證據；回報時逐情境列出 feature 檔、情境 ID、指令、狀態碼與回讀結果。
- 無法抵達的情境要寫試過的指令與未滿足的前置條件，不得算成經由單元測試驗證過。
- `$RUN_DIR` 是本次產生的本機證據目錄（目標 checkout 的 `.tmp/verify-mc/`，不進 git，也不寫進工作區）。文件不可把歷史 run 的路徑、cookie 或資料 id 當成前提。

## Feature 條目規範

每個 feature 檔以一個 H1 和一段使用者可見行為的描述開頭，接著依序只有四個 H2：「子功能」、「前置與選資料」、「情境」、「注意事項」。情境表每列：ID、觸發指令、預期 HTTP、預期 DB / socket、還原方式。

## Features

| 檔案 | 票號 | 涵蓋 |
|---|---|---|
| `conversation-processing-status.md` | MC-232 | 對話處理狀態：批量 PATCH、列表篩選、進入對話室 none → processing、`conversation-updated` 推播 |
