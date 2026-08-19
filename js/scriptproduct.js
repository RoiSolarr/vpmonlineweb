import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import {
  getFirestore, collection, query, orderBy,
  onSnapshot, addDoc, updateDoc, deleteDoc, doc
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

// Firebase config
const firebaseConfig = {
  apiKey: self.firebaseApiKey,
  authDomain: "vpmonline-99ca1.firebaseapp.com",
  projectId: "vpmonline-99ca1",
  storageBucket: "vpmonline-99ca1.firebasestorage.app",
  messagingSenderId: "546519923173",
  appId: "1:546519923173:web:be9b3045c7041b2b19d70c",
  measurementId: "G-L4WQVJEP26"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// UI Elements
const adminLayout = document.getElementById('admin-layout');
const sidebar = document.getElementById('sidebar');
const mobileSidebarToggle = document.getElementById('mobile-sidebar-toggle');
const allComponentsLink = document.querySelector('.sidebar-nav li.has-nested > a');

const productForm = document.getElementById('product-form');
const productIdInput = document.getElementById('product-id');
const productNameInput = document.getElementById('product-name');
const productPriceInput = document.getElementById('product-price');
const productQuantityInput = document.getElementById('product-quantity');
const productSizeSelect = document.getElementById('product-size');
const submitProductButton = document.getElementById('submit-product');
const productsTableBody = document.getElementById('products-table-body');
const productMessage = document.createElement('div');
productMessage.id = "product-message";
productMessage.style.marginTop = "10px";
productMessage.style.fontWeight = "600";
productForm.appendChild(productMessage);

// Sidebar toggle
function toggleSidebar() {
  const isOpen = adminLayout.classList.toggle('sidebar-open');
  sidebar.style.transform = isOpen ? 'translateX(0)' : 'translateX(-100%)';

  let overlay = document.getElementById('sidebar-overlay');
  if (isOpen) {
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'sidebar-overlay';
      overlay.classList.add('sidebar-overlay');
      document.body.appendChild(overlay);
      overlay.addEventListener('click', toggleSidebar);
    }
  } else if (overlay) {
    overlay.remove();
  }
}

if (mobileSidebarToggle) {
  mobileSidebarToggle.addEventListener('click', toggleSidebar);
}

window.addEventListener('resize', () => {
  if (window.innerWidth >= 768) {
    adminLayout.classList.remove('sidebar-open');
    sidebar.style.transform = 'translateX(0)';
    const overlay = document.getElementById('sidebar-overlay');
    if (overlay) overlay.remove();
  }
});

if (allComponentsLink) {
  allComponentsLink.addEventListener('click', function (event) {
    event.preventDefault();
    const parentLi = this.closest('li.has-nested');
    if (parentLi) parentLi.classList.toggle('active');
  });
}

function showMessage(msg, isSuccess = true) {
  productMessage.textContent = msg;
  productMessage.style.color = isSuccess ? 'green' : 'red';
  setTimeout(() => productMessage.textContent = '', 4000);
}

function resetForm() {
  productForm.reset();
  productIdInput.value = '';
  submitProductButton.textContent = 'Create Product';
}

// Handle form submit
productForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const product = {
    name: productNameInput.value.trim(),
    price: parseFloat(productPriceInput.value),
    quantity: parseInt(productQuantityInput.value),
    size: productSizeSelect.value
  };

  submitProductButton.disabled = true;
  submitProductButton.textContent = productIdInput.value ? 'Updating...' : 'Saving...';

  try {
    if (productIdInput.value) {
      await updateDoc(doc(db, 'products', productIdInput.value), product);
      showMessage("✅ Product updated successfully!");
    } else {
      await addDoc(collection(db, 'products'), product);
      showMessage("✅ Product created successfully!");
    }
    resetForm();
  } catch (error) {
    console.error("❌ Error saving product:", error);
    showMessage("❌ Failed to save product. Please try again.", false);
  } finally {
    submitProductButton.disabled = false;
    submitProductButton.textContent = productIdInput.value ? 'Update Product' : 'Create Product';
  }
});

function editProduct(productId, product) {
  productIdInput.value = productId;
  productNameInput.value = product.name;
  productPriceInput.value = product.price;
  productQuantityInput.value = product.quantity;
  productSizeSelect.value = product.size;
  submitProductButton.textContent = 'Update Product';
  productNameInput.focus();
}

async function deleteProduct(productId) {
  if (confirm("Are you sure you want to delete this product?")) {
    try {
      await deleteDoc(doc(db, 'products', productId));
      showMessage("🗑️ Product deleted successfully!");
    } catch (error) {
      console.error("❌ Error deleting product:", error);
      showMessage("❌ Failed to delete product. Please try again.", false);
    }
  }
}

// Ensure user is logged in
onAuthStateChanged(auth, (user) => {
  if (!user) {
    alert("You must be logged in to access this page.");
    window.location.href = "login.html";
    return;
  }

  // Listen to product changes
  const productsQuery = query(collection(db, 'products'), orderBy('name', 'asc'));
  onSnapshot(productsQuery, (snapshot) => {
    productsTableBody.innerHTML = '';
    snapshot.forEach((docSnap) => {
      const product = docSnap.data();
      const productId = docSnap.id;

      const row = document.createElement('tr');

      // Name
      const nameCell = document.createElement('td');
      nameCell.textContent = product.name;
      row.appendChild(nameCell);

      // Price
      const priceCell = document.createElement('td');
      priceCell.textContent = `$${product.price.toFixed(2)}`;
      row.appendChild(priceCell);

      // Quantity
      const quantityCell = document.createElement('td');
      quantityCell.textContent = product.quantity;
      row.appendChild(quantityCell);

      // Size
      const sizeCell = document.createElement('td');
      sizeCell.textContent = product.size;
      row.appendChild(sizeCell);

      // Actions
      const actionsCell = document.createElement('td');
      const actionButtons = document.createElement('div');
      actionButtons.classList.add('action-buttons');

      const editButton = document.createElement('button');
      editButton.classList.add('edit-button');
      editButton.textContent = 'Edit';
      editButton.addEventListener('click', () => editProduct(productId, product));
      actionButtons.appendChild(editButton);

      const deleteButton = document.createElement('button');
      deleteButton.classList.add('delete-button');
      deleteButton.textContent = 'Delete';
      deleteButton.addEventListener('click', () => deleteProduct(productId));
      actionButtons.appendChild(deleteButton);

      actionsCell.appendChild(actionButtons);
      row.appendChild(actionsCell);

      productsTableBody.appendChild(row);
    });
  }, (error) => {
    console.error("Error fetching products:", error);
    showMessage("❌ Failed to load products.", false);
  });
});
s