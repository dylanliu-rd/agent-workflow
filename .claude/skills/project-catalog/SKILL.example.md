---
name: project-catalog
description: 四個目標專案（cyberbiz.co、message-center、message-center-chatbot、message-center-widget）的簡介、路徑、技術棧、測試與啟動指令、規範檔與參考文件位置、票號與分支慣例，以及專案之間的整合關係。接到需求要判斷「改哪個專案、先讀哪些檔」時先讀本檔。
---

# 專案目錄

> **本檔是範例**（以一組實際專案為樣本），不是你的專案清單。建置工作區時請依 README §2 的 prompt，實際讀目標專案的 README / CLAUDE.md / package.json / Gemfile 後重寫；其他 skill 與 agents 只引用本檔的章節名稱（「規範檔位置」「定位目標專案的捷徑」「本機位址」），不引用任何具體專案。

所有路徑相對於 `<工作區根目錄>/`；絕對路徑是 `<工作區上層目錄>/<project>`。

## 一眼對照

| 專案 | 角色 | 技術棧 | 票號前綴 | 本機位址 |
|---|---|---|---|---|
| `../cyberbiz.co` | 多租戶電商 SaaS 平台（商家後台、店面、POS、App Store、SSO） | Ruby 3.0.7 / Rails 7.1、MySQL 8、Redis、Memcached、Elasticsearch 7、Sidekiq；前端 Vue / React / Backbone | `INS-`（內系）、`MC-`（Chat Box 相關） | `http://www.lvh.me:4000`（SSO 在 `sso.lvh.me:4000`） |
| `../message-center` | 客服訊息中心：LINE / Facebook / web widget 單一收件匣 | NestJS (Fastify) + TypeORM / PostgreSQL + Redis + socket.io；React 19 + Vite SPA；Yarn 4.7 | `MC-` | backend `localhost:3000` |
| `../message-center-chatbot` | 客服 AI：商家建議回覆與顧客自動回覆 | Python 3.12、FastAPI、SQLModel / Alembic / asyncpg、Redis、Celery、Google GenAI (Gemini)、BigQuery、MCP | `MC-` | `localhost:8000`（`/docs` 有 OpenAPI） |
| `../message-center-widget` | 嵌入店家網站的聊天視窗（iframe + loader script） | React 19 + Vite + TypeScript、Yarn 4.7、vitest (jsdom + playwright browser)、msw | `MC-` | `localhost:5173` |

## 專案之間的關係

```text
店家前台頁面（cyberbiz.co themes + appStoreSDK，window.CYBERBIZ）
   └─ 載入 widgetLoader ─▶ message-center-widget（iframe，postMessage 與父視窗溝通）
                              └─ HTTP / socket ─▶ message-center backend (:3000)

商家後台（cyberbiz.co /admin，App Market 的 Chat Box 入口）
   └─ OAuth / SSO（sso.lvh.me:4000 → 店家 domain /admin/sso → 回跳 MC /oauth/cyberbiz/sso）
                              └─▶ message-center backend ─▶ message-center frontend（客服人員 SPA）

message-center backend ─ app-store-api（Bearer token + scope）、webhook（商品 / 訂單 / 會員 / LINE 轉送）─▶ cyberbiz.co
message-center backend ─ JWT service auth（service_id = message-center）─▶ message-center-chatbot (:8000)
message-center-chatbot ─▶ Gemini (Vertex AI)、BigQuery 商品 embedding、MCP tools
```

一張 `MC-` 票常常同時碰 cyberbiz.co（平台端 SSO / API / webhook）與 message-center（App 端）。先在 Phase 0 確認改動落在哪一邊、哪一邊只是「契約不變」的約束。

---

## cyberbiz.co

- **Remote**：`sinlead/cyberbiz.co`。**Repo 內有完整的 agent 規範**，改動前必讀：
  - `CLAUDE.md`（子網域路由、本機一律用 `www.lvh.me:4000`、runtime verification 規則）
  - `AGENTS.md`（核心契約、專案不變量、任務路由表）
  - `.claude/rules/general.md`、`environment.md`（指令、環境）
  - `.claude/rules/backend/{ruby-rails,n-plus-one,database,security}.md`
  - `.claude/rules/frontend/{admin,javascript,vue}.md`
  - `.claude/rules/testing/{rspec,cucumber}.md`
