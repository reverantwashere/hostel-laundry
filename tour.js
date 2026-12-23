const steps = [
  {
    title: "Check machine availability",
    text: "All four machines are free. This page refreshes every five seconds.",
    card: { badge: "Free", detail: "Free", showDurations: false, showRelease: false, queueInfo: "" },
  },
  {
    title: "Create an account and sign in",
    text: "Create an account with your name, email, and a password, or sign in with your email and password.",
    card: { badge: "Free", detail: "Sign in to start a wash", showDurations: false, showRelease: false, queueInfo: "" },
  },
  {
    title: "Select a 15, 30 or 45-minute wash",
    text: "Choose 15, 30, or 45 minutes for the wash.",
    card: { badge: "Free", detail: "Choose 15, 30, or 45 minutes", showDurations: true, showRelease: false, queueInfo: "" },
  },
  {
    title: "Understanding an occupied machine and its countdown",
    text: "The machine is occupied and the timer is counting down.",
    card: { badge: "Occupied", detail: "3 min left", showDurations: false, showRelease: true, queueInfo: "" },
  },
  {
    title: "Joining a waitlist",
    text: "If a machine is busy, join its waitlist.",
    card: { badge: "Reserved", detail: "Reserved for the next person", showDurations: false, showRelease: false, queueInfo: "1 waiting" },
  },
  {
    title: "Understanding queue positions",
    text: "The waitlist shows your position; the first person has priority.",
    card: { badge: "Reserved", detail: "You’re #1 on the waitlist", showDurations: false, showRelease: false, queueInfo: "You’re #1 of 2" },
  },
  {
    title: "Receiving a reservation",
    text: "You have received a reservation. You have seven minutes to reach the machine, load clothes and start washing.",
    card: { badge: "Reserved", detail: "Your turn · Start within 07:00", showDurations: false, showRelease: false, queueInfo: "" },
  },
  {
    title: "Having seven minutes to reach the machine, load clothes and start washing",
    text: "The reservation window is seven minutes: reach the machine, load clothes and start washing.",
    card: { badge: "Reserved", detail: "Your turn · Start within 07:00", showDurations: false, showRelease: false, queueInfo: "" },
  },
  {
    title: "Missing a reservation and automatic handoff to the next resident",
    text: "If you miss the reservation, the machine is handed to the next resident automatically.",
    card: { badge: "Free", detail: "Machine is free", showDurations: false, showRelease: false, queueInfo: "" },
  },
  {
    title: "Reservation expiry when nobody else is waiting",
    text: "When nobody else is waiting, the machine simply becomes free.",
    card: { badge: "Free", detail: "Machine is free", showDurations: false, showRelease: false, queueInfo: "" },
  },
  {
    title: "Leaving a waitlist",
    text: "You can leave the waitlist at any time.",
    card: { badge: "Free", detail: "Free", showDurations: false, showRelease: false, queueInfo: "" },
  },
  {
    title: "Ending a wash early",
    text: "End the wash early if you finish before the timer expires.",
    card: { badge: "Free", detail: "Machine is free", showDurations: false, showRelease: false, queueInfo: "" },
  },
  {
    title: "Enabling browser notifications",
    text: "You can enable browser notifications for turn alerts while the site is open.",
    card: { badge: "Free", detail: "Browser notifications on", showDurations: false, showRelease: false, queueInfo: "" },
  },
  {
    title: "Guest versus authenticated resident permissions",
    text: "Guests see only availability and queue counts; signed-in residents see names.",
    card: { badge: "Free", detail: "Names visible only when signed in", showDurations: false, showRelease: false, queueInfo: "" },
  },
];

let currentStep = 0;

function renderTourCard(config) {
  const template = document.querySelector("#machine-template");
  const card = template.content.firstElementChild.cloneNode(true);
  card.querySelector("h3").textContent = "Machine 1";
  card.querySelector(".badge").textContent = config.badge;
  card.querySelector(".detail").textContent = config.detail;
  card.querySelector(".durations").hidden = !config.showDurations;
  card.querySelector(".release").hidden = !config.showRelease;
  const queueInfo = card.querySelector(".queue-info");
  queueInfo.hidden = !config.queueInfo;
  queueInfo.textContent = config.queueInfo;
  const queueAction = card.querySelector(".queue-action");
  queueAction.hidden = true;
  return card;
}

function showStep(index) {
  const step = steps[index];
  const stage = document.querySelector("#tour-stage");
  stage.innerHTML = "";
  const card = renderTourCard(step.card);
  stage.appendChild(card);
  document.querySelector("#tour-text").textContent = step.text;
  document.querySelector("#tour-title").textContent = step.title;
  document.querySelector("#tour-progress").textContent = `Step ${index + 1} of ${steps.length}`;
}

function openTour() {
  const tour = document.querySelector("#tour");
  if (tour.hidden) {
    tour.hidden = false;
    showStep(0);
  } else {
    tour.hidden = true;
  }
}

function goNext() {
  if (currentStep < steps.length - 1) {
    currentStep += 1;
    showStep(currentStep);
  }
}

function goBack() {
  if (currentStep > 0) {
    currentStep -= 1;
    showStep(currentStep);
  }
}

function goSkip() {
  if (currentStep < steps.length - 1) {
    currentStep += 1;
    showStep(currentStep);
  }
}

function goRestart() {
  currentStep = 0;
  showStep(0);
}

function goFinish() {
  const tour = document.querySelector("#tour");
  tour.hidden = true;
}

document.querySelector("#tour-open").addEventListener("click", openTour);
document.querySelector("#tour-next").addEventListener("click", goNext);
document.querySelector("#tour-back").addEventListener("click", goBack);
document.querySelector("#tour-skip").addEventListener("click", goSkip);
document.querySelector("#tour-restart").addEventListener("click", goRestart);
document.querySelector("#tour-finish").addEventListener("click", goFinish);
showStep(0);
