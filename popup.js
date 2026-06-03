const totalSessionsEl =
  document.getElementById("totalSessions");

const totalTabsEl =
  document.getElementById("totalTabs");

const saveSessionBtn =
  document.getElementById("saveSessionBtn");

const sessionsList =
  document.getElementById("sessionsList");

const searchInput =
  document.getElementById("searchInput");

const sessionNameInput =
  document.getElementById("sessionName");

const closeTabsCheckbox =
  document.getElementById("closeTabsCheckbox");

const statusDiv =
  document.getElementById("status");

saveSessionBtn.addEventListener(
  "click",
  saveCurrentSession
);

searchInput.addEventListener(
  "input",
  loadSessions
);

loadSessions();

/* ---------------- SAVE SESSION ---------------- */

async function saveCurrentSession() {

  const customName =
    sessionNameInput.value.trim();

  const tabs =
    await chrome.tabs.query({});

  const session = {

    id: Date.now(),

    pinned: false,

    name:
      customName ||
      `Session ${new Date().toLocaleString()}`,

    createdAt:
      new Date().toISOString(),

    tabs: tabs.map(tab => ({
      title: tab.title,
      url: tab.url
    }))

  };

  chrome.storage.local.get(
    ["sessions"],
    async (result) => {

      const sessions =
        result.sessions || [];

      sessions.unshift(session);

      chrome.storage.local.set(
        { sessions },
        async () => {

          showStatus(
            `Saved ${session.tabs.length} tabs`
          );

          sessionNameInput.value = "";

          /* PARK & CLOSE */

          if(closeTabsCheckbox.checked){

            const currentTab =
              await chrome.tabs.query({
                active: true,
                currentWindow: true
              });

            const currentTabId =
              currentTab[0]?.id;

            const tabIds =
              tabs
                .map(tab => tab.id)
                .filter(id =>
                  id !== currentTabId
                );

            if(tabIds.length){
              chrome.tabs.remove(tabIds);
            }
          }

          loadSessions();

        }
      );

    }
  );

}

/* ---------------- LOAD SESSIONS ---------------- */

function loadSessions() {

  chrome.storage.local.get(
    ["sessions"],
    (result) => {

      let sessions =
        result.sessions || [];
        const totalTabs =
  sessions.reduce(
    (sum, session) =>
      sum + session.tabs.length,
    0
  );

totalSessionsEl.textContent =
  sessions.length;

totalTabsEl.textContent =
  totalTabs;


      sessions.sort((a,b)=>{

        if(a.pinned && !b.pinned)
          return -1;

        if(!a.pinned && b.pinned)
          return 1;

        return 0;

      });

      const search =
        searchInput.value
          .toLowerCase();

      sessionsList.innerHTML = "";

      const filtered =
        sessions.filter(session =>
          session.name
            .toLowerCase()
            .includes(search)
        );

      if(filtered.length === 0){

        sessionsList.innerHTML = `
          <div class="empty-state">
            No sessions found.
          </div>
        `;

        return;

      }

      filtered.forEach(session => {

        const card =
          document.createElement("div");

        card.className =
          "session-card";

        const previewTabs =
          session.tabs
            .slice(0,3)
            .map(tab => {

              try{
                return new URL(tab.url)
                  .hostname;
              }catch{
                return tab.title;
              }

            })
            .join("<br>");

        card.innerHTML = `

          <div class="session-title">
            ${session.pinned ? "📌 " : ""}
            ${session.name}
          </div>

         <div class="session-meta">
  ${session.tabs.length} tabs • ${getTimeAgo(session.createdAt)}
</div>

          <div class="session-meta">
            ${previewTabs}
            ${session.tabs.length > 3
              ? `<br>+${session.tabs.length - 3} more`
              : ""
            }
          </div>

          <div class="actions">

            <button
              class="pin-btn"
              data-id="${session.id}">
              ${session.pinned
                ? "📌 Unpin"
                : "📍 Pin"}
            </button>

            <button
              class="rename-btn"
              data-id="${session.id}">
              Rename
            </button>

            <button
              class="restore-btn"
              data-id="${session.id}">
              Restore
            </button>

            <button
              class="delete-btn"
              data-id="${session.id}">
              Delete
            </button>

          </div>

        `;

        sessionsList.appendChild(card);

      });

      attachButtons();

    }
  );

}

