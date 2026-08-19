// js/purchase_order.js
// Advanced Add-Product modal (searchable table) + bulk qty modal
// Approve restock applies current draft to inventory and writes Completed PO history.
// Added exports: XLSX (SheetJS if available), CSV, PDF (jsPDF if available/fallback to print).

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
// --- Global Modal Functions (Option C optimized) ---
window.openRequiredQtyModal = function (itemKey, itemName, currentQty) {
  selectedItemForPO = { key: itemKey, name: itemName, qty: currentQty };
  modalItemNameEl.innerText = `${itemName} (Current: ${currentQty})`;
  requiredQtyInput.value = "";
  requiredQtyModal.style.display = "flex";
};

window.closeRequiredQtyModal = function () {
  selectedItemForPO = null;
  requiredQtyModal.style.display = "none";
};

window.confirmRequiredQty = async function () {
  const neededQty = Number(requiredQtyInput.value || 0);
  if (!selectedItemForPO) return alert("No item selected.");
  if (isNaN(neededQty) || neededQty < 0) return alert("Enter a valid quantity.");

  const key = selectedItemForPO.key;
  const invNode = allInventory[key] || {};

  await inventoryRef.child(key).update({ qtyNeeded: neededQty });

  if (neededQty > 0) {
    await poDraftRef.child(key).set({
      key,
      name: invNode.name || selectedItemForPO.name,
      size: invNode.size || "",
      price: invNode.price || 0,
      requestQty: neededQty
    });
  } else {
    await poDraftRef.child(key).remove();
  }

  closeRequiredQtyModal();
};

if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
const db = firebase.database();

const inventoryRef = db.ref("inventory");
const purchaseRef = db.ref("purchaseOrders");
const poDraftRef = db.ref("purchaseOrders/currentDraft/items");

// DOM
const lowstockBody = document.getElementById("lowstock-body");
const poBody = document.getElementById("po-body");
const approveBtn = document.getElementById("approve-restock");
const statusEl = document.getElementById("po-status");

const requestModal = document.getElementById("requestModal");
const modalBody = document.getElementById("modal-req-body");
const modalCancelBtn = document.getElementById("modal-cancel");
const modalSaveBtn = document.getElementById("modal-save");

const addProductModal = document.getElementById("addProductModal");
const addProductTableBody = document.getElementById("addProductTableBody");
const addSearch = document.getElementById("addSearch");
const addFilter = document.getElementById("addFilter");
const closeAddProductModal = document.getElementById("closeAddProductModal");
const addProductDone = document.getElementById("addProductDone");
const openAddProductBtnTop = document.getElementById("openAddProductBtnTop");
const openAddProductBtnPO = document.getElementById("openAddProductBtnPO");

const historyBody = document.getElementById("po-history-body");

const requiredQtyModal = document.getElementById("requiredQtyModal");
const modalItemNameEl = document.getElementById("modalItemName");
const requiredQtyInput = document.getElementById("requiredQtyInput");

const addAllLowStockBtn = document.getElementById("add-all-lowstock");
const printPOBtn = document.getElementById("print-po");

// Export buttons (if you add them to HTML with these ids)
const exportDraftXlsxBtn = document.getElementById("export-draft-xlsx");
const exportDraftCsvBtn = document.getElementById("export-draft-csv");
const exportDraftPdfBtn = document.getElementById("export-draft-pdf");
const exportHistoryXlsxBtn = document.getElementById("export-history-xlsx");
const exportHistoryCsvBtn = document.getElementById("export-history-csv");
const exportHistoryPdfBtn = document.getElementById("export-history-pdf");

let lowItems = [];
let poItems = {};
let poHistory = [];
let allInventory = {}; // cache of all inventory nodes keyed by key
let selectedItemForPO = null;

