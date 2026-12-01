// LadyS LIFF — 🧠 記憶頁:四格(老公、老婆 + 兩個自訂主題),每格最多 30 條;看、刪單條、手動新增、改主題、確認待確認的。在 ladys.js 之前載入
const LADYS_MEM_MAX = 30;
const memTopics = () => { const t = ladysS.data.settings.ladys_mem_topics || []; return ["老公", "老婆", t[0] || "小孩", t[1] || "工作"]; };
const memIcon = (t, i) => (i === 0 ? "👨" : i === 1 ? "👩" : { 小孩: "🧒", 工作: "💼", 家庭: "🏠", 理財: "💰" }[t] || "🏷️");

function viewMemory() {
  const topics = memTopics(), all = ladysS.data.memories || [];
  const active = all.filter((m) => m.ladys_status === "active"), pending = all.filter((m) => m.ladys_status === "pending");
  const hidden = active.filter((m) => !topics.includes(m.ladys_topic));
  const item = (m) => `<div class="ladys-item" data-edit="memory" data-id="${m.id}"><i class="ladys-bar ladys-o-both"></i>
    <div class="t"><div>${esc(m.ladys_content)}</div><div class="s">${m.ladys_source === "ai" ? "AI 從對話記下" : "手動新增"}</div></div>
    <button class="ladys-mem-x" data-memdel="${m.id}" aria-label="刪除">×</button></div>`;
  const block = (t, i) => {
    const list = active.filter((m) => m.ladys_topic === t);
    return `<div class="ladys-sec">${memIcon(t, i)} ${esc(t)}<span class="ladys-mem-n">${list.length}/${LADYS_MEM_MAX}</span></div>
      <div class="ladys-card">${list.length ? list.map(item).join("") : '<div class="ladys-empty" style="padding:10px 0">還沒有記憶</div>'}</div>`;
  };
  return `<div class="s" style="font-size:12px;color:var(--ladys-muted);margin:4px 2px 8px">每晚整理對話時,LadyS 會挑出值得長期記住的事;群組輸入「秘書 + 問題」就會用這些記憶回答。</div>
    ${pending.length ? `<div class="ladys-sec">⏳ 待確認 ${pending.length}</div><div class="ladys-card">${pending.map((m) => `<div class="ladys-item"><div class="t"><div>【${esc(m.ladys_topic)}】${esc(m.ladys_content)}</div></div>
      <button class="ladys-btn" style="flex:0 0 auto;padding:6px 10px" data-memok="${m.id}">記住</button><button class="ladys-btn ghost" style="flex:0 0 auto;padding:6px 10px" data-memno="${m.id}">不要</button></div>`).join("")}</div>` : ""}
    ${topics.map(block).join("")}
    <div class="ladys-sec">🏷️ 自訂主題(老公、老婆固定)</div><div class="ladys-card"><div class="ladys-row2">
      <div class="ladys-field"><label>主題 1</label><input id="ladysMemT1" maxlength="8" value="${esc(topics[2])}"></div>
      <div class="ladys-field"><label>主題 2</label><input id="ladysMemT2" maxlength="8" value="${esc(topics[3])}"></div></div>
      <button class="ladys-btn" id="ladysMemTopicsSave" style="width:100%">儲存主題</button>
      ${hidden.length ? `<div class="s" style="font-size:12px;color:var(--ladys-muted);margin-top:8px">另有 ${hidden.length} 條舊主題的記憶先隱藏(${[...new Set(hidden.map((m) => esc(m.ladys_topic)))].join("、")}),把主題改回來就會出現</div>` : ""}</div>`;
}

function memSheet(row, isNew) {
  const topics = memTopics();
  return `<h3>${isNew ? "新增記憶" : "編輯記憶"}</h3>
    <div class="ladys-field"><label>主題</label>${seg("memtopic", topics.map((t, i) => [t, `${memIcon(t, i)} ${t}`]), row?.ladys_topic || topics[0])}</div>
    <div class="ladys-field"><label>要記住的事(60 字內,不要放密碼、帳號、證號)</label><input id="fContent" maxlength="60" value="${esc(row?.ladys_content)}" placeholder="例如:老婆對蝦子過敏"></div>`;
}

// 記憶頁的按鈕;有處理回 true
async function memClick(t, ev) {
  const all = ladysS.data.memories || [];
  const one = (id) => all.find((m) => m.id === id);
  const save = async (m, msg) => { await ladysApi("save", { kind: "memory", data: { id: m.id, topic: m.ladys_topic, content: m.ladys_content } }); await reload(); toast(msg); };
  try {
    if (t.dataset.memdel) {
      ev.stopPropagation();
      const m = one(t.dataset.memdel);
      if (!confirm(`忘記這條?\n${m.ladys_content}`)) return true;
      await ladysApi("delete", { kind: "memory", id: m.id }); await reload(); toast("已忘記"); return true;
    }
    if (t.dataset.memok) { await save(one(t.dataset.memok), "記住了"); return true; }
    if (t.dataset.memno) { await ladysApi("delete", { kind: "memory", id: t.dataset.memno }); await reload(); toast("不記"); return true; }
    if (t.id === "ladysMemTopicsSave") {
      const next = [$("ladysMemT1").value.trim(), $("ladysMemT2").value.trim()];
      if (next.some((x) => !x || x === "老公" || x === "老婆") || next[0] === next[1]) { toast("主題不能空白、不能叫老公/老婆、兩個不能一樣"); return true; }
      const dropped = memTopics().slice(2).filter((x) => !next.includes(x));
      const n = all.filter((m) => m.ladys_status === "active" && dropped.includes(m.ladys_topic)).length;
      if (n && !confirm(`「${dropped.join("、")}」還有 ${n} 條記憶,換掉後會先隱藏(換回來就會出現),確定?`)) return true;
      await ladysApi("settings", { data: { mem_topics: next } }); await reload(); toast("主題已更新"); return true;
    }
  } catch (e) { toast("操作失敗:" + e.message); return true; }
  return false;
}
