/* IRA sign-in — picks the synthetic joiner the desktop companion speaks to. */

const portalState = {
  role: "INTERN",
  joiners: [],
};

function showError(msg) {
  const box = document.getElementById("portal-error");
  box.hidden = false;
  box.textContent = msg;
}

function showSignedIn(name) {
  const note = document.getElementById("signed-in");
  note.hidden = !name;
  note.textContent = name ? `Signed in as ${name}. Go back to IRA to start chatting.` : "";
  document.getElementById("sign-out-btn").hidden = !name;
}

async function fetchJSON(path, options = {}) {
  const res = await fetch(path, options);
  if (!res.ok) {
    let detail = `${path} → ${res.status}`;
    try {
      const body = await res.json();
      if (body?.detail) detail = typeof body.detail === "string" ? body.detail : detail;
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  return res.json();
}

function syncRoleButtons() {
  document.querySelectorAll(".role-login-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.role === portalState.role);
  });
}

function populateEmployeeSelect() {
  const select = document.getElementById("employee-select");
  const rows = portalState.joiners.filter(
    (j) => String(j.role_type).toUpperCase() === portalState.role
  );
  if (!rows.length) {
    select.innerHTML = `<option value="">No ${portalState.role} profiles</option>`;
    return;
  }
  select.innerHTML = rows
    .map(
      (j) =>
        `<option value="${esc(j.id)}">${esc(j.name)} · ${esc(j.department)} · mgr ${esc(j.manager_name)}</option>`
    )
    .join("");
}

function esc(v) {
  return String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function loadJoiners() {
  portalState.joiners = await fetchJSON("/api/joiners");
  syncRoleButtons();
  populateEmployeeSelect();
}

function wire() {
  document.querySelectorAll(".role-login-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      portalState.role = btn.dataset.role;
      syncRoleButtons();
      populateEmployeeSelect();
    });
  });

  document.getElementById("employee-enter").addEventListener("click", async () => {
    const select = document.getElementById("employee-select");
    const id = select.value;
    if (!id) {
      showError("Pick a synthetic profile first.");
      return;
    }
    const joiner = portalState.joiners.find((j) => j.id === id);
    if (!joiner) {
      showError("Selected profile was not found.");
      return;
    }
    try {
      await fetchJSON("/api/ira/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employee_id: joiner.id,
          employee_name: joiner.name,
          department: joiner.department,
          role_type: String(joiner.role_type).toUpperCase(),
        }),
      });
      document.getElementById("portal-error").hidden = true;
      showSignedIn(joiner.name);
    } catch (err) {
      showError(`Could not sign in: ${err.message}`);
    }
  });

  document.getElementById("sign-out-btn").addEventListener("click", async () => {
    try {
      await fetchJSON("/api/ira/session", { method: "DELETE" });
      showSignedIn(null);
    } catch (err) {
      showError(`Could not sign out: ${err.message}`);
    }
  });

  fetchJSON("/api/ira/session")
    .then((s) => showSignedIn(s.active ? s.session.employee_name : null))
    .catch(() => {});

  loadJoiners().catch((err) => {
    showError(`Could not load synthetic joiners: ${err.message}`);
  });
}

wire();
countUpAll(document.querySelector(".visual-stats"));
