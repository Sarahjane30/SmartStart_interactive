/* Kiosk shell: front page → Waters story → front page. Nobody signs in, and an abandoned visit
   resets itself. `/?idle=60` changes how many quiet seconds count as abandoned. */

(function () {
  const machine = window.watersMachine;
  const attract = window.attract;
  const story = document.getElementById("wm");

  const IDLE = Math.max(10, Number(new URLSearchParams(location.search).get("idle")) || 75);
  const FILM_FACTOR = 2; // films have long watch-only stretches
  const COUNTDOWN = 15;
  const RETRY_MS = 3000;

  const prompt = document.getElementById("still-there");
  const count = prompt.querySelector(".kk-idle-count");
  const keep = prompt.querySelector("button");

  let playing = false;
  let quiet = 0;
  let left = 0;

  function backToStart() {
    playing = false;
    dismiss();
    attract.show();
  }

  function dismiss() {
    quiet = 0;
    prompt.hidden = true;
  }

  function ask() {
    left = COUNTDOWN;
    count.textContent = left;
    prompt.hidden = false;
    keep.focus({ preventScroll: true });
  }

  attract.onStart(() => {
    playing = true;
    quiet = 0;
    machine.open({ onClose: backToStart });
  });

  setInterval(() => {
    if (!playing) return;
    if (!prompt.hidden) {
      left -= 1;
      count.textContent = left;
      if (left <= 0) machine.close();
      return;
    }
    if (story.classList.contains("is-opening")) return; // the prologue plays by itself and moves on
    quiet += 1;
    if (quiet >= IDLE * (story.classList.contains("is-ride") ? FILM_FACTOR : 1)) ask();
  }, 1000);

  // Browsers re-send mouse moves when the page changes under a still cursor; only real movement counts.
  let mouseAt = "";
  const active = (e) => {
    if (e.type === "pointermove") {
      const at = `${e.screenX},${e.screenY}`;
      if (at === mouseAt) return;
      mouseAt = at;
    }
    if (prompt.hidden) quiet = 0;
  };
  ["pointerdown", "pointermove", "touchmove", "wheel"].forEach((type) =>
    window.addEventListener(type, active, { capture: true, passive: true })
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (prompt.hidden) {
        quiet = 0;
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      dismiss();
    },
    true
  );
  prompt.addEventListener("click", dismiss);

  window.addEventListener("contextmenu", (e) => e.preventDefault());

  async function ready() {
    try {
      await machine.load();
      attract.setReady(true);
    } catch (err) {
      console.error(err);
      setTimeout(ready, RETRY_MS);
    }
  }

  attract.setReady(false);
  attract.show();
  ready();
})();
