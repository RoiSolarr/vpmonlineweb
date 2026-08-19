/**
 * Import function triggers from their respective submodules:
 *
 * const {onCall} = require("firebase-functions/v2/https");
 * const {onDocumentWritten} = require("firebase-functions/v2/firestore");
 *
 * See a full list of supported triggers at https://firebase.google.com/docs/functions
 */

const {setGlobalOptions} = require("firebase-functions");
const {onRequest} = require("firebase-functions/https");
const logger = require("firebase-functions/logger");

// For cost control, you can set the maximum number of containers that can be
// running at the same time. This helps mitigate the impact of unexpected
// traffic spikes by instead downgrading performance. This limit is a
// per-function limit. You can override the limit for each function using the
// `maxInstances` option in the function's options, e.g.
// `onRequest({ maxInstances: 5 }, (req, res) => { ... })`.
// NOTE: setGlobalOptions does not apply to functions using the v1 API. V1
// functions should each use functions.runWith({ maxInstances: 10 }) instead.
// In the v1 API, each function can only serve one request per container, so
// this will be the maximum concurrent request count.
setGlobalOptions({ maxInstances: 10 });

// Create and deploy your first functions
// https://firebase.google.com/docs/functions/get-started

// exports.helloWorld = onRequest((request, response) => {
//   logger.info("Hello logs!", {structuredData: true});
//   response.send("Hello from Firebase!");
// });

const functions = require("firebase-functions");
const admin = require("firebase-admin");

// Initialize Firebase Admin only once
try {
  admin.app();
} catch (e) {
  admin.initializeApp();
}

// 🔔 Notify user when admin sends a chat message
exports.notifyUserOnAdminMessage = functions.database
  .ref("chats/{userId}/messages/{messageId}")
  .onCreate(async (snapshot, context) => {
    const message = snapshot.val();
    const userId = context.params.userId;

    // Only send notification if the sender is the admin
    if (message.senderId !== "admin") return null;

    // Get user's FCM token from Realtime Database
    const tokenRef = admin.database().ref(`users/${userId}/fcmToken`);
    const tokenSnapshot = await tokenRef.once("value");
    const fcmToken = tokenSnapshot.val();

    if (!fcmToken) {
      console.log("No FCM token for user:", userId);
      return null;
    }

    // Notification payload
    const payload = {
      notification: {
        title: "New Message from Admin",
        body: message.text || "You have a new message!",
      },
    };

    try {
      await admin.messaging().sendToDevice(fcmToken, payload);
      console.log("✅ Notification sent to user:", userId);
    } catch (error) {
      console.error("❌ Error sending notification:", error);
    }

    return null;
  });

  
