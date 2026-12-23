/* SmartStart — What is Waters? (employee experience is Waters-only) */

const session = requireEmployeeSession();

const state = {
  employeeId: session?.employeeId || null,
  employeeName: session?.employeeName || "",
};

function showError(msg) {
  const box = document.getElementById("load-error");
  if (!box) return;
  box.hidden = false;
  box.textContent = msg;
  const boot = document.getElementById("waters-boot-msg");
  if (boot) boot.textContent = "Couldn’t open Waters.";
}

function openWaters() {
  if (!window.watersMachine) {
    showError("Waters experience failed to load.");
    return;
  }
  window.watersMachine.open({
    employeeId: state.employeeId,
    onClose: () => exitToPortal(),
  });
}

function boot() {
  if (!session) return;
  document.getElementById("sign-out-btn")?.addEventListener("click", exitToPortal);
  window.history.replaceState(
    {},
    "",
    `/employee?id=${encodeURIComponent(state.employeeId)}`
  );
  // Let the Waters scripts finish wiring, then open full-screen.
  requestAnimationFrame(() => {
    try {
      openWaters();
    } catch (err) {
      console.error(err);
      showError(err.message || "Failed to open Waters.");
    }
  });
}

boot();
