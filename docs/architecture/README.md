# docs/architecture — 設計與架構決策

SASD 流程 **Phase 3** 的產出，由 `system-architect` agent（`.claude/agents/system-architect.md`）撰寫。

## 目錄結構

```
docs/architecture/
├── <slug>/
│   └── design.md                 # 單一功能的設計
└── decisions/
    └── ADR-NNNN-<slug>.md        # 架構決策紀錄，全專案流水號
```

## ADR 編號

四位數流水號，從 `ADR-0001` 開始，以 `decisions/` 內現有最大號加一。狀態：`proposed` → `accepted` / `rejected` / `superseded by ADR-XXXX`。

## design.md 範本

```markdown
# <功能名稱> — 設計

- Slug：`<slug>`
- 依據：`docs/requirements/<slug>/requirements.md`、`docs/sasd/<slug>/analysis.md`
- 規模：small / standard / high-risk
- 狀態：draft / 待核准 / approved
- 最後更新：YYYY-MM-DD

## 1. 元件與職責

| 專案 | 元件 | 類型（model / service / use case / API / worker / frontend） | 職責 | 依賴 | 新增 / 修改 |
|---|---|---|---|---|---|

## 2. 介面

### <API / event 名稱>
- 路徑與 subdomain：
- 認證 / 授權（token 類型、scope、租戶限定方式）：
- 輸入：
- 輸出：
- 驗證與錯誤：
- 冪等性：
- 相容性：

## 3. 資料模型

### Table / 欄位
### 索引
### Migration 與 rollback

## 4. 橫切考量（只寫適用的）

- 安全：
- 效能（eager loading / cache / read replica）：
- 可觀測性：
- 韌性（retry / queue）：
- 多語系：
- 未解風險：

## 5. 替代方案與取捨

## 6. 測試策略

| FR | 專案 | 測試類型（model / request / jest / vitest / pytest / cucumber / runtime） | 位置 |
|---|---|---|---|

## 7. 相關 ADR
```

## ADR 範本

```markdown
# ADR-NNNN <決策標題>

- 日期：YYYY-MM-DD
- 狀態：proposed / accepted / rejected / superseded by ADR-XXXX
- 相關：`docs/architecture/<slug>/design.md`

## 背景

## 選項

1. …（優點 / 缺點）
2. …

## 決定

## 後果
```
