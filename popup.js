/* ============================================================
   TabDock v2.0.0 — Popup Logic
   ============================================================ */

/* ---------------- DOM REFERENCES ---------------- */

const totalSessionsEl = document.getElementById("totalSessions");
const totalTabsEl = document.getElementById("totalTabs");
const saveSessionBtn = document.getElementById("saveSessionBtn");
const sessionsList = document.getElementById("sessionsList");
const searchInput = document.getElementById("searchInput");
const sessionNameInput = document.getElementById("sessionName");
const closeTabsCheckbox = document.getElementById("closeTabsCheckbox");
const skipDuplicatesCheckbox = document.getElementById("skipDuplicatesCheckbox");
const statusDiv = document.getElementById("status");
const folderNameInput = document.getElementById("folderNameInput");
const createFolderBtn = document.getElementById("createFolderBtn");
const folderFilters = document.getElementById("folderFilters");
const foldersList = document.getElementById("foldersList");
const exportDataBtn = document.getElementById("exportDataBtn");
const importDataBtn = document.getElementById("importDataBtn");
const importFileInput = document.getElementById("importFileInput");

/* ---------------- CONSTANTS ---------------- */

const EXTENSION_VERSION = "2.0.0";

/* ---------------- STATE ---------------- */

let activeFolderFilter = "all";

/* ---------------- STORAGE HELPERS ---------------- */

function getStorage(keys) {
  return new Promise((resolve) => {
    chrome.storage.local.get(keys, resolve);
  });
}

function setStorage(data) {
  return new Promise((resolve) => {
    chrome.storage.local.set(data, resolve);
  });
}

/* ---------------- STORAGE MIGRATION ---------------- */

async function migrateStorage() {
  const result = await getStorage(["sessions", "folders", "workspaces"]);
  let sessions = result.sessions || [];
  let needsSave = false;

  sessions = sessions.map((session) => {
    const migrated = { ...session };

    if (migrated.notes === undefined) {
      migrated.notes = "";
      needsSave = true;
    }

    if (migrated.folderId === undefined) {
      migrated.folderId = null;
      needsSave = true;
    }

    return migrated;
  });

  const folders = result.folders || [];

  if (needsSave || result.folders === undefined) {
    await setStorage({ sessions, folders });
  }

  if (result.workspaces !== undefined) {
    await new Promise((resolve) => {
      chrome.storage.local.remove("workspaces", resolve);
    });
  }

  const { settings } = await getStorage(["settings"]);
  if (!settings) {
    await setStorage({ settings: getDefaultSettings() });
  }
}

/* ---------------- UTILITY HELPERS ---------------- */

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function getHostname(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function getTimeAgo(dateString) {
  const now = new Date();
  const created = new Date(dateString);
  const seconds = Math.floor((now - created) / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30);

  if (seconds < 60) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (hours < 24) return `${hours} hour${hours > 1 ? "s" : ""} ago`;
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  if (weeks < 5) return `${weeks} week${weeks > 1 ? "s" : ""} ago`;

  return `${months} month${months > 1 ? "s" : ""} ago`;
}

function buildUrlPreview(urls, limit = 4) {
  const preview = urls
    .slice(0, limit)
    .map((url) => escapeHtml(getHostname(url)))
    .join("<br>");

  if (urls.length > limit) {
    return `${preview}<br>+${urls.length - limit} more`;
  }

  return preview;
}

function showStatus(message) {
  statusDiv.textContent = message;

  setTimeout(() => {
    statusDiv.textContent = "";
  }, 3000);
}

function sortSessions(sessions) {
  return [...sessions].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    return 0;
  });
}

function findFolderName(folders, folderId) {
  if (!folderId) return null;
  const folder = folders.find((f) => f.id === folderId);
  return folder ? folder.name : null;
}

function getDefaultSettings() {
  return {
    closeTabsAfterParking: false,
    skipDuplicates: true
  };
}

function applySettings(settings) {
  const resolved = settings || getDefaultSettings();
  closeTabsCheckbox.checked = resolved.closeTabsAfterParking;
  skipDuplicatesCheckbox.checked = resolved.skipDuplicates;
}

