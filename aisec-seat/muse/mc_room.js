// Muse 課程教室：偽 3D 俯瞰（一般教室示意，3 排 × 5 位）＋ Q 版動物人偶
// 座標單位：公寸（dm）。x：西→東 0~50，y：北→南 0~38（北牆是投影幕），z：高度。
(function () {
  const MC_U = 10, MC_W = 50, MC_D = 40, MC_H = 22;
  const MC_OX = MC_D * 0.866 * MC_U + 20, MC_OY = MC_H * MC_U + 24;

  function mcIso(x, y, z) {
    return [(x - y) * 0.866 * MC_U + MC_OX, (x + y) * 0.5 * MC_U - (z || 0) * MC_U + MC_OY];
  }
  function mcPoly(pts, fill, extra) {
    const d = pts.map(p => mcIso(p[0], p[1], p[2]).map(n => n.toFixed(1)).join(',')).join(' ');
    return `<polygon points="${d}" fill="${fill}" ${extra || ''}/>`;
  }
  function mcBox(x0, y0, x1, y1, z0, z1, top, side, front) {
    return mcPoly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], top) +
      mcPoly([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], front) +
      mcPoly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], side);
  }

  const MC_COLS = [8, 16.5, 25, 33.5, 42];
  const MC_ROWS = [15, 25, 35];
  const MC_ROW_NAME = ['第一排', '第二排', '第三排'];
  const MC_SEATS = [];
  MC_ROWS.forEach((y, r) => MC_COLS.forEach((x, c) => {
    MC_SEATS.push({ no: r * 5 + c + 1, x, y, z: 3.8, label: `${MC_ROW_NAME[r]}・${c === 0 ? '靠左' : c === 4 ? '靠右' : c === 2 ? '正中' : '中間'}` });
  }));

  function mcRoomStatic() {
    let s = '';
    // 地板
    s += mcPoly([[0, 0, 0], [MC_W, 0, 0], [MC_W, MC_D, 0], [0, MC_D, 0]], '#132B4F');
    for (let i = 5; i < MC_W; i += 5) {
      const a = mcIso(i, 0, 0), b = mcIso(i, MC_D, 0);
      s += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#1B3762" stroke-width="1"/>`;
    }
    // 北牆與西牆
    s += mcPoly([[0, 0, 0], [MC_W, 0, 0], [MC_W, 0, MC_H], [0, 0, MC_H]], '#0F2444');
    s += mcPoly([[0, 0, 0], [0, MC_D, 0], [0, MC_D, MC_H], [0, 0, MC_H]], '#0C1E3A');
    // 投影幕（北牆）
    s += mcPoly([[14, 0.2, 7], [36, 0.2, 7], [36, 0.2, 19], [14, 0.2, 19]], '#22D3EE', 'opacity=".9"');
    s += mcPoly([[15, 0.3, 8], [35, 0.3, 8], [35, 0.3, 18], [15, 0.3, 18]], '#0B1F3A', 'opacity=".55"');
    const sc = mcIso(25, 0.3, 13.5);
    s += `<text x="${sc[0]}" y="${sc[1]}" text-anchor="middle" font-size="16" font-weight="800" fill="#22D3EE">Muse 🧠</text>`;
    // 講台
    s += mcBox(20, 4, 30, 7.5, 0, 9, '#2B4C7E', '#1E3A63', '#24436F');
    const t = mcIso(25, 5.8, 12);
    s += `<g transform="translate(${t[0]},${t[1]})"><text y="5" text-anchor="middle" font-size="15" font-weight="800" fill="#FFFFFF">講師</text></g>`;
    // 課桌與椅子（座位在桌子南側），由遠到近畫，避免前後重疊錯亂
    const mcParts = [];
    MC_SEATS.forEach(seat => {
      mcParts.push([seat.x + seat.y - 3, mcBox(seat.x - 3.2, seat.y - 4.2, seat.x + 3.2, seat.y - 2.6, 0, 5, '#3A5F94', '#284873', '#2F5283')]);
      mcParts.push([seat.x + seat.y, mcBox(seat.x - 2, seat.y - 1.4, seat.x + 2, seat.y + 1.8, 0, 3.6, '#5B7BA8', '#3F5E8A', '#496B99')]);
    });
    mcParts.sort((a, b) => a[0] - b[0]).forEach(p => { s += p[1]; });
    return s;
  }

  const EYES = '<circle cx="39" cy="56" r="4" fill="#2A211B"/><circle cx="61" cy="56" r="4" fill="#2A211B"/>' +
    '<circle cx="40.4" cy="54.6" r="1.4" fill="#fff"/><circle cx="62.4" cy="54.6" r="1.4" fill="#fff"/>';
  const CHEEK = '<ellipse cx="31" cy="66" rx="5.5" ry="3.2" fill="#FF8FA3" opacity=".55"/><ellipse cx="69" cy="66" rx="5.5" ry="3.2" fill="#FF8FA3" opacity=".55"/>';
  const MOUTH = '<path d="M45 66 Q50 71 55 66" stroke="#2A211B" stroke-width="2.2" fill="none" stroke-linecap="round"/>';
  const body = c => `<ellipse cx="50" cy="96" rx="21" ry="13" fill="${c}"/>`;
  const head = c => `<circle cx="50" cy="56" r="29" fill="${c}"/>`;

  const MC_ANIMALS = {
    cat: { name: '貓咪', svg: body('#F2A65A') +
      '<path d="M24 42 L27 15 L45 30Z" fill="#F2A65A"/><path d="M76 42 L73 15 L55 30Z" fill="#F2A65A"/>' +
      '<path d="M29 36 L30 22 L40 31Z" fill="#FFC2C7"/><path d="M71 36 L70 22 L60 31Z" fill="#FFC2C7"/>' +
      head('#F2A65A') + '<path d="M44 30 L46 38 M50 28 L50 37 M56 30 L54 38" stroke="#D9843A" stroke-width="3" stroke-linecap="round"/>' +
      EYES + CHEEK + '<path d="M47.5 62 L52.5 62 L50 65Z" fill="#E36A7A"/>' + MOUTH +
      '<path d="M22 62 L33 64 M22 68 L33 67 M78 62 L67 64 M78 68 L67 67" stroke="#8A5A33" stroke-width="1.4"/>' },
    dog: { name: '狗狗', svg: body('#D9A066') + head('#D9A066') +
      '<ellipse cx="23" cy="52" rx="9" ry="19" fill="#8B5E3C" transform="rotate(18 23 52)"/>' +
      '<ellipse cx="77" cy="52" rx="9" ry="19" fill="#8B5E3C" transform="rotate(-18 77 52)"/>' +
      '<ellipse cx="50" cy="68" rx="14" ry="10" fill="#FFF3E2"/>' + EYES + CHEEK +
      '<ellipse cx="50" cy="63" rx="4.5" ry="3.2" fill="#2A211B"/>' + MOUTH },
    rabbit: { name: '兔兔', svg: body('#FFFFFF') +
      '<rect x="32" y="-4" width="13" height="40" rx="6.5" fill="#FFFFFF" stroke="#E7DCCB" stroke-width="2"/>' +
      '<rect x="55" y="-4" width="13" height="40" rx="6.5" fill="#FFFFFF" stroke="#E7DCCB" stroke-width="2"/>' +
      '<rect x="36" y="2" width="5" height="28" rx="2.5" fill="#FFC2C7"/><rect x="59" y="2" width="5" height="28" rx="2.5" fill="#FFC2C7"/>' +
      '<circle cx="50" cy="56" r="29" fill="#FFFFFF" stroke="#E7DCCB" stroke-width="2"/>' + EYES + CHEEK +
      '<path d="M47.5 62 L52.5 62 L50 65Z" fill="#E36A7A"/>' + MOUTH },
    bear: { name: '熊熊', svg: body('#A47148') +
      '<circle cx="26" cy="32" r="11" fill="#A47148"/><circle cx="74" cy="32" r="11" fill="#A47148"/>' +
      '<circle cx="26" cy="32" r="5.5" fill="#E8C9A0"/><circle cx="74" cy="32" r="5.5" fill="#E8C9A0"/>' +
      head('#A47148') + '<ellipse cx="50" cy="67" rx="13" ry="9.5" fill="#E8C9A0"/>' + EYES + CHEEK +
      '<ellipse cx="50" cy="63" rx="4.5" ry="3.2" fill="#2A211B"/>' + MOUTH },
    panda: { name: '貓熊', svg: body('#2A2A2A') +
      '<circle cx="26" cy="32" r="11" fill="#2A2A2A"/><circle cx="74" cy="32" r="11" fill="#2A2A2A"/>' +
      '<circle cx="50" cy="56" r="29" fill="#FFFFFF" stroke="#E2E2E2" stroke-width="2"/>' +
      '<ellipse cx="38" cy="56" rx="7.5" ry="9.5" fill="#2A2A2A" transform="rotate(25 38 56)"/>' +
      '<ellipse cx="62" cy="56" rx="7.5" ry="9.5" fill="#2A2A2A" transform="rotate(-25 62 56)"/>' +
      '<circle cx="39" cy="56" r="3" fill="#fff"/><circle cx="61" cy="56" r="3" fill="#fff"/>' + CHEEK +
      '<ellipse cx="50" cy="64" rx="4.5" ry="3.2" fill="#2A211B"/>' + MOUTH },
    penguin: { name: '企鵝', svg: '<ellipse cx="50" cy="96" rx="21" ry="13" fill="#2F3E5C"/><ellipse cx="50" cy="98" rx="13" ry="9" fill="#FFFFFF"/>' +
      head('#2F3E5C') + '<path d="M50 40 C30 36 24 70 50 80 C76 70 70 36 50 40Z" fill="#FFFFFF"/>' + EYES + CHEEK +
      '<path d="M44 63 L56 63 L50 70Z" fill="#F4A23B"/>' },
    fox: { name: '狐狸', svg: body('#E8743B') +
      '<path d="M22 46 L24 12 L46 30Z" fill="#E8743B"/><path d="M78 46 L76 12 L54 30Z" fill="#E8743B"/>' +
      '<path d="M27 38 L28 21 L39 30Z" fill="#3B2A1E"/><path d="M73 38 L72 21 L61 30Z" fill="#3B2A1E"/>' +
      head('#E8743B') + '<path d="M21 58 C30 60 40 66 50 80 C60 66 70 60 79 58 C76 76 62 85 50 85 C38 85 24 76 21 58Z" fill="#FFF3E2"/>' +
      EYES + CHEEK + '<ellipse cx="50" cy="66" rx="4" ry="3" fill="#2A211B"/>' },
    owl: { name: '貓頭鷹', svg: body('#9C7A5B') +
      '<path d="M26 40 L22 18 L40 30Z" fill="#9C7A5B"/><path d="M74 40 L78 18 L60 30Z" fill="#9C7A5B"/>' +
      head('#9C7A5B') + '<circle cx="38" cy="54" r="11" fill="#FFF3E2"/><circle cx="62" cy="54" r="11" fill="#FFF3E2"/>' +
      '<circle cx="38" cy="54" r="11" fill="none" stroke="#F2C14E" stroke-width="3"/><circle cx="62" cy="54" r="11" fill="none" stroke="#F2C14E" stroke-width="3"/>' +
      '<circle cx="38" cy="55" r="5" fill="#2A211B"/><circle cx="62" cy="55" r="5" fill="#2A211B"/>' +
      '<circle cx="39.5" cy="53" r="1.6" fill="#fff"/><circle cx="63.5" cy="53" r="1.6" fill="#fff"/>' +
      '<path d="M46 64 L54 64 L50 71Z" fill="#F4A23B"/>' +
      '<path d="M40 78 Q44 82 48 78 M52 78 Q56 82 60 78" stroke="#7A5C42" stroke-width="2" fill="none"/>' }
,
    tiger: { name: '老虎', svg: body('#F5A524') +
      '<circle cx="27" cy="33" r="9" fill="#F5A524"/><circle cx="73" cy="33" r="9" fill="#F5A524"/>' +
      head('#F5A524') + '<path d="M50 28 L50 38 M41 30 L43 37 M59 30 L57 37" stroke="#3B2A1E" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M22 52 L31 54 M22 60 L31 59 M78 52 L69 54 M78 60 L69 59" stroke="#3B2A1E" stroke-width="2.6" stroke-linecap="round"/>' +
      '<ellipse cx="50" cy="68" rx="13" ry="9" fill="#FFF3E2"/>' + EYES + CHEEK + '<ellipse cx="50" cy="63" rx="4" ry="3" fill="#2A211B"/>' },
    pig: { name: '小豬', svg: body('#F7A8B8') +
      '<path d="M27 40 L25 20 L42 30Z" fill="#F7A8B8"/><path d="M73 40 L75 20 L58 30Z" fill="#F7A8B8"/>' +
      head('#F7A8B8') + EYES + '<ellipse cx="50" cy="67" rx="11" ry="8" fill="#F08BA0"/>' +
      '<ellipse cx="46" cy="67" rx="2.2" ry="3" fill="#B85A70"/><ellipse cx="54" cy="67" rx="2.2" ry="3" fill="#B85A70"/>' },
    frog: { name: '青蛙', svg: body('#5DBB63') + head('#5DBB63') +
      '<circle cx="36" cy="33" r="11" fill="#5DBB63"/><circle cx="64" cy="33" r="11" fill="#5DBB63"/>' +
      '<circle cx="36" cy="33" r="7" fill="#fff"/><circle cx="64" cy="33" r="7" fill="#fff"/>' +
      '<circle cx="36" cy="34" r="3.8" fill="#2A211B"/><circle cx="64" cy="34" r="3.8" fill="#2A211B"/>' + CHEEK +
      '<path d="M36 64 Q50 76 64 64" stroke="#2A211B" stroke-width="2.4" fill="none" stroke-linecap="round"/>' },
    koala: { name: '無尾熊', svg: body('#9AA4AF') +
      '<circle cx="22" cy="40" r="14" fill="#9AA4AF"/><circle cx="78" cy="40" r="14" fill="#9AA4AF"/>' +
      '<circle cx="22" cy="40" r="8" fill="#E6E9EE"/><circle cx="78" cy="40" r="8" fill="#E6E9EE"/>' +
      head('#9AA4AF') + EYES + CHEEK + '<ellipse cx="50" cy="64" rx="7" ry="9" fill="#2A211B"/>' },
    chick: { name: '小雞', svg: body('#FFD23F') + head('#FFD23F') +
      '<path d="M46 27 Q50 16 54 27" stroke="#FFD23F" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      EYES + CHEEK + '<path d="M44 63 L56 63 L50 70Z" fill="#F4A23B"/>' },
    mouse: { name: '老鼠', svg: body('#B8B8C4') +
      '<circle cx="24" cy="34" r="14" fill="#B8B8C4"/><circle cx="76" cy="34" r="14" fill="#B8B8C4"/>' +
      '<circle cx="24" cy="34" r="8" fill="#FFC2C7"/><circle cx="76" cy="34" r="8" fill="#FFC2C7"/>' +
      head('#B8B8C4') + EYES + CHEEK + '<circle cx="50" cy="64" r="3.5" fill="#E36A7A"/>' +
      '<path d="M24 62 L36 64 M24 68 L36 67 M76 62 L64 64 M76 68 L64 67" stroke="#6B6B78" stroke-width="1.4"/>' },
    sheep: { name: '綿羊', svg: body('#F4F1EA') +
      '<circle cx="30" cy="34" r="11" fill="#F4F1EA" stroke="#DDD6C8" stroke-width="2"/><circle cx="50" cy="28" r="12" fill="#F4F1EA" stroke="#DDD6C8" stroke-width="2"/>' +
      '<circle cx="70" cy="34" r="11" fill="#F4F1EA" stroke="#DDD6C8" stroke-width="2"/>' +
      '<ellipse cx="50" cy="60" rx="22" ry="24" fill="#5C4A3D"/>' +
      '<circle cx="41" cy="58" r="3.6" fill="#fff"/><circle cx="59" cy="58" r="3.6" fill="#fff"/>' +
      '<circle cx="41" cy="58.5" r="2" fill="#2A211B"/><circle cx="59" cy="58.5" r="2" fill="#2A211B"/>' +
      '<path d="M45 70 Q50 74 55 70" stroke="#F4F1EA" stroke-width="2" fill="none" stroke-linecap="round"/>' }
  };

  function mcAnimalSvg(kind, size) {
    const a = MC_ANIMALS[kind];
    return `<svg viewBox="0 -8 100 120" width="${size}" height="${size * 1.2}" aria-hidden="true">${a ? a.svg : ''}</svg>`;
  }

  window.MC_ROOM = { MC_SEATS, MC_ANIMALS, mcIso, mcRoomStatic, mcAnimalSvg,
    viewBox: `0 0 ${Math.round((MC_W + MC_D) * 0.866 * MC_U + 40)} ${Math.round((MC_W + MC_D) * 0.5 * MC_U + MC_H * MC_U + 48)}` };
})();
