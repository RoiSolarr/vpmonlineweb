/* -------------------------------
   Firebase Initialization
--------------------------------*/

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

firebase.initializeApp(firebaseConfig);
const db = firebase.database().ref("inventory");

/* Prevent negative numbers anywhere */
document.addEventListener("input", (e) => {
  if (e.target.type === "number") {
    if (e.target.value < 0) e.target.value = 0;
  }
});

const form = document.getElementById("inventoryForm");
const inventoryBody = document.getElementById("inventoryBody");

let isEditing = false;
let sortMode = "quantity";

/* -------------------------------
   Sorting Controller
--------------------------------*/
function setSortMode(mode) {
  sortMode = mode;
  db.once("value").then(snap => renderInventory(snap));
}

/* -------------------------------
   Render Inventory
--------------------------------*/
function renderInventory(snapshot) {
  inventoryBody.innerHTML = "";

  if (!snapshot.exists()) {
    inventoryBody.innerHTML = `<tr><td colspan="5">No items in inventory.</td></tr>`;
    return;
  }

  const items = [];
  snapshot.forEach(child => {
    items.push({ key: child.key, ...child.val() });
  });

  items.sort((a, b) => {
    if (sortMode === "quantity") return a.quantity - b.quantity;
    if (sortMode === "name") return a.name.localeCompare(b.name);
    if (sortMode === "size") return a.size.localeCompare(b.size);
    if (sortMode === "price") return a.price - b.price;
    return 0;
  });

  items.forEach(item => {
    const tr = document.createElement("tr");

    if (Number(item.quantity) < 10) tr.classList.add("low-stock");

   tr.innerHTML = `
  <td class="name">${item.name}</td>
  <td class="size">${item.size}</td>
  <td class="quantity low-stock-qty" onclick="openRequiredQtyModal('${item.key}', '${item.name}', ${item.quantity})">
  ${item.quantity}
</td>

  <td class="price">₱${item.price}</td>

  <td>
    <button onclick="editItem('${item.key}', this)">Edit</button>
    <button class="save-btn" style="display:none;" onclick="saveItem('${item.key}', this)">Save</button>
    <button class="cancel-btn" style="display:none;" onclick="cancelEdit()">Cancel</button>
    <button onclick="deleteItem('${item.key}')">Delete</button>
  </td>
`;


    inventoryBody.appendChild(tr);
  });
}

db.on("value", renderInventory);

// Close edit mode when clicking outside the editing row
document.addEventListener("click", function (e) {
  if (!isEditing) return;

  const editingRow = document.querySelector("tr.editing-row");

  // If no row OR click happened inside the editing row → ignore
  if (!editingRow || editingRow.contains(e.target)) return;

  // Otherwise cancel editing
  cancelEdit();
});


/* -------------------------------
   Add Item
--------------------------------*/
form.addEventListener("submit", e => {
  e.preventDefault();
  if (isEditing) return;

  db.push().set({
    name: document.getElementById("productName").value,
    size: document.getElementById("productSize").value,
    quantity: Math.max(0, Number(document.getElementById("productQuantity").value)),
    price: Math.max(0, Number(document.getElementById("productPrice").value))
  });

  form.reset();
});

/* -------------------------------
   Delete Item
--------------------------------*/
function deleteItem(key) {
  if (confirm("Delete this item?")) db.child(key).remove();
}

/* -------------------------------
   Edit Item
--------------------------------*/
function editItem(key, btn) {
  if (isEditing) return;
  isEditing = true;

  const row = btn.closest("tr");
  const name = row.querySelector(".name").textContent;
  const size = row.querySelector(".size").textContent;
  const itemKey = key;

db.child(itemKey).once("value").then(snap => {
  const data = snap.val();

  const name = data.name;
  const size = data.size;
  const quantity = data.quantity;
  const price = data.price;

  row.innerHTML = `
    <td><input class="edit-name" value="${name}"></td>
    <td><input class="edit-size" value="${size}"></td>
    <td><input type="number" class="edit-quantity" min="0" value="${quantity}"></td>
    <td><input type="number" class="edit-price" min="0" value="${price}"></td>
    <td>
      <button class="save-btn" onclick="saveItem('${key}', this)">Save</button>
      <button class="cancel-btn" onclick="cancelEdit()">Cancel</button>
    </td>
  `;
});

  const price = row.querySelector(".price").textContent.replace("₱", "");

  row.innerHTML = `
    <td><input class="edit-name" value="${name}"></td>
    <td><input class="edit-size" value="${size}"></td>
    <td><input type="number" class="edit-quantity" min="0" value="${quantity}"></td>
    <td><input type="number" class="edit-price" min="0" value="${price}"></td>
    <td>
      <button class="save-btn" onclick="saveItem('${key}', this)">Save</button>
      <button class="cancel-btn" onclick="cancelEdit()">Cancel</button>
    </td>
  `;
}

/* -------------------------------
   Save Edit
--------------------------------*/
function saveItem(key, btn) {
  const row = btn.closest("tr");

  db.child(key).update({
    name: row.querySelector(".edit-name").value,
    size: row.querySelector(".edit-size").value,
    quantity: Math.max(0, Number(row.querySelector(".edit-quantity").value)),
    price: Math.max(0, Number(row.querySelector(".edit-price").value))
  }).then(() => {
    isEditing = false;
  });
}

/* -------------------------------
   Cancel Edit
--------------------------------*/
function cancelEdit() {
  isEditing = false;
  db.once("value").then(snap => renderInventory(snap));
}