function downloadJsonFile(data, filename) {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function getBackupFilename() {
  const date = new Date().toISOString().slice(0, 10);
  return `tabdock-backup-${date}.json`;
}

function validateBackupData(data) {
  if (!data || typeof data !== "object") {
    return { valid: false, error: "Incompatible backup format" };
  }

  if (!Array.isArray(data.sessions) || !Array.isArray(data.folders)) {
    return { valid: false, error: "Incompatible backup format" };
  }

  try {
    for (const session of data.sessions) {
      if (
        typeof session.id !== "number" ||
        typeof session.name !== "string" ||
        !Array.isArray(session.tabs)
      ) {
        return { valid: false, error: "Incompatible backup format" };
      }

      for (const tab of session.tabs) {
        if (typeof tab.url !== "string") {
          return { valid: false, error: "Incompatible backup format" };
        }
      }
    }

    for (const folder of data.folders) {
      if (
        typeof folder.id !== "number" ||
        typeof folder.name !== "string"
      ) {
        return { valid: false, error: "Incompatible backup format" };
      }
    }

    const sessions = data.sessions.map((session) => ({
      id: session.id,
      name: session.name,
      pinned: Boolean(session.pinned),
      notes: typeof session.notes === "string" ? session.notes : "",
      folderId: session.folderId ?? null,
      createdAt: session.createdAt || new Date().toISOString(),
      tabs: session.tabs.map((tab) => ({
        title: typeof tab.title === "string" ? tab.title : "",
        url: tab.url
      }))
    }));

    const folders = data.folders.map((folder) => ({
      id: folder.id,
      name: folder.name
    }));

    const settings = {
      closeTabsAfterParking: Boolean(data.settings?.closeTabsAfterParking),
      skipDuplicates: data.settings?.skipDuplicates !== false
    };

    return { valid: true, sessions, folders, settings };
  } catch {
    return { valid: false, error: "Unable to import backup" };
  }
}

/* ---------------- INIT ---------------- */

async function init() {
  await migrateStorage();
  await loadSettings();

  saveSessionBtn.addEventListener("click", saveCurrentSession);
  searchInput.addEventListener("input", renderAll);
  createFolderBtn.addEventListener("click", createFolder);
  exportDataBtn.addEventListener("click", exportData);
  importDataBtn.addEventListener("click", () => importFileInput.click());
  importFileInput.addEventListener("change", handleImportFile);

  closeTabsCheckbox.addEventListener("change", saveSettings);
  skipDuplicatesCheckbox.addEventListener("change", saveSettings);

  folderNameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") createFolder();
  });

  renderAll();
}

async function loadSettings() {
  const { settings } = await getStorage(["settings"]);
  applySettings(settings);
}

async function saveSettings() {
  await setStorage({
    settings: {
      closeTabsAfterParking: closeTabsCheckbox.checked,
      skipDuplicates: skipDuplicatesCheckbox.checked
    }
  });
}

/* ---------------- RENDER ALL ---------------- */

async function renderAll() {
  const { sessions, folders } = await getStorage([
    "sessions",
    "folders"
  ]);

  updateStats(sessions);
  renderFolderFilters(folders, sessions);
  renderFoldersList(folders);
  renderSessions(sessions, folders);
}

function updateStats(sessions) {
  const totalTabs = sessions.reduce(
    (sum, session) => sum + session.tabs.length,
    0
  );

  totalSessionsEl.textContent = sessions.length;
  totalTabsEl.textContent = totalTabs;
}

/* ============================================================
   SESSIONS
   ============================================================ */

async function saveCurrentSession() {
  const customName = sessionNameInput.value.trim();
  const tabs = await chrome.tabs.query({});

  const session = {
    id: Date.now(),
    name: customName || `Session ${new Date().toLocaleString()}`,
    pinned: false,
    notes: "",
    folderId: null,
    createdAt: new Date().toISOString(),
    tabs: tabs.map((tab) => ({
      title: tab.title,
      url: tab.url
    }))
  };

  const { sessions } = await getStorage(["sessions"]);
  sessions.unshift(session);
  await setStorage({ sessions });

  showStatus(`Saved ${session.tabs.length} tabs`);
  sessionNameInput.value = "";

  if (closeTabsCheckbox.checked) {
    const currentTab = await chrome.tabs.query({
      active: true,
      currentWindow: true
    });
    const currentTabId = currentTab[0]?.id;
    const tabIds = tabs
      .map((tab) => tab.id)
      .filter((id) => id !== currentTabId);

    if (tabIds.length) {
      chrome.tabs.remove(tabIds);
    }
  }

  renderAll();
}

