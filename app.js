const { supabaseUrl, supabaseKey } = window.LAUNDRY_CONFIG;
const shared = Boolean(supabaseUrl && supabaseKey);
const storageKey = "hostel-laundry-v1";
const machines = document.querySelector("#machines");
const availability = document.querySelector("#availability");
const feedback = document.querySelector("#feedback");
const template = document.querySelector("#machine-template");
const account = document.querySelector("#account");
const signIn = document.querySelector("#sign-in");
const signUp = document.querySelector("#sign-up");
const resetRequest = document.querySelector("#reset-request");
const resetPassword = document.querySelector("#reset-password");
const signedIn = document.querySelector("#signed-in");
const accountName = document.querySelector("#account-name");
const accountFeedback = document.querySelector("#account-feedback");
const cards = new Map();
const turnNotice = document.querySelector("#turn-notice");
const turnAlerts = document.querySelector("#turn-alerts");
const notifiedTurns = new Map();
let notificationWorker;
let client;
let session;
let state;
let clockOffset = 0;
let refreshing = false;
let updating = false;
let sessionVersion = 0;
let updateVersion = 0;
let passwordRecovery = false;

document.querySelector("#mode").textContent = shared
  ? "Shared laundry room · Status refreshes every 5 seconds."
  : "Demo mode · Status is saved in this browser. Accounts and waitlists require a shared connection.";

for (let id = 1; id <= 3; id += 1) {
  const card = template.content.firstElementChild.cloneNode(true);
  card.querySelector("h3").textContent = `Machine ${id}`;
  card.querySelector(".durations").setAttribute("aria-label", `Set occupied time for machine ${id}`);
  card.querySelector(".release").setAttribute("aria-label", `Mark machine ${id} as free`);
  card.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    updateMachine(id, button.dataset.action || "start", Number(button.dataset.minutes || 0));
  });
  machines.append(card);
  cards.set(id, card);
}

function render() {
  let free = 0;
  const now = Date.now() + clockOffset;
  const turns = [];
  for (const [id, card] of cards) {
    const row = state?.[id];
    const remaining = Math.max(0, Date.parse(row?.ends_at) - now || 0);
    const busy = remaining > 0;
    const queued = Boolean(row?.queue_count);
    const position = row?.my_position;
    const canAct = !shared || Boolean(session);
    const reserved = !busy && queued;
    const claimRemaining = Date.parse(row?.claim_until) - now;
    const yourTurn = reserved && position === 1 && claimRemaining > 0;
    const canStart = canAct && !busy && (!reserved || yourTurn);
    if (yourTurn) {
      turns.push(id);
      notifyTurn(id, row.claim_until);
    } else if (row && position !== 1) {
      notifiedTurns.delete(id);
    }
    if (row && !busy && !reserved) free += 1;

    card.dataset.busy = busy;
    card.querySelector(".badge").textContent = !row ? "Unknown" : busy ? "Occupied" : reserved ? "Reserved" : "Free";
    const detail = card.querySelector(".detail");
    detail.hidden = !row;
    detail.textContent = busy
      ? `${row?.occupied_by_name ? `In use by ${row.occupied_by_name} · ` : ""}${Math.ceil(remaining / 60000)} min left`
      : yourTurn ? `Your turn · Start within ${formatTime(claimRemaining)}`
      : canStart ? "Mark as occupied for"
      : reserved ? "Reserved for the next person" : "Sign in to start a wash";
    card.querySelector(".durations").hidden = !row || !canStart;
    card.querySelector(".release").hidden = !busy || !canAct || !row?.mine;
    const extendWindow = canAct && busy && row?.mine && remaining <= 5 * 60000;
    card.querySelector(".extend").hidden = !extendWindow;

    const queueInfo = card.querySelector(".queue-info");
    queueInfo.hidden = !shared || !row || (!busy && !queued);
    const waiting = row?.queue_names?.length
      ? `Waiting: ${row.queue_names.join(", ")}`
      : queued ? `${row.queue_count} waiting` : "";
    queueInfo.textContent = position
      ? `You’re #${position} on the waitlist${waiting ? ` · ${waiting}` : ""}`
      : waiting || (canAct ? "" : "Sign in to join the waitlist");

    const queueAction = card.querySelector(".queue-action");
    queueAction.hidden = !shared || !canAct || (!busy && !reserved) || (busy && row?.mine);
    queueAction.dataset.action = position ? "leave" : "join";
    queueAction.textContent = position ? "Leave waitlist" : "Join waitlist";
    queueAction.setAttribute("aria-label", `${queueAction.textContent} for machine ${id}`);
    for (const button of card.querySelectorAll("button")) button.disabled = !row || updating;
  }
  const notice = turns.length
    ? `Your turn on ${turns.length === 1 ? "machine" : "machines"} ${turns.join(", ")}. Start before the countdown ends.`
    : "";
  turnNotice.hidden = !notice;
  if (turnNotice.textContent !== notice) turnNotice.textContent = notice;
  availability.textContent = state ? `${free} of 3 free` : "Status unavailable";
}