// Helpers
function esc(s="") {
  return String(s).replaceAll("&","&amp;")
                  .replaceAll("<","&lt;")
                  .replaceAll(">","&gt;")
                  .replaceAll('"',"&quot;")
                  .replaceAll("'", "&#039;");
}
function priceFmt(n){ return "₱" + Number(n||0).toFixed(2); }

// ---------- LISTENERS: FIREBASE ----------
inventoryRef.on("value", snap => {
  allInventory = {};
  lowItems = [];

  snap.forEach(child => {
    const v = child.val() || {};
    const qty = Number(v.quantity || 0);
    const needed = Number(v.qtyNeeded || 0);

    // Cache inventory
    allInventory[child.key] = { key: child.key, ...v };

    // UPDATED LOGIC:
    // Show items in low-stock IF:
    //  1) quantity < 10  OR
    //  2) qtyNeeded > 0  (THIS IS THE FIX)
    if (qty < 10 || needed > 0) {
      lowItems.push({
        key: child.key,
        name: v.name || "Unnamed",
        size: v.size || "",
        quantity: qty,
        price: Number(v.price || 0),
        qtyNeeded: needed
      });
    }
  });

  renderLowStock();
  populateAddProductTable(); // sync table
}, err => console.error(err));


poDraftRef.on("value", snap => {
  poItems = {};
  snap.forEach(child => {
    const it = child.val() || {};
    const key = it.key || child.key;
    poItems[key] = {
      key,
      name: it.name || "Unnamed",
      size: it.size || "",
      price: it.price || 0,
      qty: Number(it.requestQty || 0)
    };
  });
  renderPO();
}, err => console.error(err));

purchaseRef.on("value", snap => {
  poHistory = [];
  snap.forEach(child => {
    if (child.key === "currentDraft") return;
    poHistory.push({ key: child.key, ...child.val() });
  });
  renderHistory();
}, err => console.error(err));

// ---------- RENDER FUNCTIONS ----------
function renderLowStock(){
  if (!lowstockBody) return;
  lowstockBody.innerHTML = "";
  if (!lowItems.length) {
    lowstockBody.innerHTML = `<tr><td colspan="6" class="empty">No low stock items.</td></tr>`;
    return;
  }

  lowItems.forEach(it => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${esc(it.name)}</td>
      <td>${esc(it.size)}</td>
      <td>${it.quantity}</td>
      <td>${priceFmt(it.price)}</td>
      <td>${it.qtyNeeded || 0}</td>
      <td>
        <button class="btn-outline" data-key="${it.key}" onclick="openRequiredQtyModal('${it.key}','${esc(it.name)}',${it.quantity})">Edit</button>
      </td>
    `;
    lowstockBody.appendChild(tr);
  });
}

function renderPO() {
  if (!poBody) return;
  poBody.innerHTML = "";
  const keys = Object.keys(poItems);
  if (!keys.length) {
    poBody.innerHTML = `<tr><td colspan="3" class="empty">No items added.</td></tr>`;
    return;
  }
  keys.forEach(k => {
    const it = poItems[k];
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${esc(it.name)} ${it.size ? "(" + esc(it.size) + ")" : ""}</td>
      <td><input type="number" class="small-input po-qty" data-key="${it.key}" min="0" value="${it.qty}"></td>
      <td><button class="btn btn-remove remove-from-po" data-key="${it.key}">✕</button></td>
    `;
    poBody.appendChild(tr);
  });
}

// ---------- Add All Low Stock to PO ----------
if (addAllLowStockBtn) {
  addAllLowStockBtn.onclick = async () => {
    if (!lowItems.length) {
      alert("No low-stock items available.");
      return;
    }

    if (!confirm("Add ALL low-stock items to the Purchase Order?")) return;

    for (const item of lowItems) {
      const key = item.key;

      // Determine qty to request
      const qty = (item.qtyNeeded !== undefined && item.qtyNeeded !== null)
        ? Number(item.qtyNeeded)
        : Math.max(5, 10 - Number(item.quantity));

      // Update qtyNeeded in inventory
      await inventoryRef.child(key).update({ qtyNeeded: qty });

      // Add/update in PO draft
      await poDraftRef.child(key).set({
  key,
  name: item.name,
  size: item.size,
  price: item.price,
  requestQty: qty,
  addedAt: Date.now()   // ⬅️ NEW
});

    }

    alert("All low-stock items added to the PO!");
    // PO panel auto-updates because of the Firebase listener
  };
}