function renderSessions(sessions, folders) {
  sessionsList.innerHTML = "";

  let filtered = sortSessions(sessions);

  const search = searchInput.value.toLowerCase();
  if (search) {
    filtered = filtered.filter(
      (session) =>
        session.name.toLowerCase().includes(search) ||
        (session.notes && session.notes.toLowerCase().includes(search))
    );
  }

  if (activeFolderFilter === "uncategorized") {
    filtered = filtered.filter((session) => !session.folderId);
  } else if (activeFolderFilter !== "all") {
    filtered = filtered.filter(
      (session) => session.folderId === activeFolderFilter
    );
  }

  if (filtered.length === 0) {
    sessionsList.innerHTML = `
      <div class="empty-state">
        <span class="empty-state-icon">📭</span>
        No sessions found.
      </div>
    `;
    return;
  }

  filtered.forEach((session) => {
    const card = document.createElement("div");
    card.className = `session-card${session.pinned ? " pinned" : ""}`;

    const folderName = findFolderName(folders, session.folderId);
    const folderBadge = folderName
      ? `<span class="folder-badge">📁 ${escapeHtml(folderName)}</span>`
      : "";

    const previewTabs = buildUrlPreview(
      session.tabs.map((tab) => tab.url),
      3
    );

    const notesHtml = session.notes
      ? escapeHtml(session.notes)
      : "No notes yet.";

    const notesClass = session.notes ? "" : " empty";

    const folderOptions = buildFolderSelectOptions(folders, session.folderId);

    card.innerHTML = `
      <div class="card-title">
        ${session.pinned ? "📌 " : ""}${escapeHtml(session.name)}
        ${folderBadge}
      </div>

      <div class="card-meta">
        ${session.tabs.length} tabs • ${getTimeAgo(session.createdAt)}
      </div>

      <div class="card-preview">${previewTabs}</div>

      <div class="notes-container${notesClass}" data-notes-display="${session.id}">
        ${notesHtml}
      </div>

      <div class="notes-editor hidden" data-notes-editor="${session.id}">
        <textarea data-notes-textarea="${session.id}" placeholder="Add session notes...">${escapeHtml(session.notes || "")}</textarea>
        <div class="notes-editor-actions">
          <button class="secondary-btn" data-save-notes="${session.id}">Save Notes</button>
          <button class="secondary-btn" data-cancel-notes="${session.id}">Cancel</button>
        </div>
      </div>

      <div class="move-folder-row">
        <select data-move-folder="${session.id}">
          ${folderOptions}
        </select>
      </div>

      <div class="actions">
        <button class="pin-btn" data-pin="${session.id}">
          ${session.pinned ? "📌 Unpin" : "📍 Pin"}
        </button>
        <button class="rename-btn" data-rename="${session.id}">Rename</button>
        <button class="notes-btn" data-toggle-notes="${session.id}">Notes</button>
        <button class="restore-btn" data-restore="${session.id}">Restore</button>
        <button class="delete-btn" data-delete="${session.id}">Delete</button>
      </div>
    `;

    sessionsList.appendChild(card);
  });

  attachSessionListeners();
}

function buildFolderSelectOptions(folders, currentFolderId) {
  let options = `<option value="null"${currentFolderId === null ? " selected" : ""}>— No folder —</option>`;

  folders.forEach((folder) => {
    const selected = currentFolderId === folder.id ? " selected" : "";
    options += `<option value="${folder.id}"${selected}>📁 ${escapeHtml(folder.name)}</option>`;
  });

  return options;
}

function attachSessionListeners() {
  sessionsList.querySelectorAll("[data-restore]").forEach((btn) => {
    btn.addEventListener("click", () =>
      restoreSession(Number(btn.dataset.restore))
    );
  });

  sessionsList.querySelectorAll("[data-delete]").forEach((btn) => {
    btn.addEventListener("click", () =>
      deleteSession(Number(btn.dataset.delete))
    );
  });

  sessionsList.querySelectorAll("[data-rename]").forEach((btn) => {
    btn.addEventListener("click", () =>
      renameSession(Number(btn.dataset.rename))
    );
  });

  sessionsList.querySelectorAll("[data-pin]").forEach((btn) => {
    btn.addEventListener("click", () =>
      togglePin(Number(btn.dataset.pin))
    );
  });

  sessionsList.querySelectorAll("[data-toggle-notes]").forEach((btn) => {
    btn.addEventListener("click", () =>
      toggleNotesEditor(Number(btn.dataset.toggleNotes))
    );
  });

  sessionsList.querySelectorAll("[data-save-notes]").forEach((btn) => {
    btn.addEventListener("click", () =>
      saveNotes(Number(btn.dataset.saveNotes))
    );
  });

  sessionsList.querySelectorAll("[data-cancel-notes]").forEach((btn) => {
    btn.addEventListener("click", () =>
      toggleNotesEditor(Number(btn.dataset.cancelNotes), false)
    );
  });

  sessionsList.querySelectorAll("[data-move-folder]").forEach((select) => {
    select.addEventListener("change", () => {
      const folderId =
        select.value === "null" ? null : Number(select.value);

      moveSessionToFolder(Number(select.dataset.moveFolder), folderId);
    });
  });
}

