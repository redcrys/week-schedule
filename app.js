let $ = (id) => document.getElementById(id),
  DAYS = ["월", "화", "수", "목", "금", "토"],
  PEOPLE = [],
  DEFAULT_PAGE = "00000000-0000-4000-8000-000000000001",
  START = 540,
  END = 1260;

let DEFAULT_COLORS = {},
  SWATCHES = [
    "#389677",
    "#5685d0",
    "#9b73ce",
    "#d39752",
    "#d16d85",
    "#758b4f",
    "#409da5",
    "#818b9d",
  ];

// These keys also identify the palette declarations in index.html.
const THEMES = {
  outline: "Planner Gray",
  modern: "Modern Light",
  apple: "Apple Minimal",
  warm: "Warm Neutral",
  dark: "Premium Dark",
};

const CARD_STYLES = {
  outline: ["Outline", "시간 띠 + 컬러 테두리"],
  accent: ["Outline Accent", "시간 띠 + 굵은 좌측 강조선"],
  filled: ["Filled", "파스텔 배경 + 좌측 강조선"],
  minimal: ["Minimal", "단색 배경 + 좌측 강조선"],
};

const PAPER_STYLES = {
  outline: ["Outline Planner", "컬러 테두리와 시간 띠"],
  modern: ["Modern Paper", "부드러운 파스텔 카드"],
  classic: ["Classic Grid", "진한 격자와 파스텔 카드"],
  mono: ["Monochrome", "흑백 프린터용"],
};

const validCard = (v) => (Object.hasOwn(CARD_STYLES, v) ? v : "outline");
// Legacy auto was resolved against the theme in use when the page opened.
// Resolve it on input only. From then on cardStyle is always explicit.
function readCardStyle(value, theme) {
  if (value == null || value === "auto")
    return theme === "outline" ? "outline" : "filled";
  return validCard(value);
}

// Both outline presets use the same height-aware typography and time strip.
const cardLayout = (style) => (style === "accent" ? "outline" : style);

function decodePrefs(v = {}, localTheme) {
  const raw = v.colors || {},
    theme = Object.hasOwn(THEMES, localTheme)
      ? localTheme
      : v.theme === "modern" && raw._ow_theme === "outline"
        ? "outline"
        : Object.hasOwn(THEMES, v.theme)
          ? v.theme
          : "outline";
  return {
    theme: theme,
    scale: Number(v.scale) || 1,
    cardStyle: readCardStyle(v.cardStyle ?? raw._ow_card_style, theme),
    colors: Object.fromEntries(
      PEOPLE.map((p) => [p, hex(raw[p], DEFAULT_COLORS[p])]),
    ),
  };
}

const ICONS = {
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18M8 14h2m4 0h2m-8 3h2"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M12 2l2 3 3 .4 2-1 2 3-1.4 2.6.4 3 2 2-2 3-3-.3-2 1.5L14 22h-4l-1-3-2-1.5-3 .3-2-3 2-2 .4-3L3 7l2-3 3 1 2-3z"/>',
  full: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
  exit: '<path d="M3 8h5V3m13 5h-5V3M8 21v-5H3m13 5v-5h5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};

const icon = (n) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );

const readLocal = (k, f) => {
  try {
    return JSON.parse(localStorage.getItem(ns + k)) ?? f;
  } catch {
    return f;
  }
};

const writeLocal = (k, v) => {
  try {
    localStorage.setItem(ns + k, JSON.stringify(v));
  } catch {}
};

const demo = new URLSearchParams(location.search).has("demo"),
  config = window.OURWEEK;

const ns =
  "ow5:" +
  location.pathname.replace(/index[.]html$/, "") +
  ":" +
  (demo ? "demo" : config?.url) +
  ":";

const week = [...DAYS, "일"],
  hours = () => (END - START) / 60;

let step = 10,
  board,
  db,
  personal = readLocal("design", {}),
  snapshot;

// Keep distinct IDs even when an old backup contains duplicate names.
const nameKey = (value) =>
  value.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
function uniqueName(value, used, reserved = null) {
  const base = value.trim();
  let next = base;
  for (
    let n = 2;
    used.has(nameKey(next)) || (n > 2 && reserved?.has(nameKey(next)));
    n++
  ) {
    const suffix = " (" + n + ")";
    const chars = Array.from(base);
    while (chars.length && chars.join("").length + suffix.length > 30)
      chars.pop();
    next = chars.join("").trimEnd() + suffix;
  }
  used.add(nameKey(next));
  return next;
}
function displayNames(members) {
  const used = new Set();
  const reserved = new Set(members.map((m) => nameKey(m.name)));
  return new Map(
    members.map((m) => [m.id, uniqueName(m.name, used, reserved)]),
  );
}
let memberNames = new Map();
const label = (id) =>
  id === "*"
    ? "전체 구성원"
    : id
        .split(",")
        .map((x) => memberNames.get(x) || "?")
        .join(" · ");

function initial() {
  return {
    format: "ourweek/3",
    title: "주간 스케줄",
    members: [],
    groups: [],
    lockMinutes: 10,
    days: week.slice(0, 6),
    start: 540,
    end: 1260,
    step: 10,
    pages: [
      {
        id: DEFAULT_PAGE,
        name: "기본 스케줄",
      },
    ],
    events: [],
    prefs: {
      theme: "outline",
      cardStyle: "outline",
      colors: {},
    },
  };
}

function sample() {
  const d = initial();
  d.groups = [
    { id: "group1", name: "하늘과 바다", color: "#159578", ids: ["m0", "m1"] },
  ];
  d.members = ["하늘", "바다", "봄"].map((name, i) => ({
    id: "m" + i,
    name: name,
  }));
  d.events = [
    "수영",
    "독서 모임",
    "피아노",
    "농구",
    "도서관",
    "정기 모임",
    "미술",
    "영어",
    "과학 교실",
    "발레",
    "장보기",
    "점심 약속",
  ].map((title, i) => ({
    id: "e" + i,
    title: title,
    page_id: DEFAULT_PAGE,
    person_name: ["m0", "m1", "m2", "m0,m1", "m1", "*"][i % 6],
    day_of_week: week[i % 6],
    start_time: time(600 + (i % 3) * 60 + Math.floor(i / 6) * 300),
    end_time: time(690 + (i % 3) * 60 + Math.floor(i / 6) * 300),
  }));
  return {
    rev: 1,
    doc: d,
  };
}

function apply(row) {
  if (row.doc?.format && row.doc.format !== "ourweek/3")
    throw Error("호환되지 않는 데이터 버전입니다.");
  revision = row.rev;
  snapshot = structuredClone(row);
  board = structuredClone(row.doc || initial());
  memberNames = displayNames(board.members);
  pages = board.pages;
  events = board.events;
  DAYS = board.days;
  START = board.start;
  END = board.end;
  step = board.step;
  PEOPLE = [...board.members.map((m) => m.id), "*"];
  DEFAULT_COLORS = Object.fromEntries(
    PEOPLE.map((p, i) => [
      p,
      p === "*" ? "#d39752" : SWATCHES[i % SWATCHES.length],
    ]),
  );
  prefs = decodePrefs(
    {
      ...board.prefs,
      ...personal,
      colors: {
        ...board.prefs.colors,
        ...personal.colors,
      },
    },
    personal.theme,
  );
  PEOPLE.includes(filter) ||
    board.groups.some((g) => g.id === filter) ||
    (filter = "all");
  DAYS.includes(mobileDay) || (mobileDay = DAYS[0]);
  pages.some((p) => p.id === active) || (active = pages[0].id);
  $("ev-day").innerHTML = DAYS.map((d) => option(d, d + "요일")).join("");
  const heading = board.title === "Our Week" ? "주간 스케줄" : board.title;
  document.querySelector("h1").textContent = heading;
  document.title = heading + " · Weekly Schedule";
  $("range").textContent = time(START) + " – " + time(END);
  document.documentElement.style.setProperty("--cols", DAYS.length);
  document.documentElement.style.setProperty("--hours", hours());
  ready = !!row.doc;
  secure = {
    enabled: true,
    setup: !ready,
  };
  guardUI();
  render();
  if (ready && $("house").open && !$("first").hidden) $("house").close();
  if (ready)
    notice(
      demo
        ? "체험용 스케줄 · 이 브라우저에만 저장됩니다. 관리자 버튼으로 편집을 체험하세요."
        : "",
    );
  else {
    notice("관리자 버튼에서 최초 설정을 완료하세요.");
    $("house").open || family();
  }
}

async function rpc(op, args = {}) {
  const { data: data, error: error } = await db.rpc("ow_action", {
    op: op,
    session_id: token || null,
    ...args,
  });
  if (error || data?.error) throw Error(error?.message || data.error);
  return data;
}

function metadata({ events, ...meta }) {
  return meta;
}
async function readBoard(pg = active, item = null) {
  if (demo) return readLocal("data", sample());
  const { data, error } = await db.rpc("ow5_read", { pg, item });
  if (error || data?.schema !== 1)
    throw Error(error?.message || "주간 스케줄 v5용 DB 버전 1이 필요합니다.");
  return data;
}
let syncQueue = Promise.resolve();
function changed(msg) {
  syncQueue = syncQueue
    .then(async () => {
      if (busy) return;
      if (!ready || document.querySelector("dialog[open]") || draggingEvent) {
        status("새 변경 있음");
        return;
      }
      const id = msg.new?.id || msg.old?.id;
      if (!id) return load();
      if (msg.eventType === "DELETE") {
        const row = structuredClone(snapshot);
        row.doc.events = row.doc.events.filter((x) => x.id !== id);
        apply(row);
        return;
      }
      if (msg.new.page_id !== active) return;
      const seq = loadSeq,
        page = active,
        result = await readBoard(page, id);
      if (
        seq !== loadSeq ||
        busy ||
        active !== page ||
        document.querySelector("dialog[open]") ||
        draggingEvent
      )
        return;
      if (result.rev !== revision) return load();
      const row = structuredClone(snapshot);
      row.doc.events = row.doc.events
        .filter((x) => x.id !== id)
        .concat(result.doc.events);
      apply(row);
    })
    .catch(() => load());
}
async function load() {
  if (busy) return;
  const seq = ++loadSeq;
  try {
    const row = await readBoard();
    if (seq !== loadSeq || busy) return;
    if (!ready && board && !row.doc && $("house").open) return;
    if (!ready || row.rev !== revision || !same(row.doc, snapshot.doc)) {
      if (ready && (draggingEvent || document.querySelector("dialog[open]"))) {
        status("새 변경 있음");
        return;
      }
      apply(row);
    }
    status(demo ? "데모" : "연결됨", "ok");
  } catch (e) {
    if (
      String(e.message).includes("ow5_read") ||
      String(e.message).includes("DB 버전")
    ) {
      token = "";
      ready = false;
      secure = null;
      guardUI();
      setWritable();
      status("DB 확인 필요", "bad");
      notice(
        "주간 스케줄 v5는 DB 버전 1이 필요합니다. 기존 v3·v4 DB에는 설치 SQL을 실행하지 마세요. 새 프로젝트 연결과 설정 파일을 확인하세요.",
      );
      return;
    }
    status("연결 실패", "bad");
    notice(
      "데이터를 읽지 못했습니다. config.js와 Supabase 프로젝트 상태를 확인하세요. " +
        e.message,
    );
  }
}