function formatTime(milliseconds) {
  const seconds = Math.ceil(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function notifyTurn(id, deadline) {
  if (!notificationWorker || Notification.permission !== "granted" || notifiedTurns.get(id) === deadline) return;
  notifiedTurns.set(id, deadline);
  notificationWorker.showNotification(`Your turn on machine ${id}`, {
    body: "Open the laundry room to start your wash before the reservation ends.",
    tag: `laundry-turn-${id}`,
  }).catch(() => notifiedTurns.delete(id));
}

async function connectAlerts() {
  await navigator.serviceWorker.register("./notifications.js");
  notificationWorker = await navigator.serviceWorker.ready;
  turnAlerts.hidden = true;
  render();
}

if ("Notification" in window && "serviceWorker" in navigator) {
  turnAlerts.hidden = Notification.permission !== "default";
  if (shared && Notification.permission === "granted") {
    connectAlerts().catch(() => {});
  }
  turnAlerts.addEventListener("click", async () => {
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        await connectAlerts();
        accountFeedback.textContent = "Turn alerts are on while this site is open.";
      } else if (permission === "denied") {
        turnAlerts.hidden = true;
        accountFeedback.textContent = "Browser alerts are blocked. Turn notices will still appear here.";
      }
    } catch {
      accountFeedback.textContent = "Browser alerts are unavailable. Turn notices will still appear here.";
    }
  });
}

function readLocal() {
  const data = JSON.parse(localStorage.getItem(storageKey) || "{}");
  return Object.fromEntries([...cards.keys()].map((id) => [id, { ends_at: data[id], mine: true }]));
}

async function refresh() {
  if (refreshing || updating || (shared && !client)) return;
  refreshing = true;
  const version = sessionVersion;
  const currentUpdate = updateVersion;
  try {
    if (shared) {
      const started = Date.now();
      const { data, error } = await client.rpc("laundry_status");
      if (version !== sessionVersion || currentUpdate !== updateVersion) return;
      if (error || data?.machines?.length !== 3) throw new Error("Machine data is unavailable.");
      clockOffset = Date.parse(data.server_time) - (started + Date.now()) / 2;
      state = Object.fromEntries(data.machines.map((row) => [row.id, row]));
    } else {
      state = readLocal();
    }
    if (feedback.dataset.connection) {
      feedback.textContent = "";
      delete feedback.dataset.connection;
    }
  } catch {
    feedback.textContent = "Couldn’t refresh machine status. Trying again shortly.";
    feedback.dataset.connection = "true";
  } finally {
    refreshing = false;
    render();
    if (version !== sessionVersion || currentUpdate !== updateVersion) refresh();
  }
}

async function updateMachine(id, action, minutes) {
  if (!state || updating || (shared && !session)) return;
  updating = true;
  updateVersion += 1;
  feedback.textContent = "";
  delete feedback.dataset.connection;
  render();
  try {
    if (shared) {
      const { error } = await client.rpc("laundry_update", {
        machine_id: id, action, duration_minutes: minutes || null,
      });
      if (error) throw new Error(error.message);
    } else {
      const latest = JSON.parse(localStorage.getItem(storageKey) || "{}");
      if (action === "start") {
        if (Date.parse(latest[id]) > Date.now()) throw new Error("This machine is already occupied.");
        latest[id] = new Date(Date.now() + minutes * 60000).toISOString();
      } else if (action === "extend") {
        const end = Date.parse(latest[id]);
        if (!end || end <= Date.now() || end - Date.now() > 5 * 60000) {
          throw new Error("The extension window has not opened.");
        }
        latest[id] = new Date(end + 10 * 60000).toISOString();
      } else if (action === "release") {
        latest[id] = null;
      }
      localStorage.setItem(storageKey, JSON.stringify(latest));
    }
  } catch (error) {
    feedback.textContent = error.message || `Couldn’t update machine ${id}. Please try again.`;
  } finally {
    updating = false;
    refresh();
    render();
  }
}