- **不變量**：所有租戶資料以 `current_shop` / `shop.xxx` 限定；價格、庫存 server-side 驗證；webhook 驗簽；查詢防 N+1；子網域 `api-internal`、`api-shop-internal`、`api-pos-internal`、`auth`、`sso`、`app-store-api`。
- **主要目錄**
  - `app/features/<context>/`：`admin_context`、`shop_context`、`auth_context`、`app_store`、`internalsys`、`pos_*`、`product_feature` 等（use case 結構）
  - `app/api/`（Grape）、`app/controllers/`、`app/workers/`、`lib/workers/`（Sidekiq）
  - `db/schema.rb`、`spec/`（RSpec）、`features/`（Cucumber）
  - `frontend/{admin,shop,pos,checkout,appStoreSDK}`（各自 `yarn --cwd frontend/<ns>`）
  - `config/routes.rb`（SSO 路由約在 250–281 行）
- **Skills / commands（在該 repo 內）**
  - `.claude/skills/git-commit-convention/`（本工作區已複製一份）
  - `.claude/skills/create-new-internal-system-feature-activation-process/`
  - `.agents/skills/verify-cyberbiz/`：啟動獨立 server 實際操作後台 / 前台的 runtime verification，`features/` 下有各功能 recipe；**qa-engineer 必讀**
  - `.agents/skills/pr-review/`：五軸平行 PR 審查
  - `.agents/skills/maintain-verification-skill/`
  - `.claude/commands/commit.md`
- **參考文件（只讀）**：`.sasd/docs/`：技術架構與後端開發指南、ChatBox 技術架構與整合指南、後台 SSO 流程現況、Affiliate 與 UTM 追蹤、Redis 實際案例、Ruby 語法教學。
- **舊流程文件**：`.sasd/{requirements,sasd,architecture,tasks}/`（含 `abc-123-feature-name`）。
- **指令**
  ```bash
  cd <工作區上層目錄>/cyberbiz.co
  bin/rspec <spec>                       # 單元 / request spec
  bundle exec rubocop <rb files>
  bundle exec cucumber <feature>         # 有對應 feature 才跑
  bundle exec puma                       # 開發 server（qa 驗證請照 verify-cyberbiz 另起 port）
  bundle exec sidekiq -C config/sidekiq_development.yml
  yarn --cwd frontend/<ns> serve|lint|test
  ```
- **分支 / commit**：分支如 `feat/abc-123/chatbox_sso`、`INS-2126`；commit 走 Conventional Commits + 繁中描述，footer `Refs: <票號>`，也常見 `[INS-2126] feat: …`。

## message-center

- **Remote**：`sinleadpro/message-center`。根目錄 `CLAUDE.md` 很短，重點在 `backend/CLAUDE.md`、`frontend/CLAUDE.md` 與各自 `docs/`：
  - `backend/docs/architecture.md`（module 配置、新程式放哪）、`database.md`（TypeORM 慣例與 migration 流程）、`integrations.md`（CYBERBIZ OAuth、channel webhook、session）、`channels-local-setup/`
  - `frontend/docs/architecture.md`、`styling.md`、`testing.md`、`i18n.md`、`mocking.md`
  - 根 `docs/pwa/`（PWA 計畫與進度）
- **結構**：monorepo 但**根目錄沒有 workspace**，指令都在 `backend/` 或 `frontend/` 內跑。Yarn 4.7（`corepack enable`），不用 npm。backend Node 22、frontend Node ≥ 24。
  - `backend/src/features/<feature>/`：`oauth`（CYBERBIZ SSO：`oauth.controller.ts`、`services/cyberbiz-oauth.service.ts`、`guards/cyberbiz-oauth.guard.ts`、`helpers/shop-domain.helper.ts`）、`auth`、`business`、`channel`、`conversation`、`message`、`inbox`、`widget`、`assistant`、`analytics`、`dev-login`、`review-login` 等
  - `backend/src/integrations/{cyberbiz,line,facebook}`、`configs/`、`framework/`（session、passport）、`infrastructure/{database,storage}`
  - `frontend/src/{features,components,hooks,routes.tsx,locale,mocks}`；path alias `@/src/*`（注意有 `/src`）；backend alias `@/` → `src/`