async function startBoard() {
  guardUI();
  setWritable();
  if (!demo && !config) {
    location.replace("setup.html");
    return;
  }
  if (demo) window.addEventListener("storage", load);
  else
    try {
      await new Promise((ok, no) => {
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1";
        s.onload = ok;
        s.onerror = no;
        document.head.append(s);
      });
      db = window.supabase.createClient(config.url, config.key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });
      db.channel("weekly5")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "ow5_events" },
          changed,
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "ow5_state",
          },
          load,
        )
        .subscribe((state) => {
          if (state === "SUBSCRIBED") load();
        });
    } catch {
      notice("연결 설정 또는 인터넷을 확인하세요.");
      return;
    }
  await load();
  window.addEventListener("online", load);
  setInterval(load, 3e4);
  document.addEventListener(
    "close",
    () => {
      document.querySelector("dialog[open]") || load();
    },
    true,
  );
}

function lockNow() {
  !demo && token && rpc("logout").catch(() => {});
  token = "";
  clearUndo();
  document.querySelectorAll("dialog[open]").forEach((d) => d.close());
  guardUI();
  render();
}

const expired = () =>
  token && Date.now() - last > (board.lockMinutes || 10) * 60000;

setInterval(() => {
  expired() && lockNow();
}, 5e3);

for (const event of ["pointerdown", "keydown", "wheel"])
  document.addEventListener(
    event,
    () => {
      if (expired()) return lockNow();
      last = Date.now();
      if (token && !demo && last - touched > 6e4) {
        touched = last;
        rpc("touch").catch(lockNow);
      }
    },
    true,
  );

$("recover").onclick = () => login(true, true);
function login(change = false, recovery = false) {
  $("recover").hidden = change;
  $("pw").parentElement.firstChild.textContent = recovery
    ? "reset.sql 결과의 새 설치키"
    : "현재 비밀번호";
  $("login").reset();
  $("heading").textContent = recovery
    ? "관리자 비밀번호 복구"
    : change
      ? "비밀번호 변경"
      : "관리자 편집";
  $("change").hidden = !change;
  $("pin-option").hidden = !change || recovery;
  const isPin = () => change && !recovery && $("pin4").checked;
  const syncMode = () => {
    const pin = isPin();
    $("pin-note").hidden = !pin;
    $("new-label").textContent = pin
      ? "새 비밀번호 (숫자 4자리)"
      : "새 비밀번호 (8자 이상)";
    $("confirm-label").textContent = pin ? "숫자 4자리 확인" : "비밀번호 확인";
    for (const field of [$("newPass"), $("checkPass")]) {
      field.value = "";
      field.required = change;
      field.disabled = !change;
      field.inputMode = pin ? "numeric" : "text";
    }
    $("err").textContent = "";
  };
  $("login").oninput = () => {
    $("err").textContent = "";
  };
  $("pin4").onchange = syncMode;
  syncMode();
  $("err").textContent = "";
  if (!$("auth").open) $("auth").showModal();
  $("login").onsubmit = async (e) => {
    e.preventDefault();
    try {
      if (change) {
        const value = $("newPass").value;
        if (isPin() && !/^[0-9]{4}$/.test(value))
          throw Error("숫자 4자리를 입력하세요.");
        if (
          !isPin() &&
          ([...value.trim()].length < 8 ||
            new TextEncoder().encode(value).length > 72)
        )
          throw Error("비밀번호는 8자 이상 72바이트 이내로 입력하세요.");
      }
      if (change && $("newPass").value !== $("checkPass").value)
        throw Error("비밀번호 확인이 다릅니다.");
      const r = await rpc(recovery ? "setup" : change ? "change" : "login", {
        secret: $("pw").value,
        replacement: $("newPass").value,
        ...(isPin() ? { payload: { mode: "pin4" } } : {}),
      });
      token = r.token;
      last = Date.now();
      $("login").reset();
      $("auth").close();
      if (change) {
        if ($("settings-dialog").open) {
          $("security").textContent = "비밀번호 변경 완료";
          setTimeout(() => ($("security").textContent = "비밀번호 변경"), 3000);
        }
        toast("관리자 비밀번호를 변경했습니다.");
      }
      guardUI();
      render();
    } catch (e) {
      $("err").textContent = e.message;
    }
  };
}

$("lock").onclick = () => {
  if (token) return lockNow();
  if (!ready) return board ? family() : location.reload();
  if (demo) {
    token = "local";
    last = Date.now();
    guardUI();
    render();
  } else login();
};

$("security").onclick = () =>
  demo ? alert("체험 모드에서는 비밀번호를 사용하지 않습니다.") : login(true);

// PostgreSQL jsonb and JavaScript may serialize keys in different orders.
function same(a, b) {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]))
  );
}

function merge(base, next, remote) {
  const conflict = () => {
    throw Error(
      "같은 일정 또는 공통 설정이 변경됐습니다. 최신 내용을 확인하고 다시 시도하세요.",
    );
  };
  const meta = ({ events: events, ...rest }) => rest;
  (same(meta(base), meta(next)) && same(meta(base), meta(remote))) ||
    conflict();
  const map = new Map(remote.events.map((e) => [e.id, e]));
  for (const e of base.events) {
    const n = next.events.find((x) => x.id === e.id);
    if (same(n, e)) continue;
    same(map.get(e.id), e) || conflict();
    n ? map.set(e.id, n) : map.delete(e.id);
  }
  for (const n of next.events)
    base.events.some((e) => e.id === n.id) || map.set(n.id, n);
  return {
    ...remote,
    events: [...map.values()],
  };
}

async function perform(fn, dialog, message, undo) {
  expired() && lockNow();
  if (!writable() || busy || !ready) return;
  clearUndo();
  const originalPage = active;
  busy = true;
  loadSeq++;
  setWritable();
  try {
    await fn();
    let doc = {
      ...board,
      events: events,
      pages: pages,
    };

    let row;
    if (demo) {
      const current = await readBoard();
      if (current.rev !== revision) doc = merge(snapshot.doc, doc, current.doc);
      row = { rev: current.rev + 1, doc };
      writeLocal("data", row);
    } else {
      const before = snapshot.doc,
        patch = { schema: 1, put: [], remove: [] };
      if (!same(metadata(before), metadata(doc))) patch.meta = metadata(doc);
      if (!before.migrated && doc.migrated) patch.migrate = true;
      const base = new Map(before.events.map((x) => [x.id, x]));
      for (const ev of doc.events) {
        const old = base.get(ev.id);
        base.delete(ev.id);
        if (same(old, ev)) continue;
        if (!old) delete ev.version;
        patch.put.push({ ...ev });
        ev.version = (old?.version || 0) + 1;
      }
      patch.remove = [...base.values()].map(({ id, version }) => ({
        id,
        version,
      }));
      const saved = await rpc("save", { expected: revision, payload: patch });
      row = { rev: saved.rev, doc };
    }
    dialog?.close();
    if (!demo)
      row = {
        ...row,
        doc: {
          ...row.doc,
          events: row.doc.events.filter((e) => e.page_id === active),
        },
      };
    apply(row);
    undo ? undo() : toast(message);
  } catch (e) {
    active = originalPage;
    if (dialog?.id === "event-dialog" && dialog.open) {
      // Roll back the model without touching the user's draft.
      board = structuredClone(snapshot.doc);
      pages = board.pages;
      events = board.events;
      let hint = e.message;
      try {
        const latest = (await readBoard(active)).doc;
        const ev = latest.events.find((x) => x.id === editing);
        if (editing)
          hint += ev
            ? "\n현재 저장된 일정 · " +
              ev.title +
              " / " +
              ev.day_of_week +
              " " +
              ev.start_time +
              "–" +
              ev.end_time +
              "\n" +
              [ev.location, ev.pickup, ev.memo].filter(Boolean).join(" · ")
            : "\n일정이 삭제됐습니다.";
      } catch {}
      alert(
        hint +
          "\n입력값을 유지했습니다. 변경 충돌 시 내용을 복사한 뒤 닫고 다시 열어 주세요.",
      );
    } else {
      dialog?.close();
      apply(snapshot);
      alert(e.message);
    }
  } finally {
    busy = false;
    setWritable();
    load();
  }
}

const combo = (ids) => [...ids].sort().join(",");
const groupFor = (who) =>
  board.groups.find((g) => combo(g.ids) === combo(who.split(",")));
const personColor = (who) =>
  groupFor(who)?.color || prefs.colors[who.split(",")[0]];
function groupData() {
  return [...$("groupRows").children].map((row) => ({
    id: row.dataset.id,
    name: row.children[0].value.trim(),
    color: row.querySelector("input[type=color]").value,
    ids: [...row.querySelectorAll(":checked")].map((c) => c.value),
  }));
}
function checkGroups(groups, members) {
  const keys = new Set();
  for (const g of groups) {
    if (
      !g.name ||
      new Set(g.ids).size < 2 ||
      !g.ids.every((id) => members.some((m) => m.id === id)) ||
      keys.has(combo(g.ids))
    )
      throw Error(
        "그룹 이름과 구성원 2명 이상을 지정하세요. 같은 조합은 한 번만 등록할 수 있습니다.",
      );
    keys.add(combo(g.ids));
  }
}
function validateNames() {
  const seen = new Set();
  let duplicate = null;
  for (const row of $("rows").children) {
    const input = row.firstChild,
      key = nameKey(input.value);
    const repeated = key !== "" && seen.has(key);
    input.setCustomValidity(
      repeated ? "이미 사용 중인 이름입니다. 다른 이름을 입력하세요." : "",
    );
    input.setAttribute("aria-invalid", String(repeated));
    if (repeated && !duplicate) duplicate = input;
    seen.add(key);
  }
  $("duplicateName").textContent = duplicate
    ? "‘" +
      duplicate.value.trim() +
      "’ 이름이 겹칩니다. 다른 이름이나 별명을 입력하세요."
    : "";
  return !duplicate;
}
function refreshGroups() {
  validateNames();
  for (const row of $("groupRows").children) {
    const checked = [...row.querySelectorAll(":checked")].map((c) => c.value);
    row.lastChild.innerHTML = [...$("rows").children]
      .map(
        (m) =>
          '<label><input type="checkbox" value="' +
          esc(m.dataset.id) +
          '" ' +
          (checked.includes(m.dataset.id) ? "checked" : "") +
          ">" +
          esc(m.firstChild.value || "새 구성원") +
          "</label>",
      )
      .join("");
  }
}
function colorPicker(row, initialColor, kind) {
  const trigger = row.querySelector(".pick-color");
  const panel = document.createElement("div");
  panel.className = "palette";
  panel.hidden = true;
  panel.innerHTML =
    SWATCHES.map(
      (c, i) =>
        '<button type="button" class="preset" data-value="' +
        c +
        '" aria-label="' +
        ["초록", "파랑", "보라", "주황", "분홍", "올리브", "청록", "회색"][i] +
        '" style="background:' +
        c +
        ";color:" +
        (luminance(c) > 0.179 ? "#080808" : "#fff") +
        '"></button>',
    ).join("") +
    '<label class="custom-color">직접 선택<input type="color" aria-label="' +
    kind +
    ' 색상 직접 선택"></label>';
  row.insertBefore(panel, row.querySelector(".choices"));
  const custom = panel.querySelector("input");
  const presets = panel.querySelectorAll(".preset");
  function update(value) {
    custom.value = hex(value);
    trigger.style.setProperty("--chip", custom.value);
    trigger.title = kind + " 색상 변경 " + custom.value;
    trigger.setAttribute("aria-label", trigger.title);
    for (const b of presets)
      b.setAttribute("aria-pressed", String(b.dataset.value === custom.value));
  }
  function expand(state) {
    panel.hidden = !state;
    trigger.setAttribute("aria-expanded", String(state));
  }
  trigger.onclick = () => {
    const show = panel.hidden;
    for (const b of $("house").querySelectorAll(
      '.pick-color[aria-expanded="true"]',
    ))
      if (b !== trigger) b.click();
    expand(show);
  };
  for (const b of presets)
    b.onclick = () => {
      update(b.dataset.value);
      expand(false);
      trigger.focus();
    };
  custom.oninput = custom.onchange = () => update(custom.value);
  expand(false);
  update(initialColor);
}