// ---------- PRINT CURRENT PO DRAFT (button already present) ----------
function printLowStockTable() {
  if (!lowItems.length) {
    alert("No low-stock items to print.");
    return;
  }

  const win = window.open("", "_blank", "width=900,height=700");

  const css = `
    <style>
      body { font-family: Arial; padding: 20px; }
      h2 { margin-bottom: 10px; }
      table { width: 100%; border-collapse: collapse; margin-top: 15px; }
      th, td { border: 1px solid #333; padding: 8px; text-align: left; }
      th { background: #f3f4f6; }
    </style>
  `;

  let html = `
    <html>
    <head><title>Stock Reorder</title>${css}</head>
    <body>
      <h2>REORDER POINT PURCHASE ORDER</h2>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Size</th>
            <th>Stock</th>
            <th>Price</th>
            <th>Qty Needed</th>
          </tr>
        </thead>
        <tbody>
  `;

  lowItems.forEach(item => {
    html += `
      <tr>
        <td>${item.name}</td>
        <td>${item.size}</td>
        <td>${item.quantity}</td>
        <td>₱${Number(item.price || 0).toFixed(2)}</td>
        <td>${item.qtyNeeded || 0}</td>
      </tr>
    `;
  });

  html += `
        </tbody>
      </table>
    </body>
    </html>
  `;

  win.document.write(html);
  win.document.close();

  setTimeout(() => win.print(), 300);
}



if (printPOBtn) printPOBtn.onclick = printLowStockTable;


// ---------- Add Product Modal (Advanced) ----------
function populateAddProductTable(filterText = "", filterMode = "") {
  if (!addProductTableBody) return;
  addProductTableBody.innerHTML = "";

  const arr = Object.values(allInventory || {});

  // Filter logic
  const rows = arr
    .filter(i => {
      if (filterMode === "low") return Number(i.quantity || 0) < 10; // Only if selected
      return true; // SHOW EVERYTHING by default
    })
    .filter(i => {
      if (!filterText) return true;
      const t = filterText.toLowerCase();
      return (
        (i.name || "").toLowerCase().includes(t) ||
        (i.size || "").toLowerCase().includes(t)
      );
    });

  if (!rows.length) {
    addProductTableBody.innerHTML = `
      <tr><td colspan="6" class="empty">No matching items.</td></tr>`;
    return;
  }

  rows.forEach(it => {
    const neededVal =
      it.qtyNeeded !== undefined && it.qtyNeeded !== null
        ? it.qtyNeeded
        : "";

    const tr = document.createElement("tr");
    tr.dataset.key = it.key;

    tr.innerHTML = `
      <td>${esc(it.name)}</td>
      <td>${esc(it.size || "")}</td>
      <td>${Number(it.quantity || 0)}</td>
      <td>${priceFmt(it.price)}</td>
      <td class="right">
          <input type="number" 
                 min="0" 
                 class="add-qty" 
                 value="${neededVal}"
                 style="width:80px;padding:6px;border:1px solid #ccc;border-radius:6px;">
      </td>
      <td class="right">
          <button class="btn-add add-to-po">Add</button>
      </td>
    `;

    addProductTableBody.appendChild(tr);
  });

  // --- Add to PO button logic ---
  addProductTableBody.querySelectorAll(".add-to-po").forEach(btn => {
    btn.onclick = async () => {
      const row = btn.closest("tr");
      const key = row.dataset.key;
      const qtyInput = row.querySelector(".add-qty");
      let qty = Number(qtyInput.value || 0);

      if (isNaN(qty) || qty < 0) qty = 0;

      // Save in inventory qtyNeeded
      await inventoryRef.child(key).update({ qtyNeeded: qty });

      if (qty > 0) {
        const it = allInventory[key] || {};

        // Add to PO draft
        await poDraftRef.child(key).set({
          key,
          name: it.name || "Unnamed",
          size: it.size || "",
          price: it.price || 0,
          requestQty: qty
        });
      } else {
        // Remove if qty = 0
        await poDraftRef.child(key).remove();
      }

      // Update table instantly
      if (allInventory[key]) allInventory[key].qtyNeeded = qty;

      populateAddProductTable(addSearch.value, addFilter.value);

      alert(`✔ ${allInventory[key].name} added to Purchase Order`);
    };
  });
}


