const config = window.OUR_ROOM_CONFIG || {};
const params = new URLSearchParams(window.location.search);
const roomId = sanitizeRoom(params.get("room") || config.roomId || "our-room");
const storageKey = `our-room:${roomId}`;

const startDate = new Date("2024-12-17T00:00:00+08:00");
const today = new Date();
const dayMs = 24 * 60 * 60 * 1000;
const daysTogether = Math.max(1, Math.floor((today - startDate) / dayMs) + 1);

const defaultState = {
  notes: [
    { id: "note-seed-1", text: "想你这件事，比天气预报还准。", createdAt: "2024-12-17T08:00:00.000Z" },
    { id: "note-seed-2", text: "下次见面要抱久一点。", createdAt: "2024-12-17T08:01:00.000Z" },
    { id: "note-seed-3", text: "今天也在认真喜欢你。", createdAt: "2024-12-17T08:02:00.000Z" }
  ],
  wishes: [
    { id: "wish-photos", text: "拍一组春天照片", done: true },
    { id: "wish-cook", text: "一起学一道拿手菜", done: false },
    { id: "wish-sunrise", text: "在陌生城市看日出", done: false },
    { id: "wish-book", text: "写一本只给彼此看的小书", done: false }
  ],
  plans: [
    { id: "plan-0523", date: "05.23", title: "海边散步", detail: "买两杯冰饮，等天慢慢变蓝。" },
    { id: "plan-0601", date: "06.01", title: "做一次双人晚餐", detail: "菜单：番茄牛腩、青柠气泡水、饭后电影。" },
    { id: "plan-0712", date: "07.12", title: "短途旅行", detail: "只带一个小箱子和很多拍立得相纸。" }
  ]
};

let state = loadLocalState();
let supabase = null;
let cloudReady = false;

const daysNode = document.getElementById("daysTogether");
const syncStatus = document.getElementById("syncStatus");
const roomName = document.getElementById("roomName");
const copyShareLink = document.getElementById("copyShareLink");
const themeToggle = document.getElementById("themeToggle");
const moodText = document.getElementById("moodText");
const nextPlanText = document.getElementById("nextPlanText");
const letterInput = document.getElementById("letterInput");
const charCount = document.getElementById("charCount");
const noteWall = document.getElementById("noteWall");
const letterForm = document.getElementById("letterForm");
const wishBoard = document.getElementById("wishBoard");
const dateList = document.getElementById("dateList");
const planForm = document.getElementById("planForm");

daysNode.textContent = daysTogether;
roomName.textContent = `房间：${roomId}`;

renderAll();
connectCloud();

themeToggle.addEventListener("click", () => {
  document.body.classList.toggle("night");
});

const moods = ["想马上见你", "今天很想牵手", "适合一起散步", "想听你说话"];
let moodIndex = 0;
moodText.addEventListener("click", (event) => {
  moodIndex = (moodIndex + 1) % moods.length;
  event.currentTarget.textContent = moods[moodIndex];
});

copyShareLink.addEventListener("click", async () => {
  const url = new URL(window.location.href);
  url.searchParams.set("room", roomId);
  await navigator.clipboard.writeText(url.href);
  copyShareLink.textContent = "已复制";
  setTimeout(() => {
    copyShareLink.textContent = "复制共享链接";
  }, 1400);
});

letterInput.addEventListener("input", () => {
  charCount.textContent = `${letterInput.value.length} / 80`;
});

letterForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = letterInput.value.trim();

  if (!text) {
    letterInput.focus();
    return;
  }

  const note = {
    id: `note-${Date.now()}`,
    text,
    createdAt: new Date().toISOString()
  };

  state.notes.unshift(note);
  letterInput.value = "";
  charCount.textContent = "0 / 80";
  persistLocal();
  renderNotes();
  await saveCloudItem("note", note.id, note);
});

planForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const date = document.getElementById("planDate").value.trim();
  const title = document.getElementById("planTitle").value.trim();
  const detail = document.getElementById("planDetail").value.trim();

  if (!date || !title) {
    document.getElementById(!date ? "planDate" : "planTitle").focus();
    return;
  }

  const plan = {
    id: `plan-${Date.now()}`,
    date,
    title,
    detail: detail || "等我们一起补上细节。"
  };

  state.plans.push(plan);
  planForm.reset();
  persistLocal();
  renderPlans();
  await saveCloudItem("plan", plan.id, plan);
});

function renderAll() {
  renderNotes();
  renderWishes();
  renderPlans();
}

function renderNotes() {
  noteWall.innerHTML = "";
  state.notes
    .slice()
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .forEach((note) => {
      const article = document.createElement("article");
      article.textContent = note.text;
      noteWall.append(article);
    });
}

function renderWishes() {
  wishBoard.innerHTML = "";
  state.wishes.forEach((wish) => {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = Boolean(wish.done);
    input.addEventListener("change", async () => {
      wish.done = input.checked;
      persistLocal();
      await saveCloudItem("wish", wish.id, wish);
    });
    label.append(input, document.createTextNode(` ${wish.text}`));
    wishBoard.append(label);
  });
}

