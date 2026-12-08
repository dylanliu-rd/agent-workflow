---
name: git-commit-convention
description: 各專案共用的 Git commit 訊息慣例（Conventional Commits 1.0.0 + 繁體中文描述）。撰寫任何 commit message 前必讀——包含允許的 type、專案慣用 scope、breaking change 標記方式、issue 引用格式與實際範例。
---

# Git Commit Convention

> 本檔為各專案共用版本，供本工作區的 agent 使用。下方的 scope 清單是範例；實際以該 repo 近期 commit 的 scope 為準，用 `git -C ../<project> log --oneline -10` 對齊風格。票號引用寫在 footer：`Refs: ABC-123`。

> **Output Language:** Always use Traditional Chinese (zh-TW) for all outputs, including commit message descriptions and body. Keep type and scope in English for tooling compatibility.

This rule helps you write clear, consistent commit messages following [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/).

## Commit Message Format

```text
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

## Structure Rules

- **Type:** Required. Must be one of the allowed types below.
- **Scope:** Optional. A noun describing a section of the codebase (e.g., `api`, `checkout`, `admin`).
- **Description:** Required. Imperative mood ("add feature," not "added"). Keep concise (under 50 characters).
- **Body:** Optional. Separate from subject with a blank line. Free-form, may contain multiple paragraphs.
- **Footer:** Optional. Used for issue references and breaking change notes.

## Allowed Types

| Type | Description | SemVer Impact |
| ---- | ----------- | ------------- |
| `feat` | A new feature | MINOR |
| `fix` | A bug fix | PATCH |
| `docs` | Documentation only changes | - |
| `style` | Code style changes (formatting, semicolons, etc.) | - |
| `refactor` | Code change that neither fixes a bug nor adds a feature | - |
| `perf` | Performance improvements | - |
| `test` | Adding or correcting tests | - |
| `build` | Changes to build system or dependencies | - |
| `ci` | Changes to CI configuration | - |
| `chore` | Other changes that don't modify src or test files | - |

## Common Scopes（範例，依專案調整）

- `api` - API changes
- `admin` - Admin interface
- `checkout` - Checkout flow
- `shop` - Storefront
- `pos` - Point of Sale
- `payment` - Payment processing
- `elasticsearch` - Search indexing
- `sidekiq` - Background jobs

## Breaking Changes

Indicate breaking changes in one of two ways:

1. Append `!` after type/scope: `feat(api)!: change response format`
2. Add a `BREAKING CHANGE:` footer in the commit body

Breaking changes correlate with **MAJOR** version in SemVer.

## Issue References

Include issue references in the footer:

```text
Refs: PS-1234
```

## Examples

### Simple fix

```text
fix(checkout): 防止重複提交訂單
```

### Feature with scope and body

```text
feat(payment): 新增指數退避重試機制

- 實作可配置的重試次數
- 新增支付閘道回應的日誌記錄
- 更新結帳流程的錯誤處理

Refs: PS-1234
```

### Breaking change with `!`

```text
feat(api)!: 變更認證回應格式

登入端點現在回傳不同的 token 結構。
客戶端必須更新其 token 解析邏輯。

BREAKING CHANGE: 認證回應從 {token} 改為 {access_token, refresh_token}
Refs: PS-5678
```

### Documentation change

```text
docs: 更新 API 認證指南
```

### Refactor with scope

```text
refactor(admin): 從 controller 抽取 payment service
```

## Branch & Remote Rules（分支與遠端規則）

這些規則適用於所有專案、所有 agent 與本地開發者，優先於任何票的指示：

1. **本地開發絕對不可把 `origin/main` 當成 push 目標。** 禁止 `git push origin main`、`git push origin <branch>:main`、`git push --force` / `--force-with-lease` 到 `main`，也不得把任何分支的 upstream 設成 `origin/main`。`main` 只能經由 GitHub PR 合併更新。`staging` 同理，只能由負責整合的人員操作。
2. **新分支的 upstream 必須是同名的遠端分支。** 新建 `feat/abc-123/feature-name` 時，第一次推送用 `git push -u origin feat/abc-123/feature-name`，upstream 即為 `origin/feat/abc-123/feature-name`；不得指向 `main`、`staging` 或別人的分支。
3. **讓 git 自動做到第 2 點**：每個 repo（或全域）設定
   ```bash
   git config push.default current        # git push 一律推「同名分支」
   git config push.autoSetupRemote true   # 第一次 push 自動建立同名 upstream
   ```
   設定後直接 `git push` 即可，不需 `-u`，也不會誤推到別的分支。
4. **push 前自我檢查**：`git rev-parse --abbrev-ref @{upstream}` 必須等於 `origin/<目前分支名>`；`git branch -vv` 再看一眼。upstream 不對就先 `git branch --unset-upstream` 再用第 2 點重設。
5. **從 `main` 重整分支時**（例如把 staging 基底的分支重建成 `main` 基底），若本地 `main` 被不小心快轉或 merge，用 `git branch -f main origin/main` 回正（若 `main` 正被某個 worktree checkout，先在該 worktree `git switch` 到功能分支）；絕對不要用 push 去「同步」遠端 `main`。
6. agent 在流程中一律不 push；使用者要求 push 時，agent 只提供符合上述規則的指令，由使用者執行。

## Process

When helping with commit messages:

1. Run `git status` to see what files are staged/modified
2. Run `git diff --staged` to understand the changes being committed
3. Run `git log --oneline -5` to see recent commit style for consistency
4. Analyze the changes and determine the appropriate type and scope
5. Draft a commit message following the format above
6. Use HEREDOC format to preserve message formatting:

```bash
git commit -m "$(cat <<'EOF'
type(scope): 描述（繁體中文）

內容說明（繁體中文）

Refs: PS-1234
EOF
)"
```

## Tips

- Keep the summary under 50 characters
- Use present tense imperative ("add", not "added")
- If you need to explain "why," add a body (separate with blank line)
- Reference issue IDs in the footer
- Keep scope short and meaningful
- When in doubt, match the style of recent commits in the repository
