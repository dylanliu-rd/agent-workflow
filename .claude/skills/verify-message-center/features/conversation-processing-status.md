# 對話處理狀態（MC-232）

客服在後台把對話標為「處理中」或「已完成」（單筆或列表勾選批量），用「處理狀態」篩選列表；新對話預設「未處理」，客服第一次進入該對話室時系統自動切為「處理中」；每次狀態變更都以 socket `conversation-updated` 推給同一商家的所有客服，列表標籤即時更新。已讀／未讀與處理狀態互相獨立。

## 子功能

| ID | 行為 | 進入點 |
|---|---|---|
| PS-1 | 批量標記 `processing` / `completed` | `PATCH /conversations/processing-status` `{ ids: string[1..50], processingStatus }` → `200 { data: ConversationResponseDto[] }`，只回實際屬於本商家且非 widget 的對話 |
| PS-2 | 列表篩選 | `GET /conversations?processingStatus=none\|processing\|completed`（可與 `sources=cyberbiz` 併用） |
| PS-3 | 進入對話室自動切為處理中 | `PATCH /conversations/:id/read`：對話為 `none` 時改 `processing` 並推播；已是 `processing` / `completed` 不改不推 |
| PS-4 | 推播 | socket 事件 `conversation-updated` `{ id, processingStatus }`，房間 `business:<id>` |
| PS-5 | 驗證錯誤 | `processingStatus=none`、空 `ids`、超過 50 筆、非 UUID → 400 |

## 前置與選資料

```bash
V=.claude/skills/verify-message-center/scripts            # 從 agent-workflow 根目錄執行
export VERIFY_MC_ROOT=/abs/path/to/message-center-or-worktree
RUN_DIR=$($V/launch.sh); PORT=$(cat "$RUN_DIR/port")
# 找一個有非 widget 對話的商家（user.email 是加密儲存，無法用 email 挑 agent），不要用預設的空商家
$V/psql.sh "select b.host, count(c.id) from business b join inbox i on i.business_id=b.id join conversation c on c.inbox_id=i.id
            where i.channel_type <> 'widget' group by b.host order by 2 desc limit 3;"
$V/login.sh "$RUN_DIR" dev@example.com <host>        # 若印出 created a business_user row，teardown 前照指示刪掉
BIZ=$($V/psql.sh "select id from business where host='<host>';")
# 挑一筆非 widget 對話並記錄前值（還原用）
read -r CID PREV <<<"$($V/psql.sh "select c.id, c.processing_status from conversation c join inbox i on i.id=c.inbox_id
  where i.business_id='$BIZ' and i.channel_type <> 'widget' order by c.updated_at desc limit 1;" | tr '|' ' ')"
echo "$CID $PREV" | tee "$RUN_DIR/fixture.txt"
# 另一個商家的任一對話 id（租戶隔離用）；沒有就略過 PS-1c
OTHER=$($V/psql.sh "select c.id from conversation c join inbox i on i.id=c.inbox_id where i.business_id <> '$BIZ' limit 1;")
```

## 情境

