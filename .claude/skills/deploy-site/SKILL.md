---
name: deploy-site
description: 在 mainwork 工作台設計完的網頁子資料夾,一鍵上架成獨立 GitHub repo + GitHub Pages,不用換 session、不用換資料夾。需要「把某個作品上線/部署/發布到網路」時使用。
---

# deploy-site — 作品一鍵上架工作流

## 何時用
在 mainwork(主工作資料夾)設計完一個網頁作品後,要把它「上線/部署/發布」成可分享網址時。
解決的痛點:過去要「開新 repo → 開新 session → 手動建站」三個斷點,現在縮成一行指令,且 memory 與 /done 經驗全程連續疊加。

## 核心觀念(避免重蹈誤解)
- **本機的技能 / 指令是全域的**:`~/.claude/commands/`、`~/.claude/skills/` 跨所有 repo 共用。雲端只讀得到 repo 內的 `.claude/skills/`。
- **記憶 memory 綁工作目錄**:`~/.claude/projects/<工作目錄>/memory/`。所以「永遠待在同一個 mainwork 資料夾工作」才能讓記憶連續 → 作品都放 mainwork 的子資料夾。
- 每個作品 = mainwork 的一個子資料夾;上架時各自成為**獨立 GitHub repo**(子資料夾內含自己的 `.git`,指向自己的 repo;與 mainwork 的 git 互不干擾)。

## 前置(只做一次)
1. 安裝 GitHub CLI:`winget install --id GitHub.cli`。
2. 登入(瀏覽器授權,只能本人做):`gh auth login`
   - 選 GitHub.com → HTTPS → Login with a web browser
   - 登入的帳號決定 Pages 網址 `https://<帳號>.github.io/<repo>/`。

## 一鍵上架 / 更新
腳本:`mainwork/scripts/deploy-site.ps1`

```powershell
# 首次上架(SiteName = mainwork 底下的作品資料夾名)
./scripts/deploy-site.ps1 <作品資料夾名>

# 改完內容後重新上線(同一個作品名,會自動偵測已存在 → 只 push 更新)
./scripts/deploy-site.ps1 <作品資料夾名> -Message "這次改了什麼"

# 自訂 repo 名 / 設私有
./scripts/deploy-site.ps1 <作品資料夾名> -RepoName <自訂名> -Private
```

腳本自動做:定位子資料夾 → `git init` → commit → `gh repo create --source=. --push` → 用 REST API 開 GitHub Pages(main 分支 / 根目錄)→ 印出網址。
再次執行同一作品 = 偵測到 `.git` 後只做 `add/commit/push` 更新。

## 完整作品流程(疊加經驗的閉環)
1. 在 `mainwork/<作品名>/` 設計網頁(session 全程不換)。
2. 改完網頁依 `web-test` skill 跑 Playwright 測試。
3. `./scripts/deploy-site.ps1 <作品名>` 上架,拿到網址。
4. `/done` → 把本次經驗合併進全域 skills,下個作品更快。

## 常見坑(實測)
- **gh 未登入**:腳本會擋下並提示 `gh auth login`。
- **winget 裝完同一個 PowerShell session 找不到 gh**:腳本已在開頭重載 Machine+User PATH;若仍不行,開新終端機。
- **repo 名已存在**:`gh repo create` 會失敗 → 用 `-RepoName` 換名。
- **Pages 首次啟用回非 0**:有時 repo 剛建好 Pages 尚未就緒;重跑一次指令,或到 repo Settings > Pages 手動選 main / root。網址生效約 1–2 分鐘。
- **首頁空白**:Pages 首頁要 `index.html` 在 repo 根;若作品首頁檔在子資料夾,需自行調整結構。

## 安全
- 不在 repo 內寫入任何金鑰;需要外部 API 金鑰的網頁改用 `supabase-edge-proxy` skill 走 Edge Function。
- 帳號、repo 真值不寫進可公開內容。

## 雲端環境做法

`deploy-site.ps1` 需要 PowerShell 和本機登入的 `gh`,雲端不要執行。改走 `.github/workflows/deploy-sites.yml`:合併到 main 後,GitHub Actions 會把有改動的作品推到各自的 Pages repo。

1. 作品已在 workflow 的 `SITES` 清單:改完、測完、開 PR 即可,合併後自動上線
2. 新作品:在 `SITES` 加一行 `資料夾|目標 repo|目標路徑`,並把 `資料夾/**` 加進 `on.push.paths`
3. 目標 repo 要先存在、開好 Pages,而且 `DEPLOY_TOKEN`(只存在 GitHub Secrets)要有它的寫入權限;這些由使用者設定

合併就等於上線,**合併前先等使用者同意**。同步會刪掉目標路徑裡來源沒有的檔案,目標路徑填錯會蓋掉別的網站,要先核對。
