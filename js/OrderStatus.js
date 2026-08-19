// ================================
// 🔹 IMPORT FIREBASE SDKs (v9 modular)
// ================================
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-auth.js";
import { getDatabase, ref, onValue, update, get, set, remove } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js";

// ================================
// 🔹 FIREBASE CONFIG
// ================================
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

// ================================
// 🔹 INITIALIZE FIREBASE SAFELY
// ================================
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);
const db = getDatabase(app);

// ================================
// 🔹 REFERENCES
// ================================
const ordersRef = ref(db, "orders");
const ordersTableBody = document.getElementById("orders-table-body");

// ================================
// 🔹 AUTH STATE CHECK
// ================================
onAuthStateChanged(auth, (user) => {
  if (user) {
    const adminRef = ref(db, "admins/" + user.uid);
    get(adminRef)
      .then((snapshot) => {
        if (snapshot.exists() && snapshot.val() === true) {
          fetchOrders();
        } else {
          if (ordersTableBody) {
            ordersTableBody.innerHTML = `<tr><td colspan="9">Access denied: Admin only</td></tr>`;
          }
        }
      })
      .catch((error) => {
        console.error("Error checking admin rights:", error);
        if (ordersTableBody) {
          ordersTableBody.innerHTML = `<tr><td colspan="9">Error verifying admin</td></tr>`;
        }
      });
  } else {
    if (ordersTableBody) {
      ordersTableBody.innerHTML = `<tr><td colspan="9">Please sign in</td></tr>`;
    }
  }
});

// ================================
// 🔹 FETCH ORDERS (with single listener)
// ================================
let ordersListenerActive = false;

