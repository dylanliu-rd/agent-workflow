# docs/requirements — 結構化需求

SASD 流程 **Phase 1** 的產出，由 `requirement-analyst` agent（`.claude/agents/requirement-analyst.md`）撰寫。

## 目錄結構

```
docs/requirements/
└── <slug>/
    └── requirements.md
```

`<slug>` 與 `docs/sasd/<slug>`、`docs/architecture/<slug>`、`docs/tasks/<slug>` 一致，kebab-case 英文，有票號則前綴票號，例如 `xyz-456-another-feature`。

## ID 規則

| 前綴 | 意義 | 範例 |
|---|---|---|
| `FR-NNN` | 功能需求 | FR-001 |
| `NFR-NNN` | 非功能需求（效能、安全、相容性、多語系、多租戶） | NFR-001 |

ID 在同一個 slug 內唯一，不重用。需求被移除時標 `status: dropped`，不刪除 ID。

## requirements.md 範本

```markdown
# <功能名稱> — 需求

- Slug：`<slug>`
- 票號：
- 目標專案：
- 規模：small / standard / high-risk
- 狀態：draft / reviewed / approved
- 最後更新：YYYY-MM-DD

## 1. 範圍與背景

### 目標
### 系統邊界（哪個 subdomain / 哪些模組）
### 不在範圍內

## 2. Actors

| Actor | 說明 | 依據 |
|---|---|---|

## 3. 功能需求

### FR-001 <標題>
- 描述：
- 來源：使用者 / 既有程式 `<path>` / 假設
- 優先級：must / should / could
- 依賴：
- 驗收條件：
  1. Given … When … Then …

## 4. 非功能需求

### NFR-001 <標題>
- 描述：
- 驗收條件：

## 5. 流程

### 主流程
### 替代流程
### 錯誤情境
### 權限

## 6. 已確認事實

## 7. 假設（標示：可逆 / 需確認）

## 8. 開放問題

## 9. 決策紀錄
```
