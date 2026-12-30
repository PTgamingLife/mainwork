---
name: harness-audit
description: 用 harness 概念審核一個專案的 Claude Code 設定(CLAUDE.md + settings.json + .mcp.json + skills),找出密鑰外洩、驗證迴圈錯配、安全閘被架空、平台不一致等問題。多專案共用技術棧時,用來統一各專案的 harness 品質。觸發詞:「審核 CLAUDE.md」「檢查我的 harness」「這專案設定有什麼問題」「harness 盤點」。
metadata:
  version: 1.0.0
  category: dev-tooling
  domain: claude-code-config
  updated: 2026-07-19
---
# Harness 審核 checklist

## 用途
把一個專案的 Claude Code 設定當成「LLM 外層腳手架(harness)」來審,而不是只看 CLAUDE.md 文字漂不漂亮。重點是**文件寫的規則,執行層有沒有真的執行**——最常見的病是「CLAUDE.md 說要先問,但 allow 清單自動放行」。

## 審核前先掌握實況(別憑 CLAUDE.md 猜)
1. 專案到底是什麼:`ls` root、看有沒有 package.json、主要是 HTML / 後端 / scripts?
2. 讀四個檔:`CLAUDE.md`、`.claude/settings.json`、`.claude/settings.local.json`、`.mcp.json`
3. `git remote -v` + repo 是否 public(公開的話密鑰就是全世界可讀)

## 七支柱 checklist(逐項打勾)

### ① 密鑰(最優先,先掃再說)
- [ ] 掃 git 追蹤檔有無明文金鑰:`git ls-files -z | xargs -0 grep -lIiE "(AIza[0-9A-Za-z_-]{20,}|sk-ant-|eyJhbGciOi|SERVICE_ROLE|CHANNEL_ACCESS_TOKEN|xoxb-|ghp_|BEGIN [A-Z ]*PRIVATE KEY)"`
- [ ] 分辨真假:Supabase anon key / .env.example / `${{ secrets.* }}` = 安全;寫死的 service_role / app_secret / API key = 危險
- [ ] 已進 git 且 repo 公開的密鑰 → **必須 rotate**(從檔案刪掉沒用,歷史還在);設密鑰是使用者的事,不代勞
- [ ] 設定檔的密鑰改讀環境變數 `${VAR}`,別寫死

### ② 驗證迴圈(改完程式怎麼確認能動)
- [ ] CLAUDE.md 寫的驗證指令,對這專案**真的能跑嗎**?(常見死錯:非 npm 專案卻寫 `npm run build && npm test`)
- [ ] 有沒有對應這專案型態的驗證方式(網頁→web-test/playwright;需求級→verify)

### ③ 權限/安全閘(有沒有牙齒)
- [ ] CLAUDE.md 列的「要先問」動作(部署/push/DB migration/刪除/發文),`settings.local.json` 的 allow 清單有沒有**自動放行**?有=安全閘被架空,移除那些 allow
- [ ] 破壞性 allow(`rm -rf *`、`git push *`、`execute_sql`)一律移到「每次詢問」

### ④ 記憶(單軌還是打架)
- [ ] 有幾套記憶系統?CLAUDE.md 指的那套,跟 hook 實際在跑的那套是同一套嗎?
- [ ] 只留一套,別讓模型走錯路

### ⑤ Hooks(名實相符)
- [ ] settings.json 的 hook 指令,引用的檔案/腳本真的存在嗎?
- [ ] `type: prompt` 的 hook 要警惕:把判斷丟給 LLM 會腦補、亂擋。機械事實(有沒有改某類檔)應改 `type: command` 用腳本數,別讓 LLM 裁決
- [ ] 任何 gate 腳本都要 fail-open(異常時放行),壞掉的閘門不該把人鎖死

### ⑥ 平台一致性
- [ ] CLAUDE.md 標的 shell 跟指令語法一致嗎?(Windows PowerShell 不能用 `&&`)
- [ ] 有沒有防「`>` 被當重定向產生畸形空檔」的規則/hook

### ⑦ 工作區衛生 + 版控
- [ ] root 有沒有畸形空檔、垃圾檔?(`find . -maxdepth 1 -type f -size 0`)
- [ ] 未 commit 的實質工作有多少?(`git status --short`)重要的別只躺在本機
- [ ] repo 該 public 還是 private?內容是作品集還是整套營運系統?

## 輸出格式
按嚴重度分 P0(密鑰/安全)/ P1(架空的閘、錯配的驗證)/ P2(瘦身、衛生),每項寫「現況 → 差距 → 建議動作」,對外/不可逆的動作先問使用者再做。

## 核心心法
> 規則寫在文件裡不算數,執行層有牙齒才算數。審核時永遠追問一句:「這條規則,誰在執行?LLM 自律,還是機制強制?」

## 雲端環境做法

- 雲端讀不到本機的 `~/.claude/` 和 `.claude/settings.local.json`;這兩處標「需在本機檢查」,不要當成不存在
- 確認 hook 和 `.mcp.json` 沒有 `C:\\`、`%VAR%`、`cmd /c` 這類只有 Windows 能用的寫法;專案內腳本用 `${CLAUDE_PROJECT_DIR}`
- hook 要實際觸發一次才算數,檔案存在不代表有執行
- 環境變數只檢查有沒有設定,不要印出值