function fetchOrders() {
  if (ordersListenerActive) return; // ✅ Prevent duplicate listeners
  ordersListenerActive = true;

  onValue(ordersRef, (snapshot) => {
    if (!ordersTableBody) return;
    
    ordersTableBody.innerHTML = "";

    if (!snapshot.exists()) {
      ordersTableBody.innerHTML = `<tr><td colspan="9">No orders found</td></tr>`;
      return;
    }



   // Convert snapshot to array and sort by timestamp (latest first)
const ordersArray = [];
snapshot.forEach((orderSnap) => {
  if (orderSnap.key === "lastOrderId") return;
  ordersArray.push({ id: orderSnap.key, data: orderSnap.val() });
});

ordersArray.sort((a, b) => (b.data.timestamp || 0) - (a.data.timestamp || 0));
ordersArray.reverse();

ordersArray.forEach(({ id: orderId, data: order }) => {
  // Skip delivered, declined, or guest orders
  if (
    order.status?.toLowerCase() === "delivered" ||
    order.status?.toLowerCase() === "declined" ||
    (order.name && order.name.trim().toLowerCase() === "guest")
  )
    return;

  // Build product list (without prices)
  let productsHTML = "";
  if (Array.isArray(order.products)) {
    productsHTML = order.products
      .map((p) => `${p.name} (${p.size}) x${p.quantity}`)
      .join("<br>");
  } else if (order.products && typeof order.products === "object") {
    productsHTML = Object.values(order.products)
      .map((p) => `${p.name} (${p.size}) x${p.quantity}`)
      .join("<br>");
  }

  const dateString = order.timestamp
    ? new Date(order.timestamp).toLocaleString()
    : "N/A";

  const processSteps = getProcessSteps(order.status);

  const tr = document.createElement("tr");
tr.innerHTML = `
  <td>${order.name || "Guest"}</td>
  <td class="product-list">${productsHTML}</td>
  <td>${dateString}</td>
  <td>${order.address || "N/A"}</td>
  <td class="order-type">${order.orderType || "N/A"}</td>
  <td>${order.paymentMethod || "N/A"}</td>
  <td class="status-process-column">
    <div class="status-badge ${getStatusClass(order.status)}">
      ${order.status === "Completed" ? "Completed" : (order.status || "Pending")}
    </div>
    <div class="process-steps">
      ${getProcessSteps(order.status, order.orderType)}
    </div>
  </td>
  <td>
    ${
      order.orderType === "Pickup"
        ? ``
        : `<div class="time-inputs">
            <input type="number" id="hours-${orderId}" class="time-input" placeholder="Hrs" min="0" max="24"
              value="${order.estimatedHours || ''}">
            <span>:</span>
            <input type="number" id="minutes-${orderId}" class="time-input" placeholder="Min" min="0" max="59"
              value="${order.estimatedMinutes || ''}">
          </div>
          <div id="countdown-${orderId}" class="countdown">
            ${order.deliveryDeadline ? formatTimeLeft(order.deliveryDeadline) : 'No countdown yet'}
          </div>`
    }
  </td>
  <td>
    <select id="status-select-${orderId}" class="status-select">
      ${
        order.orderType === "Pickup"
          ? `
            <option value="Pending" ${order.status === "Pending" ? "selected" : ""}>Pending</option>
            <option value="Ready to Pick Up" ${order.status === "Ready to Pick Up" ? "selected" : ""}>Ready to Pick Up</option>
            <option value="Picked Up" ${order.status === "Picked Up" || order.status === "Completed" ? "selected" : ""}>Picked Up</option>
          `
          : `
            <option value="Pending" ${order.status === "Pending" ? "selected" : ""}>Pending</option>
            <option value="Processing" ${order.status === "Processing" ? "selected" : ""}>Processing</option>
            <option value="Shipping" ${order.status === "Shipping" ? "selected" : ""}>Shipping</option>
            <option value="Delivered" ${order.status === "Delivered" || order.status === "Completed" ? "selected" : ""}>Delivered</option>
          `
      }
    </select>
    <button onclick="updateOrder('${orderId}')" class="update-btn">Update</button>
  </td>
`;

  ordersTableBody.appendChild(tr);

  if (order.deliveryDeadline) {
    startCountdown(orderId, order.deliveryDeadline);
  }
});
filterOrders(currentFilter);
updateOrderBadges();

  if (currentFilter === "Pickup") {
      // Hide 8th column (Estimated Delivery)
      document.querySelectorAll("#orders-table thead th:nth-child(8), #orders-table tbody td:nth-child(8)")
        .forEach(el => el.style.display = "none");
    } else {
      // Show it for Delivery orders
      document.querySelectorAll("#orders-table thead th:nth-child(8), #orders-table tbody td:nth-child(8)")
        .forEach(el => el.style.display = "");
    }

  });
}

// ================================
// 🔹 PROCESS STEPS HELPER
// ================================
function getProcessSteps(status, orderType) {
  if (orderType === "Pickup") {
  const displaySteps = ["Pending", "Ready to Pick Up", "Picked Up"];
  return displaySteps.map((step, i) => {
    const isDone = i < displaySteps.indexOf(step) || status === "Picked Up" || status === "Completed";
    const isActive = step === status || (i === 2 && status === "Completed");
    let css = isActive ? "active" : (isDone ? "completed" : "");
    return `<div class="process-step ${css}">
      <div class="step-indicator">${isDone ? "✓" : ""}</div>
      <span>${step}</span>
    </div>`;
  }).join("");
}

  // ========== DELIVERY ORDERS ==========
  const displaySteps = ["Pending", "Processing", "Shipping", "Completed"];  // What admin sees
  const realSteps     = ["Pending", "Processing", "Shipping", "Completed"];   // Real status values (admin saves "Completed")

  return displaySteps
    .map((displayStep, i) => {
      const realStep = realSteps[i];

      // Treat both "Completed" and "Delivered" (from customer) as the final completed step
      const isThisStepCompleted = (realStep === "Completed") && (status === "Completed" || status === "Delivered");
      const currentIndex = realSteps.indexOf(status);
      const isActive = (i === currentIndex) || (isThisStepCompleted && i === 3);
      const isDone   = (i < currentIndex) || isThisStepCompleted;

      let css = "";
      if (isActive) css = "active";
      if (isDone) css = "completed";

      return `
        <div class="process-step ${css}">
          <div class="step-indicator">${isDone ? "✓" : ""}</div>
          <span>${displayStep}</span>
        </div>
      `;
    })
    .join("");
}



