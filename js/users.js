// Import Firebase modules (v9+)
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.1/firebase-app.js";
import { getAuth, onAuthStateChanged, deleteUser, signOut } from "https://www.gstatic.com/firebasejs/9.22.1/firebase-auth.js";
import { getDatabase, ref, onValue, get, set, update, remove } from "https://www.gstatic.com/firebasejs/9.22.1/firebase-database.js";
import { getMessaging, getToken, onMessage } from "https://www.gstatic.com/firebasejs/9.22.1/firebase-messaging.js";

// Firebase configuration
const firebaseConfig = {
  apiKey: self.firebaseApiKey,
  authDomain: "vpmonline-99ca1.firebaseapp.com",
  databaseURL: "https://vpmonline-99ca1-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "vpmonline-99ca1",
  storageBucket: "vpmonline-99ca1.appspot.com",
  messagingSenderId: "546519923173",
  appId: "1:546519923173:web:be9b3045c7041b2b19d70c",
  measurementId: "G-L4WQVJEP26"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const usersRef = ref(db, "users");
const tableBody = document.getElementById("user-table-body");

// ======================= ADMIN CHECK ===========================
onAuthStateChanged(auth, async (user) => {
  if (user) {
    try {
      const adminRef = ref(db, "admins/" + user.uid);
      const snapshot = await get(adminRef);
      if (snapshot.exists() && snapshot.val() === true) {
        fetchUsers();
      } else {
        tableBody.innerHTML = `<tr><td colspan="6">Access denied: Admin only</td></tr>`;
      }
    } catch (error) {
      console.error(error);
      tableBody.innerHTML = `<tr><td colspan="6">Error checking admin privileges</td></tr>`;
    }
  } else {
    tableBody.innerHTML = `<tr><td colspan="6">Please sign in</td></tr>`;
  }
});

// ======================= FETCH USERS ===========================
let globalUserList = []; // store users for exporting

function fetchUsers() {
  onValue(usersRef, (snapshot) => {
    tableBody.innerHTML = "";
    globalUserList = [];

    if (!snapshot.exists()) {
      tableBody.innerHTML = `<tr><td colspan="6">No users found</td></tr>`;
      return;
    }

    snapshot.forEach((userSnap) => {
      globalUserList.push({
        uid: userSnap.key,
        ...userSnap.val()
      });
    });

    globalUserList.sort((a, b) => (b.dateJoined || 0) - (a.dateJoined || 0));

    globalUserList.forEach((user) => {
      const fullName = `${user.firstName || ""} ${user.lastName || ""}`.trim();
      const dateJoined = user.dateJoined
        ? new Date(user.dateJoined).toLocaleString()
        : "—";

      const statusDisplay = user.status || "Active";

      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${fullName}</td>
        <td>${user.email || ""}</td>
        <td>${user.phone || ""}</td>
        <td>${dateJoined}</td>
        <td><span class="status">${statusDisplay}</span></td>
        <td class="action-buttons">
          <button class="btn delete" onclick="deleteUserAccount('${user.uid}')">Delete</button>
        </td>
      `;

      tableBody.appendChild(tr);
    });
  });
}

// ======================= EXPORT USERS CSV ===========================
const exportBtn = document.getElementById("exportUsersCSV");

if (exportBtn) {
  exportBtn.addEventListener("click", () => {
    exportUsersXLSX(globalUserList);
  });
}

function exportUsersXLSX(users) {
  if (!users.length) {
    alert("No users to export.");
    return;
  }

  const sheetData = [
    ["Name", "Email", "Phone", "Date Joined", "Status"]
  ];

  users.forEach(user => {
    const fullName = `${user.firstName || ""} ${user.lastName || ""}`.trim();

    const phone = user.phone ? "'" + user.phone : ""; 
    // Leading ' prevents Excel auto-formatting

    const dateJoined = user.dateJoined
      ? new Date(user.dateJoined).toLocaleString()
      : "—";

    const status = user.status || "Active";

    sheetData.push([
      fullName,
      user.email || "",
      phone,
      dateJoined,
      status
    ]);
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sheetData);

  // Auto column width based on max content
  ws["!cols"] = [
    { wch: 20 }, 
    { wch: 35 },
    { wch: 15 },
    { wch: 25 },
    { wch: 10 }
  ];

  XLSX.utils.book_append_sheet(wb, ws, "Users");

  XLSX.writeFile(wb, `Users_Report_${new Date().toISOString().slice(0,10)}.xlsx`);
}



// ======================= DELETE USER ===========================
window.deleteUserAccount = async (uid) => {
  if (!confirm("Are you sure you want to delete this user?")) return;
  await remove(ref(db, `users/${uid}`));
  alert("User deleted successfully.");
};

// ======================= FCM FOR USERS ===========================
const messaging = getMessaging(app);

onAuthStateChanged(auth, async (user) => {
  if (user) {
    const adminRef = ref(db, "admins/" + user.uid);
    const isAdmin = (await get(adminRef)).exists();
    if (!isAdmin) {
      try {
        const currentToken = await getToken(messaging, {
          vapidKey:
            "BE-cSuNDy3WRdhdDprpvzFWOlrbTbcGM9j0Ayj2VrK_OchAvIAlFtmUTpn-EL-sJzwpPq38lHdN_JBeGRqsTIp4",
        });

        if (currentToken) {
          await set(ref(db, `users/${user.uid}/fcmToken`), currentToken);
        }
      } catch (err) {
        console.error("Error getting FCM token:", err);
      }

      onMessage(messaging, (payload) => {
        console.log("Notification received: ", payload);
        alert(`${payload.notification.title}\n${payload.notification.body}`);
      });
    }
  }
});


document.getElementById("exportUsersExcel").addEventListener("click", () => {
  if (!globalUserList.length) {
    alert("No users to export.");
    return;
  }

  const sheetData = [
    ["Name", "Email", "Phone", "Date Joined", "Status"]
  ];

  globalUserList.forEach(user => {
    sheetData.push([
      `${user.firstName || ""} ${user.lastName || ""}`.trim(),
      user.email || "",
      "'" + (user.phone || ""), // leading ' prevents Excel from converting to scientific notation
      user.dateJoined ? new Date(user.dateJoined).toLocaleString() : "—",
      user.status || "Active"
    ]);
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sheetData);

  // Auto column width
  ws["!cols"] = [
    { wch: 20 }, // Name
    { wch: 30 }, // Email
    { wch: 15 }, // Phone
    { wch: 25 }, // Date
    { wch: 10 }  // Status
  ];

  XLSX.utils.book_append_sheet(wb, ws, "Users");

  XLSX.writeFile(wb, `Users_Report_${new Date().toISOString().slice(0,10)}.xlsx`);
});


document.getElementById("exportUsersPDF").addEventListener("click", () => {
  if (!globalUserList.length) {
    alert("No users to export.");
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: "landscape" });

  doc.setFontSize(16);
  doc.text("Users Report", 14, 15);

  const tableData = globalUserList.map(user => [
    `${user.firstName || ""} ${user.lastName || ""}`.trim(),
    user.email || "",
    user.phone || "",
    user.dateJoined ? new Date(user.dateJoined).toLocaleString() : "—",
    user.status || "Active"
  ]);

  doc.autoTable({
    startY: 25,
    head: [["Name", "Email", "Phone", "Date Joined", "Status"]],
    body: tableData,
    theme: "grid",
    headStyles: { fillColor: [0, 102, 204] }
  });

  doc.save(`Users_Report_${new Date().toISOString().slice(0,10)}.pdf`);
});
