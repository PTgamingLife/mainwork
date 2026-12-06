/* AI 秘書（皮可）Reels 動畫 9 個場景。時間單位：秒；對話每 0.5 秒一句。
   人名、時間皆為示意假資料。卡片樣式依建置中心提供的實際規格。 */
(function(){
  const aisec_status = '<div class="aisec-status"><span>9:41</span><span>5G ▮▮▮</span></div>';
  const at = (t, fx) => ` data-at="${t}"${fx ? ` data-fx="${fx}"` : ''}`;
  const tap = t => `<span class="aisec-tap"${at(t, 'tap')}></span>`;
  const me = (txt, t, meta = '已讀<br>09:41') =>
    `<div class="aisec-row me"${at(t)}><span class="aisec-meta">${meta}</span><div class="aisec-bub">${txt}</div></div>`;
  const pico = (inner, t, isCard) =>
    `<div class="aisec-row"${at(t)}><div class="aisec-av pico"></div><div class="aisec-col"><span class="aisec-name">皮可</span>${isCard ? inner : `<div class="aisec-bub">${inner}</div>`}</div></div>`;
  const who = (name, color, txt, t) =>
    `<div class="aisec-row"${at(t)}><div class="aisec-av" style="background:${color}">${name[name.length - 1]}</div><div class="aisec-col"><span class="aisec-name">${name}</span><div class="aisec-bub">${txt}</div></div></div>`;
  const card = (o) => `<div class="aisec-card${o.sun ? ' sun' : ''}"><div class="h">${o.head}${o.sub ? `<small>${o.sub}</small>` : ''}</div>` +
    `<div class="b">${o.body}</div>${o.foot ? `<div class="f">${o.foot}</div>` : ''}</div>`;
  const btn = (label, tapAt, ghost) => `<div class="aisec-btn${ghost ? ' ghost' : ''}">${label}${tapAt != null ? tap(tapAt) : ''}</div>`;
  const chat = (title, sub, msgs, attrs = '', extra = '') =>
    `<div class="aisec-screen"${attrs}>${aisec_status}<div class="aisec-hdr"><i>‹</i>${title}${sub ? `<small>${sub}</small>` : ''}</div>` +
    `<div class="aisec-msgs">${msgs}</div><div class="aisec-input">＋ 📷<span>Aa</span>☺</div>${extra}</div>`;
  const liff = (title, body, tabOn, attrs = '', extra = '') =>
    `<div class="aisec-screen aisec-liff"${attrs}>${aisec_status}<div class="aisec-hdr"><span>${title}</span><i>✕</i></div>` +
    `<div class="aisec-lbody">${body}</div><div class="aisec-tabs">` +
    ['👑|會員中心', '📅|行事曆・待辦', '📥|訊息通知'].map((x, i) => { const [ic, n] = x.split('|'); return `<div class="${i === tabOn ? 'on' : ''}"><b>${ic}</b>${n}</div>`; }).join('') +
    `</div>${extra}</div>`;
  /* 2026 年 12 月月曆：12/1 是週二 */
  const cal = (sel, dots, selAt) => {
    let h = '日一二三四五六'.split('').map(w => `<span class="w">${w}</span>`).join('') + '<span></span><span></span>';
    for (let d = 1; d <= 31; d++){
      const c = [dots.includes(d) ? 'dot' : '', d === sel ? 'sel' : ''].join(' ');
      h += `<span class="${c}"${d === sel && selAt != null ? at(selAt, 'hl') : ''}>${d}</span>`;
    }
    return `<div class="aisec-panel"><h3>2026 年 12 月</h3><div class="aisec-cal">${h}</div></div>`;
  };
  const ev = (time, name, place, src, t) =>
    `<div class="aisec-ev"${t != null ? at(t) : ''}><b>${time} ${name}${src ? `<span class="aisec-src">${src}</span>` : ''}</b>${place ? `<em>📍${place}</em>` : ''}</div>`;

  const S = [];

  /* 1 隨口記事 → 行事曆週五有紀錄 */
  S.push({ dur: 5.6, html:
    chat('皮可', 'Aprico 秘書',
      me('週五下午三點開會', 0.3) +
      pico(card({ sun: 1, head: '📅 已記下行程', body: '12/11（五） 15:00 開會', foot: btn('打開行事曆', 1.6) }), 0.8, 1) +
      `<div class="aisec-qr"${at(1.0)}><span>行事曆</span></div>`) +
    liff('行事曆・待辦',
      cal(11, [9, 11], 2.6) +
      `<div class="aisec-panel"><h3>12/11（五）</h3>${ev('15:00', '開會', '', '', 3.1)}</div>`, 1, at(2.1, 'slide'))
  });

  /* 2 傳截圖 → 存進的細節 */
  const shot = `<div class="aisec-shot"><div class="t">12 月部門行事曆</div><div>` +
    [['12/09 三', '10:00', '部門週會・3F'], ['12/15 二', '14:00', '客戶簡報'], ['12/18 五', '18:30', '尾牙・晶華酒店'], ['12/17 四', '', '尾牙出席回覆截止']]
      .map(r => `<div><span>${r[0]}</span><span>${r[1]}</span><span>${r[2]}</span></div>`).join('') + '</div></div>';
  S.push({ dur: 5.4, html:
    chat('皮可', 'Aprico 秘書',
      `<div class="aisec-row me"${at(0.3)}><span class="aisec-meta">已讀<br>09:41</span>${shot}</div>` +
      pico('📷 收到圖片，正在讀，大約 30 秒～1 分鐘…', 0.8) +
      `<div class="aisec-chip-time"${at(1.3)}>1 分鐘後</div>` +
      pico(card({ sun: 1, head: '📷 部門行事曆：已存進行事曆和待辦備忘',
        body: `<span${at(2.3)}>📅 12/09（三）10:00 部門週會 📍3F</span><span${at(2.8)}>📅 12/15（二）14:00 客戶簡報</span>` +
              `<span${at(3.3)}>📅 12/18（五）18:30 尾牙 📍晶華酒店</span><span${at(3.8)}>✅ 待辦：12/17 前回覆尾牙出席</span>`,
        foot: btn('打開行事曆') }), 1.8, 1))
  });

  /* 3 皮可 我這週有什麼事？ */
  S.push({ dur: 4.2, html:
    chat('皮可', 'Aprico 秘書',
      me('皮可 我這週有什麼事？', 0.3) +
      pico(card({ head: '💬 秘書的回答', body: '<span>這週有 3 件事：</span>' +
        `<span${at(1.3)}>・12/09（三）10:00 部門週會</span><span${at(1.8)}>・12/11（五）15:00 開會</span><span${at(2.3)}>・12/12（六）前 繳停車費</span>` }), 0.8, 1))
  });

  /* 4 早上推播（文字） */
  S.push({ dur: 5.2, html:
    `<div class="aisec-screen aisec-lock">${aisec_status}<div class="clock">07:30</div><div class="date">12 月 9 日 星期三</div>` +
      `<div class="aisec-notif"${at(0.4, 'drop')}><div class="ic">LINE</div><div><b>皮可｜Aprico 秘書</b>☀️ 早安，今天的安排：10:00 部門週會…</div>${tap(1.4)}</div></div>` +
    chat('皮可', 'Aprico 秘書',
      `<div class="aisec-chip-time">今天 07:30</div>` +
      pico('☀️ 早安，今天的安排：\n📅 10:00 部門週會 📍3F\n📅 15:00 客戶來電\n✅ 待辦：繳停車費', 2.4), at(1.9, 'slide'))
  });

  /* 5 皮可改行程 */
  S.push({ dur: 4.6, html:
    chat('皮可', 'Aprico 秘書',
      me('皮可 把週五的會議改到 18:00', 0.3) +
      pico(card({ head: '✏️ 確認修改行程', sub: '共 1 筆・開會',
        body: `<span>12/11（五） <span class="aisec-strike"${at(1.3, 'strike')}>原本 15:00</span> → <b>18:00</b></span>`,
        foot: btn('取消', null, 1) + btn('確認修改', 2.0) }), 0.8, 1) +
      pico('✅ 已修改 1 筆行程，打開行事曆就能看到。', 2.6))
  });

  /* 6 群組下午茶 → 整理結果 */
  S.push({ dur: 8.4, html:
    chat('行政部', '（6）',
      who('小美', '#F48FB1', '下午茶我要珍奶半糖', 0.3) +
      who('阿傑', '#64B5F6', '美式＋可頌', 0.8) +
      who('小林', '#81C784', '珍奶微糖少冰', 1.3) +
      who('阿美', '#FFB74D', '我也珍奶！', 1.8) +
      who('小華', '#9575CD', '紅茶拿鐵', 2.3) +
      me('皮可 整理', 2.8, '已讀 5<br>15:02') +
      pico('🗂️ 整理好了！統計結果也存好了，到你的「👥 群組」查看。', 3.3)) +
    liff('會員中心',
      `<div class="aisec-panel"><h3>👥 行政部</h3>` +
        '<div class="aisec-tog"><span>📅 行事曆</span><b>開</b></div><div class="aisec-tog"><span>📝 待辦備忘</span><b>開</b></div>' +
        '<div class="aisec-tog"><span>🧮 自訂整理：統計下午茶</span><b>開</b></div></div>' +
      `<div class="aisec-panel"><h3>整理結果</h3><div class="aisec-ev"><b>下午茶統計 <em>12/08 15:02</em></b>` +
        `<span${at(5.0)}>・珍奶 3 杯（小美、小林、阿美）</span><span${at(5.5)}>・美式 1 杯＋可頌 1 個（阿傑）</span>` +
        `<span${at(6.0)}>・紅茶拿鐵 1 杯（小華）</span><b${at(6.5)}>共 5 杯飲料、1 個可頌</b></div></div>`, 0, at(4.3, 'slide'))
  });

  /* 7 傳給小張 → 小張同意 → 小張行事曆 */
  S.push({ dur: 8.2, html:
    chat('皮可', 'Aprico 秘書',
      me('皮可 把 12/19 的行程傳給小張', 0.3) +
      pico('📨 已把 1 筆行程傳給小張，等他同意後就會加進他的秘書。', 0.8)) +
    liff('訊息通知',
      `<div class="aisec-panel"><h3>📥 收到的訊息（1）</h3><div class="aisec-name" style="margin-bottom:6px">小王 傳來</div>` +
        '<div class="aisec-req"><div class="t"><span class="aisec-tag">行程</span>年終聚餐</div><div class="aisec-name">12/19 18:00–20:00 📍信義區</div>' +
        `<div class="row">${btn('拒絕', null, 1)}${btn('同意', 3.4)}</div></div></div>`, 2,
      at(2.1, 'slide'), `<div class="aisec-badge"${at(2.5, 'fade')}>小張的手機</div><div class="aisec-toast"${at(3.9, 'fade')}>✅ 已加入行事曆</div>`) +
    liff('行事曆・待辦',
      cal(19, [9, 11, 19], 5.4) +
      `<div class="aisec-panel"><h3>12/19（六）</h3>${ev('18:00–20:00', '年終聚餐', '信義區', '🔗 小王', 5.9)}</div>`, 1,
      at(4.9, 'slide'), '<div class="aisec-badge">小張的手機</div>')
  });

  /* 8 每天提醒吃藥 → 筆記牆 */
  S.push({ dur: 7.0, html:
    chat('皮可', 'Aprico 秘書',
      me('每天早上八點提醒我吃藥', 0.3) +
      pico(card({ sun: 1, head: '⏰ 已設定提醒', body: '每天 08:00 提醒你：吃藥' }), 0.8, 1) +
      `<div class="aisec-chip-time"${at(1.8)}>隔天 08:00</div>` +
      pico('⏰ 提醒你：吃藥', 2.3) +
      `<div class="aisec-qr"${at(2.6)}><span>待辦<span class="aisec-tap" style="width:36px;height:36px;margin:-18px 0 0 -18px"${at(3.1, 'tap')}></span></span></div>`) +
    liff('行事曆・待辦',
      '<div class="aisec-seg"><span class="on">筆記牆</span><span>列表</span><span>時間軸</span></div>' +
      `<div class="aisec-wall"><div class="aisec-note rem"${at(4.3, 'hl')}><small>提醒・每天 08:00</small><b>吃藥</b></div>` +
        '<div class="aisec-note todo"><small>待辦</small>繳停車費</div><div class="aisec-note todo"><small>待辦</small>12/17 前回覆尾牙出席</div>' +
        '<div class="aisec-note memo"><small>備忘</small>客戶王經理喜歡美式咖啡</div></div>', 1, at(3.6, 'slide'))
  });

  /* 9 皮可生活聊天（依人設：1–3 句、60 字內、溫暖帶點幽默、用皮可記得的事） */
  S.push({ dur: 5.6, html:
    chat('皮可', 'Aprico 秘書',
      me('皮可 今天好累喔', 0.3) +
      pico('辛苦了 🐣 又是客戶簡報又要籌備尾牙，你真的很拚！先喝口水，明天的事皮可都記好了。', 0.8) +
      me('皮可 週末好想出去走走', 1.8) +
      pico('上次你說想去象山看夜景，週六晚上剛好沒行程喔 ⛰️ 皮可幫你記下來？', 2.3) +
      me('好啊！', 3.3) +
      pico(card({ sun: 1, head: '📝 收到', body: '週六晚上 象山看夜景，22:00 幫你整理進行事曆。' }), 3.8, 1))
  });

  window.AISEC_SCENES = S;
})();