// ================================
// 🔹 STATUS CLASS HELPER
// ================================
function getStatusClass(status) {
  const statusMap = {
    'pending': 'pending',
    'processing': 'processing',
    'shipping': 'shipping',
    'delivered': 'delivered',
    'cancelled': 'cancelled'
  };
  return statusMap[status?.toLowerCase()] || 'pending';
}

// ================================
// FULLY FIXED updateOrder() — COPY-PASTE THIS
// ================================
async function updateOrder(orderId) {
  const statusSelect = document.getElementById(`status-select-${orderId}`);
  if (!statusSelect) return;
  const status = statusSelect.value;

  const hoursInput = document.getElementById(`hours-${orderId}`);
  const minutesInput = document.getElementById(`minutes-${orderId}`);
  const hours = hoursInput ? (parseFloat(hoursInput.value) || 0) : 0;
  const minutes = minutesInput ? (parseFloat(minutesInput.value) || 0) : 0;

  try {
    const orderRef = ref(db, "orders/" + orderId);
    const orderSnap = await get(orderRef);
    if (!orderSnap.exists()) {
      alert("Order not found!");
      return;
    }

    const orderData = orderSnap.val();
    const updates = { status };

    // ——————— PICKUP ORDERS ———————
    if (orderData.orderType === "Pickup") {
      delete updates.deliveryDeadline;
      delete updates.estimatedHours;
      delete updates.estimatedMinutes;

      if (["Shipping", "Delivered"].includes(status)) {
        alert("Pickup orders cannot use Shipping/Delivered status.");
        return;
      }

        if (status === "Picked Up") {
        updates.status = "Picked Up";
        updates.pickedUpAt = Date.now();

        // Update active order so customer sees button
        await update(orderRef, updates);

        // Copy to history so admin sees it immediately
        await moveToOrderHistory(orderId, { ...orderData, ...updates });
        await remove(orderRef);

        alert("✅ Pickup order marked as Picked Up!\n• Copied to history\n• Customer can still click 'Order Received'");
        return;
      }   // ←←← THIS IS THE MISSING CLOSING BRACE!

      // Normal status update for Pickup (Pending → Ready to Pick Up)
      await update(orderRef, updates);
      alert("Pickup status updated!");
      return;   // ← This was missing!
    }

    // ——————— DELIVERY ORDERS ———————
    if (hours > 0 || minutes > 0) {
      const totalMs = (hours * 60 + minutes) * 60 * 1000;
      updates.deliveryDeadline = Date.now() + totalMs;
      updates.estimatedHours = hours;
      updates.estimatedMinutes = minutes;
      if (status === "Pending") updates.status = "Processing";
    }

    if ((status === "Processing" || status === "Shipping") && 
        !orderData.deliveryDeadline && !(hours > 0 || minutes > 0)) {
      alert("Please set estimated time first!");
      return;
    }

    if (status === "Delivered") {
      updates.status = "Delivered";
      updates.deliveredAt = Date.now();

      await update(orderRef, updates);
      await moveToOrderHistory(orderId, { ...orderData, ...updates });

      alert("Order marked as Delivered and moved to history! Customer can now confirm receipt.");
      return;
    }

    // Send SMS on Shipping
    if (status === "Shipping") {
      const phone = orderData.phone || orderData.number;
      if (phone) {
        const formatted = formatPhoneNumber(phone);
        sendSMS(formatted, `Hi ${orderData.name || "Customer"}, your order is now being shipped! Thank you!`);
      }
    }

    // Normal update for other statuses
    await update(orderRef, updates);
    alert("Order updated successfully!");

  } catch (error) {
    console.error("Update failed:", error);
    alert("Update failed: " + error.message);
  }
}   // ← This closes the async function

