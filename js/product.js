// ==========================
// Firebase Config
// ==========================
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

// ==========================
// Initialize Firebase
// ==========================
firebase.initializeApp(firebaseConfig);

// Database reference
const db = firebase.database().ref("products");
const inventoryDb = firebase.database().ref("inventory");

// Elements
const productList = document.getElementById("productBody");
const productForm = document.getElementById("productForm");

// ==========================
// ADD PRODUCT FUNCTION
// ==========================
productForm.addEventListener("submit", function (e) {
  e.preventDefault();

  const name = document.getElementById("productName").value.trim();
  const size = document.getElementById("productSize").value.trim();
  const price = parseFloat(document.getElementById("productPrice").value);
  const imageUrl = document.getElementById("productImageUrl").value.trim();

  if (!name || !size || isNaN(price) || !imageUrl) {
    alert("⚠️ Please fill in all fields correctly.");
    return;
  }

  const createdAt = Date.now();

  const newProductRef = db.push();
  const productData = { name, size, price, imageUrl, createdAt };

  newProductRef
    .set(productData)
    .then(() => {
      // ✅ Also create a matching record in "inventory"
      const inventoryData = {
        name,
        size,
        price,
        quantity: 0, // default stock
        productId: newProductRef.key, // link between products and inventory
      };

      return inventoryDb.child(newProductRef.key).set(inventoryData);
    })
    .then(() => {
      alert("✅ Product added successfully and synced to inventory!");
      productForm.reset();
    })
    .catch((error) => console.error("❌ Error adding product:", error));
});

// ==========================
// FETCH & DISPLAY PRODUCTS
// ==========================
function fetchProducts() {
  db.on("value", (snapshot) => {
    productList.innerHTML = "";

    if (!snapshot.exists()) {
      productList.innerHTML = `
        <tr>
          <td colspan="5">No products found.</td>
        </tr>
      `;
      return;
    }

    snapshot.forEach((childSnapshot) => {
      const id = childSnapshot.key;
      const product = childSnapshot.val();
      const row = document.createElement("tr");

      // ✅ Create image element with placeholder fallback
      const img = document.createElement("img");
      img.src =
        product.imageUrl && product.imageUrl.trim() !== ""
          ? product.imageUrl
          : "https://placehold.co/400";
      img.width = 100;
      img.alt = product.name || "Product Image";
      img.onerror = function () {
        this.onerror = null; // prevent infinite loop
        this.src = "https://placehold.co/400"; // fallback placeholder
      };

      // Build row
      row.innerHTML = `
        <td></td>
        <td>${product.name}</td>
        <td>${product.size}</td>
        <td>₱${product.price}</td>
        <td>
          <button class="editBtn" data-id="${id}">Edit</button>
          <button class="deleteBtn" data-id="${id}">Delete</button>
        </td>
      `;

      // Insert image into the first column
      row.querySelector("td").appendChild(img);

      productList.appendChild(row);
    });

    // Attach delete events
    document.querySelectorAll(".deleteBtn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const id = e.target.dataset.id;
        if (confirm("Are you sure you want to delete this product?")) {
          db.child(id).remove();
          inventoryDb.child(id).remove();
        }
      });
    });

    // Attach edit events
    document.querySelectorAll(".editBtn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const id = e.target.dataset.id;
        editProductRow(id, snapshot.val()[id]);
      });
    });
  });
}

// ==========================
// EDIT PRODUCT ROW
// ==========================
function editProductRow(id, product) {
  const row = document.querySelector(`button[data-id='${id}']`).closest("tr");

  row.innerHTML = `
    <td><input type="text" value="${product.imageUrl}" id="editImage-${id}" style="width:150px"></td>
    <td><input type="text" value="${product.name}" id="editName-${id}"></td>
    <td><input type="text" value="${product.size}" id="editSize-${id}" style="width:50px"></td>
    <td><input type="number" value="${product.price}" id="editPrice-${id}" style="width:70px"></td>
    <td>
      <button class="saveBtn" data-id="${id}">Save</button>
      <button class="cancelBtn" data-id="${id}">Cancel</button>
    </td>
  `;

  // Save updated product
  row.querySelector(".saveBtn").addEventListener("click", () => {
    const updatedProduct = {
      imageUrl: document.getElementById(`editImage-${id}`).value,
      name: document.getElementById(`editName-${id}`).value,
      size: document.getElementById(`editSize-${id}`).value,
      price: parseFloat(document.getElementById(`editPrice-${id}`).value),
    };
    db.child(id).update(updatedProduct);
     inventoryDb.child(id).update({
      name: updatedProduct.name,
      size: updatedProduct.size,
      price: updatedProduct.price,
    });
  });

  // Cancel → reload products
  row.querySelector(".cancelBtn").addEventListener("click", () => {
    fetchProducts();
  });
}

// ==========================
// Run on page load
// ==========================
fetchProducts();

document.addEventListener("DOMContentLoaded", () => {
  const searchInput = document.getElementById("searchInput");

  if (searchInput) {
    searchInput.addEventListener("input", function () {
      const filter = this.value.toLowerCase();
      const rows = document.querySelectorAll("#productBody tr");

      rows.forEach(row => {
        const name = row.querySelector("td:nth-child(2)")?.textContent.toLowerCase() || "";
        const size = row.querySelector("td:nth-child(3)")?.textContent.toLowerCase() || "";

        if (name.includes(filter) || size.includes(filter)) {
          row.style.display = "";
        } else {
          row.style.display = "none";
        }
      });
    });
  }
});