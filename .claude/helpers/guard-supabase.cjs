#!/usr/bin/env node
// PreToolUse 守門 — Supabase execute_sql / apply_migration 破壞性 SQL 仍要人工確認。
//
// 一般 Supabase 動作已在 settings.json 自動允許;這支只在 SQL 含
// DROP / DELETE / TRUNCATE / ALTER ... DROP / REVOKE 時回傳 "ask",
// 讓 Claude Code 跳確認窗。其餘放行(exit 0、不輸出)。
// 任何異常一律回 ask(fail-safe:寧可多問一次)。

const fs = require('fs');

const sb_destructive_re =
  /\b(drop\s+(table|schema|function|view|materialized|index|trigger|policy|type|extension|column|database|role|sequence)|delete\s+from|truncate|revoke|alter\s+table[\s\S]*?\bdrop\b)/i;

function sb_ask(reason) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'ask',
      permissionDecisionReason: reason,
    },
  }));
}

function main() {
  let sb_input;
  try {
    sb_input = JSON.parse(fs.readFileSync(0, 'utf8'));
  } catch {
    sb_ask('[guard-supabase] 無法解析工具輸入,請人工確認');
    return 0;
  }
  const sb_ti = (sb_input && sb_input.tool_input) || {};
  const sb_sql = String(sb_ti.query || sb_ti.sql || '');
  // 去掉 -- 與 /* */ 註解再比對
  const sb_clean = sb_sql.replace(/--[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ');
  if (sb_destructive_re.test(sb_clean)) {
    sb_ask('[guard-supabase] 偵測到破壞性 SQL(DROP/DELETE/TRUNCATE/REVOKE),請確認');
  }
  return 0;
}

process.exit(main());