function showView(view) {
  signIn.hidden = view !== "sign-in";
  signUp.hidden = view !== "sign-up";
  resetRequest.hidden = view !== "reset-request";
  resetPassword.hidden = view !== "reset-password";
  signedIn.hidden = view !== "signed-in";
}

function redirectUrl() {
  return `${window.location.origin}${window.location.pathname}`;
}

function displayName(user) {
  return user?.user_metadata?.display_name || "Resident";
}

function validEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function passwordProblem(value) {
  if (value.length < 8) return "Use a password of at least 8 characters.";
  if (new TextEncoder().encode(value).length > 72) return "Use a password of at most 72 characters.";
  return "";
}

function authErrorMessage(error) {
  switch (error?.code) {
    case "invalid_credentials": return "Check your email and password.";
    case "email_not_confirmed": return "Check your email to confirm your account, then sign in.";
    case "user_already_exists":
    case "email_exists": return "An account with this email already exists. Try signing in.";
    case "weak_password": return "Use a stronger password of at least 8 characters.";
    case "email_address_invalid": return "Enter a valid email address.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit": return "Too many requests. Wait a few minutes and try again.";
    case "signup_disabled": return "New sign-ups are currently unavailable.";
    default: return error?.message || "Couldn’t complete that request. Please try again.";
  }
}

async function connect() {
  account.hidden = false;
  accountFeedback.textContent = "Connecting to accounts…";
  try {
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.95.3/+esm");
    client = createClient(supabaseUrl, supabaseKey);
    client.auth.onAuthStateChange((event, nextSession) => {
      const changed = event === "INITIAL_SESSION" || session?.user.id !== nextSession?.user.id;
      session = nextSession;
      if (event === "PASSWORD_RECOVERY") passwordRecovery = true;
      accountName.textContent = displayName(session?.user);
      if (session) {
        showView(passwordRecovery ? "reset-password" : "signed-in");
      } else {
        passwordRecovery = false;
        showView("sign-in");
      }
      if (changed) {
        accountFeedback.textContent = "";
        sessionVersion += 1;
        notifiedTurns.clear();
        state = null;
        render();
        setTimeout(refresh, 0);
      }
    });
  } catch {
    accountFeedback.textContent = "Couldn’t connect to accounts. Reload the page to try again.";
  }
}

for (const [trigger, view] of [
  ["#show-sign-up", "sign-up"],
  ["#show-sign-in", "sign-in"],
  ["#reset-request-cancel", "sign-in"],
]) {
  document.querySelector(trigger).addEventListener("click", () => {
    accountFeedback.textContent = "";
    showView(view);
  });
}

document.querySelector("#forgot-password").addEventListener("click", () => {
  accountFeedback.textContent = "";
  document.querySelector("#reset-email").value = signIn.querySelector("#sign-in-email").value.trim();
  showView("reset-request");
});

signIn.addEventListener("submit", async (event) => {
  event.preventDefault();
  const emailInput = signIn.querySelector("#sign-in-email");
  const password = signIn.querySelector("#sign-in-password");
  const email = emailInput.value.trim();
  if (!validEmail(email)) {
    accountFeedback.textContent = "Enter a valid email address.";
    emailInput.focus();
    return;
  }
  const problem = passwordProblem(password.value);
  if (problem) {
    accountFeedback.textContent = problem;
    password.focus();
    return;
  }
  const buttons = signIn.querySelectorAll("button");
  for (const button of buttons) button.disabled = true;
  accountFeedback.textContent = "Signing in…";
  try {
    const { error } = await client.auth.signInWithPassword({ email, password: password.value });
    if (error) throw error;
    password.value = "";
    accountFeedback.textContent = "";
  } catch (error) {
    accountFeedback.textContent = authErrorMessage(error);
  } finally {
    for (const button of buttons) button.disabled = false;
  }
});

