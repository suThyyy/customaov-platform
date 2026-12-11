// Trạng thái dùng chung giữa community.html và room.html cho đồng hồ demo kèo tối nay (MOCK-E01).
// Đọc/ghi qua sessionStorage (try/catch); nếu trình duyệt chặn thì vẫn chạy bằng bộ nhớ trong trang.
(() => {
  'use strict';

  const STORAGE_KEY = 'customaov.flowmock.event-demo.v1';

  const CLOCK_STOPS = [
    ['19:50', '19:50 · Hẹn trước (14 đăng ký, 3 dự bị)'],
    ['20:15', '20:15 · Phòng tự mở (3 trong phòng)'],
    ['20:28', '20:28 · Chờ đủ người (9 trong phòng)'],
    ['20:32', '20:32 · Đủ người (12 trong phòng, 2 chưa vào)'],
    ['20:45', '20:45 · Đang đấu ván 1'],
    ['22:30', '22:30 · Đã kết thúc (3 ván)'],
  ];

  const MODE_META = {
    single: { label: 'Từng ván', target: 0, desc: 'Mỗi ván tính riêng' },
    bo3: { label: 'BO3', target: 2, desc: 'Đội thắng 2 ván trước là thắng' },
    bo5: { label: 'BO5', target: 3, desc: 'Đội thắng 3 ván trước là thắng' },
    bo7: { label: 'BO7', target: 4, desc: 'Đội thắng 4 ván trước là thắng' },
  };

  // Danh sách 18 thành viên Arena đồng bộ giữa cộng đồng và phòng
  const ARENA_PLAYERS = [
    { id: 'a-linh', name: 'Linh Arena', handle: 'linh.arena', tier: '2', rank: 'cao-thu', prefLane: 'mid', role: 'owner' },
    { id: 'a-ha', name: 'Hà Phương', handle: 'ha.phuong', tier: '2', rank: 'dai-cao-thu-iv', prefLane: 'support', role: 'admin' },
    { id: 'a-minh', name: 'Minh Anh', handle: 'minhanh.mid', tier: '2', rank: 'cao-thu', prefLane: 'mid', role: 'member' },
    { id: 'a-minh2', name: 'Minh Anh', handle: 'minhanh.support', tier: '4', rank: 'kim-cuong-i', prefLane: 'support', role: 'member' },
    { id: 'a-minz', name: 'Minz', handle: 'minz.jg', tier: '1', rank: 'chien-than', prefLane: 'jungle', role: 'member' },
    { id: 'a-rika', name: 'Rika', handle: 'rika.aov', tier: '1', rank: 'chien-tuong', prefLane: 'jungle', role: 'member' },
    { id: 'a-kiet', name: 'Tuấn Kiệt', handle: 'tuankiet', tier: '1', rank: 'chien-tuong', prefLane: 'top', role: 'member' },
    { id: 'a-hieu', name: 'Hoàng Long', handle: 'hoanglong99', tier: '2', rank: 'dai-cao-thu-iv', prefLane: 'top', role: 'member' },
    { id: 'a-huy', name: 'Đức Huy', handle: 'duchuy', tier: '2', rank: 'dai-cao-thu-iii', prefLane: 'jungle', role: 'member' },
    { id: 'a-vanhh', name: 'Vanhh', handle: 'vanhh', tier: '3', rank: 'tinh-anh-i', prefLane: 'support', role: 'member' },
    { id: 'a-vy', name: 'Vy Phạm', handle: 'vy.ad', tier: '3', rank: 'tinh-anh-ii', prefLane: 'adc', role: 'member' },
    { id: 'a-bo', name: 'Bơ Lắc', handle: 'bolac', tier: '3', rank: 'tinh-anh-ii', prefLane: 'mid', role: 'member' },
    { id: 'a-long', name: 'Long2k', handle: 'long2k', tier: '3', rank: 'tinh-anh-iii', prefLane: 'mid', role: 'member' },
    { id: 'a-phuc', name: 'Phúc T', handle: 'phuct', tier: '4', rank: 'kim-cuong-i', prefLane: 'adc', role: 'member' },
    { id: 'a-baok', name: 'Gia Bảo 2k4', handle: 'giabao2k4', tier: '4', rank: 'kim-cuong-ii', prefLane: 'adc', role: 'member' },
    { id: 'a-meo', name: 'Mèo Ú', handle: 'meou', tier: '4', rank: 'kim-cuong-iii', prefLane: 'support', role: 'member' },
    { id: 'a-tram', name: 'Ngọc Trâm', handle: 'ngoctram', tier: '4', rank: 'kim-cuong-iii', prefLane: 'support', role: 'member' },
    { id: 'a-tine', name: 'TiNè', handle: 'tine.top', tier: '5', rank: 'bach-kim-i', prefLane: 'top', role: 'member' },
  ];

  const DEFAULT_GOING = [
    'a-linh', 'a-ha', 'a-minz', 'a-rika', 'a-kiet',
    'a-hieu', 'a-huy', 'a-vanhh', 'a-vy', 'a-bo',
    'a-long', 'a-baok', 'a-tine', 'a-minh2',
  ];
  const DEFAULT_RESERVE = ['a-phuc', 'a-meo', 'a-tram'];

  // 3 ván mẫu khi tua tới 22:30 (mỗi ván đúng 5 Xanh + 5 Đỏ đều là thành viên Arena)
  const SEED_2230_GAMES = [
    {
      id: 'tonight-g1',
      gameNo: 1,
      mode: 'single',
      winner: 'blue',
      matchId: '',
      blue: ['a-minz', 'a-linh', 'a-hieu', 'a-vy', 'a-ha'],
      red: ['a-rika', 'a-bo', 'a-kiet', 'a-baok', 'a-vanhh'],
    },
    {
      id: 'tonight-g2',
      gameNo: 2,
      mode: 'single',
      winner: 'red',
      matchId: '',
      blue: ['a-huy', 'a-long', 'a-kiet', 'a-baok', 'a-ha'],
      red: ['a-minz', 'a-linh', 'a-hieu', 'a-vy', 'a-vanhh'],
    },
    {
      id: 'tonight-g3',
      gameNo: 3,
      mode: 'single',
      winner: 'blue',
      matchId: '',
      blue: ['a-rika', 'a-linh', 'a-hieu', 'a-vy', 'a-vanhh'],
      red: ['a-huy', 'a-bo', 'a-kiet', 'a-long', 'a-ha'],
    },
  ];

  // Cơ sở người có mặt ở từng mốc thời gian
  const BASE_PRESENT = {
    '19:50': [],
    '20:15': ['a-ha', 'a-minz', 'a-vanhh'], // 3 người, Linh (người cầm kèo) chưa tới
    '20:28': ['a-linh', 'a-ha', 'a-minz', 'a-rika', 'a-kiet', 'a-hieu', 'a-huy', 'a-vanhh', 'a-vy'], // 9 người
    '20:32': ['a-linh', 'a-ha', 'a-minz', 'a-rika', 'a-kiet', 'a-hieu', 'a-huy', 'a-vanhh', 'a-vy', 'a-bo', 'a-long', 'a-baok'], // 12 có mặt, 2 báo danh chưa tới (TiNè, Minh Anh sp)
    '20:45': ['a-linh', 'a-ha', 'a-minz', 'a-rika', 'a-kiet', 'a-hieu', 'a-huy', 'a-vanhh', 'a-vy', 'a-bo', 'a-long', 'a-baok'],
    '22:30': ['a-linh', 'a-ha', 'a-minz', 'a-rika', 'a-kiet', 'a-hieu', 'a-huy', 'a-vanhh', 'a-vy', 'a-bo', 'a-long', 'a-baok'],
  };

  let memoryState = null;

  function safeRead() {
    try {
      const raw = window.sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.clock && Array.isArray(parsed.rsvpGoing)) {
          memoryState = parsed;
          return parsed;
        }
      }
    } catch {
      // Bỏ qua khi sessionStorage bị chặn
    }
    return memoryState;
  }

  function safeWrite(st) {
    memoryState = st;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(st));
    } catch {
      // Bỏ qua
    }
    return st;
  }

  function uniq(arr) {
    const out = [];
    const seen = new Set();
    (arr || []).forEach((x) => {
      if (x && !seen.has(x)) {
        seen.add(x);
        out.push(x);
      }
    });
    return out;
  }

  function sortByPriority(presentIds, rsvpGoing, rsvpReserve) {
    const present = uniq(presentIds);
    const goingIdx = new Map(rsvpGoing.map((id, i) => [id, i]));
    const resIdx = new Map(rsvpReserve.map((id, i) => [id, i]));
    const origIdx = new Map(present.map((id, i) => [id, i]));
    return present.slice().sort((a, b) => {
      const ga = goingIdx.has(a) ? 0 : resIdx.has(a) ? 1 : 2;
      const gb = goingIdx.has(b) ? 0 : resIdx.has(b) ? 1 : 2;
      if (ga !== gb) return ga - gb;
      if (ga === 0) return goingIdx.get(a) - goingIdx.get(b);
      if (ga === 1) return resIdx.get(a) - resIdx.get(b);
      return origIdx.get(a) - origIdx.get(b);
    });
  }

  function createInitialDemo() {
    return {
      version: 1,
      clock: '19:50',
      actor: 'a-minh',
      autoOpenRoom: true,
      openedEarly: false,
      eventId: 'ev-tonight',
      communityId: 'arena',
      communityName: 'Arena After Hours',
      roomName: 'Kèo tối nay · Giao hữu đầu tuần',
      date: '2026-12-07',
      time: '20:30',
      recurring: true,
      note: 'Vào phòng sớm 15 phút để chia mâm cho cân. Ưu tiên vui vẻ, không đổ lỗi.',
      hostId: 'a-linh', // Người cầm kèo
      activeHostId: null, // Ai đang trực tiếp điều hành phòng (null nếu chưa tới)
      mode: 'single', // 'single' | 'bo3' | 'bo5' | 'bo7'
      visibility: 'private',
      playStyle: 'fun',
      rsvpGoing: DEFAULT_GOING.slice(),
      rsvpReserve: DEFAULT_RESERVE.slice(),
      userJoinedIds: [], // Người xem đã tự bấm Vào phòng / Vào hàng chờ -> giữ khi tua đồng hồ
      extraGuests: [], // [{ id, name }] khách host thêm tay
      presentIds: [],
      stage: 'gathering', // 'gathering' | 'split' | 'ingame' | 'result'
      blue: [],
      red: [],
      waiting: [],
      assignments: {},
      gameNo: 1,
      series: { blueWins: 0, redWins: 0, aborted: false },
      games: [], // Các ván đã xác nhận của buổi tối nay [{ id, gameNo, mode, winner, matchId, blue: [id...], red: [id...], blueDetail, redDetail }]
      closed: false,
      cancelled: false,
    };
  }

  function getState() {
    const existing = safeRead();
    if (existing) return existing;
    return safeWrite(createInitialDemo());
  }

  function saveState(next) {
    return safeWrite(next);
  }

  function reset() {
    memoryState = null;
    try { window.sessionStorage.removeItem(STORAGE_KEY); } catch {}
    return safeWrite(createInitialDemo());
  }

  function isRoomOpen(st = getState()) {
    if (st.cancelled || st.closed) return false;
    if (st.openedEarly) return true;
    if (st.clock === '19:50') return false;
    if (st.clock === '20:15' && !st.autoOpenRoom) return false;
    return st.clock !== '22:30';
  }

  function getEventStatus(st = getState()) {
    if (st.cancelled) return 'cancelled';
    if (st.closed || st.clock === '22:30') return 'finished';
    if (!isRoomOpen(st)) return 'scheduled';
    if (st.stage === 'ingame') return 'ingame';
    return 'open';
  }

  function getMissingRsvpIds(st = getState()) {
    const presentSet = new Set(st.presentIds || []);
    return (st.rsvpGoing || []).filter((id) => !presentSet.has(id));
  }

  function buildSeed2230Games(st) {
    // Nếu người xem (ví dụ Minh Anh) đã tham gia buổi chơi thì đưa Minh Anh vào ván 3 để thấy điểm tăng trên bảng xếp hạng
    const includeMinh = (st.userJoinedIds || []).includes('a-minh') || (st.rsvpGoing || []).includes('a-minh');
    return SEED_2230_GAMES.map((g) => {
      const blue = g.blue.slice();
      const red = g.red.slice();
      if (includeMinh && g.gameNo === 3 && !blue.includes('a-minh') && !red.includes('a-minh')) {
        blue[4] = 'a-minh';
      }
      return { ...g, blue, red };
    });
  }

  function setClock(nextClock) {
    const st = getState();
    if (!CLOCK_STOPS.some(([c]) => c === nextClock)) return st;
    st.clock = nextClock;
    st.cancelled = false;

    if (nextClock === '19:50') {
      st.openedEarly = false;
      st.closed = false;
      st.stage = 'gathering';
      st.presentIds = [];
      st.blue = [];
      st.red = [];
      st.waiting = [];
      st.assignments = {};
      st.gameNo = 1;
      st.series = { blueWins: 0, redWins: 0, aborted: false };
      st.games = [];
      st.activeHostId = null;
      return saveState(st);
    }

    if (nextClock === '22:30') {
      st.closed = true;
      st.stage = 'result';
      const base = uniq((BASE_PRESENT['22:30'] || []).concat(st.userJoinedIds || []));
      st.presentIds = sortByPriority(base, st.rsvpGoing, st.rsvpReserve);
      if (!st.activeHostId) st.activeHostId = st.hostId;
      if (!st.games || st.games.length === 0) {
        st.games = buildSeed2230Games(st);
        st.gameNo = st.games.length;
      }
      return saveState(st);
    }

    // Các mốc đang mở / đang đánh (20:15, 20:28, 20:32, 20:45)
    st.closed = false;

    // Nếu tắt tự mở phòng và đang ở 20:15 (chưa mở sớm), chưa sinh người có mặt
    if (nextClock === '20:15' && !st.autoOpenRoom && !st.openedEarly) {
      st.presentIds = [];
      st.stage = 'gathering';
      st.blue = [];
      st.red = [];
      st.waiting = [];
      st.activeHostId = null;
      return saveState(st);
    }

    const baseList = BASE_PRESENT[nextClock] || [];
    const guestIds = (st.extraGuests || []).map((g) => g.id);
    const merged = uniq(baseList.concat(st.userJoinedIds || [], guestIds));
    const sorted = sortByPriority(merged, st.rsvpGoing, st.rsvpReserve);
    st.presentIds = sorted;

    // Quản lý điều hành: ở 20:15 người cầm kèo mặc định (Linh) chưa tới trừ khi đã tự vào hoặc Hà đã nhận điều hành
    const hostPresent = sorted.includes(st.hostId);
    if (st.activeHostId && sorted.includes(st.activeHostId)) {
      // Giữ người đã nhận điều hành (ví dụ Hà)
    } else if (hostPresent) {
      st.activeHostId = st.hostId;
    } else {
      st.activeHostId = null;
    }

    if (nextClock === '20:45') {
      const pool = sorted.slice(0, 10);
      if (st.blue.length !== 5 || st.red.length !== 5) {
        // Chia sẵn 2 đội cân bằng
        st.blue = [pool[0], pool[3], pool[4], pool[7], pool[8]].filter(Boolean);
        st.red = [pool[1], pool[2], pool[5], pool[6], pool[9]].filter(Boolean);
      }
      const inMatch = new Set(st.blue.concat(st.red));
      st.waiting = sorted.filter((id) => !inMatch.has(id));
      st.stage = 'ingame';
      if (!st.activeHostId) st.activeHostId = st.hostId;
    } else {
      // 20:15, 20:28, 20:32
      if (sorted.length < 10) {
        st.stage = 'gathering';
        st.blue = [];
        st.red = [];
        st.waiting = [];
      } else if (st.stage === 'split' || st.stage === 'ingame' || st.stage === 'result') {
        const inMatch = new Set(st.blue.concat(st.red));
        st.waiting = sorted.filter((id) => !inMatch.has(id));
      } else {
        st.stage = 'gathering';
        st.blue = [];
        st.red = [];
        st.waiting = [];
      }
    }

    return saveState(st);
  }

  function advanceClock() {
    const st = getState();
    const idx = CLOCK_STOPS.findIndex(([c]) => c === st.clock);
    const nextIdx = (idx + 1) % CLOCK_STOPS.length;
    return setClock(CLOCK_STOPS[nextIdx][0]);
  }

  function markUserPresent(userId) {
    const st = getState();
    if (!userId || userId === 'guest') return st;
    if (!st.userJoinedIds.includes(userId)) st.userJoinedIds.push(userId);
    if (!st.presentIds.includes(userId)) {
      if (st.stage === 'gathering') {
        st.presentIds = sortByPriority(st.presentIds.concat([userId]), st.rsvpGoing, st.rsvpReserve);
      } else {
        // Đã chia đội hoặc đang đánh: người mới vào xếp vào hàng chờ
        st.presentIds = uniq(st.presentIds.concat([userId]));
        if (!st.blue.includes(userId) && !st.red.includes(userId) && !st.waiting.includes(userId)) {
          st.waiting.push(userId);
        }
      }
    }
    if (userId === st.hostId && !st.activeHostId) {
      st.activeHostId = userId;
    }
    return saveState(st);
  }

  function claimHost(userId) {
    if (!userId || userId === 'guest') return getState();
    const st = markUserPresent(userId);
    st.activeHostId = userId;
    return saveState(st);
  }

  function openRoomEarly(actorId) {
    const st = getState();
    st.openedEarly = true;
    st.closed = false;
    st.cancelled = false;
    st.stage = 'gathering';
    if (actorId && actorId !== 'guest') {
      if (!st.userJoinedIds.includes(actorId)) st.userJoinedIds.push(actorId);
      st.presentIds = sortByPriority(st.presentIds.concat([actorId]), st.rsvpGoing, st.rsvpReserve);
      st.activeHostId = actorId;
    }
    return saveState(st);
  }

  function recordGame(entry) {
    const st = getState();
    const blueIds = (entry.blue || []).map((x) => (typeof x === 'string' ? x : x.id));
    const redIds = (entry.red || []).map((x) => (typeof x === 'string' ? x : x.id));
    const normalized = {
      id: entry.id || `tonight-g${st.games.length + 1}`,
      gameNo: entry.gameNo || st.games.length + 1,
      mode: entry.mode || st.mode || 'single',
      winner: entry.winner,
      matchId: entry.matchId || '',
      blue: blueIds,
      red: redIds,
      blueDetail: entry.blue,
      redDetail: entry.red,
    };
    const existingIdx = st.games.findIndex((g) => g.id === normalized.id);
    if (existingIdx >= 0) st.games[existingIdx] = normalized;
    else st.games.push(normalized);
    return saveState(st);
  }

  function finishSession() {
    const st = getState();
    st.closed = true;
    st.stage = 'result';
    return saveState(st);
  }

  function getClockIndex(clock) {
    return CLOCK_STOPS.findIndex(([c]) => c === clock);
  }

  // Gắn nút "Tua tới mốc sau" ngay cạnh control Thời điểm trên thanh duyệt (không sửa kit.js)
  function mountAdvanceButton(onAdvance) {
    const clockSelect = document.getElementById('ctl-clock');
    if (!clockSelect) return null;
    const label = clockSelect.closest('label');
    if (!label) return null;
    document.getElementById('ctl-clock-next')?.remove();
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'ctl-clock-next';
    btn.textContent = 'Tua tới mốc sau';
    btn.addEventListener('click', () => {
      if (onAdvance) onAdvance();
    });
    label.insertAdjacentElement('afterend', btn);
    return btn;
  }

  function setClockControlsVisible(visible) {
    const clockSelect = document.getElementById('ctl-clock');
    const label = clockSelect?.closest('label');
    const nextBtn = document.getElementById('ctl-clock-next');
    if (label) label.hidden = !visible;
    if (nextBtn) nextBtn.hidden = !visible;
  }

  window.EventDemo = {
    STORAGE_KEY,
    CLOCK_STOPS,
    MODE_META,
    ARENA_PLAYERS,
    getState,
    saveState,
    reset,
    setClock,
    advanceClock,
    isRoomOpen,
    getEventStatus,
    getMissingRsvpIds,
    sortByPriority,
    markUserPresent,
    claimHost,
    openRoomEarly,
    recordGame,
    finishSession,
    getClockIndex,
    mountAdvanceButton,
    setClockControlsVisible,
  };
})();