// This line must be OUTSIDE the function
window.updateOrder = updateOrder;

/// ================================
// ✅ FINAL WORKING VERSION – MOVE TO ORDER HISTORY
// ================================
/// ================================
/// ✅ FINAL VERSION – MOVE TO ORDER HISTORY WITH VAT
/// ================================
async function moveToOrderHistory(orderId, orderData) {
  try {

    // Compute VAT from total
    const totalAmount = Number(orderData.total) || 0;
    const vatableSales = Number((totalAmount / 1.12).toFixed(2));
    const vatAmount = Number((totalAmount - vatableSales).toFixed(2));

    // Add VAT fields to orderData
    const finalData = {
      ...orderData,
      total: totalAmount,
      vatableSales: vatableSales,
      vatAmount: vatAmount,
      movedToHistoryAt: Date.now()
    };

    const orderHistoryRef = ref(db, `orderHistory/${orderId}`);

    // Save to history
    await set(orderHistoryRef, finalData);

    console.log(`Order ${orderId} copied to history with VAT`);
    return true;

  } catch (error) {
    console.error("Error copying to order history:", error);
    alert("Failed to copy to history: " + error.message);
    return false;
  }
}

// ================================
// 🔹 COUNTDOWN HELPERS
// ================================
function formatTimeLeft(deadline) {
  const diff = deadline - Date.now();
  if (diff <= 0) return "Delivered";
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);
  return `${hours.toString().padStart(2, "0")}:${minutes
    .toString()
    .padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
}

function startCountdown(orderId, deadline) {
  const el = document.getElementById(`countdown-${orderId}`);
  if (!el) return;
  
  const updateCountdown = () => {
    const left = deadline - Date.now();
    if (left <= 0) {
      el.textContent = "Delivered";
      el.className = "countdown";
      return;
    }
    
    // Add urgent class if less than 30 minutes remaining
    if (left < 30 * 60 * 1000) {
      el.className = "countdown urgent";
    } else {
      el.className = "countdown";
    }
    
    el.textContent = formatTimeLeft(deadline);
  };
  
  updateCountdown();
  const interval = setInterval(updateCountdown, 1000);
}

// ================================
// 🔹 FIX OAUTH DOMAIN WARNING (Optional)
// ================================
// To fix the OAuth warning, add these domains to Firebase Console:
// 1. Go to Firebase Console → Authentication → Settings
// 2. Under "Authorized domains", add:
//    - 127.0.0.1
//    - localhost
//    - yourdomain.com (if deployed)
async function sendSMSNotification(number, name) {
  const apiKey = self.semaphoreApiKey;
  const senderName = "VPMTrading";
  const message = `Hi ${name}, your order is now being shipped! Expect delivery soon.`;

  // ✅ Normalize the number format
  number = formatPhoneNumber(number);

  try {
    const response = await fetch("https://api.semaphore.co/api/v4/messages", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        apikey: apiKey,
        number,
        message,
        sendername: senderName,
      }),
    });

    const result = await response.text();
    console.log("📤 SMS sent:", result);
  } catch (error) {
    console.error("❌ SMS sending failed:", error);
  }
}

// ================================
function formatPhoneNumber(input) {
  if (!input) return "";

  let number = input.toString().trim();
  number = number.replace(/[\s\-\(\)]/g, "");

  if (number.startsWith("+63")) {
    number = "63" + number.slice(3);
  } else if (number.startsWith("09")) {
    number = "63" + number.slice(1);
  } else if (number.startsWith("9")) {
    number = "63" + number;
  }

  return number;
}

// BUTTON ELEMENTS
const showDeliveryBtn = document.getElementById("show-delivery");
const showPickupBtn = document.getElementById("show-pickup");

let currentFilter = "Delivery";

// CLICK EVENTS
showDeliveryBtn.addEventListener("click", () => {
  currentFilter = "Delivery";
    filterOrders("Delivery");
    showDeliveryBtn.classList.add("active");
    showPickupBtn.classList.remove("active");
});

showPickupBtn.addEventListener("click", () => {
   currentFilter = "Pickup";
    filterOrders("Pickup");
    showPickupBtn.classList.add("active");
    showDeliveryBtn.classList.remove("active");
});

// FILTER FUNCTION
function filterOrders(type) {
    const rows = document.querySelectorAll("#orders-table-body tr");

    rows.forEach(row => {
        const orderTypeCell = row.querySelector(".order-type");

        if (!orderTypeCell) return;

        const orderType = orderTypeCell.textContent.trim();

        row.style.display = (orderType === type) ? "" : "none";
    });
    updateOrderBadges();
}

// ================================
// LIVE BADGE COUNTS FOR DELIVERY & PICKUP
// ================================
function updateBadgeCounts(ordersArray) {
  const deliveryCount = ordersArray.filter(o => 
    o.data.orderType === "Delivery" &&
    !["delivered", "declined"].includes(o.data.status?.toLowerCase()) &&
    o.data.name?.trim().toLowerCase() !== "guest"
  ).length;

  const pickupCount = ordersArray.filter(o => 
    o.data.orderType === "Pickup" &&
    !["delivered", "declined", "picked up", "completed"].includes(o.data.status?.toLowerCase()) &&
    o.data.name?.trim().toLowerCase() !== "guest"
  ).length;

  const deliveryBadge = document.getElementById("delivery-count");
  const pickupBadge = document.getElementById("pickup-count");

  if (deliveryBadge) deliveryBadge.textContent = deliveryCount || "";
  if (pickupBadge) pickupBadge.textContent = pickupCount || "";
}

// Call this inside your onValue listener after building ordersArray
// → ADD THIS RIGHT AFTER you create ordersArray and before forEach

// Find this part in fetchOrders():
ordersArray.reverse();

// ←←← ADD THESE LINES RIGHT HERE:
updateBadgeCounts(ordersArray);  // Update badges every time data changes

// Also call once on page load
updateBadgeCounts([]); // in case no orders

// ================================
// LIVE BADGE COUNTS — THIS WAS MISSING!
// ================================
function updateOrderBadges() {
  const rows = document.querySelectorAll("#orders-table-body tr");
  let deliveryCount = 0;
  let pickupCount = 0;

  rows.forEach(row => {
    const typeCell = row.querySelector(".order-type");
    if (!typeCell) return;
    const type = typeCell.textContent.trim();
    if (type === "Delivery") deliveryCount++;
    if (type === "Pickup") pickupCount++;
  });

  // Update the badges
  const deliveryBadge = document.getElementById("delivery-count");
  const pickupBadge = document.getElementById("pickup-count");

  if (deliveryBadge) {
    deliveryBadge.textContent = deliveryCount || "";
    deliveryBadge.style.display = deliveryCount ? "inline-block" : "none";
  }
  if (pickupBadge) {
    pickupBadge.textContent = pickupCount || "";
    pickupBadge.style.display = pickupCount ? "inline-block" : "none";
  }
}



// ================================
// 🔹 SEND SMS THROUGH SEMAPHORE
// ================================
function sendSMS(number, message) {
  const apiKey = self.semaphoreApiKey;
  const senderName = "VPMTrading";

  fetch("https://api.semaphore.co/api/v4/messages", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      apikey: apiKey,
      number,
      message,
      sendername: senderName,
    }),
  })
    .then((response) => response.json())
    .then((data) => {
      console.log("📤 SMS API Response:", data);
      if (Array.isArray(data) && data[0]?.status === "Queued") {
        alert("📱 SMS notification sent successfully!");
      } else {
        alert("⚠️ SMS sending may have failed — check console.");
      }
    })
    .catch((err) => console.error("❌ SMS send error:", err));
}