/* ---------------- BUTTON EVENTS ---------------- */

function attachButtons() {

  document
    .querySelectorAll(".restore-btn")
    .forEach(btn => {

      btn.addEventListener(
        "click",
        () => restoreSession(
          Number(btn.dataset.id)
        )
      );

    });

  document
    .querySelectorAll(".delete-btn")
    .forEach(btn => {

      btn.addEventListener(
        "click",
        () => deleteSession(
          Number(btn.dataset.id)
        )
      );

    });

  document
    .querySelectorAll(".rename-btn")
    .forEach(btn => {

      btn.addEventListener(
        "click",
        () => renameSession(
          Number(btn.dataset.id)
        )
      );

    });

  document
    .querySelectorAll(".pin-btn")
    .forEach(btn => {

      btn.addEventListener(
        "click",
        () => togglePin(
          Number(btn.dataset.id)
        )
      );

    });

}

/* ---------------- RESTORE ---------------- */

function restoreSession(id) {

  chrome.storage.local.get(
    ["sessions"],
    (result) => {

      const sessions =
        result.sessions || [];

      const session =
        sessions.find(
          s => s.id === id
        );

      if(!session) return;

      session.tabs.forEach(tab => {

        chrome.tabs.create({
          url: tab.url
        });

      });

      showStatus(
        `Restored ${session.tabs.length} tabs`
      );

    }
  );

}

/* ---------------- DELETE ---------------- */

function deleteSession(id) {

  const confirmed =
    confirm(
      "Delete this session?"
    );

  if(!confirmed) return;

  chrome.storage.local.get(
    ["sessions"],
    (result) => {

      const sessions =
        result.sessions || [];

      const updated =
        sessions.filter(
          s => s.id !== id
        );

      chrome.storage.local.set(
        { sessions: updated },
        () => {

          showStatus(
            "Session deleted"
          );

          loadSessions();

        }
      );

    }
  );

}

/* ---------------- RENAME ---------------- */

function renameSession(id) {

  const newName =
    prompt(
      "Enter new session name:"
    );

  if(
    !newName ||
    !newName.trim()
  ) return;

  chrome.storage.local.get(
    ["sessions"],
    (result) => {

      const sessions =
        result.sessions || [];

      const session =
        sessions.find(
          s => s.id === id
        );

      if(!session) return;

      session.name =
        newName.trim();

      chrome.storage.local.set(
        { sessions },
        () => {

          showStatus(
            "Session renamed"
          );

          loadSessions();

        }
      );

    }
  );

}

/* ---------------- PIN ---------------- */

function togglePin(id){

  chrome.storage.local.get(
    ["sessions"],
    (result)=>{

      const sessions =
        result.sessions || [];

      const session =
        sessions.find(
          s => s.id === id
        );

      if(!session) return;

      session.pinned =
        !session.pinned;

      chrome.storage.local.set(
        { sessions },
        () => {

          showStatus(
            session.pinned
              ? "Session pinned"
              : "Session unpinned"
          );

          loadSessions();

        }
      );

    }
  );

}

/* ---------------- STATUS ---------------- */

function showStatus(message){

  statusDiv.textContent =
    message;

  setTimeout(() => {

    statusDiv.textContent = "";

  }, 3000);

}


function getTimeAgo(dateString){

  const now = new Date();
  const created = new Date(dateString);

  const seconds = Math.floor((now - created) / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30);

  if(seconds < 60) return "just now";
  if(minutes < 60) return `${minutes} min ago`;
  if(hours < 24) return `${hours} hour${hours > 1 ? "s" : ""} ago`;
  if(days === 1) return "yesterday";
  if(days < 7) return `${days} days ago`;
  if(weeks < 5) return `${weeks} week${weeks > 1 ? "s" : ""} ago`;

  return `${months} month${months > 1 ? "s" : ""} ago`;
}