- **本機環境**：`backend/.env.example`：`APP_PORT=3000`、`CYBERBIZ_SSO_HOST=sso.lvh.me`、`CYBERBIZ_SSO_PORT=4000`、`CYBERBIZ_APP_STORE_HOST=app-store-api.lvh.me`、`WIDGET_CLIENT_URL=http://localhost:5174`。`yarn dev:login` 可不經 CYBERBIZ OAuth 直接登入（僅 `APP_ENV=development`）。
- **本機設定檔（不進 git）**：`backend/.env`、`frontend/.env.local`。新開 worktree 後要先從原始 checkout 複製這兩個檔案（見 `agent-workspace`「目標專案的 worktree」）；前端測試需要 `VITE_API_URL`、`VITE_WEB_SOCKET_URL`，後端 migration / 測試需要 `POSTGRES_*`。
- **Runtime verification recipe**：工作區的 `.claude/skills/verify-message-center/`（agent / skill 一律放工作區，不放目標 repo；以 `VERIFY_MC_ROOT` 指定 checkout 或 worktree；另起 3001-3099 空 port 的 backend 實例、dev-login 取 cookie、`api.sh` 打端點、`socket_listen.mjs` 收 `business:<id>` 事件、`psql.sh` 回讀、`teardown.sh`；feature recipe 在 `features/`，MC-232 有 `conversation-processing-status.md`）；**qa-engineer 必讀**，涉及 DB / HTTP / socket / migration 的需求沒有 runtime 證據不得標 done（evidence gate）。
- **指令**
  ```bash
  cd <工作區上層目錄>/message-center/backend
  yarn build        # nest build，同時是 typecheck
  yarn lint         # eslint --fix
  yarn test         # jest 單元測試；yarn test:e2e
  yarn start:dev    # watch mode；yarn repl
  yarn migration:generate | migration:run | migration:revert

  cd <工作區上層目錄>/message-center/frontend
  yarn tsc -b       # typecheck（沒有 typecheck script）
  yarn lint         # eslint src（不帶 --fix）
  yarn test:jsdom --run <file>                        # vitest jsdom project；只跑觸及的檔案，不跑整套 yarn test
  yarn test:browser --run --browser.headless <file>   # vitest browser project（Chrome for Testing），一律 headless
  yarn dev | yarn build
  ```
- **瀏覽器測試一律 silence mode**：`vite.config.ts` 的 browser project 沒有設 `headless`，vitest 預設只在 CI 才 headless，本機不帶 `--browser.headless` 會開出 Chrome for Testing 視窗。agent 跑 browser project 必須同時帶 `--run --browser.headless`；不得用 watch 模式、不得開 headed 瀏覽器、不得為了展示起 dev server。
- **分支 / commit**：`feat/MC-394/visitor-assistant-usage`、`chore/MC-414/...`、`feat/mcp-401/...`；commit `feat(widget): …`、`fix(conversation): 中文描述 (#544)`。

## message-center-chatbot

- **Remote**：`sinleadpro/message-center-chatbot`。`CLAUDE.md` 已完整描述架構、資料流、LLM pipeline、DB session 規則；`README.md` 有啟動與互動模式；`doc/AUTH.md` 說明 JWT service auth 與 GCP ADC。
- **結構**
  - `app/main.py`（FastAPI）、`app/routers/`（`auto_reply.py`、`data.py` 等）、`app/services/`（`chat_service_merchant.py`、`chat_service_customer.py`、`core/`、`llm/`）、`app/repositories/`、`app/database/{models.py,alembic/}`、`app/schemas/`、`app/tasks/`（Celery）、`app/i18n/`
  - `evaluation/`（LLM 評估框架）、`interactive/`（CLI 測試）、`tests/{unit,integration}`