function toggleNotesEditor(sessionId, show) {
  const display = sessionsList.querySelector(
    `[data-notes-display="${sessionId}"]`
  );
  const editor = sessionsList.querySelector(
    `[data-notes-editor="${sessionId}"]`
  );

  if (!display || !editor) return;

  const isHidden = editor.classList.contains("hidden");

  if (show === false || !isHidden) {
    editor.classList.add("hidden");
    display.style.display = "";
  } else {
    editor.classList.remove("hidden");
    display.style.display = "none";
  }
}

async function saveNotes(sessionId) {
  const textarea = sessionsList.querySelector(
    `[data-notes-textarea="${sessionId}"]`
  );

  if (!textarea) return;

  const { sessions } = await getStorage(["sessions"]);
  const session = sessions.find((s) => s.id === sessionId);

  if (!session) return;

  session.notes = textarea.value.trim();
  await setStorage({ sessions });

  showStatus("Notes saved");
  renderAll();
}

async function restoreSession(id) {
  const { sessions } = await getStorage(["sessions"]);
  const session = sessions.find((s) => s.id === id);

  if (!session) return;

  const skipDuplicates = skipDuplicatesCheckbox.checked;
  let opened = 0;
  let skipped = 0;

  if (skipDuplicates) {
    const openTabs = await chrome.tabs.query({});
    const openUrls = new Set(openTabs.map((tab) => tab.url));

    for (const tab of session.tabs) {
      if (openUrls.has(tab.url)) {
        skipped++;
      } else {
        chrome.tabs.create({ url: tab.url });
        opened++;
      }
    }
  } else {
    for (const tab of session.tabs) {
      chrome.tabs.create({ url: tab.url });
      opened++;
    }
  }

  if (skipDuplicates) {
    showStatus(`Opened ${opened} tabs • Skipped ${skipped} duplicates`);
  } else {
    showStatus(`Opened ${opened} tabs`);
  }
}

async function deleteSession(id) {
  if (!confirm("Delete this session?")) return;

  const { sessions } = await getStorage(["sessions"]);
  const updated = sessions.filter((s) => s.id !== id);
  await setStorage({ sessions: updated });

  showStatus("Session deleted");
  renderAll();
}

async function renameSession(id) {
  const newName = prompt("Enter new session name:");

  if (!newName || !newName.trim()) return;

  const { sessions } = await getStorage(["sessions"]);
  const session = sessions.find((s) => s.id === id);

  if (!session) return;

  session.name = newName.trim();
  await setStorage({ sessions });

  showStatus("Session renamed");
  renderAll();
}

async function togglePin(id) {
  const { sessions } = await getStorage(["sessions"]);
  const session = sessions.find((s) => s.id === id);

  if (!session) return;

  session.pinned = !session.pinned;
  await setStorage({ sessions });

  showStatus(session.pinned ? "Session pinned" : "Session unpinned");
  renderAll();
}

async function moveSessionToFolder(sessionId, folderId) {
  const { sessions } = await getStorage(["sessions"]);
  const session = sessions.find((s) => s.id === sessionId);

  if (!session) return;

  session.folderId = folderId;
  await setStorage({ sessions });

  showStatus(folderId ? "Moved to folder" : "Removed from folder");
  renderAll();
}

/* ============================================================
   FOLDERS
   ============================================================ */

async function createFolder() {
  const name = folderNameInput.value.trim();

  if (!name) {
    showStatus("Enter a folder name");
    return;
  }

  const { folders } = await getStorage(["folders"]);

  if (folders.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
    showStatus("Folder already exists");
    return;
  }

  const folder = {
    id: Date.now(),
    name
  };

  folders.push(folder);
  await setStorage({ folders });

  folderNameInput.value = "";
  showStatus(`Folder "${name}" created`);
  renderAll();
}

