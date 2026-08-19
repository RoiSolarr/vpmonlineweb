importScripts("https://www.gstatic.com/firebasejs/9.22.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/9.22.1/firebase-messaging-compat.js");
importScripts("firebase-secrets.js");

firebase.initializeApp({
  apiKey: self.firebaseApiKey,
  authDomain: "vpmonline-99ca1.firebaseapp.com",
  projectId: "vpmonline-99ca1",
  storageBucket: "vpmonline-99ca1.appspot.com",
  messagingSenderId: "546519923173",
  appId: "1:546519923173:web:be9b3045c7041b2b19d70c",
});

// Initialize messaging
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log("📨 Background message received:", payload);
  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