- **主要 API**：`POST /chat/auto-reply`、`POST /chat/auto-reply/stream`（SSE）、`PATCH /chat/auto-replies/{id}/feedback`；錯誤 `429 quota_exceeded`、`409 already_processing`。
- **規則**：DB pool 小（5 + 10），session 要短；呼叫 LLM / MCP / BigQuery 前先 commit；用 `@auto_session` 或 `async with AsyncSessionLocal()`。
- **指令**
  ```bash
  cd <工作區上層目錄>/message-center-chatbot
  poetry install
  poetry run pytest                     # testpaths=tests，asyncio auto，含 coverage
  poetry run ruff check . && poetry run ruff format --check .
  poetry run pyright
  poetry run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
  (cd app/database && poetry run alembic upgrade head)
  python -m interactive.main --mode merchant|customer [--stream]
  ```
- **分支 / commit**：commit 以 emoji 前綴 + 繁中（`🔒 …`、`🔧 …`、`⚠️ …`）或 `feat: …`。

## message-center-widget

- **Remote**：`sinleadpro/message-center-widget`。只有 `README.md`（安裝、widget loader 用法），沒有 CLAUDE.md；慣例以 `eslint.config.js`、`.prettierrc.json`、`.lintstagedrc.json` 為準。
- **結構**
  - `src/features/home/{components,queries,routes.tsx}`、`src/components/global/`、`src/helpers/{postMessageToParentWindow,listenMessageFromParentWindow}.ts`、`src/locale/`、`src/mocks/`（msw）
  - `scripts/widgetLoader.ts` → 建置成 `public/widgetLoader-[VERSION].js`（店家網站用 `window.ChatBoxConfig = { widgetKey }` 載入）
  - `test/{features,scripts}`、`test/setup.ts`、`test/setup.browser.ts`
- **環境**：`.env.local.example`：`VITE_WIDGET_URL=http://localhost:5173`、`VITE_API_URL=http://localhost:3000`。
- **本機設定檔（不進 git）**：`.env.local`。新開 worktree 後要先從原始 checkout 複製。
- **指令**
  ```bash
  cd <工作區上層目錄>/message-center-widget
  yarn dev                 # 先 build loader script 再起 vite
  yarn lint                # eslint src
  yarn test --run --browser.headless                # vitest jsdom + browser（Chrome for Testing），一律 headless；--run 會讓 --exclude 失效，loader 28 例的失敗屬既有
  yarn test:widget-loader --run --browser.headless  # playwright browser 測試（需外部環境，本機失敗為既有）
  yarn build:prod | build:staging | build:script
  ```
- **瀏覽器測試一律 silence mode**：同 message-center frontend，browser project 沒有設 `headless`，必須帶 `--run --browser.headless`；單跑一個檔案用 `yarn vitest --project browser --run --browser.headless <file>`。
- **分支 / commit**：`feat/MC-397/...`、`feat/MC-416/guard-session-with-turnstile`。

---

## 定位目標專案的捷徑

| 需求關鍵字 | 先看 |
|---|---|
| SSO、OAuth、App Market、Chat Box 安裝、後台嵌入 | cyberbiz.co `app/controllers/admin/admin_oauth_controller.rb`、`config/routes.rb`、`.sasd/docs/後台SSO流程現況.md`；message-center `backend/src/features/oauth/` |
| 商品 / 訂單 / 會員資料同步、webhook、LINE 轉送 | cyberbiz.co `.sasd/docs/ChatBox技術架構與整合指南.md`；message-center `backend/src/integrations/` |
| 對話、訊息、收件匣、客服人員 UI | message-center `backend/src/features/{conversation,message,inbox}`、`frontend/src/features/` |
| 自動回覆、建議回覆、額度、LLM 評估 | message-center-chatbot `app/services/`、`evaluation/`；message-center `backend/src/features/assistant/` |
| 店家網站上的聊天視窗、loader、postMessage | message-center-widget `src/`、`scripts/widgetLoader.ts`；message-center `backend/src/features/widget/` |
| UTM / Affiliate 追蹤 | cyberbiz.co `.sasd/docs/Affiliate與UTM追蹤機制指南.md`；message-center `feat/mcp-401/prod-utm-tracking` 分支 |
