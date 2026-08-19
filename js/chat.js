// Import Firebase SDK (v9 modular style)
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.1/firebase-app.js";
import {
  getDatabase,
  ref,
  onValue,
  push,
  set,
  update,
  get
} from "https://www.gstatic.com/firebasejs/9.22.1/firebase-database.js";

// === Firebase config ===
const firebaseConfig = {
  apiKey: self.firebaseApiKey,
  authDomain: "vpmonline-99ca1.firebaseapp.com",
  databaseURL: "https://vpmonline-99ca1-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "vpmonline-99ca1",
  storageBucket: "vpmonline-99ca1.appspot.com",
  messagingSenderId: "546519923173",
  appId: "1:546519923173:web:be9b3045c7041b2b19d70c",
  measurementId: "G-L4WQVJEP26",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// === Select DOM elements ===
const userListContainer = document.querySelector(".user-list");
const chatWindow = document.querySelector(".chat-window");
const messagesContainer = chatWindow.querySelector(".messages");
const chatForm = chatWindow.querySelector(".chat-input");
const chatInput = chatForm.querySelector("input");

const chatHeaderUsername = document.getElementById("chatHeaderUsername");
const chatHeaderAvatar = document.getElementById("chatHeaderAvatar");
const searchInput = document.getElementById("userSearch");
const modalSearchInput = document.getElementById("modalUserSearch");

let currentUserId = null;

// === Keep header static, only rebuild user list ===
const userListBody = document.createElement("div");
userListBody.id = "userListContainer";
userListContainer.appendChild(userListBody);

// Store all users temporarily
let allUsers = [];

// === Load users who already have chats ===
const chatsRef = ref(db, "chats");
onValue(chatsRef, (snapshot) => {
  allUsers = [];
  snapshot.forEach((child) => {
    const userId = child.key;
    const messagesSnap = child.child("messages");
    const userInfo = child.child("userInfo").val();

    let lastMsg = "";
    let lastTime = "";
    let lastTimestamp = 0;
    let profilePic = userInfo?.profileImageUrl || "https://cdn-icons-png.flaticon.com/512/194/194938.png";
    let userName = userInfo?.displayName || "Unknown User";


    messagesSnap.forEach((msg) => {
      const data = msg.val();
      if (data.timestamp && data.timestamp > lastTimestamp) {
        lastTimestamp = data.timestamp;
        lastMsg = data.text;
        lastTime = new Date(data.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
       // ✅ Do NOT override user's name with admin's name
if (data.userId !== "admin" && !userInfo) {
  userName = data.sender || userName;
  profilePic = data.userProfilePic || profilePic;
}

      }
    });

    allUsers.push({ userId, userName, lastMsg, lastTime, lastTimestamp, profilePic });
  });

  allUsers.sort((a, b) => b.lastTimestamp - a.lastTimestamp);
  renderUserList(allUsers);
});

// === Render user list ===
// === Render user list with unread highlight ===
// === Render user list with unread highlight and sorting ===
async function renderUserList(users) {
  userListBody.innerHTML = "";

  // Collect users with unread info
  const enrichedUsers = await Promise.all(
    users.map(async (u) => {
      const userMessagesRef = ref(db, `chats/${u.userId}/messages`);
      const snapshot = await get(userMessagesRef);

      let hasUnread = false;
      snapshot.forEach((msg) => {
        const data = msg.val();
        if (data.userId !== "admin" && data.status !== "seen") {
          hasUnread = true;
        }
      });

      return { ...u, hasUnread };
    })
  );

  // Sort: Unread chats first, then by latest timestamp
  enrichedUsers.sort((a, b) => {
    if (a.hasUnread && !b.hasUnread) return -1;
    if (!a.hasUnread && b.hasUnread) return 1;
    return b.lastTimestamp - a.lastTimestamp;
  });

  // Render sorted users
  enrichedUsers.forEach(({ userId, userName, lastMsg, lastTime, profilePic, hasUnread }) => {
    const div = document.createElement("div");
    div.classList.add("user");
    if (hasUnread) div.classList.add("unread"); // 👈 highlight unopened chats

    div.innerHTML = `
      <img src="${profilePic}" alt="avatar">
      <div class="details">
        <h4>${userName}</h4>
        <p>${lastMsg || "No messages yet"}</p>
      </div>
      <span class="time">${lastTime}</span>
    `;

    div.style.cursor = "pointer";

    // On click → open chat + mark as read
    div.onclick = async () => {
      loadChat(userId);
      div.classList.remove("unread");

      // Update Firebase to mark unread messages as seen
      const userMessagesRef = ref(db, `chats/${userId}/messages`);
      const snapshot = await get(userMessagesRef);
      snapshot.forEach((msg) => {
        const data = msg.val();
        if (data.userId !== "admin" && data.status !== "seen") {
          update(ref(db, `chats/${userId}/messages/${msg.key}`), { status: "seen" });
        }
      });

      // Re-render user list to re-sort after reading
      renderUserList(allUsers);
    };

    userListBody.appendChild(div);
  });
}


// === Search filter (main user list) ===
searchInput.addEventListener("input", (e) => {
  const keyword = e.target.value.toLowerCase();
  const filteredUsers = allUsers.filter((u) => u.userName.toLowerCase().includes(keyword));
  renderUserList(filteredUsers);
});

// =========================
// ADD USER MODAL LOGIC
// =========================
const addUserBtn = document.getElementById("addUserBtn");
const userModal = document.getElementById("userModal");
const closeModal = userModal.querySelector(".close");
const activeUsersList = document.getElementById("activeUsersList");
let allActiveUsers = [];

// Open modal
addUserBtn.addEventListener("click", () => {
  userModal.style.display = "flex";
  loadActiveUsers();
});

// Close modal
closeModal.addEventListener("click", () => {
  userModal.style.display = "none";
});

// Close when clicking outside
window.addEventListener("click", (e) => {
  if (e.target === userModal) {
    userModal.style.display = "none";
  }
});

// === Load Active Users ===
function loadActiveUsers() {
  activeUsersList.innerHTML = "<p>Loading users...</p>";
  const usersRef = ref(db, "users");

  onValue(usersRef, (snapshot) => {
    activeUsersList.innerHTML = "";
    allActiveUsers = [];

    if (!snapshot.exists()) {
      activeUsersList.innerHTML = "<p>No users found.</p>";
      return;
    }

    snapshot.forEach((child) => {
  const userId = child.key;
  const userData = child.val();

  const messagesSnap = child.child("messages");
  let lastMsg = "";
  let lastTime = "";
  let lastTimestamp = 0;

  // Track last message if exists
  messagesSnap.forEach((msg) => {
    const data = msg.val();
    if (data.userId !== "admin") {
      lastMsg = data.text;
      lastTime = new Date(data.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      lastTimestamp = data.timestamp || 0;
    }
  });

  // Prepare display name & profile image
  const displayName = `${userData.firstName || ""} ${userData.lastName || ""}`.trim() || userData.name || userData.email || "Unknown User";
  const profileImageUrl = userData.profileImageUrl || "https://cdn-icons-png.flaticon.com/512/194/194938.png";

  // Push every user, even if no messages
  allActiveUsers.push({
    userId,
    displayName,
    profileImageUrl,
    lastMsg,
    lastTime,
    lastTimestamp,
    user: userData
  });
});

// Optional: Sort by last message timestamp
allActiveUsers.sort((a, b) => b.lastTimestamp - a.lastTimestamp);

renderActiveUsers(allActiveUsers);

  });
}


// === Render Active Users (modal list) ===
function renderActiveUsers(users) {
  activeUsersList.innerHTML = "";
  if (users.length === 0) {
    activeUsersList.innerHTML = "<p>No matching users found.</p>";
    return;
  }

  users.forEach(({ userId, displayName, profileImageUrl, user }) => {
    const div = document.createElement("div");
    div.classList.add("active-user");
    div.innerHTML = `
      <img src="${profileImageUrl}" alt="avatar">
      <span>${displayName}</span>
    `;

    div.onclick = () => {
    // 1️⃣ Initialize chat in Firebase (if not exists)
    const fullName = `${user.firstName || ""} ${user.lastName || ""}`.trim();
    const displayNameFinal = fullName || user.name || user.email || "Unknown User";
    const profileImageUrlFinal = user.profileImageUrl || "https://cdn-icons-png.flaticon.com/512/194/194938.png";
    set(ref(db, `chats/${userId}/userInfo`), { 
      displayName: displayNameFinal,
      profileImageUrl: profileImageUrlFinal });

    // 2️⃣ Close modal
    userModal.style.display = "none";

    // 3️⃣ Open chat window immediately
    loadChat(userId);
    console.log(`✅ Chat opened with ${displayNameFinal}`);
  };
    activeUsersList.appendChild(div);
  });
}

// === Search filter inside modal ===
modalSearchInput.addEventListener("input", (e) => {
  const keyword = e.target.value.toLowerCase();
  const filtered = allActiveUsers.filter((u) => u.displayName.toLowerCase().includes(keyword));
  renderActiveUsers(filtered);
});

// === Start chat with selected user ===
function startChatWithUser(userId, user) {
  const fullName = `${user.firstName || ""} ${user.lastName || ""}`.trim();
  const displayName = fullName || user.name || user.email || "Unknown User";
  const profileImageUrl = user.profileImageUrl || "https://cdn-icons-png.flaticon.com/512/194/194938.png";

  // Only set user info, do NOT send any message
  set(ref(db, `chats/${userId}/userInfo`), { displayName, profileImageUrl });

  userModal.style.display = "none";
  console.log(`✅ Chat initialized with ${displayName}. Admin must click user name to open chat.`);
}


// =========================
// LOAD CHAT FUNCTION
// =========================
// Keep one listener active per open chat
// =========================
// FIXED LOAD CHAT FUNCTION
// =========================
let activeChatListener = null;
let currentOpenedUserId = null;

function loadChat(userId) {
  // Detach old listener if any
  if (activeChatListener) {
    activeChatListener();
  }

  currentUserId = userId;
  messagesContainer.innerHTML = "";
  currentOpenedUserId = userId;

  // === Listen to messages only ===
  const messagesRef = ref(db, `chats/${userId}/messages`);
  const userInfoRef = ref(db, `chats/${userId}/userInfo`);

  // Load user info once for header
  get(userInfoRef).then((snap) => {
    const info = snap.val();
    const userName = info?.displayName || "Unknown User";
    const profilePic =
      info?.profileImageUrl ||
      "https://cdn-icons-png.flaticon.com/512/194/194938.png";

    chatHeaderUsername.textContent = userName;
    chatHeaderAvatar.src = profilePic;
  });

  // === Attach real-time listener for messages ===
  activeChatListener = onValue(messagesRef, (snapshot) => {
    // ✅ Prevent updates from old listeners
    if (userId !== currentOpenedUserId) return;

    messagesContainer.innerHTML = "";

    snapshot.forEach((msgSnap) => {
      const data = msgSnap.val();
      const div = document.createElement("div");
      div.classList.add("message", data.userId === "admin" ? "admin" : "customer");

      if (data.imageUrl) {
        div.innerHTML = `
          <img src="${data.imageUrl}" class="chat-image" style="max-width:200px;cursor:pointer;border-radius:8px;" />
          <span class="time">${new Date(data.timestamp).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}</span>
        `;
        div.querySelector("img").addEventListener("click", () => {
          const modal = document.createElement("div");
          modal.style = `
            position: fixed; top: 0; left: 0; width: 100%; height: 100%;
            background: rgba(0,0,0,0.9); display: flex; align-items: center; justify-content: center; z-index: 9999;
          `;
          const img = document.createElement("img");
          img.src = data.imageUrl;
          img.style.maxWidth = "90%";
          img.style.maxHeight = "90%";
          modal.appendChild(img);
          modal.addEventListener("click", () => modal.remove());
          document.body.appendChild(modal);
        });
      } else {
        div.innerHTML = `
          <p>${data.text || ""}</p>
          <span class="time">${new Date(data.timestamp).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}</span>
        `;
      }

      if (data.userId === "admin") {
        const status = document.createElement("span");
        status.classList.add("status");
        status.textContent = data.status || "sent";
        div.appendChild(status);
      }

      messagesContainer.appendChild(div);
    });

    messagesContainer.scrollTop = messagesContainer.scrollHeight;

    // === Mark all as seen ===
    snapshot.forEach((msgSnap) => {
      const data = msgSnap.val();
      if (data.userId !== "admin" && data.status !== "seen") {
        update(ref(db, `chats/${userId}/messages/${msgSnap.key}`), {
          status: "seen",
        });
      }
    });
  });
}


// =========================
// SEND MESSAGE AS ADMIN
// =========================
chatForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUserId) {
    alert("Select a user first!");
    return;
  }

  const messageText = chatInput.value.trim();
  if (!messageText) return;

  const tokenSnap = await get(ref(db, `users/${currentUserId}/fcmToken`));
  const token = tokenSnap.val() || "";

  const msgRef = push(ref(db, `chats/${currentUserId}/messages`));
  await set(msgRef, {
    sender: "admin",
    text: messageText,
    timestamp: Date.now(),
    userId: "admin",
    userEmail: "hirai@gmail.com",
    userProfilePic: "https://cdn-icons-png.flaticon.com/512/194/194938.png",
    status: "sent",
    fcmToken: token,
  });

  chatInput.value = "";
  console.log("💬 Message saved to Firebase");

  try {
    const tokenSnap = await get(ref(db, `users/${currentUserId}/fcmToken`));
    const token = tokenSnap.val();
    if (!token) {
      console.warn(`⚠️ No FCM token found for user ${currentUserId}. They need to open the app.`);
      return;
    }

    console.log("📱 Sending push notification...");
    const response = await fetch("https://fmc-server-1.onrender.com/send-notification", {

      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: token,
        title: "New Message from Admin",
        body: messageText,
      }),
    });

    const data = await response.json();
    console.log("✅ Notification response:", data);
  } catch (err) {
    console.error("❌ Error fetching FCM token or sending notification:", err);
  }
});

// === Back arrow functionality ===
const backArrow = document.getElementById("backArrow");
backArrow.addEventListener("click", () => {
  window.history.back();
});


/*/ =====Example: mark unread chats
function renderUserList(users) {
  const userListContainer = document.querySelector(".user-list");
  userListContainer.innerHTML = "";

  users.forEach(user => {
    const div = document.createElement("div");
    div.classList.add("user");
    if (user.isUnread) div.classList.add("unread"); // 👈 Add unread class

    div.innerHTML = `
      <img src="${user.photoURL || 'default-avatar.png'}" alt="Avatar">
      <div class="details">
        <h4>${user.name}</h4>
        <p>${user.lastMessage || ''}</p>
      </div>
      <span class="time">${user.time || ''}</span>
    `;

    // When clicked, mark as read
    div.addEventListener("click", () => {
      div.classList.remove("unread");
      // You can also update your Firebase doc to mark as read here
    });

    userListContainer.appendChild(div);
  });
}
  */