// open modal buttons
if (openAddProductBtnTop) openAddProductBtnTop.onclick = () => { addSearch.value = ""; addFilter.value = ""; populateAddProductTable(); addProductModal.style.display = "flex"; };
if (openAddProductBtnPO) openAddProductBtnPO.onclick = () => { addSearch.value = ""; addFilter.value = ""; populateAddProductTable(); addProductModal.style.display = "flex"; };
if (closeAddProductModal) closeAddProductModal.onclick = () => addProductModal.style.display = "none";
if (addProductDone) addProductDone.onclick = () => addProductModal.style.display = "none";

// search & filter
if (addSearch) addSearch.addEventListener("input", () => populateAddProductTable(addSearch.value, addFilter.value));
if (addFilter) addFilter.addEventListener("change", () => populateAddProductTable(addSearch.value, addFilter.value));

// ---------- Bulk Edit Modal (existing) ----------
window.openLowStockModalBeforePrint = function() {
  if (!modalBody) return;
  modalBody.innerHTML = "";

  // use lowItems (only low-stock)
  if (!lowItems.length) {
    modalBody.innerHTML = `<tr><td colspan="4" class="empty">No low-stock items.</td></tr>`;
    requestModal.style.display = "flex";
    return;
  }

  lowItems.forEach(it => {
    const suggested = (it.qtyNeeded !== undefined && it.qtyNeeded !== null) ? it.qtyNeeded : Math.max(5, 10 - it.quantity);
    const tr = document.createElement("tr");
    tr.dataset.key = it.key;
    tr.innerHTML = `
      <td>${esc(it.name)}</td>
      <td>${it.quantity}</td>
     
      <td><input class="req-input" type="number" min="0" value="${suggested}" style="width:80px"></td>
    `;
    modalBody.appendChild(tr);
  });

  requestModal.style.display = "flex";
};

if (modalCancelBtn) modalCancelBtn.onclick = () => requestModal.style.display = "none";

if (modalSaveBtn) modalSaveBtn.onclick = async () => {
  const rows = Array.from(modalBody.querySelectorAll("tr"));
  if (!rows.length) { alert("No items selected."); return; }

  for (const r of rows) {
    const key = r.dataset.key;
    const input = r.querySelector(".req-input");
    if (!key || !input) continue;
    const qty = Number(input.value || 0);

    // persist qtyNeeded
    await inventoryRef.child(key).update({ qtyNeeded: qty });

   if (modalSaveBtn) modalSaveBtn.onclick = async () => {
  const rows = Array.from(modalBody.querySelectorAll("tr"));
  if (!rows.length) { alert("No items selected."); return; }

  for (const r of rows) {
    const key = r.dataset.key;
    const input = r.querySelector(".req-input");
    if (!key || !input) continue;

    const qty = Number(input.value || 0);
    await inventoryRef.child(key).update({ qtyNeeded: qty });
  }

  requestModal.style.display = "none";
  alert("Quantities saved to Low Stock.");
};

  }

  requestModal.style.display = "none";
  // NOTE: no print here per request
};