function renderFolderFilters(folders, sessions) {
  folderFilters.innerHTML = "";

  const chips = [
    { id: "all", label: "All" },
    { id: "uncategorized", label: "Uncategorized" },
    ...folders.map((f) => ({ id: f.id, label: `📁 ${f.name}` }))
  ];

  chips.forEach((chip) => {
    const btn = document.createElement("button");
    btn.className = `folder-chip${activeFolderFilter === chip.id ? " active" : ""}`;
    btn.textContent = chip.label;

    btn.addEventListener("click", () => {
      activeFolderFilter = chip.id;
      renderAll();
    });

    folderFilters.appendChild(btn);
  });
}

function renderFoldersList(folders) {
  if (folders.length === 0) {
    foldersList.innerHTML = `
      <div class="empty-state">
        <span class="empty-state-icon">📁</span>
        No folders yet. Create one above.
      </div>
    `;
    return;
  }

  foldersList.innerHTML = "";

  folders.forEach((folder) => {
    const item = document.createElement("div");
    item.className = "folder-item";

    item.innerHTML = `
      <span class="folder-item-name">📁 ${escapeHtml(folder.name)}</span>
      <div class="folder-item-actions">
        <button class="icon-btn" data-rename-folder="${folder.id}">Rename</button>
        <button class="icon-btn" data-delete-folder="${folder.id}">Delete</button>
      </div>
    `;

    foldersList.appendChild(item);
  });

  foldersList.querySelectorAll("[data-rename-folder]").forEach((btn) => {
    btn.addEventListener("click", () =>
      renameFolder(Number(btn.dataset.renameFolder))
    );
  });

  foldersList.querySelectorAll("[data-delete-folder]").forEach((btn) => {
    btn.addEventListener("click", () =>
      deleteFolder(Number(btn.dataset.deleteFolder))
    );
  });
}

async function renameFolder(id) {
  const { folders } = await getStorage(["folders"]);
  const folder = folders.find((f) => f.id === id);

  if (!folder) return;

  const newName = prompt("Enter new folder name:", folder.name);

  if (!newName || !newName.trim()) return;

  folder.name = newName.trim();
  await setStorage({ folders });

  showStatus("Folder renamed");
  renderAll();
}

async function deleteFolder(id) {
  const { folders, sessions } = await getStorage(["folders", "sessions"]);
  const folder = folders.find((f) => f.id === id);

  if (!folder) return;

  if (!confirm(`Delete folder "${folder.name}"? Sessions will be uncategorized.`)) {
    return;
  }

  const updatedFolders = folders.filter((f) => f.id !== id);

  sessions.forEach((session) => {
    if (session.folderId === id) {
      session.folderId = null;
    }
  });

  await setStorage({ folders: updatedFolders, sessions });

  if (activeFolderFilter === id) {
    activeFolderFilter = "all";
  }

  showStatus("Folder deleted");
  renderAll();
}

/* ============================================================
   BACKUP & TRANSFER
   ============================================================ */

async function exportData() {
  try {
    const { sessions, folders, settings } = await getStorage([
      "sessions",
      "folders",
      "settings"
    ]);

    const backup = {
      version: EXTENSION_VERSION,
      exportedAt: new Date().toISOString(),
      sessions: sessions || [],
      folders: folders || [],
      settings: settings || getDefaultSettings()
    };

    downloadJsonFile(backup, getBackupFilename());
    showStatus("Backup exported successfully");
  } catch {
    showStatus("Unable to export backup");
  }
}

async function handleImportFile(event) {
  const file = event.target.files[0];
  event.target.value = "";

  if (!file) return;

  if (!file.name.toLowerCase().endsWith(".json")) {
    showStatus("Invalid backup file");
    return;
  }

  let text;

  try {
    text = await file.text();
  } catch {
    showStatus("Unable to import backup");
    return;
  }

  let data;

  try {
    data = JSON.parse(text);
  } catch {
    showStatus("Invalid backup file");
    return;
  }

  const result = validateBackupData(data);

  if (!result.valid) {
    showStatus(result.error);
    return;
  }

  if (
    !confirm(
      "Importing will replace your current TabDock data. Continue?"
    )
  ) {
    return;
  }

  try {
    await setStorage({
      sessions: result.sessions,
      folders: result.folders,
      settings: result.settings
    });

    applySettings(result.settings);
    activeFolderFilter = "all";
    searchInput.value = "";
    renderAll();
    showStatus("Backup imported successfully");
  } catch {
    showStatus("Unable to import backup");
  }
}

/* ---------------- START ---------------- */

init();
