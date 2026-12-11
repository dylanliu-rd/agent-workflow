# docs/sasd — 結構化分析與追溯

SASD 流程 **Phase 2** 的產出，由 `sasd-analyst` agent（`.claude/agents/sasd-analyst.md`）撰寫；`traceability.md` 後續由 `system-architect`、`developer`、`qa-engineer` 逐欄補齊。

## 目錄結構

```
docs/sasd/
└── <slug>/
    ├── analysis.md       # 系統脈絡、DFD、資料字典、業務規則、狀態轉換
    └── traceability.md   # FR/NFR → process → 設計 → 程式 → 測試 → 驗證狀態
```

## ID 規則

| 前綴 | 意義 |
|---|---|
| `P-N` / `P-N.M` | DFD process（Level-0 / Level-1） |
| `D-N` | data store |
| `BR-NNN` | 業務規則 |

## 圖表慣例

- 用 Mermaid `flowchart`。圖上方註明「Level-0 DFD」或「Level-1 DFD (P-2)」，避免被當成一般流程圖。
- 外部實體用 `[[ ]]`、process 用 `( )`、data store 用 `[( )]`。
- 子圖的流入流出必須與父圖對應 process 的流入流出一致。

## analysis.md 範本

```markdown
# <功能名稱> — 結構化分析

- Slug：`<slug>`
- 依據：`docs/requirements/<slug>/requirements.md`
- 最後更新：YYYY-MM-DD

## 1. 系統脈絡

### 外部實體
### 信任邊界（subdomain、token 類型、是否跨租戶）

```mermaid
flowchart LR
  %% Context diagram
```

## 2. Level-0 DFD

```mermaid
flowchart LR
  %% Level-0 DFD
```

## 3. Level-1 DFD（僅複雜 process）

## 4. 資料字典

| 名稱 | 意義 | 型別 / 格式 | 限制 | 來源（table.column / API 欄位） | 擁有者 | 敏感度 | 保存期限 |
|---|---|---|---|---|---|---|---|

## 5. 業務規則

### BR-001 <標題>
- 規則：
- 對應 FR：
- 依據：

## 6. 狀態轉換

## 7. 驗證規則與失敗情境

## 8. 邏輯分析 vs 實體設計（留給設計階段的事）
```

## traceability.md 範本

```markdown
# <功能名稱> — 追溯矩陣

| 需求 | Process / BR | 設計元件 | 專案 | 程式（檔案） | 測試 | 驗證狀態 | 備註 |
|---|---|---|---|---|---|---|---|
| FR-001 | P-1, BR-001 | | `../<project-a>` | | | 未驗證 | |

驗證狀態：未驗證 / `unit-mock` 通過（涉及 DB / HTTP / socket / migration 時寫 `unit-mock（待人工驗證）`，不得算 done）/ `integration` 通過 / `runtime` 通過（依 recipe，附 RUN_DIR 與情境 ID）/ `manual` 通過 / 失敗 / 無法驗證（寫原因）。證據等級定義見 `.claude/agents/qa-engineer.md`。
```
