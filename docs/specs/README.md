# docs/specs — 規格文件（規格先行）

接到需求後、啟動 workflow 之前產出的**規格文件**：盤點現有資源與相依、整理解決方案與 API、列出要下的決策，給團隊與串接方（前端、EC）看，也是 workflow 的輸入。撰寫規則、七章結構、生命週期見 `spec-document` skill（`.claude/skills/spec-document/SKILL.md`）。

## 目錄結構

```
docs/specs/
└── <slug>/
    ├── spec.md                 # 現行版：workflow 讀這份；永遠是彙整後的完整規格
    ├── spec.v1.md              # approved 當下凍結的快照，之後不動；每次彙整再凍結一份
    └── changes/
        └── CR-001-<kebab-topic>.md   # approved 後的變更請求，只寫差異；標頭「生效變更」列登記後優先於正文
```

規格 approved 後要改動時**不改 `spec.md` 正文**：開 `changes/CR-NNN-<topic>.md`，定案後登記到 `spec.md` 標頭「生效變更」列，啟動 workflow 前或 Phase 3 規格同步時依 `spec-document` skill §2.3 彙整回 `spec.md` 並凍結新快照。

`<slug>` 與 `docs/requirements`、`docs/sasd`、`docs/architecture`、`docs/tasks` 同名（規則見 `agent-workspace` skill），workflow 以 `docs/specs/<slug>/spec.md` 讀取。

## 生命週期（標頭「版本」列）

| 狀態 | 意義 | 誰改 |
|---|---|---|
| 規劃階段（draft） | 使用者與 agent 一起寫，待決 Q-n 未定案 | 使用者 / `spec-document` skill |
| approved | 待決全部定案；**此時才可啟動 workflow**（`jira-ticket-workflow` 的 `spec` 參數指到它） | 使用者 |
| 已發布 | 經外掛套件同步到外部平台給串接方（待實作）；程式連結改為 GitHub blob（釘 commit） | 使用者 / 套件 |
| as-built | 實作完成後標註，連到 `docs/reference` 的架構文件與 QA 清單 | system-architect（Phase 5 後） |

## 規則

- 一票一份；合併處理的卡片在標頭註明。
- 講流程不貼實作碼：程式細節、測試案例、任務切分在 `docs/architecture/<slug>/design.md`、`docs/tasks/<slug>/tasks.md`。
- 程式連結依 `agent-workspace`「文件內的程式碼連結規範」：`docs/specs/<slug>/spec.md` 在 `docs/` 下三層，指到同層專案用 **四層** `../../../../<project>/<path>#L<n>`；發布到 Notion 時改 GitHub 連結。
- workflow 執行中 agent 只讀 spec、不得推翻其決策；Phase 3 後由 system-architect 依 `spec-document` skill 同步待決／決策／API（唯一可寫的時機）。
- 本目錄在 `.gitignore`（只保留本 README），規格**不進 git**：agent-workflow 要保持無狀態，隨時能插入任何開發專案。給合作方（前端、EC 等）閱讀的版本，之後以外掛套件把 `docs/specs` 串接到外部平台（例如 Notion），由套件負責發布與同步，待後續實作。

## 索引

| 文件 | slug | 一句話 | 最後更新 |
|---|---|---|---|
| [MC-232 SA文件：對話處理狀態與列表篩選後端](mc-232-conversation-state-processing/spec.md) | mc-232-conversation-state-processing | MC-232 系統分析：對話處理狀態（未處理／處理中／已完成）與列表篩選 — 後端（第十一版 approved，併入 CR-001：加 `none`、進入對話室才切處理中、移除新訊息自動回處理中；後端 `fe980203` 為第十版契約，CR-001 待實作；OQ-3、OQ-4（前端）待決） | 2026-12-10 |
| [MC-425 SA文件：官網訊息歷史訊息載入 — 後端](mc-425-cyberbiz-history-messages/spec.md) | mc-425-cyberbiz-history-messages | MC-425 系統分析：EC 新增單串留言 cursor 分頁 API、MC 點擊載入歷史訊息並記錄已載完（基底 MC-215 / MC-222） | 2026-12 |
| [MC-426P1 SA文件：本地環境EC與MC圖片互通（NGROK加LocalStack）](mc-426-image-message-local-env/spec.md) | mc-426-image-message-local-env | MC-426P1 SA 文件：本地環境 EC ↔ MC 圖片互通（NGROK 加 LocalStack 與 Local Scanner Worker） | 2026-12 |
| [MC-426P2 SA文件：MC傳送純圖片訊息到EC](mc-426-image-message-to-ec/spec.md) | mc-426-image-message-to-ec | MC-426P2 SA 文件：MC 傳送純圖片訊息到 EC | 2026-12 |
| [MC-428 SA文件：後台追蹤商品推薦對話並即時回覆](mc-428-agent-message-chatbox/spec.md) | mc-428-agent-message-chatbox | MC-428 系統分析：CHATBOX 後台追蹤商品推薦對話並即時回覆訪客 | 2026-12 |
| [MC-429客服接手狀態、閒置自動切回AI與專人回覆規劃](mc-429-visitor-requested-agent/spec.md) | mc-429-visitor-requested-agent | MC-429：客服接手狀態（AI 回覆中 / 客服回覆中）、閒置自動切回 AI、專人回覆 — 規格規劃 | 2026-12 |
| [MC-430 SA文件：CHATBOX 會話列表篩選器](mc-430-conversation-filters/spec.md) | mc-430-conversation-filters | MC-430 系統分析：CHATBOX 後台會話列表篩選器 | 2026-12 |
| [MC-431 SA文件：客服上傳圖片與附件在widget展示](mc-431-agent-image-message/spec.md) | mc-431-agent-image-message | MC-431 系統分析：CHATBOX 客服上傳圖片與附件，widget 展示圖片並可下載 | 2026-12 |