| ID | 觸發 | 預期 HTTP | 預期 DB / socket | 還原 |
|---|---|---|---|---|
| PS-1a | 先 `node $V/socket_listen.mjs "$RUN_DIR" conversation-updated 20 > "$RUN_DIR/socket-1a.jsonl" &`，2 秒後 `$V/api.sh "$RUN_DIR" PATCH /conversations/processing-status "{\"ids\":[\"$CID\"],\"processingStatus\":\"completed\"}"` | `200`，`data[0].id == $CID`、`data[0].processingStatus == "completed"` | `psql.sh "select processing_status from conversation where id='$CID';"` → `completed`；`socket-1a.jsonl` 有一行 `"event":"conversation-updated"`，payload `{ id: $CID, processingStatus: "completed" }` | 見 PS-1d |
| PS-1b | 同一筆再送一次 `completed` | `200`，`data` 仍含該筆（已是該狀態也回傳） | 不應再有 socket 事件（用 `--all` 監聽 5 秒，`grep -c '"type":"event"' socket-1b.jsonl` 應為 0；timeout 那行也含 event 名稱，不要用它計數） | — |
| PS-1c | `ids:[$OTHER]`（別商家） | `200 { "data": [] }` | 該筆 `processing_status` 不變 | — |
| PS-1d | `ids:[$CID]`，`processingStatus:"processing"` | `200`，`processingStatus == "processing"` | DB 為 `processing`；socket 一筆 | 之後依 `fixture.txt` 的前值還原（PS-3b） |
| PS-2a | `GET /conversations?limit=50&processingStatus=completed` | `200`，`data` 每筆 `processingStatus == "completed"` | 筆數 = `psql.sh "select count(*) from conversation c join inbox i on i.id=c.inbox_id where i.business_id='$BIZ' and i.channel_type<>'widget' and c.processing_status='completed';"`（≤ limit 時） | — |
| PS-2b | `GET /conversations?limit=50&processingStatus=none`、`=processing` | 同上，各自只含該狀態 | 同上各算一次 | — |
| PS-2c | `GET /conversations?limit=5&processingStatus=completed&sources=cyberbiz` | `200`，每筆 `channelType == "cyberbiz"` 且 `completed` | — | — |
| PS-3a | 把 fixture 筆設成 `none`：`psql.sh "update conversation set processing_status='none' where id='$CID';"`（fixture 準備，非被測行為），再開 socket 監聽，`$V/api.sh "$RUN_DIR" PATCH /conversations/$CID/read` | `200`（空 body） | DB → `processing`；socket 一筆 `{ id: $CID, processingStatus: "processing" }` | — |
| PS-3b | 同一筆再 `PATCH /conversations/$CID/read` | `200` | DB 仍 `processing`；5 秒內 0 筆 socket 事件 | 用 PS-1 的 API 把狀態還原成 `fixture.txt` 的前值；前值是 `none` 時用 `psql.sh "update conversation set processing_status='none' where id='$CID';"` |
| PS-5a | `ids:[$CID]`，`processingStatus:"none"` | `400` | DB 不變 | — |
| PS-5b | `ids:[]` | `400` | — | — |
| PS-5c | 51 個 UUID（可重複同一個） | `400` | — | — |
| PS-5d | 未登入（`curl -X PATCH` 不帶 cookie） | `401` | — | — |

全部做完：`login.sh` 若有建立 `business_user` 列就先依它印出的 `delete from business_user …` 刪除，再 `$V/teardown.sh "$RUN_DIR"`，並把 `fixture.txt`、`http.log`、`socket-*.jsonl` 與 `psql` 回讀結果列進回報。

## 注意事項

- `agent_last_seen_at` 也會被 `/read` 更新，這是既有行為，與處理狀態無關；還原時不處理它。
- 回填規則（migration 時一次性）不在此驗；本 recipe 假設兩支 MC-232 migration 已在本機執行（`psql.sh "select name from migrations order by id desc limit 2;"` 應含 `AddNoneToConversationProcessingStatus`）。
- 檢視帳號 `agent@cyberbiz.io` 進入對話室不切狀態，若要驗 PS-3 的例外需以該 email 登入。
- 推播經 Redis adapter，開發者在 `:3000` 的實例若有前端連著，也會收到你觸發的事件；這是預期行為，但請在回報中說明。
- Seen on 2026-12-11（`feat/mc-232/conversation-state-processing-backend` `30ec91a8`）：全部情境通過；`dylanliu.lvh.me:4000` 商家有 2 筆 `cyberbiz` 對話、`dev.lvh.me` 為空；socket payload 形狀為 `{ payload: { id, processingStatus } }`（既有 broadcast 外層包一層 `payload`，前端 `ConversationUpdatedData` 也是這樣讀）。每台機器不同，使用前重新查。
