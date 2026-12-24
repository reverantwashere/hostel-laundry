const steps = [
  {
    label: "Washing machines",
    target: "#machines",
    text: "The dashboard shows the three washing machines. Each machine shows as Free, Occupied, or Reserved.",
  },
  {
    label: "Sign in",
    target: "#account",
    text: "Sign in or create an account with your name, email, and a password.",
  },
  {
    label: "Timer setup",
    target: "#machines .durations",
    text: "Choose 15, 30, or 45 minutes for a wash.",
  },
  {
    label: "Waitlist",
    target: "#machines .queue-info",
    text: "The waitlist shows positions and who is waiting.",
  },
  {
    label: "Time",
    target: "#machines .detail",
    text: "An occupied machine shows a countdown to the end time.",
  },
  {
    label: "Reservation",
    target: "#turn-notice",
    text: "Your turn appears when you are first in line, with a countdown to the reservation end.",
  },
];

let currentStep = 0;

function revealHidden(node) {
  node.querySelectorAll('[hidden]').forEach((el) => el.removeAttribute("hidden"));
}

function cloneTarget(selector) {
  const target = document.querySelector(selector);
  if (!target) return null;
  const clone = target.cloneNode(true);
  revealHidden(clone);
  return clone;
}

function showStep(index) {
  const step = steps[index];
  const stage = document.querySelector("#tour-stage");
  stage.innerHTML = "";
  const clone = cloneTarget(step.target);
  if (clone) stage.appendChild(clone);
  document.querySelector("#tour-text").textContent = step.text;
  document.querySelector("#tour-title").textContent = step.label;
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