// ---------- PO manual edits & remove ----------
if (poBody) {
  poBody.addEventListener("input", (e) => {
    const t = e.target;
    if (!t || !t.classList.contains("po-qty")) return;
    const key = t.dataset.key;
    let val = Number(t.value || 0);
    if (isNaN(val) || val < 0) val = 0;
    t.value = val;
    poDraftRef.child(key).update({ requestQty: val }).catch(console.error);
    inventoryRef.child(key).update({ qtyNeeded: val }).catch(console.error);
    if (poItems[key]) poItems[key].qty = val;
  });

  poBody.addEventListener("click", (e) => {
    const t = e.target;
    if (!t.classList.contains("remove-from-po")) return;
    const key = t.dataset.key;
    if (!confirm("Remove this item from the draft PO?")) return;
    poDraftRef.child(key).remove().catch(console.error);
    inventoryRef.child(key).update({ qtyNeeded: 0 }).catch(console.error);
  });
}

// ---------- Approve restock ----------
if (approveBtn) {
  approveBtn.addEventListener("click", async () => {
    const draftSnap = await poDraftRef.get();
    if (!draftSnap.exists()) return alert("No items in draft to approve.");
    const draft = draftSnap.val();
    const keys = Object.keys(draft || {});
    if (!keys.length) return alert("No items in draft to approve.");

    if (!confirm("Approve restock and update inventory quantities now? This will apply all requested quantities to inventory and save a Completed PO.")) return;

    approveBtn.disabled = true;
    statusEl.textContent = "Processing restock...";

    try {
      const completedItems = [];

      for (const key of keys) {
        const node = draft[key] || {};
        const reqQty = Number(node.requestQty || 0);
        const name = node.name || "Unnamed";
        const size = node.size || "";
        const price = Number(node.price || 0);

        if (reqQty > 0) {
          await inventoryRef.child(key).child("quantity").transaction(curr => Number(curr || 0) + reqQty);
        }

        await inventoryRef.child(key).update({ qtyNeeded: 0 });

        const curSnap = await inventoryRef.child(key).get();
        const newQty = curSnap.exists() ? Number(curSnap.val().quantity || 0) : null;

        completedItems.push({ key, name, size, qty: reqQty, price, newQuantity: newQty });
      }

      // push completed grouped PO
      const pushed = await purchaseRef.push({
        createdAt: Date.now(),
        status: "Completed",
        items: completedItems,
        approvedBy: "Admin"
      });

      // clear draft
      await poDraftRef.remove();

      statusEl.textContent = "Restock completed and inventory updated.";

      // After writing completed PO, optionally offer to print/download the completed PO:
      // use the completedItems array for export/print if desired
    } catch (err) {
      console.error("Approve error", err);
      statusEl.textContent = "Error during restock. See console.";
      alert("Something went wrong while updating inventory. Check console for details.");
    } finally {
      approveBtn.disabled = false;
      setTimeout(()=> statusEl.textContent = "", 3000);
    }
  });
} else {
  console.warn("approveBtn not found");
}

// ---------- Export helpers (CSV, XLSX using SheetJS if available, PDF via jsPDF if available) ----------