signUp.addEventListener("submit", async (event) => {
  event.preventDefault();
  const nameInput = signUp.querySelector("#sign-up-name");
  const emailInput = signUp.querySelector("#sign-up-email");
  const password = signUp.querySelector("#sign-up-password");
  const display = nameInput.value.replace(/\s+/g, " ").trim();
  const email = emailInput.value.trim();
  if (display.length < 2 || display.length > 40) {
    accountFeedback.textContent = "Enter the name you want shown on the dashboard (2–40 characters).";
    nameInput.focus();
    return;
  }
  if (!validEmail(email)) {
    accountFeedback.textContent = "Enter a valid email address.";
    emailInput.focus();
    return;
  }
  const problem = passwordProblem(password.value);
  if (problem) {
    accountFeedback.textContent = problem;
    password.focus();
    return;
  }
  const buttons = signUp.querySelectorAll("button");
  for (const button of buttons) button.disabled = true;
  accountFeedback.textContent = "Creating your account…";
  try {
    const { data, error } = await client.auth.signUp({
      email,
      password: password.value,
      options: { data: { display_name: display }, emailRedirectTo: redirectUrl() },
    });
    if (error) throw error;
    if (data.user && data.user.identities && data.user.identities.length === 0) {
      accountFeedback.textContent = authErrorMessage({ code: "user_already_exists" });
      return;
    }
    password.value = "";
    if (data.session) {
      accountFeedback.textContent = "";
    } else {
      signUp.reset();
      signIn.querySelector("#sign-in-email").value = email;
      showView("sign-in");
      accountFeedback.textContent = "Check your email to confirm your account, then sign in.";
    }
  } catch (error) {
    accountFeedback.textContent = authErrorMessage(error);
  } finally {
    for (const button of buttons) button.disabled = false;
  }
});

resetRequest.addEventListener("submit", async (event) => {
  event.preventDefault();
  const emailInput = resetRequest.querySelector("#reset-email");
  const email = emailInput.value.trim();
  if (!validEmail(email)) {
    accountFeedback.textContent = "Enter a valid email address.";
    emailInput.focus();
    return;
  }
  const buttons = resetRequest.querySelectorAll("button");
  for (const button of buttons) button.disabled = true;
  accountFeedback.textContent = "Sending reset link…";
  try {
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: redirectUrl() });
    if (error) throw error;
    accountFeedback.textContent = "If an account exists for that email, we’ve sent a reset link.";
  } catch (error) {
    accountFeedback.textContent = authErrorMessage(error);
  } finally {
    for (const button of buttons) button.disabled = false;
  }
});

resetPassword.addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = resetPassword.querySelector("#new-password");
  const confirm = resetPassword.querySelector("#confirm-password");
  const problem = passwordProblem(password.value);
  if (problem) {
    accountFeedback.textContent = problem;
    password.focus();
    return;
  }
  if (password.value !== confirm.value) {
    accountFeedback.textContent = "The passwords don’t match.";
    confirm.focus();
    return;
  }
  const buttons = resetPassword.querySelectorAll("button");
  for (const button of buttons) button.disabled = true;
  accountFeedback.textContent = "Updating password…";
  try {
    const { error } = await client.auth.updateUser({ password: password.value });
    if (error) throw error;
    passwordRecovery = false;
    resetPassword.reset();
    showView("signed-in");
    accountFeedback.textContent = "Password updated. You’re signed in.";
  } catch (error) {
    accountFeedback.textContent = authErrorMessage(error);
  } finally {
    for (const button of buttons) button.disabled = false;
  }
});

document.querySelector("#reset-password-cancel").addEventListener("click", async () => {
  try {
    await client.auth.signOut({ scope: "local" });
  } catch {
    // The recovery session ends either way.
  }
  passwordRecovery = false;
  accountFeedback.textContent = "";
  showView("sign-in");
});

document.querySelector("#sign-out").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) accountFeedback.textContent = error.message;
  } catch {
    accountFeedback.textContent = "Couldn’t sign out. Please try again.";
  } finally {
    button.disabled = false;
  }
});

window.addEventListener("storage", (event) => {
  if (!shared && (event.key === storageKey || event.key === null)) refresh();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refresh();
});
render();
if (shared) connect();
else refresh();
setInterval(refresh, 5000);
setInterval(render, 1000);
