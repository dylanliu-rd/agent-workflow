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

本地索引在 `INDEX.md`（與規格一樣不進 git），每份 spec 一列；寫完或更版時更新它，agent 找 spec 先看那裡。格式：

```markdown
| 文件 | slug | 一句話 | 最後更新 |
|---|---|---|---|
| [<票號> SA文件：<主題>](<slug>/spec.md) | <slug> | <一句話，含版本與狀態> | YYYY-MM-DD |
```