function addGroup(g = {}) {
  const row = document.createElement("div");
  row.dataset.id = g.id || uid();
  row.innerHTML =
    '<input required maxlength="30" aria-label="그룹 이름" placeholder="그룹 이름"><button type="button" class="pick-color"></button><button type="button" class="btn">삭제</button><div class="choices"></div>';
  row.firstChild.value = g.name || "";
  row.children[2].onclick = () => row.remove();
  colorPicker(
    row,
    hex(
      g.color,
      SWATCHES[($("groupRows").childElementCount + 3) % SWATCHES.length],
    ),
    "그룹",
  );
  $("groupRows").append(row);
  refreshGroups();
  for (const c of row.querySelectorAll("input[type=checkbox]"))
    c.checked = g.ids?.includes(c.value) || false;
}
$("addGroup").onclick = () => addGroup();

function choose(e) {
  let selected = new Set(e ? e.person_name.split(",") : []);
  const groups = $("shortcuts"),
    members = $("targets"),
    summary = $("selectedPeople");
  groups.replaceChildren();
  members.replaceChildren();
  function button(parent, name, color, onclick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "person-choice";
    b.textContent = name;
    b.style.cssText = paintColor(hex(color));
    b.disabled = !writable();
    b.onclick = onclick;
    parent.append(b);
    return b;
  }
  const teamButtons = board.groups.map((g) =>
    button(groups, g.name, g.color, () => {
      selected = new Set(combo(g.ids) === combo(selected) ? [] : g.ids);
      update();
    }),
  );
  const memberButtons = PEOPLE.map((id) =>
    button(members, label(id), prefs.colors[id], () => {
      if (selected.has(id)) selected.delete(id);
      else if (id === "*") selected = new Set(["*"]);
      else {
        selected.delete("*");
        selected.add(id);
      }
      update();
    }),
  );
  function update() {
    const who = PEOPLE.filter((id) => selected.has(id)).join(",");
    const group = groupFor(who);
    teamButtons.forEach((b, i) =>
      b.setAttribute("aria-pressed", String(board.groups[i] === group)),
    );
    memberButtons.forEach((b, i) =>
      b.setAttribute("aria-pressed", String(selected.has(PEOPLE[i]))),
    );
    summary.textContent = group
      ? group.name + "  ·  " + label(who)
      : who === "*"
        ? "전체 구성원  ·  " +
          board.members.map((m) => memberNames.get(m.id)).join(" · ")
        : "";
    summary.hidden = !summary.textContent;
    $("ev-person").value = who;
    $("ev-person").onchange();
  }
  update();
}

function addMember(name = "", id = uid()) {
  const row = document.createElement("div");
  row.dataset.id = id;
  row.innerHTML =
    '<input aria-label="이름" required maxlength="30" placeholder="이름 또는 별명"><button type="button" class="pick-color"></button><button type="button" class="btn" aria-label="위로">↑</button><button type="button" class="btn">삭제</button>';
  row.firstChild.value = name;
  row.children[2].onclick = () => {
    row.previousElementSibling && row.previousElementSibling.before(row);
    refreshGroups();
  };
  row.children[3].onclick = () => {
    if (events.some((e) => e.person_name.split(",").includes(id)))
      return alert("연결된 일정의 대상자를 먼저 변경하세요.");
    row.remove();
    refreshGroups();
  };
  const fallback =
    DEFAULT_COLORS[id] ||
    SWATCHES[$("rows").childElementCount % SWATCHES.length];
  colorPicker(row, hex(board.prefs.colors[id], fallback), "구성원");
  $("rows").append(row);
  row.firstChild.oninput = refreshGroups;
  refreshGroups();
}
function family() {
  $("houseForm").reset();
  $("groupRows").replaceChildren();
  $("first").hidden = ready;
  $("warning").textContent = "";
  $("familyName").value = document.querySelector("h1").textContent;
  $("rows").replaceChildren();
  $("legacyNames").hidden = !board.members.some(
    (m) => m.name.trim() !== memberNames.get(m.id),
  );
  board.members.forEach((m) => addMember(memberNames.get(m.id), m.id));
  ready || addMember();
  $("days").innerHTML = week
    .map(
      (d) =>
        '<label><input type="checkbox" value="' +
        d +
        '" ' +
        (DAYS.includes(d) ? "checked" : "") +
        ">" +
        d +
        "</label>",
    )
    .join("");
  for (const key of ["fromHour", "toHour"]) {
    $(key).innerHTML = Array.from(
      {
        length: 24,
      },
      (_, i) =>
        option(
          i + Number(key === "toHour"),
          time((i + Number(key === "toHour")) * 60),
        ),
    ).join("");
    $(key).value = (key === "fromHour" ? START : END) / 60;
  }
  $("interval").innerHTML = [5, 10, 15, 30, 60]
    .map((n) => option(n, n + "분"))
    .join("");
  $("interval").value = step;
  $("groupRows").replaceChildren();
  board.groups.forEach(addGroup);
  $("lockMinutes").value = board.lockMinutes;
  $("house").showModal();
}

$("plus").onclick = () => addMember();

$("family").onclick = () => {
  $("settings-dialog").close();
  family();
};

$("houseForm").onsubmit = async (e) => {
  e.preventDefault();
  if (!validateNames()) return;
  const members = [...$("rows").children].map((r) => ({
    id: r.dataset.id,
    name: r.firstChild.value.trim(),
  }));
  const days = [...$("days").querySelectorAll(":checked")].map((x) => x.value);
  const start = 60 * +$("fromHour").value,
    end = 60 * +$("toHour").value,
    title = $("familyName").value.trim();
  const data = {
    members: members,
    groups: groupData(),
    prefs: {
      ...board.prefs,
      colors: {
        "*": hex(board.prefs.colors["*"], "#d39752"),
        ...Object.fromEntries(
          [...$("rows").children].map((row) => [
            row.dataset.id,
            row.querySelector("input[type=color]").value,
          ]),
        ),
      },
    },
    lockMinutes: +$("lockMinutes").value,
    days: days,
    start: start,
    end: end,
    title: title,
    step: +$("interval").value,
  };
  try {
    checkGroups(data.groups, members);
    if (
      !title ||
      !members.length ||
      members.some((m) => !m.name) ||
      !days.length ||
      start >= end
    )
      throw Error("제목, 구성원, 요일과 시간 범위를 확인하세요.");
    if (
      events.some(
        (e) =>
          !days.includes(e.day_of_week) ||
          mins(e.start_time) < start ||
          mins(e.end_time) > end,
      )
    )
      throw Error("범위 밖에 기존 일정이 있습니다. 일정을 먼저 옮겨 주세요.");
    if (ready)
      return perform(
        () => {
          board = {
            ...board,
            ...data,
          };
        },
        $("house"),
        "공통 설정을 저장했습니다.",
      );
    if (!$("setupKey").value.trim())
      throw Error("SQL 실행 결과의 최초 설정키를 입력하세요.");
    const replacement = $("pass").value;
    if ([...replacement].length < 8)
      throw Error("관리자 비밀번호는 8자 이상 입력하세요.");
    if (replacement !== $("again").value)
      throw Error("비밀번호 확인이 다릅니다.");
    const doc = {
      ...board,
      ...data,
    };
    const r = await rpc("setup", {
      secret: $("setupKey").value.trim(),
      replacement: replacement,
      payload: { schema: 1, meta: metadata(doc) },
      expected: 0,
    });
    token = r.token;
    last = Date.now();
    $("houseForm").reset();
    $("house").close();
    apply({
      rev: r.rev,
      doc: doc,
    });
    toast("설치 완료 · 이제 일정을 추가할 수 있습니다.");
  } catch (e) {
    $("warning").textContent = e.message;
  }
};

$("reset-colors").onclick = () => {
  draftPrefs.colors = {
    ...DEFAULT_COLORS,
  };
  renderColorSettings();
  renderCardOptions();
};

$("reset").onclick = () => {
  personal = {};
  writeLocal("design", personal);
  $("settings-dialog").close();
  apply(snapshot);
};

$("publish").onclick = () => {
  confirm(
    "선택한 카드 스타일과 테마, 대상자별 색상을 공통 기본값으로 저장할까요?",
  ) &&
    perform(
      () => {
        board.prefs = structuredClone(draftPrefs);
      },
      $("settings-dialog"),
      "공통 기본값을 저장했습니다.",
    );
};

$("settings-form").onsubmit = (e) => {
  e.preventDefault();
  const defaults = decodePrefs(board.prefs);
  personal = {
    colors: {},
  };
  for (const k of ["theme", "cardStyle", "scale"])
    draftPrefs[k] !== defaults[k] && (personal[k] = draftPrefs[k]);
  // An explicit palette override must never re-trigger legacy auto on reload.
  if (personal.theme && !Object.hasOwn(CARD_STYLES, board.prefs.cardStyle)) {
    personal.cardStyle = draftPrefs.cardStyle;
  }
  for (const p of PEOPLE)
    draftPrefs.colors[p] !== defaults.colors[p] &&
      (personal.colors[p] = draftPrefs.colors[p]);
  device = {
    fit: $("fit-setting").checked,
    summary: $("show-summary-setting").checked,
    today: $("show-today-setting").checked,
  };
  writeLocal("design", personal);
  writeLocal(demo ? "ow2-demo-device-v21" : "ow2-device-v21", device);
  $("settings-dialog").close();
  apply(snapshot);
};

function download(name, value) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([value], {
      type: "application/json",
    }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1e3);
}

$("backup-btn").onclick = () => {
  $("settings-dialog").close();
  $("importFile").value = "";
  $("importMode").value = "copy";
  $("importMsg").textContent = "";
  $("vault").showModal();
};

