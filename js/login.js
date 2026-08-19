// Import the Firebase SDK modules we need
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";  
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";  
import { getDatabase, ref, set, get } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";  

// Firebase project configuration (taken from Firebase Console)
const firebaseConfig = {
  apiKey: self.firebaseApiKey,
  authDomain: "vpmonline-99ca1.firebaseapp.com",
  databaseURL: "https://vpmonline-99ca1-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "vpmonline-99ca1",
  storageBucket: "vpmonline-99ca1.firebasestorage.app",
  messagingSenderId: "546519923173",
  appId: "1:546519923173:web:be9b3045c7041b2b19d70c",
  measurementId: "G-L4WQVJEP26"
};

// Initialize Firebase app, authentication, and database
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

// ✅ Function to create a new admin account
export async function createAdminAccount(email, password) {
    try {
        // Create user with email + password (adds to Firebase Auth system)
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        // Save this user's UID under "admins" in Realtime Database
        // This is what makes them an *admin* in your system
        await set(ref(db, 'admins/' + user.uid), {
            email: email,
            role: 'admin',
            createdAt: new Date().toISOString() // Timestamp
        });

        console.log("Admin account created successfully");
        return user; // Return the created user object
    } catch (error) {
        console.error("Error creating admin account:", error.message);
        throw error; // Rethrow error so caller can handle it
    }
}

// ✅ Function for admin login
export async function login(email, password) {
    try {
        // Try logging into Firebase Authentication
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        // Check if this user exists in "admins" path in Realtime Database
        const adminRef = ref(db, 'admins/' + user.uid);
        const snapshot = await get(adminRef);

        if (snapshot.exists()) {
            // ✅ This user is an admin
            console.log("Admin login successful");
            window.location.href = 'home.html'; // Redirect to dashboard
            return user;
        } else {
            // 🚫 Not an admin → immediately log them out
            await signOut(auth);
            throw new Error("Access denied: Only admin accounts can log in");
        }
    } catch (error) {
        console.error("Login error:", error.message);
        throw error;
    }
}

// ✅ Logout function
export async function logout() {
    try {
        await signOut(auth); // Ends Firebase Auth session
        console.log("User logged out successfully");
    } catch (error) {
        console.error("Logout error:", error.message);
        throw error;
    }
}

// ✅ Listen for login state changes (auto runs on login/logout)
onAuthStateChanged(auth, (user) => {
    if (user) {
        console.log("User is signed in:", user.email);
    } else {
        console.log("No user is signed in");
    }
});

// ✅ Login form submission handler
document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault(); // Prevent page reload when form submits

    // Get user input values from the login form
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('passwordInput').value;
    const loginButton = document.getElementById('loginButton');

    // Disable login button to prevent multiple clicks
    loginButton.disabled = true;
    loginButton.textContent = 'Logging in...';
    console.log("Attempting to login with:", email, password);

    try {
        await login(email, password); // Call login function
        console.log("Login successful");
        alert("Login successful! Redirecting to admin dashboard...");
      
    } catch (error) {
        // Show error if login fails
        alert("Login failed: " + error.message);
        loginButton.disabled = false; // Re-enable button
        loginButton.textContent = 'Login';
    }
});
