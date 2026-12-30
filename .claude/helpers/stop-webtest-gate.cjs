#!/usr/bin/env node
// Stop hook — 機械判斷:本次對話有沒有改到網頁檔?改了有沒有測?
//
// 取代原本的 "type": "prompt" 版本。prompt 版由 LLM 裁決,會自行腦補
// 規則裡沒有的條件(「精神上該擋」)而連環誤擋。這裡只數事實,不做判斷。
//
// 放行 → exit 0(無輸出)
// 擋下 → stdout 印 {"decision":"block","reason":"..."}
//
// 任何非預期狀況一律放行(fail-open):壞掉的 gate 不該把人鎖死。

const fs = require('fs');

// 網頁檔副檔名(瀏覽器實際載入的東西)
const WEB_EXT = /\.(html?|css|scss|jsx?|mjs|cjs)$/i;
// 排除:非瀏覽器載入的 js/cjs(hook 腳本、Deno 後端、套件)
// .claude/worktrees/ 底下是正常專案檔,不排除
const NOT_WEB = /(\.claude[\\/](?!worktrees[\\/])|node_modules[\\/]|supabase[\\/]functions[\\/]|[\\/]scripts[\\/])/i;

const EDIT_TOOL = /^(Edit|Write|MultiEdit|NotebookEdit)$/;
// 驗證訊號:Playwright MCP、內建瀏覽器、或叫用 web-test / verify skill
const TEST_TOOL = /^(mcp__playwright__|mcp__Claude_Browser__|mcp__claude-in-chrome__)/;
const TEST_SKILL = /(web-test|verify)/i;

function isWebFile(p) {
  return !!p && WEB_EXT.test(p) && !NOT_WEB.test(p);
}

function main() {
  let input;
  try {
    input = JSON.parse(fs.readFileSync(0, 'utf8'));
  } catch {
    return; // 讀不到輸入 → 放行
  }

  // (1) 防無限迴圈 — 這條必須無條件生效
  if (input.stop_hook_active) return;

  const tp = input.transcript_path;
  if (!tp || !fs.existsSync(tp)) return;

  let lines;
  try {
    lines = fs.readFileSync(tp, 'utf8').split('\n');
  } catch {
    return;
  }

  let lastEdit = -1;
  let lastEditFile = null;
  let lastTest = -1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;

    let ev;
    try {
      ev = JSON.parse(line);
    } catch {
      continue;
    }

    const content = ev && ev.message && ev.message.content;
    if (!Array.isArray(content)) continue;

    for (const c of content) {
      if (!c || c.type !== 'tool_use') continue;
      const name = c.name || '';
      const inp = c.input || {};

      if (EDIT_TOOL.test(name) && isWebFile(inp.file_path || inp.notebook_path)) {
        lastEdit = i;
        lastEditFile = inp.file_path || inp.notebook_path;
      }

      if (TEST_TOOL.test(name) || (name === 'Skill' && TEST_SKILL.test(inp.skill || ''))) {
        lastTest = i;
      }
    }
  }

  // (2) 沒改網頁檔 → 放行
  if (lastEdit === -1) return;

  // (4) 最後一次改動之後有驗證 → 放行
  if (lastTest > lastEdit) return;

  // (3) 改了沒測 → 擋
  process.stdout.write(JSON.stringify({
    decision: 'block',
    reason:
      `本次改了網頁檔(最後:${lastEditFile})但改完後沒有跑過驗證。\n` +
      `請依 web-test skill 執行對應等級的測試:小改 → smoke test;功能/邏輯改動 → 完整測試。\n` +
      `測完再結束。(若這次不需測試,直接再送出一次即可放行。)`
  }));
}

try {
  main();
} catch {
  // fail-open
}
process.exit(0);
