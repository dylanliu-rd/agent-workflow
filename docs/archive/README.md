# docs/archive — 已被取代的舊文件

只為保留歷史。開發任務時 agent **不讀入 context**、不引用；只有使用者指名某個檔案時才開啟。

## 封存步驟（只在使用者要求時執行）

1. 確認新文件已存在並涵蓋舊文件仍有效的內容；新文件標頭加一行「取代：《舊文件名》（<日期>）」。
2. 搬移並保留歷史：
   ```bash
   git mv "docs/reference/<舊文件>.md" "docs/archive/<舊文件>.md"
   ```
3. 在搬過去的檔案最上方加：
   ```markdown
   > 已於 <YYYY-MM-DD> 被《<新文件名>》取代，僅供歷史參考，內容可能已失效。
   ```
4. 更新 `docs/reference/README.md` 的索引：移除舊文件那列（或標「已封存」）、登記新文件。
5. 檢查其他文件是否還連結到舊路徑：`grep -rn "<舊文件名>" docs`，改指向新文件。

## 已處理完的 PR 審查紀錄

PR 合併或關閉後，把 `docs/pr-review/` 的紀錄移到 `docs/archive/pr-review/`（只在使用者要求時執行）：

1. 確認 PR 狀態：`gh pr view <n> --json state,mergedAt,url`。
2. 搬移：
   ```bash
   git mv "docs/pr-review/PR-<n>-<票號>-<主題>.md" "docs/archive/pr-review/"
   ```
   同一 PR 的草稿本文、patch 等附屬檔一起搬。
3. 在搬過去的檔案最上方加：
   ```markdown
   > PR #<n> 已於 <YYYY-MM-DD> <合併|關閉>（<PR URL>）。審查紀錄封存，僅供歷史參考。
   ```
4. `docs/pr-review/README.md` 若有進行中清單，移除該列。

## 不封存的東西

- 票的流程文件（`docs/requirements|sasd|architecture|tasks/<slug>/`）：留在原處，完成與否看 `tasks.md`。
- 進行中 PR 的審查紀錄：留在 `docs/pr-review/`，後續輪次在同一檔往下接；合併或關閉後才依上節搬到 `archive/pr-review/`。
- `docs/tool/` 的操作手冊：失效時直接更新或刪除，不封存。