function renderPlans() {
  dateList.innerHTML = "";
  state.plans.forEach((plan) => {
    const article = document.createElement("article");
    const time = document.createElement("time");
    const content = document.createElement("div");
    const title = document.createElement("h3");
    const detail = document.createElement("p");
    const remove = document.createElement("button");

    time.textContent = plan.date;
    title.textContent = plan.title;
    detail.textContent = plan.detail;
    remove.className = "text-button";
    remove.type = "button";
    remove.textContent = "完成";
    remove.addEventListener("click", async () => {
      state.plans = state.plans.filter((item) => item.id !== plan.id);
      persistLocal();
      renderPlans();
      await deleteCloudItem("plan", plan.id);
    });

    content.append(title, detail, remove);
    article.append(time, content);
    dateList.append(article);
  });

  nextPlanText.textContent = state.plans[0]?.title || "写一个新的约会计划";
}

function loadLocalState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved) {
      return {
        notes: saved.notes || defaultState.notes,
        wishes: saved.wishes || defaultState.wishes,
        plans: saved.plans || defaultState.plans
      };
    }
  } catch {
    // Fall through to defaults.
  }

  return structuredClone(defaultState);
}

function persistLocal() {
  localStorage.setItem(storageKey, JSON.stringify(state));
}

function sanitizeRoom(value) {
  return String(value)
    .trim()
    .replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, "-")
    .slice(0, 80) || "our-room";
}

async function connectCloud() {
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    setSyncStatus("离线保存");
    return;
  }

  try {
    const createClient = await loadSupabaseClient();
    supabase = createClient(config.supabaseUrl, config.supabaseAnonKey);
    cloudReady = true;
    setSyncStatus("云同步中");
    await hydrateFromCloud();
    subscribeToCloud();
  } catch (error) {
    console.warn("Cloud sync unavailable", error);
    cloudReady = false;
    setSyncStatus("离线保存");
  }
}

function loadSupabaseClient() {
  return new Promise((resolve, reject) => {
    if (window.supabase?.createClient) {
      resolve(window.supabase.createClient);
      return;
    }

    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
    script.onload = () => {
      if (window.supabase?.createClient) {
        resolve(window.supabase.createClient);
      } else {
        reject(new Error("Supabase client did not load"));
      }
    };
    script.onerror = () => reject(new Error("Supabase client failed to load"));
    document.head.append(script);
  });
}

async function hydrateFromCloud() {
  if (!cloudReady) return;

  const { data, error } = await supabase
    .from("couple_space_items")
    .select("item_type,item_key,content,created_at,updated_at")
    .eq("room_id", roomId)
    .order("updated_at", { ascending: true });

  if (error) {
    setSyncStatus("同步失败");
    return;
  }

  if (data.length === 0) {
    await seedCloud();
    return;
  }

  mergeRows(data);
  persistLocal();
  renderAll();
  setSyncStatus("已同步");
}

async function seedCloud() {
  const rows = [
    ...state.notes.map((item) => rowFor("note", item.id, item)),
    ...state.wishes.map((item) => rowFor("wish", item.id, item)),
    ...state.plans.map((item) => rowFor("plan", item.id, item))
  ];
  await supabase.from("couple_space_items").upsert(rows, { onConflict: "room_id,item_type,item_key" });
  setSyncStatus("已同步");
}

function subscribeToCloud() {
  supabase
    .channel(`room-${roomId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "couple_space_items", filter: `room_id=eq.${roomId}` },
      async () => {
        await hydrateFromCloud();
      }
    )
    .subscribe();
}

function mergeRows(rows) {
  const next = structuredClone(defaultState);
  const notes = [];
  const wishes = new Map(next.wishes.map((item) => [item.id, item]));
  const plans = new Map(next.plans.map((item) => [item.id, item]));

  rows.forEach((row) => {
    if (row.item_type === "note") notes.push(row.content);
    if (row.item_type === "wish") wishes.set(row.item_key, row.content);
    if (row.item_type === "plan") plans.set(row.item_key, row.content);
  });

  next.notes = notes.length ? notes : next.notes;
  next.wishes = [...wishes.values()];
  next.plans = [...plans.values()];
  state = next;
}

async function saveCloudItem(type, key, content) {
  if (!cloudReady) return;
  setSyncStatus("保存中");
  const { error } = await supabase
    .from("couple_space_items")
    .upsert(rowFor(type, key, content), { onConflict: "room_id,item_type,item_key" });
  setSyncStatus(error ? "同步失败" : "已同步");
}

async function deleteCloudItem(type, key) {
  if (!cloudReady) return;
  setSyncStatus("保存中");
  const { error } = await supabase
    .from("couple_space_items")
    .delete()
    .eq("room_id", roomId)
    .eq("item_type", type)
    .eq("item_key", key);
  setSyncStatus(error ? "同步失败" : "已同步");
}

function rowFor(type, key, content) {
  return {
    room_id: roomId,
    item_type: type,
    item_key: key,
    content,
    updated_at: new Date().toISOString()
  };
}

function setSyncStatus(text) {
  syncStatus.textContent = text;
  syncStatus.dataset.state = text;
}
