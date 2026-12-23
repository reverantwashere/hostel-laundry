const { supabaseUrl, supabaseKey } = window.LAUNDRY_CONFIG;
const shared = Boolean(supabaseUrl && supabaseKey);
const storageKey = "hostel-laundry-v1";
const machines = document.querySelector("#machines");
const availability = document.querySelector("#availability");
const feedback = document.querySelector("#feedback");
const template = document.querySelector("#machine-template");
const cards = new Map();
const pending = new Set();
let state = null;
let refreshing = false;

document.querySelector("#mode").textContent = shared
  ? "Shared laundry room · Status refreshes every 5 seconds."
  : "Demo mode · Status is saved in this browser.";

for (let id = 1; id <= 4; id += 1) {
  const card = template.content.firstElementChild.cloneNode(true);
  card.querySelector("h3").textContent = `Machine ${id}`;
  card.querySelector(".durations").setAttribute("aria-label", `Set occupied time for machine ${id}`);
  card.querySelector(".release").setAttribute("aria-label", `Mark machine ${id} as free`);
  card.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (button) updateMachine(id, Number(button.dataset.minutes || 0));
  });
  machines.append(card);
  cards.set(id, card);
}

function render() {
  let free = 0;
  const now = Date.now();
  for (const [id, card] of cards) {
    const remaining = state ? Math.max(0, Date.parse(state[id]) - now || 0) : 0;
    const busy = remaining > 0;
    if (!busy) free += 1;
    card.dataset.busy = busy;
    card.querySelector(".badge").textContent = state ? (busy ? "Occupied" : "Free") : "Unknown";
    card.querySelector(".detail").textContent = busy
      ? `${Math.ceil(remaining / 60000)} min left`
      : "Mark as occupied for";
    card.querySelector(".durations").hidden = busy;
    card.querySelector(".release").hidden = !busy;
    for (const button of card.querySelectorAll("button")) {
      button.disabled = !state || pending.has(id);
    }
  }
  availability.textContent = state ? `${free} of 4 free` : "Status unavailable";
}

async function api(path, body) {
  const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/${path}`, {
    method: body ? "POST" : "GET",
    headers: { apikey: supabaseKey, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error("Unable to reach the laundry room database.");
  return response.json();
}

function readLocal() {
  return JSON.parse(localStorage.getItem(storageKey) || "{}");
}

async function refresh() {
  if (refreshing || pending.size) return;
  refreshing = true;
  try {
    if (shared) {
      const rows = await api("laundry_machines?select=id,ends_at");
      if (rows.length !== 4) throw new Error("Machine data is incomplete.");
      if (pending.size) return;
      state = Object.fromEntries(rows.map(({ id, ends_at }) => [id, ends_at]));
    } else {
      state = readLocal();
    }
    if (feedback.dataset.connection) {
      feedback.textContent = "";
      delete feedback.dataset.connection;
    }
  } catch {
    state = null;
    feedback.textContent = "Couldn’t load machine status. Trying again shortly.";
    feedback.dataset.connection = "true";
  } finally {
    refreshing = false;
    render();
  }
}

async function updateMachine(id, minutes) {
  if (!state || pending.has(id)) return;
  const expected = state[id] ?? null;
  pending.add(id);
  feedback.textContent = "";
  delete feedback.dataset.connection;
  render();

  try {
    if (shared) {
      const row = await api("rpc/set_laundry_machine", {
        machine_id: id, duration_minutes: minutes, expected_end: expected,
      });
      state[id] = row.ends_at;
      if (!row.changed) feedback.textContent = `Machine ${id} was already updated. Check its current status.`;
    } else {
      const latest = readLocal();
      if ((latest[id] ?? null) !== expected) {
        feedback.textContent = `Machine ${id} was already updated. Check its current status.`;
      } else {
        latest[id] = minutes ? new Date(Date.now() + minutes * 60000).toISOString() : null;
        localStorage.setItem(storageKey, JSON.stringify(latest));
      }
      state = latest;
    }
  } catch {
    feedback.textContent = `Couldn’t update machine ${id}. Please try again.`;
  } finally {
    pending.delete(id);
    render();
  }
}

window.addEventListener("storage", (event) => {
  if (!shared && (event.key === storageKey || event.key === null)) refresh();
});
refresh();
setInterval(refresh, 5000);
setInterval(render, 1000);
