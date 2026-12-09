---
name: spec-document
description: 規格先行的規格文件（docs/specs/<slug>/spec.md）。接到需求後、啟動 workflow 之前產出，固定七章：背景與目標、專案管理（相依分支、相同功能決策、上線順序）、系統架構（流程 + 圖）、API 設計、邊界條件與已知限制、測試與驗證（手動排查）、待決策／決策紀錄。講流程不貼實作碼，給團隊與串接方做決策、可發布 Notion、approved 後作為 workflow 輸入。使用者說「寫規格」「整理 spec」「產出 SA 文件」「接到需求先盤點」時用；Phase 3 後 system-architect 也依本 skill 同步 spec。
---

# 規格文件（docs/specs，規格先行）

本工作區採**規格先行**：接到需求（JIRA 票、PRD）後，先產出 `docs/specs/<slug>/spec.md`，在上面盤點現有資源、相依、解決方案、API 與要下的決策；待決全部定案後標 approved、發布到 Notion 給串接方，並以它作為 workflow（`jira-ticket-workflow` / `sasd-ticket.js`）的輸入。流程文件（requirements / sasd / architecture / tasks）是 agent 依 spec 展開的實作細節；`docs/reference` 只放完工後的 as-built 文件。

## 1. 時機與角色

| 時機 | 動作 | 誰 |
|---|---|---|
| 接到需求 | 建立第一版：盤點目標專案、相依分支、既有同類實作、方案、API、待決 Q-n；版本標「規劃階段，尚未實作」 | 使用者 + 本 skill（agent 做盤點與草稿，使用者下決策） |
| 需求變更、待決定案 | 更新同一份：改版本列、待決表、決策紀錄；design.md 若已存在要同步 | 同上 |
| 待決全部定案 | 版本列標 approved；此時才啟動 workflow。對外發布由外掛套件把 `docs/specs` 同步到外部平台（待實作），程式連結屆時改 GitHub blob | 使用者 |
| workflow Phase 3 gate 通過後 | system-architect 依本 skill **同步** spec（待決、決策、API 契約若設計階段有微調）；不得推翻 spec 已定案的決策，有衝突回報使用者 | system-architect（orchestrator 委派） |
| 實作完成、驗證全綠 | 版本列標 as-built，連到 `docs/reference` 的架構文件與 QA 清單 | system-architect |

small 規模（單檔修正、無 schema、無 API）可不寫 spec，直接走 workflow。

## 2. 落點、命名、標頭

- 路徑：`docs/specs/<slug>/spec.md`，slug 與 requirements / sasd / architecture / tasks 同名（`agent-workspace` 的 slug 規則）；一票一份，合併處理的卡片在標頭註明。
- 寫完在 `docs/specs/README.md` 索引表加一列。
- 標頭固定欄位（bullet）：

```markdown
# <票號> 系統分析：<主題>

- 票號：<票號>（合併處理的其他卡片一併註明）
- 版本：YYYY-MM-DD 第 N 版（規劃階段，尚未實作；Q-1 / Q-3 待決）   ← approved / 已發布 / as-built
- 對象：<哪些專案的團隊成員與串接方>；<不動的專案>
- 程式基底：<project> `<分支>`（HEAD `<sha>`）。文中程式名稱都是連結，行號以此 commit 為準，分支變動後請以檔案內搜尋為主
- 流程文件（程式細節、測試案例、任務切分在這裡）：docs/requirements/<slug>/、docs/sasd/<slug>/、docs/architecture/<slug>/design.md、相關 ADR   ← workflow 跑過才有
```

## 3. 必備章節（固定順序，七章）

| # | 章節 | 內容 | 範例 |
|---|---|---|---|
| 1 | 背景與目標 | 只講**這次任務**要做什麼：需求來自 PM，不寫成某張票的延伸；使用者沒給背景就只記任務目標。列功能項目、PM 定義的規則、**不在範圍** | MC-232 §1 |
| 2 | 專案管理 | 三張表：(a) **相依分支**：從 `main` 開出後相依哪條分支、為什麼、怎麼合入；不相依的也列出理由；(b) **相同功能的決策**：既有票已做過的類似功能（例如推播層）本次怎麼處理（沿用架構但各自實作、不相依／直接相依／重做）；(c) **預計上線順序**：哪條分支先上、migration 與程式的順序、前後端先後的相容性 | MC-232 §2 |
| 3 | 系統架構 | 解決該任務的完整流程，**條列步驟 + 圖**，依情境選最適合的圖（狀態圖、流程圖、時序圖）。分小節：資料更動、核心機制（例如推播層）、情境說明（每個情境分角色條列步驟後附時序圖）、其他流程（例如篩選）、相關程式（一張小表連到檔案，細節留 design.md）。新功能不必寫「實作前的問題」；改既有功能才需要前後對照 | MC-232 §3 |
| 4 | API 設計 | 這次新增或變更的每支 API 一小節：路徑與方法、摘要、Request 參數表（參數／型別／必填／用途）、Response 範例與**回傳代碼意圖表**；socket 事件也列在這章 | MC-232 §4 |
| 5 | 邊界條件與已知限制 | 情境 / 行為 表：部分成功、冪等、相容性（先上後上）、不做的事 | MC-232 §5 |
| 6 | 測試與驗證 | **只列功能完成、服務啟動後可手動排查的項目**（操作 / 預期 表）；程式層級的測試案例寫在 design.md 與 traceability，這裡只指回去 | MC-232 §6 |
| 7 | 待決策／決策紀錄 | 7.1 待決 Q-n 表（問題 / 建議）；7.2 決策紀錄（日期 / 決策 / 來源）。approved 時 7.1 必須為空或全部標已定案 | MC-232 §7 |