/* -------------------------------
   Search Filter
--------------------------------*/
document.getElementById("searchInput").addEventListener("input", e => {
  const filter = e.target.value.toLowerCase();
  document.querySelectorAll("#inventoryBody tr").forEach(row => {
    const name = row.children[0]?.textContent.toLowerCase();
    const size = row.children[1]?.textContent.toLowerCase();
    row.style.display = (name.includes(filter) || size.includes(filter)) ? "" : "none";
  });
});



/* -------------------------------
   Low Stock Edit Modal
--------------------------------*/
document.getElementById("editLowStockBtn").addEventListener("click", openLowStockModal);

function openLowStockModal() {
  const modal = document.getElementById("lowStockModal");
  const table = document.getElementById("lowStockTable");
  table.innerHTML = "";

  db.once("value").then(snapshot => {
    snapshot.forEach(child => {
      const item = child.val();

      if (item.quantity <= 10) {
        table.innerHTML += `
          <tr>
            <td>${item.name}</td>
            <td>${item.size}</td>
            <td>${item.quantity}</td>
            <td>
              <input type="number"
                     class="modal-needed"
                     data-key="${child.key}"
                     min="0"
                     value="${item.qtyNeeded || Math.max(5, 10 - item.quantity)}"
                     style="width:80px;">
            </td>
          </tr>
        `;
      }
    });

    modal.style.display = "flex";
  });
}

function closeLowStockModal() {
  document.getElementById("lowStockModal").style.display = "none";
}

function saveLowStockChanges() {
  const inputs = document.querySelectorAll(".modal-needed");

  inputs.forEach(input => {
    const key = input.dataset.key;
    const qtyNeeded = Number(input.value);

    db.child(key).update({ qtyNeeded: qtyNeeded });
  });

  alert("Low stock quantities updated!");
  closeLowStockModal();
}
/* -------------------------------------
   Open Modal before Printing
--------------------------------------*/
function openLowStockModalBeforePrint() {
  const modal = document.getElementById("lowStockPrintModal");
  const table = document.getElementById("lowStockPrintTable");
  table.innerHTML = "";

  db.once("value").then(snapshot => {
    snapshot.forEach(child => {
      const item = child.val();

      if (item.quantity <= 10) {
        table.innerHTML += `
          <tr>
            <td>${item.name}</td>
            <td>${item.size}</td>
            <td>${item.quantity}</td>
            <td>
              <input type="number"
                     class="modal-needed"
                     data-key="${child.key}"
                     value="${item.qtyNeeded || Math.max(5, 10 - item.quantity)}"
                     min="0"
                     style="width:80px;">
            </td>
          </tr>
        `;
      }
    });

    modal.style.display = "flex";
  });
}

function closeLowStockPrintModal() {
  document.getElementById("lowStockPrintModal").style.display = "none";
}

/* -------------------------------------
   Save & Continue to Print
--------------------------------------*/
function continueToPrintLowStock() {
  const inputs = document.querySelectorAll(".modal-needed");

  inputs.forEach(input => {
    const key = input.dataset.key;
    const qtyNeeded = Number(input.value);

    // Update qtyNeeded inside inventory
    db.child(key).update({ qtyNeeded: qtyNeeded });

    // Also create/update Purchase Order entry
    firebase.database().ref("PurchaseOrders/" + key).set({
      productId: key,
      name: input.closest("tr").children[0].innerText,
      size: input.closest("tr").children[1].innerText,
      currentQty: Number(input.closest("tr").children[2].innerText),
      neededQty: qtyNeeded,
      status: "pending"
    });
  });

  closeLowStockPrintModal();
  printLowStockFinal();
}

/* -------------------------------------
   Final Printing Function
--------------------------------------*/
function printLowStockFinal() {
  db.once("value").then(snapshot => {
    let html = `
      <html>
      <head>
        <title>Low Stock Report</title>
        <style>
          body { font-family: Arial; padding: 20px; }
          table { width: 100%; border-collapse: collapse; }
          th, td { padding: 10px; border: 1px solid black; text-align: center; }
          th { background: #eee; }
        </style>
      </head>
      <body>
        <h1>Low Stock Report</h1>
        <table>
          <tr>
            <th>Name</th>
            <th>Size</th>
            <th>Current</th>
            <th>Qty Needed</th>
          </tr>
    `;

    snapshot.forEach(child => {
      const item = child.val();

      if (item.quantity <= 10) {
        html += `
          <tr>
            <td>${item.name}</td>
            <td>${item.size}</td>
            <td>${item.quantity}</td>
            <td>${item.qtyNeeded || 0}</td>
          </tr>`;
      }
    });

    html += `</table></body></html>`;

    const win = window.open("", "", "width=900,height=700");
    win.document.write(html);
    win.document.close();
    win.print();
  });
}



let selectedItemForPO = null;

function openRequiredQtyModal(itemKey, itemName, currentQty) {
  selectedItemForPO = { key: itemKey, name: itemName, qty: currentQty };

  document.getElementById("modalItemName").innerText =
    `${itemName} (Current: ${currentQty})`;

  document.getElementById("requiredQtyModal").style.display = "flex";
}

function closeRequiredQtyModal() {
  selectedItemForPO = null;
  document.getElementById("requiredQtyModal").style.display = "none";
}

function confirmRequiredQty() {
  const neededQty = Number(document.getElementById("requiredQtyInput").value);

  if (!selectedItemForPO) return alert("No item selected.");
  if (isNaN(neededQty) || neededQty <= 0) {
    alert("Enter a valid quantity.");
    return;
  }

  // Only update inventory — do NOT push to Purchase Order here
  firebase.database().ref("inventory/" + selectedItemForPO.key).update({
    qtyNeeded: neededQty
  });

  closeRequiredQtyModal();
  alert("Quantity saved in Low Stock list.");
}
