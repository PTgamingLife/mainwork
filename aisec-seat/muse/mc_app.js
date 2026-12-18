// Muse 課程（12/24）：選位 + 選動物（Supabase RPC，先選先贏；MC_LIVE=false 時為預覽模式，資料只存在這台瀏覽器）
(function () {
  const MC_API = 'https://hhcubvixldieuwdeqnwc.supabase.co/rest/v1/rpc/';
  const MC_KEY = 'sb_publishable_S-fBRRvMYbhAq_FmxgTDbQ_qGeQKmwA';
  const R = window.MC_ROOM;
  const $ = id => document.getElementById(id);

  const mcState = { seats: [], loaded: false, seat: null, animal: null, busy: false };

  const MC_MSG = {
    seat_taken: '這個位置剛剛被選走了，請換一個位置。',
    animal_taken: '這隻動物剛剛被選走了，請換一隻。',
    phone_used: '這支手機號碼已經選過位置了。每個人只能選一個位置。',
    taken: '位置或動物剛剛被選走了，請重新選擇。',
    bad_seat: '請先在教室圖上點一個空位。',
    bad_animal: '請選一隻動物。',
    bad_name: '請填寫姓名（20 字以內）。',
    bad_phone: '手機號碼格式是 09 開頭的 10 碼數字。',
    bad_pin: '密碼請設定 4 位數字。',
    wrong_pin: '密碼不對，請再試一次。',
    locked: '密碼錯太多次，這個座位已鎖定。請直接聯絡柏廷老師處理。',
    empty: '這個位置目前沒有人。'
  };

  // 上架前改成 true，並在 Supabase 建好 mc_get_seats / mc_book / mc_cancel
  const MC_LIVE = true;
  const MC_MOCK_KEY = 'mc_preview_seats';

  function mcMockRead() { try { return JSON.parse(localStorage.getItem(MC_MOCK_KEY)) || []; } catch (e) { return []; } }
  function mcMockWrite(rows) { try { localStorage.setItem(MC_MOCK_KEY, JSON.stringify(rows)); } catch (e) { /* 預覽模式存不了也沒關係 */ } }
  function mcMock(fn, b) {
    const rows = mcMockRead();
    if (fn === 'mc_get_seats') return rows.map(r => ({ seat_no: r.seat_no, animal: r.animal, name: r.name }));
    if (fn === 'mc_book') {
      if (rows.some(r => r.seat_no === b.p_seat)) return 'seat_taken';
      if (rows.some(r => r.animal === b.p_animal)) return 'animal_taken';
      if (rows.some(r => r.phone === b.p_phone)) return 'phone_used';
      rows.push({ seat_no: b.p_seat, animal: b.p_animal, name: b.p_name, phone: b.p_phone, pin: b.p_pin, fails: 0 });
      mcMockWrite(rows); return 'ok';
    }
    if (fn === 'mc_cancel') {
      const r = rows.find(x => x.seat_no === b.p_seat);
      if (!r) return 'empty';
      if (r.fails >= 5) return 'locked';
      if (r.pin !== b.p_pin) { r.fails++; mcMockWrite(rows); return r.fails >= 5 ? 'locked' : 'wrong_pin'; }
      mcMockWrite(rows.filter(x => x !== r)); return 'ok';
    }
    return 'error';
  }

  async function mcRpc(fn, body) {
    if (!MC_LIVE) return mcMock(fn, body || {});
    const res = await fetch(MC_API + fn, {
      method: 'POST',
      headers: { apikey: MC_KEY, Authorization: 'Bearer ' + MC_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    });
    if (!res.ok) throw new Error('http_' + res.status);
    return res.json();
  }

  async function mcLoad() {
    try {
      mcState.seats = await mcRpc('mc_get_seats');
      mcState.loaded = true;
      $('mc_load_err').hidden = true;
    } catch (e) {
      if (!mcState.loaded) $('mc_load_err').hidden = false;
    }
    const taken = mcState.seats.find(s => s.seat_no === mcState.seat);
    if (taken) mcState.seat = null;
    const animalTaken = mcState.seats.find(s => s.animal === mcState.animal);
    if (animalTaken) mcState.animal = null;
    mcRender();
  }

  const mcTakenBySeat = no => mcState.seats.find(s => s.seat_no === no);
  const mcEsc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function mcRenderRoom() {
    let s = '';
    const svgW = $('mc_room_svg').clientWidth || 800;
    const k = svgW < 520 ? 1.55 : 1; // 手機上人偶與號碼放大，方便點選
    R.MC_SEATS.forEach(seat => {
      const [x, y] = R.mcIso(seat.x, seat.y, seat.z);
      s += `<g transform="translate(${x},${y}) scale(${k}) translate(${-x},${-y})">`;
      const t = mcTakenBySeat(seat.no);
      if (t) {
        const a = R.MC_ANIMALS[t.animal];
        const nm = mcEsc(t.name);
        const w = Math.max(44, [...t.name].length * 15 + 18);
        s += `<g class="mc-seat mc-seat--taken" data-seat="${seat.no}" tabindex="0" role="button" aria-label="座位 ${seat.no}：${nm}（${a ? a.name : ''}），點擊可取消">` +
          `<ellipse cx="${x}" cy="${y + 2}" rx="24" ry="10" fill="#000" opacity=".3"/>` +
          `<g transform="translate(${x - 30},${y - 70}) scale(0.6)">${a ? a.svg : ''}</g>` +
          `<rect x="${x - w / 2}" y="${y - 96}" width="${w}" height="24" rx="12" fill="#0B1F3A" stroke="#22D3EE" stroke-width="1.5"/>` +
          `<text x="${x}" y="${y - 79}" text-anchor="middle" font-size="14" font-weight="700" fill="#FFFFFF">${nm}</text></g>`;
      } else {
        const sel = mcState.seat === seat.no;
        s += `<g class="mc-seat mc-seat--free${sel ? ' is-sel' : ''}" data-seat="${seat.no}" tabindex="0" role="button" aria-label="座位 ${seat.no}（${seat.label}），空位">` +
          `<ellipse class="mc-ring" cx="${x}" cy="${y}" rx="26" ry="13"/>` +
          (sel && mcState.animal ? `<g transform="translate(${x - 30},${y - 70}) scale(0.6)" opacity=".85">${R.MC_ANIMALS[mcState.animal].svg}</g>` :
            `<circle cx="${x}" cy="${y - 22}" r="15" class="mc-pin"/><text x="${x}" y="${y - 16.5}" text-anchor="middle" font-size="16" font-weight="800" fill="#fff">${seat.no}</text>`) +
          `</g>`;
      }
      s += '</g>';
    });
    $('mc_seats_layer').innerHTML = s;
  }

  function mcRenderAnimals() {
    const used = new Set(mcState.seats.map(s => s.animal));
    $('mc_animals').innerHTML = Object.keys(R.MC_ANIMALS).map(k => {
      const a = R.MC_ANIMALS[k], off = used.has(k), on = mcState.animal === k;
      return `<button type="button" class="mc-animal${on ? ' is-on' : ''}" data-animal="${k}" ${off ? 'disabled' : ''} aria-pressed="${on}">` +
        `${R.mcAnimalSvg(k, 54)}<span>${a.name}</span>${off ? '<em>已被選</em>' : ''}</button>`;
    }).join('');
  }

  function mcRender() {
    mcRenderRoom();
    mcRenderAnimals();
    const left = R.MC_SEATS.length - mcState.seats.length;
    document.querySelectorAll('.mc-left').forEach(el => { el.textContent = mcState.loaded ? left : '–'; });
    const seat = R.MC_SEATS.find(s => s.no === mcState.seat);
    $('mc_pick_seat').textContent = seat ? `座位 ${seat.no}・${seat.label}` : '還沒選，請點上方教室的空位';
    $('mc_pick_seat').classList.toggle('is-empty', !seat);
    $('mc_full').hidden = !(mcState.loaded && left === 0);
    $('mc_submit').disabled = mcState.busy;
  }

  function mcOpenCancel(no) {
    const t = mcTakenBySeat(no);
    if (!t) return;
    $('mc_cancel_who').innerHTML = `${R.mcAnimalSvg(t.animal, 48)}<div><b>座位 ${no}</b><span>${mcEsc(t.name)}</span></div>`;
    $('mc_cancel_pin').value = '';
    $('mc_cancel_msg').textContent = '';
    $('mc_cancel').dataset.seat = no;
    $('mc_cancel').hidden = false;
    $('mc_cancel_pin').focus();
  }

  function mcSeatClick(e) {
    const g = e.target.closest('.mc-seat');
    if (!g) return;
    const no = Number(g.dataset.seat);
    if (mcTakenBySeat(no)) return mcOpenCancel(no);
    mcState.seat = no;
    $('mc_msg').textContent = '';
    mcRender();
  }

  async function mcSubmit(e) {
    e.preventDefault();
    if (mcState.busy) return;
    const name = $('mc_name').value.trim(), phone = $('mc_phone').value.replace(/[\s-]/g, ''), pin = $('mc_pin').value.trim();
    const local = !mcState.seat ? 'bad_seat' : !mcState.animal ? 'bad_animal' : !name || name.length > 20 ? 'bad_name' :
      !/^09\d{8}$/.test(phone) ? 'bad_phone' : !/^\d{4}$/.test(pin) ? 'bad_pin' : null;
    if (local) { $('mc_msg').textContent = MC_MSG[local]; return; }
    mcState.busy = true; mcRender();
    $('mc_msg').textContent = '送出中…';
    try {
      const r = await mcRpc('mc_book', { p_seat: mcState.seat, p_animal: mcState.animal, p_name: name, p_phone: phone, p_pin: pin });
      if (r === 'ok') {
        try { if (window.fbq) window.fbq('track', 'Lead', { content_name: 'muse-1224-seat' }); } catch (e) { /* 像素失敗不影響選位 */ }
        const seat = R.MC_SEATS.find(s => s.no === mcState.seat);
        $('mc_done_card').innerHTML = `${R.mcAnimalSvg(mcState.animal, 84)}<div><p class="mc-done-name">${mcEsc(name)}</p>` +
          `<p>座位 ${seat.no}・${seat.label}</p><p>12/24（四）19:30–21:30・地點確認後通知</p><p>學費 NT$200 當天現場繳交</p></div>`;
        $('mc_form').hidden = true; $('mc_done').hidden = false;
        mcState.seat = null; mcState.animal = null;
        $('mc_form').reset();
        $('mc_msg').textContent = '';
        $('mc_done').scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        $('mc_msg').textContent = MC_MSG[r] || '送出失敗，請再試一次。';
      }
    } catch (err) {
      $('mc_msg').textContent = '網路連線失敗，請確認網路後再按一次送出。';
    }
    mcState.busy = false;
    await mcLoad();
  }

  async function mcCancel() {
    const no = Number($('mc_cancel').dataset.seat), pin = $('mc_cancel_pin').value.trim();
    if (!/^\d{4}$/.test(pin)) { $('mc_cancel_msg').textContent = '請輸入選位時設定的 4 位數密碼。'; return; }
    $('mc_cancel_msg').textContent = '處理中…';
    try {
      const r = await mcRpc('mc_cancel', { p_seat: no, p_pin: pin });
      if (r === 'ok') {
        $('mc_cancel_msg').textContent = '';
        $('mc_cancel').hidden = true;
        $('mc_msg').textContent = `座位 ${no} 已取消，現在可以重新選位。`;
      } else {
        $('mc_cancel_msg').textContent = MC_MSG[r] || '取消失敗，請再試一次。';
      }
    } catch (err) {
      $('mc_cancel_msg').textContent = '網路連線失敗，請稍後再試。';
    }
    await mcLoad();
  }

  function mcInit() {
    $('mc_room_svg').setAttribute('viewBox', R.viewBox);
    $('mc_room_static').innerHTML = R.mcRoomStatic();
    $('mc_seats_layer').addEventListener('click', mcSeatClick);
    $('mc_seats_layer').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); mcSeatClick(e); } });
    $('mc_animals').addEventListener('click', e => {
      const b = e.target.closest('.mc-animal');
      if (!b || b.disabled) return;
      mcState.animal = b.dataset.animal;
      mcRender();
    });
    $('mc_form').addEventListener('submit', mcSubmit);
    $('mc_cancel_go').addEventListener('click', mcCancel);
    $('mc_cancel_close').addEventListener('click', () => { $('mc_cancel').hidden = true; });
    $('mc_again').addEventListener('click', () => { $('mc_done').hidden = true; $('mc_form').hidden = false; });
    mcRender();
    mcLoad();
    let mcRz; window.addEventListener('resize', () => { clearTimeout(mcRz); mcRz = setTimeout(mcRenderRoom, 150); });
    setInterval(() => { if (!document.hidden && !mcState.busy) mcLoad(); }, 20000);
  }

  window.MC_APP = { mcState, mcRender };
  mcInit();
})();