範例：`docs/specs/mc-232-conversation-state-processing/spec.md`（第七版）。

## 4. 寫法規則

- **讀者是要做決策的人與串接方，重點是流程不是程式碼**。只貼必要的契約（事件 payload、API 範例），不貼 service / controller 實作；程式細節、測試案例、任務切分留在 `docs/architecture/<slug>/design.md`。提到程式名稱時仍要連結，但數量要少。
- **第 1 章只講這次任務**。相依分支、合併細節、別票帶來的差異寫在第 2 章專案管理，不要塞進背景。
- **第 2 章是盤點的結果**：接到需求時先用 `project-catalog` 定位專案、用 git 核對相依分支是否已進 `main`、找既有同類實作（相同功能的決策要寫「沿用／相依／重做」三選一與理由）。
- **第 3 章每個情境都要「分角色條列步驟 + 圖」**。先寫操作端、後端、同步端各做什麼，再附時序圖；資料狀態用狀態圖；篩選或資料流用流程圖。Mermaid 節點不放連結，用「相關程式」小表連。
- **Q-n 編號貫穿**：spec 的待決是 workflow 的 gate 來源；定案移到決策紀錄並在待決表註明。workflow 產生的 design.md 沿用同一組編號。
- 程式連結依 `agent-workspace`「文件內的程式碼連結規範」：`docs/specs/<slug>/spec.md` 在 `docs/` 下三層，指到同層專案用 **四層** `../../../../<project>/<path>#L<n>`；行號用 `grep -n` 當下核對，寫完跑連結檢查：

  ```bash
  cd docs/specs/<slug> && grep -oE '\]\((\.\./)+[^)#]+' spec.md | sed 's/^](//' | sort -u | while read p; do [ -e "$p" ] || echo "MISSING $p"; done
  ```

- **對外發布**：`docs/specs` 不進 git（工作區保持無狀態），給合作方讀的版本之後由外掛套件同步到外部平台（待實作）。寫作時就要預留：相對路徑連結在外部平台會失效，發布版改成釘 commit 的 GitHub blob 連結；Mermaid 可直接貼進 code block，流程圖內的 `&lt;` 等 HTML 實體改回一般字元。
- 命名、值、端點、錯誤碼在 spec 與 design.md 逐字一致；程式識別字保留英文，敘述用繁體中文。
- 長度以讀者 15 分鐘讀完為準。

## 5. 與 workflow 的銜接

- `jira-ticket-workflow` / `sasd-ticket.js` 以 `spec: "<workspace>/docs/specs/<slug>/spec.md"` 傳入；Phase 0 核對 spec 的相依分支與目前分支一致，Phase 1 的需求、Phase 3 的 API 契約以 spec 為準，agent 不得推翻 spec 已定案的決策，衝突時停下回報。
- spec 的 7.1 待決若未清空，workflow 在 Phase 0 停下，要求先定案。
- Phase 3 gate 通過後，orchestrator 委派 system-architect 依本 skill 同步 spec（只更新版本列、7.1 / 7.2、第 4 章契約的微調與「流程文件」列），這是 workflow 中唯一可寫 spec 的時機。
- 沒有 spec 的票（small 規模或使用者直接給需求）：Phase 3 gate 通過後依本 skill 建立 spec，再進 Phase 4。

## 6. 骨架

```markdown
# <票號> 系統分析：<主題>

- 票號：
- 版本：
- 對象：
- 程式基底：
- 流程文件：

---

## 1. 背景與目標
（這次任務要做的功能項目、PM 定義的規則、不在範圍）

## 2. 專案管理
### 2.1 相依分支
| 分支 | 關係 | 原因 |
### 2.2 相同功能的決策
| 既有實作 | 本次決策 |
### 2.3 預計上線順序

## 3. 系統架構
### 3.1 資料更動（+ 狀態圖）
### 3.2 核心機制（例如推播層：事件長相、角色分工、流程圖）
### 3.3 情境說明
#### a. <情境>（分角色條列步驟 + 時序圖）
#### b. <情境>
### 3.4 其他流程（例如篩選，流程圖）
### 3.5 相關程式（小表，連到檔案；細節見 design.md）

## 4. API 設計
### 4.1 `<METHOD> <path>`（新增 / 既有變更）
**摘要**
**Request**（參數表）
**Response**（範例 + 代碼意圖表）
### 4.n Socket 事件

## 5. 邊界條件與已知限制
| 情境 | 行為 |

## 6. 測試與驗證
（指回 design.md 的程式測試；這裡列手動排查：| # | 操作 | 預期 |）

## 7. 待決策／決策紀錄
### 7.1 待決
| ID | 問題 | 建議 |
### 7.2 決策紀錄
| 日期 | 決策 |
```

## 7. 完成前檢核

- [ ] 標頭五個欄位齊全，程式基底有 HEAD sha，版本列有狀態
- [ ] 第 2 章三張表（相依分支、相同功能決策、上線順序）都有，相依分支已用 git 核對
- [ ] 第 3 章每個情境都有分角色步驟與圖；沒有 service / controller 實作碼
- [ ] 第 4 章每支 API 都有參數表與代碼意圖表
- [ ] 第 6 章只有手動排查項目
- [ ] 第 7 章待決與 design.md（若有）一致；approved 時待決清空
- [ ] 連結檢查無 `MISSING`；`docs/specs/README.md` 索引已加列
- [ ] 回報使用者時列出路徑、版本與狀態