async function checksum(data) {
  if (!crypto.subtle) throw Error("백업 검증을 위해 HTTPS로 접속하세요.");
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(data)),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
$("export").onclick = async () => {
  try {
    if (!writable() || busy) return;
    const data = (await readBoard(null)).doc;
    if (!data?.pages?.length) throw Error("백업할 데이터가 없습니다.");
    download(
      "WeeklySchedule-5.json",
      JSON.stringify({ data, sha256: await checksum(data) }, null, 2),
    );
  } catch (e) {
    $("importMsg").textContent = e.message;
  }
};
function convertArchive(d, move) {
  const old = d?.format === "ourweek/1",
    bad = () => {
      throw Error("파일 형식, 구성원, 시간과 페이지 연결을 확인하세요.");
    };
  if (
    !["ourweek/1", "ourweek/2", "ourweek/3"].includes(d?.format) ||
    !Array.isArray(d.pages) ||
    !d.pages.length ||
    !Array.isArray(d.events) ||
    (old && d.events.length !== d.count)
  )
    bad();
  const out = move ? initial() : structuredClone(snapshot.doc);
  const people = new Map(),
    map = new Map(),
    added = [],
    colors = d.prefs?.colors || {};
  if (move) {
    out.migrated = true;
    out.pages = [];
    out.title = old ? board.title : String(d.title || "주간 스케줄");
    if (!old) {
      if (
        !Array.isArray(d.days) ||
        !d.days.length ||
        !d.days.every((v) => week.includes(v)) ||
        ![5, 10, 15, 30, 60].includes(d.step) ||
        ![d.start, d.end].every(
          (n) => Number.isInteger(n) && n % 60 === 0 && n >= 0 && n <= 1440,
        ) ||
        d.start >= d.end
      )
        bad();
      Object.assign(out, {
        days: d.days,
        start: d.start,
        end: d.end,
        step: d.step,
        lockMinutes: [5, 10, 30, 60].includes(d.lockMinutes)
          ? d.lockMinutes
          : 10,
      });
    }
    out.prefs = {
      ...decodePrefs(d.prefs || {}),
      colors: { "*": hex(colors[old ? "가족공통" : "*"], "#d39752") },
    };
  }
  const usedNames = new Set(
    [...displayNames(out.members).values()].map(nameKey),
  );
  const renamed = [];
  const reservedNames = old
    ? null
    : new Set(d.members.map((m) => nameKey(m.name)));
  function add(id, name) {
    if (
      typeof id !== "string" ||
      !id ||
      id === "*" ||
      typeof name !== "string" ||
      !name.trim() ||
      people.has(id)
    )
      bad();
    const key = uid();
    people.set(id, key);
    const original = name.trim();
    name = uniqueName(original, usedNames, reservedNames);
    if (name !== original) renamed.push(original + " → " + name);
    out.members.push({ id: key, name });
    added.push(name);
    out.prefs.colors[key] = hex(
      colors[id],
      SWATCHES[(added.length - 1) % SWATCHES.length],
    );
  }
  if (old) {
    for (const name of Object.keys(colors))
      if (!name.startsWith("_") && !name.includes("&") && name !== "가족공통")
        add(name, name);
    for (const x of d.events)
      if (x.person_name !== "가족공통")
        for (const n of x.person_name.split("&")) if (!people.has(n)) add(n, n);
    for (const name of Object.keys(colors))
      if (name.includes("&"))
        out.groups.push({
          id: uid(),
          ids: name.split("&").map((n) => people.get(n)),
          name: name.replaceAll("&", " · "),
          color: hex(colors[name]),
        });
  } else {
    for (const m of d.members) add(m.id, m.name);
    for (const g of d.groups || [])
      out.groups.push({
        id: uid(),
        name: g.name,
        ids: g.ids.map((v) => people.get(v)),
        color: hex(g.color),
      });
  }
  if (!people.size) bad();
  checkGroups(out.groups, out.members);
  const defaultSource =
    d.pages.find((p) => p.id === DEFAULT_PAGE) || d.pages[0];
  for (const p of d.pages) {
    if (
      !p.id ||
      typeof p.id !== "string" ||
      map.has(p.id) ||
      typeof p.name !== "string" ||
      !p.name.trim()
    )
      bad();
    const id = move && p === defaultSource ? DEFAULT_PAGE : uid();
    map.set(p.id, id);
    let name = p.name;
    if (!move) {
      name += " 사본";
      let i = 1;
      while (out.pages.some((q) => q.name === name))
        name = p.name + " 사본 " + ++i;
    }
    out.pages.push({ id, name });
  }
  const days = new Set(out.days),
    counts = new Map();
  for (const e of d.events) {
    const valid = (t) =>
      typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d(:00(\.0+)?)?$/.test(t);
    if (
      !map.has(e.page_id) ||
      !week.includes(e.day_of_week) ||
      typeof e.title !== "string" ||
      !e.title.trim() ||
      !valid(e.start_time) ||
      !(valid(e.end_time) || e.end_time === "24:00") ||
      mins(e.start_time) >= mins(e.end_time)
    )
      bad();
    for (const k of [
      "location",
      "pickup",
      "memo",
      "font_family",
      "color",
      "font_weight",
    ])
      if (e[k] != null && typeof e[k] !== "string") bad();
    if (e.font_size != null && !Number.isFinite(Number(e.font_size))) bad();
    const all = e.person_name === (old ? "가족공통" : "*");
    const ids = all
      ? ["*"]
      : e.person_name.split(old ? "&" : ",").map((n) => people.get(n));
    if (ids.some((x) => !x) || new Set(ids).size !== ids.length) bad();
    const ev = {
      ...copyEvent(e, map.get(e.page_id)),
      id: uid(),
      person_name: ids.join(","),
      start_time: shortTime(e.start_time),
      end_time: shortTime(e.end_time),
    };
    out.events.push(ev);
    counts.set(e.page_id, (counts.get(e.page_id) || 0) + 1);
    days.add(e.day_of_week);
    out.start = Math.min(out.start, 60 * Math.floor(mins(ev.start_time) / 60));
    out.end = Math.max(out.end, 60 * Math.ceil(mins(ev.end_time) / 60));
  }
  out.days = week.filter((d) => days.has(d));
  const summary = [
    move
      ? "초기 구성원과 설정을 백업 내용으로 교체합니다."
      : "별도 구성원과 페이지 사본을 추가합니다. 전체 일정은 신규 구성원에게도 표시됩니다.",
    "구성원 · " + added.join(", "),
    renamed.length
      ? "겹치는 이름은 별도 구성원으로 구분합니다.\n" + renamed.join("\n")
      : "",
    ...d.pages.map((p) => p.name + " · " + (counts.get(p.id) || 0) + "건"),
    "총 " + d.events.length + "건 · 비밀번호와 개인 설정은 유지합니다.",
    old ? "가족공통은 전체로, & 조합은 복수 구성원으로 이전합니다." : "",
    move
      ? "이름·색상·테마 등 호환 설정을 적용합니다."
      : "기존 공통 테마를 유지합니다.",
  ]
    .filter(Boolean)
    .join("\n");
  return { out, first: map.get(defaultSource.id), summary };
}
$("importFile").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f || busy || !writable()) return;
  e.target.value = "";
  $("importMsg").textContent = "";
  try {
    const pack = JSON.parse(await f.text()),
      d = pack.data || pack;
    if (
      pack.data ? (await checksum(d)) !== pack.sha256 : d.format !== "ourweek/2"
    )
      throw Error("백업 검증 실패 · 원본 JSON 파일을 선택하세요.");
    const move = $("importMode").value === "move";
    if (
      move &&
      (board.migrated ||
        pages.length !== 1 ||
        (await readBoard(null)).doc.events.length)
    )
      throw Error(
        "초기 페이지 하나만 있고 일정이 없는 새 설치에서 이전하세요.",
      );
    const { out, first, summary } = convertArchive(d, move);
    if (!$("vault").open || !writable() || !confirm(summary + "\n계속할까요?"))
      return;
    await perform(
      () => {
        board = out;
        pages = out.pages;
        events = out.events;
        active = first;
      },
      $("vault"),
      "가져왔습니다.",
    );
    if (move && snapshot.doc.migrated) {
      const actual = await readBoard(null)
        .then((row) => row.doc)
        .catch(() => null);
      if (!actual) {
        alert(
          "저장 후 확인에 실패했습니다. 다시 가져오기 전에 새로고침해 주세요.",
        );
        return;
      }
      const normalized = (doc) =>
        doc.events
          .map((ev) => JSON.stringify(copyEvent(ev, ev.page_id)))
          .sort();
      if (
        !same(normalized(out), normalized(actual)) ||
        !same(out.prefs, actual.prefs) ||
        !same(
          out.groups.map((g) => combo(g.ids)),
          actual.groups.map((g) => combo(g.ids)),
        ) ||
        !same(out.pages, actual.pages) ||
        !same(out.members, actual.members)
      )
        alert(
          "이전 결과가 다릅니다. 원본을 유지하고 페이지와 일정을 확인하세요.",
        );
      else
        toast(
          "이전 확인 완료 · " +
            actual.pages.length +
            "개 페이지 · " +
            actual.events.length +
            "건",
        );
    }
  } catch (err) {
    $("importMsg").textContent = err.message;
  }
};

let pages = [],
  events = [],
  prefs = {
    theme: "outline",
    cardStyle: "outline",
    colors: {
      ...DEFAULT_COLORS,
    },
  },
  device = readLocal(demo ? "ow2-demo-device-v21" : "ow2-device-v21", {
    fit: true,
    summary: false,
    today: false,
  }),
  active = readLocal(demo ? "ow2-demo-active" : "ow2-active", DEFAULT_PAGE),
  filter = readLocal("filter", "all"),
  mobileDay = week[new Date().getDay() - 1] || "월",
  viewWeek = readLocal("view", false),
  screen = false,
  ready = false,
  legacy = false,
  editing = null,
  editPage = null,
  pageMode = "create",
  draftPrefs = null,
  hour = 60,
  toastTimer,
  loadSeq = 0,
  busy = false,
  refreshTimer;

