// firebase-secrets.example.js
// -----------------------------------------------------------------------------
// TEMPLATE ONLY — safe to commit to GitHub.
//
// Setup:
//   1. Copy this file and rename the copy to "firebase-secrets.js"
//   2. Fill in your Firebase project's Web API key
//      (Firebase Console → Project settings → General → "Your apps" → SDK setup)
//   3. Never commit the real "firebase-secrets.js" — it's already in .gitignore
// -----------------------------------------------------------------------------
self.firebaseApiKey = "YOUR_FIREBASE_WEB_API_KEY";

// Used only by register-admin.html to bootstrap the first admin account.
self.bootstrapAdminEmail = "you@example.com";
self.bootstrapAdminPassword = "choose-a-strong-password";

// Semaphore SMS API key, used by js/OrderStatus.js to send shipping SMS notifications.
// Get yours from https://semaphore.co after creating an account.
self.semaphoreApiKey = "YOUR_SEMAPHORE_API_KEY";
