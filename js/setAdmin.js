const admin = require("firebase-admin");
const serviceAccount = require("./serviceAccountKey.json"); // make sure the file name matches

// Initialize Firebase Admin
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

// Replace with the UID of the user you want to make admin
const uid = "p6HFvecncSZaeiPT5FUrMEABKbS2";

admin.auth().setCustomUserClaims(uid, { admin: true })
  .then(() => {
    console.log(`✅ User ${uid} is now an admin.`);
    process.exit(0);
  })
  .catch(error => {
    console.error("❌ Error setting admin claim:", error);
    process.exit(1);
  });