function downloadBlob(content, filename, mime) {
  const blob = new Blob([content], { type: mime || "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function buildDraftArray() {
  // return array of objects for current draft
  return Object.keys(poItems).map(k => {
    const it = poItems[k];
    const qty = Number(it.qty || 0);
    const price = Number(it.price || 0);
    return {
      Product: it.name,
      Size: it.size || "",
      RequestedQty: qty,
      UnitPrice: price,
      Total: qty * price
    };
  });
}

function buildHistoryArray() {
  // flatten history into rows with PO id and date
  const rows = [];
  poHistory.slice().sort((a,b)=> (b.createdAt||0)-(a.createdAt||0)).forEach(po => {
    const date = po.createdAt ? new Date(po.createdAt).toLocaleString() : "—";
    const items = Array.isArray(po.items) ? po.items : Object.values(po.items || {});
    items.forEach(i => {
      rows.push({
        POKey: po.key,
        Date: date,
        Status: po.status || "",
        Product: i.name || "",
        Size: i.size || "",
        Qty: Number(i.qty || i.requestQty || 0),
        UnitPrice: Number(i.price || 0),
        Total: Number((Number(i.qty || i.requestQty || 0) * Number(i.price || 0)) || 0)
      });
    });
  });
  return rows;
}

// CSV generator from array of objects
function arrayToCsv(rows) {
  if (!rows || !rows.length) return "";
  const keys = Object.keys(rows[0]);
  const escCell = v => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    if (s.includes('"') || s.includes(',') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const header = keys.join(",");
  const lines = rows.map(r => keys.map(k => escCell(r[k])).join(","));
  return [header, ...lines].join("\n");
}

// XLSX export using SheetJS if available, otherwise fallback to CSV download
function exportArrayToXLSX(rows, filename = "export.xlsx", sheetName = "Sheet1") {
  if (!rows || !rows.length) {
    alert("No data to export.");
    return;
  }

  if (window.XLSX) {
    try {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
      XLSX.writeFile(wb, filename);
      return;
    } catch (err) {
      console.error("XLSX export failed:", err);
      alert("XLSX export failed, falling back to CSV.");
    }
  }

  // fallback: CSV
  const csv = arrayToCsv(rows);
  downloadBlob(csv, filename.replace(/\.xlsx$/i, ".csv"), "text/csv;charset=utf-8;");
}

// PDF export: try jsPDF (auto-table) if available, else open a printable window and call print()
async function exportRowsToPDF(rows, filename = "export.pdf", title = "Export") {
  if (!rows || !rows.length) {
    alert("No data to export.");
    return;
  }

  // prefer jsPDF + autotable if available
  if (window.jspdf && window.jspdf.jsPDF) {
    try {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      doc.setFontSize(14);
      doc.text(title, 40, 40);

      // convert rows to columns
      const keys = Object.keys(rows[0]);
      const head = [keys];
      const body = rows.map(r => keys.map(k => r[k] != null ? String(r[k]) : ""));

      // try to use autoTable if available
      if (doc.autoTable) {
        doc.autoTable({
          head,
          body,
          startY: 60,
          styles: { fontSize: 9 },
          headStyles: { fillColor: [240,240,240] },
          margin: { left: 40, right: 40 }
        });
        doc.save(filename);
        return;
      } else {
        // fallback simple text table (not ideal)
        let y = 60;
        const colWidth = 520 / keys.length;
        doc.setFontSize(9);
        // header
        keys.forEach((k,i)=>doc.text(String(k), 40 + i*colWidth, y));
        y += 14;
        body.forEach(row => {
          row.forEach((cell,i)=>doc.text(String(cell), 40 + i*colWidth, y));
          y += 12;
          if (y > 750) { doc.addPage(); y = 60; }
        });
        doc.save(filename);
        return;
      }
    } catch (err) {
      console.error("jsPDF export failed:", err);
      // fallback to print window
    }
  }

  // fallback: open printable HTML and call print (user can save as PDF)
  const win = window.open("", "_blank", "width=900,height=700");
  const keys = Object.keys(rows[0]);
  const css = `<style>body{font-family:Arial;padding:20px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:6px;text-align:left}th{background:#f3f4f6}</style>`;
  let html = `<html><head><title>${esc(title)}</title>${css}</head><body><h2>${esc(title)}</h2><table><thead><tr>`;
  keys.forEach(k => html += `<th>${esc(String(k))}</th>`);
  html += `</tr></thead><tbody>`;
  rows.forEach(r => {
    html += "<tr>";
    keys.forEach(k => html += `<td>${esc(r[k] != null ? String(r[k]) : "")}</td>`);
    html += "</tr>";
  });
  html += `</tbody></table></body></html>`;
  win.document.write(html);
  win.document.close();
  win.print();
}

// ---------- Export: current draft and history (XLSX/CSV/PDF) ----------
function exportDraftXLSX() {
  const rows = buildDraftArray();
  if (!rows.length) { alert("No draft items to export."); return; }
  exportArrayToXLSX(rows, `draft-po-${Date.now()}.xlsx`, "Draft PO");
}
function exportDraftCSV() {
  const rows = buildDraftArray();
  if (!rows.length) { alert("No draft items to export."); return; }
  const csv = arrayToCsv(rows);
  downloadBlob(csv, `draft-po-${Date.now()}.csv`, "text/csv;charset=utf-8;");
}
function exportDraftPDF() {
  const rows = buildDraftArray();
  if (!rows.length) { alert("No draft items to export."); return; }
  exportRowsToPDF(rows, `draft-po-${Date.now()}.pdf`, "Draft Purchase Order");
}

function exportHistoryXLSX() {
  const rows = buildHistoryArray();
  if (!rows.length) { alert("No history rows to export."); return; }
  exportArrayToXLSX(rows, `po-history-${Date.now()}.xlsx`, "PO History");
}
function exportHistoryCSV() {
  const rows = buildHistoryArray();
  if (!rows.length) { alert("No history rows to export."); return; }
  const csv = arrayToCsv(rows);
  downloadBlob(csv, `po-history-${Date.now()}.csv`, "text/csv;charset=utf-8;");
}
function exportHistoryPDF() {
  const rows = buildHistoryArray();
  if (!rows.length) { alert("No history rows to export."); return; }
  exportRowsToPDF(rows, `po-history-${Date.now()}.pdf`, "Purchase Order History");
}

// hook export buttons if present
if (exportDraftXlsxBtn) exportDraftXlsxBtn.onclick = exportDraftXLSX;
if (exportDraftCsvBtn) exportDraftCsvBtn.onclick = exportDraftCSV;
if (exportDraftPdfBtn) exportDraftPdfBtn.onclick = exportDraftPDF;
if (exportHistoryXlsxBtn) exportHistoryXlsxBtn.onclick = exportHistoryXLSX;
if (exportHistoryCsvBtn) exportHistoryCsvBtn.onclick = exportHistoryCSV;
if (exportHistoryPdfBtn) exportHistoryPdfBtn.onclick = exportHistoryPDF;

// ---------- Purchase history rendering (expandable) ----------
function renderHistory() {
  if (!historyBody) return;
  historyBody.innerHTML = "";

  if (!poHistory.length) {
    historyBody.innerHTML = `<tr><td colspan="4" class="empty">No purchase orders yet.</td></tr>`;
    return;
  }

  poHistory
    .slice()
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .forEach(po => {
      const tr = document.createElement("tr");
      const date = po.createdAt ? new Date(po.createdAt).toLocaleString() : "—";
      const items = Array.isArray(po.items) ? po.items : Object.values(po.items || {});

      tr.innerHTML = `
        <td>${esc(date)}</td>
        <td><span class="tag ${po.status && po.status.toLowerCase() === "completed" ? "tag-completed" : "tag-pending"}">
          ${esc(po.status || "Unknown")}
        </span></td>
        <td>${items.length}</td>
        <td><button class="expand-btn" data-key="${po.key}">▼</button></td>
      `;
      historyBody.appendChild(tr);

      // DETAILS ROW
      const detailRow = document.createElement("tr");
      detailRow.classList.add("po-detail", "hidden");
      detailRow.dataset.key = po.key;

      let grandTotal = 0;

      // items table
      let details = `
        <table class="inner-table">
          <tr>
            <th>Product</th>
            <th>Size</th>
            <th>Qty</th>
            <th>Price</th>
            <th>Total</th>
          </tr>
      `;

      items.forEach(i => {
        const qty = Number(i.qty || i.requestQty || 0);
        const price = Number(i.price || 0);
        const total = qty * price;
        grandTotal += total;

        details += `
          <tr>
            <td>${esc(i.name)}</td>
            <td>${esc(i.size || '')}</td>
            <td>${qty}</td>
            <td>${priceFmt(price)}</td>
            <td>${priceFmt(total)}</td>
          </tr>
        `;
      });

      details += `</table>`;

      // GRAND TOTAL OUTSIDE THE TABLE
      details += `
        <div style="margin-top:10px; font-weight:bold; text-align:right; color:#2c5530;">
          GRAND TOTAL: ${priceFmt(grandTotal)}
        </div>
      `;

      detailRow.innerHTML = `<td colspan="4">${details}</td>`;
      historyBody.appendChild(detailRow);
    });

  // Expand/collapse buttons
  historyBody.querySelectorAll(".expand-btn").forEach(btn => {
    btn.onclick = () => {
      const key = btn.dataset.key;
      const r = historyBody.querySelector(`tr.po-detail[data-key="${key}"]`);
      if (r) r.classList.toggle("hidden");
    };
  });
}


// ---------- Required qty single modal ----------
function openRequiredQtyModal(itemKey, itemName, currentQty) {
  selectedItemForPO = { key: itemKey, name: itemName, qty: currentQty };
  modalItemNameEl.innerText = `${itemName} (Current: ${currentQty})`;
  requiredQtyInput.value = "";
  requiredQtyModal.style.display = "flex";
}
function closeRequiredQtyModal() {
  selectedItemForPO = null;
  requiredQtyModal.style.display = "none";
}
window.confirmRequiredQty = async function () {
  const neededQty = Number(requiredQtyInput.value || 0);
  if (!selectedItemForPO) return alert("No item selected.");
  if (isNaN(neededQty) || neededQty < 0) return alert("Enter a valid quantity.");

  // Save qtyNeeded ONLY (do NOT add to PO)
  await inventoryRef.child(selectedItemForPO.key).update({ qtyNeeded: neededQty });

  closeRequiredQtyModal();
  alert("Quantity saved.");
};



// Debug helper
window._po_debug = () => ({ lowItems, poItems, poHistory, allInventory });

// populate add modal on load
populateAddProductTable();

// -------------------- CLOSE MODALS WHEN CLICKING OUTSIDE --------------------
window.addEventListener("click", function(e) {

  // Add Product Modal
  if (addProductModal && addProductModal.style.display !== "none") {
    const box = addProductModal.querySelector(".modal-content");
    if (box && !box.contains(e.target) && e.target === addProductModal) {
      addProductModal.style.display = "none";
    }
  }

  // Required Quantity Modal
  if (requiredQtyModal && requiredQtyModal.style.display !== "none") {
    const box = requiredQtyModal.querySelector(".modal-content");
    if (box && !box.contains(e.target) && e.target === requiredQtyModal) {
      requiredQtyModal.style.display = "none";
    }
  }

  // Bulk Request Modal (requestModal)
  if (requestModal && requestModal.style.display !== "none") {
    const box = requestModal.querySelector(".modal-content");
    if (box && !box.contains(e.target) && e.target === requestModal) {
      requestModal.style.display = "none";
    }
  }

});


// -------------------- CLOSE MODALS USING ESC KEY --------------------
document.addEventListener("keydown", function(e) {
  if (e.key === "Escape") {

    // Add Product Modal
    if (addProductModal && addProductModal.style.display !== "none") {
      addProductModal.style.display = "none";
    }

    // Required Qty Modal
    if (requiredQtyModal && requiredQtyModal.style.display !== "none") {
      requiredQtyModal.style.display = "none";
    }

    // Bulk Request Modal
    if (requestModal && requestModal.style.display !== "none") {
      requestModal.style.display = "none";
    }
  }
});