const pad = (n) => String(n).padStart(2, "0"),
  mins = (t) => {
    const [h, m] = String(t || "0:0")
      .split(":")
      .map(Number);
    return h * 60 + m;
  },
  time = (n) => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`,
  shortTime = (t) => String(t || "").slice(0, 5),
  uid = () =>
    globalThis.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const currentDay = () => week[new Date().getDay() - 1] || null;

const currentMin = () => new Date().getHours() * 60 + new Date().getMinutes();

const hex = (x, f = "#818b9d") => (/^#[0-9a-f]{6}$/i.test(x || "") ? x : f);

let secure = null,
  token = "",
  last = 0,
  touched = 0,
  revision = 0,
  undoTimer,
  trial = "",
  trialState = {
    setup: true,
    enabled: true,
    idle: 10,
  };

const writable = () => !!secure && (!secure.enabled || !!token);

function guardUI() {
  document.body.classList.toggle("locked", !writable());
  $("lock").textContent = secure
    ? secure.setup
      ? "🔒 최초 설정"
      : secure.enabled
        ? token
          ? "🔓 편집 중"
          : "🔒 관리자"
        : "🔓 잠금 꺼짐"
    : "🔒 조회 전용";
  $("lock").classList.toggle("unlocked", writable());
}

function clearUndo() {
  clearTimeout(undoTimer);
  $("undo").hidden = true;
  $("restore").onclick = null;
}

function offerUndo(old, after) {
  const undoRev = revision,
    undoPage = active,
    undoVersion = events.find((x) => x.id === old.id)?.version;
  if (!writable()) return;
  clearUndo();
  clearTimeout(toastTimer);
  $("toast").hidden = true;
  $("undo").querySelector("span").textContent =
    old.title +
    (after
      ? " · " +
        after.day_of_week +
        "요일 " +
        shortTime(after.start_time) +
        " 이동"
      : " · 삭제됨");
  $("undo").hidden = false;
  undoTimer = setTimeout(clearUndo, 8e3);
  $("restore").onclick = () =>
    undoPage !== active ||
    undoRev !== revision ||
    (after && events.find((x) => x.id === old.id)?.version !== undoVersion)
      ? toast("일정이 변경되어 취소할 수 없습니다.")
      : perform(
          async () => {
            if (after) {
              const back = {
                day_of_week: old.day_of_week,
                start_time: old.start_time,
                end_time: old.end_time,
              };
              Object.assign(
                events.find((x) => x.id === old.id),
                back,
              );
            } else {
              events.push({ ...old, id: uid() });
            }
          },
          null,
          "변경을 되돌렸습니다.",
        );
}

$("remove-page").onclick = async () => {
  if (!writable() || busy || pageMode !== "rename" || pages.length < 2) return;
  const target = active;
  const index = pages.findIndex((page) => page.id === target);
  if (index < 0) return;
  const count = events.filter((e) => e.page_id === target).length;
  if (
    !confirm(
      `「${pages[index].name}」 스케줄을 삭제할까요?\n포함된 일정 ${count}건도 함께 삭제됩니다. 되돌릴 수 없습니다.`,
    )
  )
    return;
  const next = (pages[index + 1] ?? pages[index - 1]).id;
  await perform(
    () => {
      pages = pages.filter((p) => p.id !== target);
      events = events.filter((e) => e.page_id !== target);
      active = next;
    },
    $("page-dialog"),
    "스케줄을 삭제했습니다.",
  );
  if (active === next)
    writeLocal(demo ? "ow2-demo-active" : "ow2-active", next);
};

function rgb(h) {
  h = hex(h);
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
}

function mix(a, b, w) {
  const x = rgb(a),
    y = rgb(b);
  return (
    "#" +
    x
      .map((n, i) =>
        Math.round(n * (1 - w) + y[i] * w)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

function luminance(h) {
  return rgb(h)
    .map((v) => {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    })
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
}

function paint(e) {
  const color =
    e.use_custom_color || legacy
      ? hex(e.color)
      : hex(
          personColor(e.person_name),
          DEFAULT_COLORS[e.person_name] || "#818b9d",
        );
  return paintColor(color);
}
function paintColor(c, theme = prefs.theme) {
  const dark = theme === "dark",
    panel = dark ? "#202a39" : theme === "warm" ? "#fffcf7" : "#ffffff",
    bg = mix(c, panel, dark ? 0.64 : 0.79),
    fg =
      luminance(bg) > 0.35 ? mix(c, "#172333", 0.72) : mix(c, "#ffffff", 0.8);
  return `--event-accent:${c};--event-bg:${bg};--event-fg:${fg}`;
}

function toast(s) {
  $("toast").textContent = s;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").hidden = true), 5e3);
}

function status(s, kind = "") {
  $("sync").textContent = s;
  $("sync").className = "sync " + kind;
}

function notice(s) {
  $("notice").textContent = s;
  $("notice").hidden = !s;
}

function setWritable() {
  document
    .querySelectorAll("[data-write]")
    .forEach((el) => (el.disabled = !writable() || !ready || legacy || busy));
}

function render() {
  document.documentElement.dataset.theme = prefs.theme;
  const style = prefs.cardStyle;
  document.documentElement.dataset.cardStyle = style;
  document.documentElement.dataset.card = cardLayout(style);
  renderPages();
  renderFilters();
  renderSummary();
  renderGrid();
  renderMobile();
  renderLegend();
  setWritable();
}

function renderPages() {
  $("pages").innerHTML =
    pages
      .map(
        (p) =>
          `<button class="page-tab" data-page="${esc(p.id)}" aria-selected="${p.id === active}">${esc(p.name)}</button>`,
      )
      .join("") +
    `<button class="add-page" id="new-page" data-write ${!ready || legacy || busy ? "disabled" : ""}>＋ 스케줄 추가</button>`;
  $("pages")
    .querySelectorAll("[data-page]")
    .forEach(
      (b) =>
        (b.onclick = async () => {
          if (busy || !ready || active === b.dataset.page) return;
          const target = b.dataset.page;
          busy = true;
          loadSeq++;
          setWritable();
          try {
            const row = await readBoard(target);
            active = target;
            apply(row);
            writeLocal(demo ? "ow2-demo-active" : "ow2-active", active);
          } catch (error) {
            alert(error.message);
          } finally {
            busy = false;
            setWritable();
            load();
          }
        }),
    );
  $("new-page").onclick = () => openPage("create");
}

function renderFilters() {
  $("filters").innerHTML = [
    ["all", "전체"],
    ...PEOPLE.map((p) => [p, esc(label(p))]),
    ...board.groups.map((g) => [g.id, esc(g.name)]),
  ]
    .map(
      ([k, n]) =>
        `<button class="seg" data-filter="${k}" aria-pressed="${k === filter}">${k === "all" ? "" : `<i class="dot" style="background:${hex(board.groups.find((g) => g.id === k)?.color || prefs.colors[k])}"></i>`}${n}</button>`,
    )
    .join("");
  $("filters")
    .querySelectorAll("button")
    .forEach(
      (b) =>
        (b.onclick = () => {
          filter = b.dataset.filter;
          writeLocal("filter", filter);
          renderFilters();
          renderGrid();
          renderMobile();
          renderSummary();
        }),
    );
}

function renderLegend() {
  $("legend").innerHTML = PEOPLE.map(
    (p) =>
      `<span><i class="dot" style="background:${hex(prefs.colors[p])}"></i>${esc(label(p))}</span>`,
  ).join("");
}

function visible() {
  return events.filter(
    (e) =>
      e.page_id === active &&
      (filter === "all" ||
        groupFor(e.person_name)?.id === filter ||
        (e.person_name === "*" && PEOPLE.includes(filter)) ||
        e.person_name.split(",").includes(filter)),
  );
}

function sortEvents(a, b) {
  return (
    mins(a.start_time) - mins(b.start_time) ||
    PEOPLE.indexOf(a.person_name) - PEOPLE.indexOf(b.person_name) ||
    mins(b.end_time) - mins(a.end_time)
  );
}

function layout(list) {
  const groups = [];
  let cluster = [],
    end = -1;
  for (const e of [...list].sort(sortEvents)) {
    if (cluster.length && mins(e.start_time) >= end) {
      groups.push(cluster);
      cluster = [];
      end = -1;
    }
    cluster.push(e);
    end = Math.max(end, mins(e.end_time));
  }
  cluster.length && groups.push(cluster);
  return groups.flatMap((g) => {
    const lanes = [];
    let out = [];

    for (const e of g) {
      const preferred = 0;
      let order = Array.from(
        {
          length: lanes.length,
        },
        (_, i) => i,
      ).sort((a, b) => (a === preferred ? -1 : b === preferred ? 1 : a - b));
      let lane = order.find(
        (i) =>
          !lanes[i].length ||
          mins(lanes[i].at(-1).end_time) <= mins(e.start_time),
      );
      if (lane === void 0) {
        lane = lanes.length;
        lanes.push([]);
      }
      lanes[lane].push(e);
      out.push({
        e: e,
        lane: lane,
      });
    }
    return out.map((o) => ({
      ...o,
      count: lanes.length,
    }));
  });
}

function fitHeight() {
  const c = $("calendar");
  let room = innerHeight - c.getBoundingClientRect().top - 48;
  const weekMode =
    matchMedia("(min-width:701px)").matches ||
    c.classList.contains("show-week") ||
    screen;
  c.style.maxHeight = weekMode ? Math.max(260, room) + "px" : "none";
  hour = device.fit
    ? Math.max(34, Math.min(86, Math.floor((room - 50) / hours())))
    : 72;
  document.documentElement.style.setProperty("--hour", hour + "px");
  $("fit-btn").textContent = device.fit ? "화면 맞춤 ✓" : "화면 맞춤";
  $("fit-btn").setAttribute("aria-pressed", String(device.fit));
}

let draggingEvent = null;
const guide = document.createElement("div");
guide.className = "snap-guide";
guide.append(document.createElement("span"));
function dropTime(x, col) {
  const { duration, offset } = draggingEvent;
  const raw =
    START +
    ((x.clientY - col.getBoundingClientRect().top - offset) * 60) / hour;
  return Math.max(
    START,
    Math.min(Math.round(raw / 30) * 30, Math.floor((END - duration) / 30) * 30),
  );
}
function cardEvent(e, lane, count) {
  let start = Math.max(START, mins(e.start_time)),
    end = Math.min(END, mins(e.end_time));
  if (end <= start) return null;
  const px = ((end - start) * hour) / 60;
  const el = document.createElement("button");
  const available = Math.max(5, px - 2),
    font = Math.min(
      20,
      Math.max(10, (Number(e.font_size) || 14) * prefs.scale),
    );
  const outline = cardLayout(prefs.cardStyle) === "outline";
  let mode =
      available < 13
        ? "tiny"
        : available < 27
          ? "short"
          : available < Math.max(46, font * 2.85 + 8)
            ? "compact"
            : "roomy",
    outlineVars = "";
  if (outline) {
    const target = Math.min(22, font + 2),
      t = Math.max(10, target * 0.82),
      p = Math.max(11, target * 0.8),
      sum = (target + t + p) * 1.12;
    let tf = target,
      tm = t,
      pf = p,
      gap = 7,
      bottom = 7,
      stripPad = 2;
    const roomyMin = Math.ceil(sum + 34);
    const mediumMin = Math.ceil(Math.max(60, sum * 0.78 + 26));
    mode =
      available < 13
        ? "tiny"
        : available < 27
          ? "short"
          : available < mediumMin
            ? "compact"
            : available < roomyMin
              ? "outline-medium"
              : "roomy";
    if (mode === "outline-medium") {
      const scale = Math.min(1, (available - 26) / sum);
      tf *= scale;
      tm *= scale;
      pf *= scale;
    } else if (mode === "compact") {
      stripPad = available >= 44 ? 2 : 1;
      const minText = (Math.min(target, 12) + Math.min(t, 11)) * 1.12;
      gap = bottom = Math.max(
        1,
        Math.min(
          7,
          Math.floor((available - 4 - 2 * stripPad - 1 - minText) / 2),
        ),
      );
      const cap = Math.max(
        1,
        (available - 4 - 2 * stripPad - gap - bottom - 1) / 2.24,
      );
      tf = Math.min(target, cap);
      tm = Math.min(t, cap);
      pf = Math.min(p, cap);
    } else if (mode === "short") {
      const cap = (available - 5) / 1.12;
      tf = Math.min(target, 14, cap);
      pf = Math.min(p, 12, cap);
    } else mode === "tiny" && (pf = Math.min(10, available - 2));
    outlineVars = `--o-title:${tf}px;--o-time:${tm}px;--o-person:${pf}px;--o-gap:${gap}px;--o-bottom:${bottom}px;--o-strip-pad:${stripPad}px;`;
  }
  el.className = "event " + mode;
  el.style.cssText =
    paint(e) +
    `;top:${((start - START) * hour) / 60 + 1}px;height:${Math.max(5, px - 2)}px;left:calc(${(lane * 100) / count}% + 3px);width:calc(${100 / count}% - 6px);font-size:${font}px;--card-height:${available}px;${outlineVars}`;
  String(e.font_family).includes("Serif") &&
    (el.style.fontFamily = "'Noto Serif KR',serif");
  e.font_weight === "bold" && (el.style.fontWeight = "700");
  el.innerHTML = `<strong>${esc(e.title)}</strong><span class="time">${esc(shortTime(e.start_time))}${outline ? "–" : " – "}${esc(shortTime(e.end_time))}</span><span class="person"><span class="person-full">${esc(label(e.person_name))}</span><span class="person-abbr">${esc(e.person_name === "*" ? "전체" : label(e.person_name))}</span></span>`;
  el.setAttribute(
    "aria-label",
    `${e.title}, ${label(e.person_name)}, ${shortTime(e.start_time)}–${shortTime(e.end_time)}`,
  );
  el.title = `${e.title} · ${label(e.person_name)}\n${shortTime(e.start_time)}–${shortTime(e.end_time)}${e.location ? "\n" + e.location : ""}`;
  el.onclick = (x) => {
    x.stopPropagation();
    openEvent(e);
  };
  el.draggable = writable() && ready && !legacy && !screen;
  el.ondragstart = (x) => {
    if (!writable() || busy) return x.preventDefault();
    draggingEvent = {
      id: String(e.id),
      duration: mins(e.end_time) - mins(e.start_time),
      offset: x.clientY - el.getBoundingClientRect().top,
    };
    x.dataTransfer.setData("application/x-ourweek", String(e.id));
    x.dataTransfer.effectAllowed = "move";
    document.body.classList.add("dragging");
  };
  el.ondragend = () => {
    guide.remove();
    draggingEvent = null;
    document.body.classList.remove("dragging");
    document
      .querySelectorAll(".drop-target")
      .forEach((x) => x.classList.remove("drop-target"));
  };
  return el;
}

let renderedDay = null;

function renderGrid() {
  fitHeight();
  const d = device.today ? currentDay() : null;
  renderedDay = d;
  $("grid-header").innerHTML =
    '<div class="axis-title">TIME</div>' +
    DAYS.map(
      (x) =>
        `<div class="${x === d ? "today" : ""}">${x}요일${x === d ? '<span class="today-label">오늘</span>' : ""}</div>`,
    ).join("");
  const body = $("grid-body");
  body.innerHTML = "";
  const axis = document.createElement("div");
  axis.className = "axis";
  for (let h = START / 60; h <= END / 60; h++) {
    const t = document.createElement("span");
    t.className = "tick";
    t.style.top = (h - START / 60) * hour + "px";
    t.textContent = pad(h) + ":00";
    axis.append(t);
  }
  body.append(axis);
  const es = visible();
  for (const day of DAYS) {
    const col = document.createElement("div");
    col.className = "day-col " + (day === d ? "today" : "");
    col.dataset.day = day;
    for (let h = 0; h < hours(); h++) {
      const half = document.createElement("div");
      half.className = "half";
      half.style.top = (h + 0.5) * hour + "px";
      col.append(half);
    }
    // Click selects the half-hour cell, independently of the minute picker.
    const slot = (x) =>
      Math.min(
        END - 30,
        Math.max(
          START,
          START +
            30 *
              Math.floor(
                (2 * (x.clientY - col.getBoundingClientRect().top)) / hour,
              ),
        ),
      );
    col.onclick = (x) => {
      !ready ||
        legacy ||
        screen ||
        (x.target !== col && !x.target.classList.contains("half")) ||
        openEvent(null, day, slot(x));
    };
    col.ondragover = (x) => {
      if (!draggingEvent || !writable() || !ready || busy || screen) return;
      x.preventDefault();
      const start = dropTime(x, col);
      guide.style.top = ((start - START) * hour) / 60 + "px";
      guide.firstChild.textContent = time(start);
      if (guide.parentNode !== col) col.append(guide);
      col.classList.add("drop-target");
    };
    col.ondragleave = (x) => {
      if (col.contains(x.relatedTarget)) return;
      if (guide.parentNode === col) guide.remove();
      col.classList.remove("drop-target");
    };
    col.ondrop = (x) => {
      x.preventDefault();
      col.classList.remove("drop-target");
      document.body.classList.remove("dragging");
      guide.remove();
      if (
        !draggingEvent ||
        draggingEvent.id !== x.dataTransfer.getData("application/x-ourweek")
      )
        return;
      const start = dropTime(x, col),
        id = draggingEvent.id;
      draggingEvent = null;
      moveEvent(id, day, start);
    };
    for (const { e: e, lane: lane, count: count } of layout(
      es.filter((e) => e.day_of_week === day),
    )) {
      const el = cardEvent(e, lane, count);
      el && col.append(el);
    }
    body.append(col);
  }
  renderNow();
}

function renderNow() {
  document.querySelectorAll(".now-line").forEach((x) => x.remove());
  if (!device.today) return;
  const m = currentMin(),
    d = currentDay();
  if (!d || m < START || m >= END) return;
  const col = document.querySelector(`.day-col[data-day="${d}"]`);
  if (!col) return;
  const el = document.createElement("div");
  el.className = "now-line";
  el.style.top = ((m - START) * hour) / 60 + "px";
  el.innerHTML = `<span>${time(m)}</span>`;
  col.append(el);
}

function renderSummary() {
  $("summary").hidden = !device.summary;
  const d = currentDay(),
    m = currentMin(),
    today = visible()
      .filter((e) => e.day_of_week === d)
      .sort(sortEvents),
    running = today.filter(
      (e) => mins(e.start_time) <= m && mins(e.end_time) > m,
    ),
    next = today.filter((e) => mins(e.start_time) > m);
  const first = running.length
    ? running
    : next.filter((e) => mins(e.start_time) === mins(next[0]?.start_time));
  const desc = first.length
    ? first.map((e) => `${e.title} (${label(e.person_name)})`).join(" · ")
    : "오늘 남은 일정 없음";
  const detail = first.length
    ? first
        .map((e) => `${shortTime(e.start_time)}–${shortTime(e.end_time)}`)
        .filter((v, i, a) => a.indexOf(v) === i)
        .join(" · ")
    : "편안한 하루 보내세요";
  $("summary").innerHTML =
    `<div class="summary-title">${icon("clock")}<div><small>${d ? d + "요일" : "일요일"}</small><strong>오늘의 일정</strong></div></div><div class="summary-info"><small>전체 ${today.length}개 · 남은 ${today.filter((e) => mins(e.end_time) > m).length}개</small><strong>${running.length ? "진행 중" : next.length ? "다음 일정" : "일정 종료"} · ${esc(desc)}</strong><small>${esc(detail)}</small></div>`;
}

function renderMobile() {
  const m = $("mobile-list");
  m.innerHTML = `<div class="day-picker">${DAYS.map((d) => `<button data-day="${d}" aria-pressed="${d === mobileDay}">${d}</button>`).join("")}</div><div id="list-items"></div><button class="btn" id="mobile-add" data-write>＋ 새 일정 추가</button>`;
  m.querySelectorAll("[data-day]").forEach(
    (b) =>
      (b.onclick = () => {
        mobileDay = b.dataset.day;
        renderMobile();
      }),
  );
  const list = $("list-items"),
    es = visible()
      .filter((e) => e.day_of_week === mobileDay)
      .sort(sortEvents);
  es.length ||
    (list.innerHTML = '<div class="empty">등록된 일정이 없습니다.</div>');
  for (const e of es) {
    const b = document.createElement("button");
    b.className = "list-event";
    b.style.cssText = paint(e);
    b.style.fontSize = 14 * prefs.scale + "px";
    b.innerHTML = `<div class="ltime">${esc(shortTime(e.start_time))}<br>${esc(shortTime(e.end_time))}</div><div><strong>${esc(e.title)}</strong><small>${esc(label(e.person_name))}${e.location ? " · " + esc(e.location) : ""}</small></div>`;
    b.onclick = () => openEvent(e);
    list.append(b);
  }
  $("mobile-add").onclick = () => openEvent();
  setWritable();
}

function option(v, t = v) {
  return `<option value="${esc(v)}">${esc(t)}</option>`;
}

function fillTime(prefix, n) {
  const h = Math.floor(n / 60),
    m = n % 60;
  $(prefix + "-h").innerHTML = Array.from(
    {
      length: hours() + (prefix === "start" ? 0 : 1),
    },
    (_, i) => option(pad(START / 60 + i)),
  ).join("");
  (h < START / 60 || h > END / 60 || (prefix === "start" && h === END / 60)) &&
    $(prefix + "-h").insertAdjacentHTML("beforeend", option(pad(h)));
  $(prefix + "-h").value = pad(h);
  fillMinutes(prefix, m);
}

function fillMinutes(prefix, m = 0) {
  const end = $(prefix + "-h").value === pad(END / 60);
  let ms = end
    ? [0]
    : Array.from(
        {
          length: 60 / step,
        },
        (_, i) => i * step,
      );
  ms.includes(m) || end || (ms = [...ms, m].sort((a, b) => a - b));
  $(prefix + "-m").innerHTML = ms.map((v) => option(pad(v))).join("");
  $(prefix + "-m").value = pad(end ? 0 : m);
}

function selectedTime(p) {
  return Number($(p + "-h").value) * 60 + Number($(p + "-m").value);
}

function duration() {
  const s = selectedTime("start"),
    e = selectedTime("end");
  $("end-h").setCustomValidity(
    e > s ? "" : "종료 시간을 시작 시간보다 늦게 선택하세요.",
  );
  $("duration").textContent =
    e > s
      ? `소요 시간 ${Math.floor((e - s) / 60) ? Math.floor((e - s) / 60) + "시간 " : ""}${(e - s) % 60 ? ((e - s) % 60) + "분" : ""}`
      : "종료 시간은 시작 시간보다 늦어야 합니다.";
}

function chosenDays() {
  return [...$("day-options").querySelectorAll('[aria-pressed="true"]')].map(
    (b) => b.value,
  );
}
function setEventDays(event, day) {
  $("single-day").hidden = !event;
  $("multi-day").hidden = !!event;
  $("day-options").replaceChildren();
  const update = () => {
    const n = chosenDays().length;
    $("save-event").textContent = n > 1 ? n + "개 일정 저장" : "저장";
    $("save-event").disabled = !event && !n;
  };
  if (!event)
    for (const d of DAYS) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn";
      button.value = d;
      button.textContent = d;
      button.setAttribute("aria-label", d + "요일");
      button.setAttribute("aria-pressed", String(d === day));
      button.onclick = () => {
        button.setAttribute(
          "aria-pressed",
          String(button.getAttribute("aria-pressed") !== "true"),
        );
        update();
      };
      $("day-options").append(button);
    }
  update();
}

function openEvent(
  e = null,
  day = "",
  start = Math.max(START, Math.min(14 * 60, END - 60)),
) {
  if (!e && (!writable() || !ready || legacy || busy)) return;
  $("event-form")
    .querySelectorAll("input,select,textarea,.swatch")
    .forEach((x) => (x.disabled = !writable()));
  editing = e?.id ?? null;
  editPage = active;
  $("event-heading").textContent = writable()
    ? e
      ? "일정 상세 / 수정"
      : "새 일정"
    : "일정 상세";
  $("ev-title").value = e?.title || "";
  choose(e);
  setEventDays(e, day);
  $("ev-day").value = e?.day_of_week || day;
  fillTime("start", e ? mins(e.start_time) : start);
  fillTime("end", e ? mins(e.end_time) : Math.min(END, start + 60));
  $("ev-location").value = e?.location || "";
  $("ev-pickup").value = e?.pickup || "";
  $("ev-memo").value = e?.memo || "";
  $("ev-custom").checked = !!e?.use_custom_color;
  $("ev-color").value = hex(e?.color, personColor($("ev-person").value));
  $("ev-font").value = String(e?.font_family).includes("Serif")
    ? "serif"
    : "default";
  $("ev-size").value = String(e?.font_size || 14);
  $("ev-weight").value = e?.font_weight === "bold" ? "bold" : "normal";
  $("delete-event").hidden = !e;
  document.querySelector("#event-dialog details").open = false;
  duration();
  $("event-dialog").showModal();
  setWritable();
  if (!e && !chosenDays().length) $("save-event").disabled = true;
}

function payload() {
  return {
    page_id: editPage,
    title: $("ev-title").value.trim(),
    person_name: $("ev-person").value,
    day_of_week: $("ev-day").value,
    start_time: time(selectedTime("start")),
    end_time: time(selectedTime("end")),
    color: $("ev-custom").checked
      ? $("ev-color").value
      : hex(personColor($("ev-person").value)),
    use_custom_color: $("ev-custom").checked,
    font_size: Number($("ev-size").value),
    font_family:
      $("ev-font").value === "serif"
        ? "'Noto Serif KR', serif"
        : "'Inter', 'Noto Sans KR', sans-serif",
    font_weight: $("ev-weight").value,
    location: $("ev-location").value.trim(),
    pickup: $("ev-pickup").value.trim(),
    memo: $("ev-memo").value.trim(),
  };
}

$("event-form").onsubmit = (x) => {
  x.preventDefault();
  const p = payload(),
    s = mins(p.start_time),
    e = mins(p.end_time);
  if (!p.person_name) {
    $("selectedPeople").hidden = false;
    $("selectedPeople").textContent = "대상자를 선택하세요.";
    $("targets").querySelector("button")?.focus();
    return;
  }
  if (!p.title || s < START || e > END || s >= e)
    return toast("대상자, 제목, 시간을 확인하세요.");
  const id = editing;
  const days = id === null ? chosenDays() : [p.day_of_week];
  if (!days.length || days.some((day) => !DAYS.includes(day)))
    return alert("요일을 선택하세요.");
  perform(
    () => {
      if (id !== null)
        events = events.map((e) => (e.id === id ? { ...e, ...p } : e));
      else
        events.push(
          ...days.map((day) => ({ ...p, day_of_week: day, id: uid() })),
        );
    },
    $("event-dialog"),
    days.length > 1
      ? days.join("·") + " 일정을 저장했습니다."
      : "일정을 저장했습니다.",
  );
};

$("delete-event").onclick = () => {
  if (editing === null || !confirm("이 일정을 삭제하시겠습니까?")) return;
  const id = editing,
    old = {
      ...events.find((e) => e.id === id),
    };
  perform(
    async () => {
      events = events.filter((e) => e.id !== id);
    },
    $("event-dialog"),
    "일정을 삭제했습니다.",
    () => offerUndo(old),
  );
};

function moveEvent(id, day, start) {
  const e = events.find(
    (x) => String(x.id) === id && (x.page_id || DEFAULT_PAGE) === active,
  );
  if (!writable() || !e || screen) return;
  const dur = mins(e.end_time) - mins(e.start_time);
  if (dur <= 0 || dur > END - START) return;
  if (
    start % 30 ||
    start + dur > END ||
    (day === e.day_of_week && start === mins(e.start_time))
  )
    return;
  if (start < START) return;
  const old = {
      ...e,
    },
    p = {
      day_of_week: day,
      start_time: time(start),
      end_time: time(start + dur),
    };
  perform(
    async () => {
      Object.assign(e, p);
    },
    null,
    "일정을 이동했습니다.",
    () => offerUndo(old, p),
  );
}

function styleSample(style, colors, theme = "modern") {
  const dark = theme === "dark",
    panel = dark ? "#202a39" : theme === "warm" ? "#fffcf7" : "#fff";
  return `<div class="style-sample ${style}">${PEOPLE.slice(0, 3)
    .map((p) => {
      const c =
        style === "mono" ? "#666666" : hex(colors[p], DEFAULT_COLORS[p]);
      return `<i style="--sample-color:${c};--sample-bg:${mix(c, panel, 0.76)};--sample-panel:${panel};--sample-ink:${dark ? "#eef3fa" : "#26313e"}"></i>`;
    })
    .join("")}</div>`;
}

function renderCardOptions() {
  const { theme, cardStyle, colors } = draftPrefs;
  const grid = $("card-style-grid");
  const color = hex(colors[PEOPLE[0]], SWATCHES[0]);
  grid.dataset.palette = theme;
  grid.innerHTML = Object.entries(CARD_STYLES)
    .map(
      ([key, [title, desc]]) => `
    <button type="button" class="style-choice" data-card-key="${key}" aria-pressed="${cardStyle === key}">
    <span class="sample-grid" aria-hidden="true">
      <span class="sample-card" style="${paintColor(color, theme)}"><span class="sample-clock">14:00 – 15:00</span><b>독서 모임</b></span>
    </span>
    <strong>${title}</strong><small>${desc}</small></button>`,
    )
    .join("");
  for (const b of grid.querySelectorAll("button"))
    b.onclick = () => {
      draftPrefs.cardStyle = b.dataset.cardKey;
      for (const item of grid.children)
        item.setAttribute("aria-pressed", String(item === b));
    };
}
function renderThemeOptions() {
  const grid = $("theme-grid");
  grid.innerHTML = Object.entries(THEMES)
    .map(
      ([key, title]) => `
    <button type="button" class="theme-option" data-theme-key="${key}" aria-pressed="${draftPrefs.theme === key}">
    <span class="palette-sample" data-palette="${key}" aria-hidden="true"><i></i><i></i><i></i></span>
    ${title}</button>`,
    )
    .join("");
  for (const b of grid.children)
    b.onclick = () => {
      draftPrefs.theme = b.dataset.themeKey;
      for (const item of grid.children)
        item.setAttribute("aria-pressed", String(item === b));
      renderCardOptions();
    };
}

function renderColorSettings() {
  $("person-colors").innerHTML = "";
  for (const p of PEOPLE) {
    const r = document.createElement("div");
    r.className = "color-row";
    r.style.marginBottom = "8px";
    r.innerHTML = `<div class="group"><i class="dot" style="background:${hex(draftPrefs.colors[p])}"></i><strong>${esc(label(p))}</strong></div><div class="color-swatches">${SWATCHES.slice(
      0,
      5,
    )
      .map(
        (c) =>
          `<button type="button" class="swatch" style="background:${c}" data-color="${c}" aria-label="${c}" aria-pressed="${draftPrefs.colors[p] === c}"></button>`,
      )
      .join(
        "",
      )}</div><input type="color" value="${hex(draftPrefs.colors[p])}" aria-label="${esc(label(p))} 색상">`;
    r.querySelectorAll("[data-color]").forEach(
      (b) =>
        (b.onclick = () => {
          draftPrefs.colors[p] = b.dataset.color;
          renderColorSettings();
          renderCardOptions();
        }),
    );
    r.querySelector("input").onchange = (x) => {
      draftPrefs.colors[p] = x.target.value;
      renderColorSettings();
      renderCardOptions();
    };
    $("person-colors").append(r);
  }
}

$("settings-btn").onclick = () => {
  draftPrefs = {
    theme: prefs.theme,
    scale: prefs.scale,
    cardStyle: validCard(prefs.cardStyle),
    colors: {
      ...prefs.colors,
    },
  };
  $("security").textContent = "비밀번호 변경";
  renderThemeOptions();
  renderCardOptions();
  renderColorSettings();
  $("scale").value = String(prefs.scale);
  $("scale").onchange = () => (draftPrefs.scale = Number($("scale").value));
  $("fit-setting").checked = device.fit;
  $("show-summary-setting").checked = device.summary;
  $("show-today-setting").checked = !!device.today;
  $("settings-hint").textContent = "저장하면 이 브라우저에만 적용됩니다.";
  $("settings-dialog").showModal();
};

function openPage(mode) {
  $("remove-page").hidden = mode !== "rename" || pages.length < 2;
  if (!writable() || !ready || legacy || busy) return;
  pageMode = mode;
  $("page-heading").textContent =
    mode === "create"
      ? "새 스케줄 만들기"
      : mode === "import"
        ? "기존 일정 불러오기"
        : "스케줄 관리";
  $("page-name-field").hidden = mode === "import";
  $("page-name").required = mode !== "import";
  $("page-name").value =
    (mode === "rename" && pages.find((p) => p.id === active)?.name) || "";
  $("page-tools").hidden = mode !== "rename";
  $("order").hidden = mode !== "rename";
  $("order").innerHTML = pages
    .map((p, i) => option(String(i), String(i + 1) + "번째"))
    .join("");
  $("order").value = pages.findIndex((p) => p.id === active);
  $("copy-section").hidden = mode === "rename";
  $("copy-source").innerHTML =
    option("", "불러오지 않음") +
    pages
      .filter((p) => mode === "create" || p.id !== active)
      .map((p) => option(p.id, p.name))
      .join("");
  $("copy-source").value = "";
  $("copy-controls").hidden = true;
  $("copy-list").innerHTML = "";
  $("save-page").textContent =
    mode === "create" ? "만들기" : mode === "import" ? "불러오기" : "이름 저장";
  $("page-dialog").open || $("page-dialog").showModal();
}

$("page-menu").onclick = () => openPage("rename");

$("import-mode").onclick = () => openPage("import");

let copyRows = [];
$("copy-source").onchange = async () => {
  const p = $("copy-source").value;
  $("copy-list").replaceChildren();
  copyRows = [];
  if (p)
    try {
      const result = await readBoard(p);
      if ($("copy-source").value !== p) return;
      copyRows = result.doc.events;
    } catch (e) {
      alert(e.message);
      return;
    }
  $("copy-controls").hidden = !p;
  $("copy-all").checked = true;
  $("copy-list").innerHTML =
    copyRows
      .filter((e) => (e.page_id || DEFAULT_PAGE) === p)
      .sort(
        (a, b) =>
          DAYS.indexOf(a.day_of_week) - DAYS.indexOf(b.day_of_week) ||
          sortEvents(a, b),
      )
      .map(
        (e) =>
          `<label class="copy-item"><input type="checkbox" data-copy="${esc(e.id)}" checked><span>${esc(e.title)} <small>${esc(label(e.person_name))}</small></span><small>${esc(e.day_of_week)} ${esc(shortTime(e.start_time))}</small></label>`,
      )
      .join("") || '<p class="hint">복사할 일정이 없습니다.</p>';
};

$("copy-all").onchange = (x) =>
  $("copy-list")
    .querySelectorAll("input")
    .forEach((b) => (b.checked = x.target.checked));

$("copy-list").onchange = () => {
  $("copy-all").checked = [...$("copy-list").querySelectorAll("input")].every(
    (b) => b.checked,
  );
};

const copyFields = [
  "title",
  "person_name",
  "day_of_week",
  "start_time",
  "end_time",
  "color",
  "font_size",
  "font_family",
  "font_weight",
  "use_custom_color",
  "location",
  "pickup",
  "memo",
];

function copyEvent(e, p) {
  return Object.fromEntries([
    ["page_id", p],
    ...copyFields.filter((k) => e[k] !== void 0).map((k) => [k, e[k]]),
  ]);
}

function signature(e) {
  return JSON.stringify([
    e.title,
    e.person_name,
    e.day_of_week,
    shortTime(e.start_time),
    shortTime(e.end_time),
  ]);
}

$("page-form").onsubmit = (x) => {
  x.preventDefault();
  const mode = pageMode,
    name = $("page-name").value.trim(),
    source = $("copy-source").value,
    ids = [...$("copy-list").querySelectorAll("input:checked")].map(
      (b) => b.dataset.copy,
    ),
    selected = copyRows.filter(
      (e) =>
        String(e.page_id || DEFAULT_PAGE) === source &&
        ids.includes(String(e.id)),
    );
  if (mode !== "import" && !name) return toast("스케줄 이름을 입력하세요.");
  if (mode === "import" && !selected.length)
    return toast("불러올 일정을 선택하세요.");
  if (
    mode !== "import" &&
    pages.some((p) => p.name === name && (mode === "create" || p.id !== active))
  )
    return toast("같은 이름의 스케줄이 이미 있습니다.");
  const target = active;
  perform(
    async () => {
      if (mode === "rename") {
        const page = pages.find((p) => p.id === target);
        page.name = name;
        pages.splice(pages.indexOf(page), 1);
        pages.splice(+$("order").value, 0, page);
      } else if (mode === "create") {
        let newId;
        newId = uid();
        pages.push({
          id: newId,
          name: name,
        });
        events.push(
          ...selected.map((e) => ({
            ...copyEvent(e, newId),
            id: uid(),
          })),
        );
        active = newId;
        writeLocal(demo ? "ow2-demo-active" : "ow2-active", active);
      } else {
        const sigs = new Set(
          events.filter((e) => e.page_id === target).map(signature),
        );
        const rows = selected
          .filter((e) => {
            const s = signature(e);
            if (sigs.has(s)) return false;
            sigs.add(s);
            return true;
          })
          .map((e) => copyEvent(e, target));
        events.push(
          ...rows.map((e) => ({
            ...e,
            id: uid(),
          })),
        );
      }
    },
    $("page-dialog"),
    mode === "create"
      ? "새 스케줄을 만들었습니다."
      : mode === "rename"
        ? "스케줄 이름을 변경했습니다."
        : "일정을 불러왔습니다. (동일 일정 제외)",
  );
};

$("fit-btn").onclick = () => {
  device.fit = !device.fit;
  writeLocal(demo ? "ow2-demo-device-v21" : "ow2-device-v21", device);
  renderGrid();
};

function syncView() {
  const mobile = matchMedia("(max-width:700px)").matches;
  const c = $("calendar");
  c.classList.toggle("show-week", mobile && viewWeek);
  c.classList.toggle("desktop-list", !mobile && viewWeek);
  $("view-btn").textContent = mobile
    ? viewWeek
      ? "요일별 보기"
      : "주간 보기"
    : viewWeek
      ? "주간 보기"
      : "요일별 보기";
}

$("view-btn").onclick = () => {
  viewWeek = !viewWeek;
  writeLocal("view", viewWeek);
  syncView();
  renderGrid();
};

function screenUI() {
  document.querySelector(".brand p").textContent =
    (screen && pages.find((p) => p.id === active)?.name) || "Weekly Schedule";
  document.body.classList.toggle("screen-mode", screen);
  $("fullscreen-btn").innerHTML = icon(screen ? "exit" : "full");
  $("fullscreen-btn").title = screen ? "전체 화면 종료" : "전체 화면";
  renderGrid();
}

$("fullscreen-btn").onclick = async () => {
  if (screen) {
    screen = false;
    if (document.fullscreenElement)
      try {
        await document.exitFullscreen();
      } catch {}
    screenUI();
  } else {
    screen = true;
    screenUI();
    try {
      await document.documentElement.requestFullscreen();
    } catch {}
  }
};

document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement && screen) {
    screen = false;
    screenUI();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && screen && !document.fullscreenElement) {
    screen = false;
    screenUI();
  }
});

$("brand-icon").innerHTML = icon("calendar");

$("settings-btn").innerHTML = icon("settings");

$("fullscreen-btn").innerHTML = icon("full");

$("add-btn").insertAdjacentHTML("afterbegin", icon("plus"));

$("add-btn").onclick = () => openEvent();

$("ev-day").innerHTML = DAYS.map((d) => option(d, d + "요일")).join("");

$("ev-size").innerHTML = [12, 13, 14, 15, 16]
  .map((n) => option(n, n + "px"))
  .join("");

$("ev-swatches").innerHTML = SWATCHES.map(
  (c) =>
    `<button type="button" class="swatch" style="background:${c}" data-color="${c}" aria-label="${c}"></button>`,
).join("");

$("ev-swatches")
  .querySelectorAll("button")
  .forEach(
    (b) =>
      (b.onclick = () => {
        $("ev-color").value = b.dataset.color;
        $("ev-custom").checked = true;
      }),
  );

$("ev-color").oninput = () => ($("ev-custom").checked = true);

$("ev-person").onchange = () => {
  $("ev-custom").checked ||
    ($("ev-color").value = hex(personColor($("ev-person").value)));
};

for (const p of ["start", "end"]) {
  $(p + "-h").onchange = () => {
    const m = Number($(p + "-m").value);
    fillMinutes(p, m);
    duration();
  };
  $(p + "-m").onchange = duration;
}

document
  .querySelectorAll("[data-close]")
  .forEach((b) => (b.onclick = () => b.closest("dialog").close()));

let resizeTimer;

window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    syncView();
    renderGrid();
  }, 100);
});

setInterval(() => {
  renderNow();
  renderSummary();
  device.today && renderedDay !== currentDay() && renderGrid();
}, 3e4);

syncView();

startBoard();

const printKey = demo ? "ow2-demo-print-layout" : "ow2-print-layout";

const paperKey = demo ? "ow2-demo-paper-style" : "ow2-paper-style";

const validPaper = (v) => (Object.hasOwn(PAPER_STYLES, v) ? v : "outline");

let paperStyle = validPaper(readLocal(paperKey, "outline")),
  draftPaper = paperStyle;

function renderPaperOptions() {
  $("paper-style-grid").innerHTML = Object.entries(PAPER_STYLES)
    .map(
      ([k, t]) =>
        `<button type="button" class="style-choice" data-paper-key="${k}" aria-pressed="${draftPaper === k}">${styleSample(k === "modern" ? "filled" : k, prefs.colors)}<strong>${t[0]}</strong><small>${t[1]}</small></button>`,
    )
    .join("");
  $("paper-style-grid")
    .querySelectorAll("button")
    .forEach(
      (b) =>
        (b.onclick = () => {
          draftPaper = b.dataset.paperKey;
          renderPaperOptions();
        }),
    );
}

let printMode =
  readLocal(printKey, "single") === "double" ? "double" : "single";

function setPrintMode(mode) {
  printMode = mode === "double" ? "double" : "single";
  $("print-page-size").textContent =
    "@page{size:A4 " +
    (printMode === "double" ? "portrait" : "landscape") +
    ";margin:8mm}";
}

function buildPrintSheet() {
  setPrintMode(printMode);
  const root = $("print-sheet");
  root.replaceChildren();
  root.dataset.paper = paperStyle;
  const list = visible();
  const groups =
    printMode === "double" && DAYS.length > 1
      ? [
          DAYS.slice(0, Math.ceil(DAYS.length / 2)),
          DAYS.slice(Math.ceil(DAYS.length / 2)),
        ]
      : [DAYS];
  groups.forEach((days, i) => {
    const right = printMode === "double" && i === 1,
      page = document.createElement("section");
    page.className =
      "p-page" +
      (printMode === "double" ? " portrait" : "") +
      (right ? " axis-right" : "");
    page.style.setProperty("--days", days.length);
    const head = document.createElement("div");
    head.className = "p-grid p-head";
    const dayHead = days.map((d) => `<div>${d}요일</div>`).join("");
    head.innerHTML = right
      ? dayHead + "<div>시간</div>"
      : "<div>시간</div>" + dayHead;
    page.append(head);
    const body = document.createElement("div");
    body.className = "p-grid p-body";
    const axis = document.createElement("div");
    axis.className = "p-axis";
    for (let h = START / 60; h <= END / 60; h++) {
      const el = document.createElement("span");
      el.className = "p-tick";
      el.style.top = ((h - START / 60) / hours()) * 100 + "%";
      el.textContent = pad(h) + ":00";
      axis.append(el);
    }
    right || body.append(axis);
    for (const day of days) {
      const col = document.createElement("div");
      col.className = "p-col";
      for (let h = 0; h < hours(); h++)
        for (const half of [false, true]) {
          if (!half && h === 0) continue;
          const line = document.createElement("div");
          line.className = half ? "p-half" : "p-hour";
          line.style.top = ((h + (half ? 0.5 : 0)) / hours()) * 100 + "%";
          col.append(line);
        }
      for (const { e: e, lane: lane, count: count } of layout(
        list.filter((x) => x.day_of_week === day),
      )) {
        const start = Math.max(START, mins(e.start_time)),
          end = Math.min(END, mins(e.end_time));
        if (end <= start) continue;
        const duration = end - start,
          portrait = printMode === "double",
          card = document.createElement("div");
        card.className =
          "p-card" +
          (count > 1 ? " narrow" : "") +
          (duration < 25
            ? " tiny"
            : duration < (portrait ? 45 : 50)
              ? " short"
              : "");
        if (paperStyle === "outline") {
          const mm = (duration * (portrait ? 265 : 182)) / (END - START) - 0.6;
          card.className =
            "p-card" +
            (count > 1 ? " narrow" : "") +
            (mm < 3.2
              ? " tiny micro"
              : mm < (portrait ? 9 : 6.9)
                ? " tiny"
                : mm < (portrait ? 18 : 13.9)
                  ? " comp"
                  : mm < (portrait ? 23 : 17)
                    ? " medium"
                    : "");
        }
        const c =
          e.use_custom_color || legacy
            ? hex(e.color)
            : hex(
                personColor(e.person_name),
                DEFAULT_COLORS[e.person_name] || "#818b9d",
              );
        const bg = mix(c, "#ffffff", 0.79),
          fg = mix(c, "#172333", 0.72);
        card.style.cssText = `--event-accent:${c};--event-bg:${bg};--event-fg:${fg};top:calc(${((start - START) / (END - START)) * 100}% + .3mm);height:calc(${(duration / (END - START)) * 100}% - .6mm);left:calc(${(lane / count) * 100}% + .5mm);width:calc(${100 / count}% - 1mm)`;
        const person = label(e.person_name);
        card.innerHTML = `<div class="p-title">${esc(e.title)}</div><div class="p-time">${esc(shortTime(e.start_time))}–${esc(shortTime(e.end_time))}</div><div class="p-person">${esc(person)}</div>`;
        paperStyle === "outline" &&
          count > 1 &&
          (card.querySelector(".p-time").style.fontSize =
            Math.min(portrait ? 10 : 8, (portrait ? 21 : 16) / count) + "pt");
        col.append(card);
      }
      body.append(col);
    }
    right && body.append(axis);
    page.append(body);
    root.append(page);
  });
}

setPrintMode(printMode);

$("print-btn").onclick = () => {
  if (!ready) {
    toast("스케줄을 불러온 후 인쇄해 주세요.");
    return;
  }
  if (screen) return;
  const name = pages.find((p) => p.id === active)?.name || "기본 스케줄";
  $("print-scope").textContent =
    name + " · " + (filter === "all" ? "전체 일정" : filter + " 일정");
  $("print-form").querySelector(`input[value="${printMode}"]`).checked = true;
  draftPaper = paperStyle;
  renderPaperOptions();
  $("print-dialog").showModal();
};

$("print-form").onsubmit = (e) => {
  e.preventDefault();
  const choice = new FormData(e.currentTarget).get("print-layout");
  setPrintMode(choice);
  writeLocal(printKey, printMode);
  paperStyle = validPaper(draftPaper);
  writeLocal(paperKey, paperStyle);
  $("print-dialog").close();
  buildPrintSheet();
  window.print();
};

window.addEventListener("beforeprint", buildPrintSheet);
