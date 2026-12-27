
importScripts("https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js");

firebase.initializeApp({
   apiKey: "AIzaSyCXwTJsYtRJlSTmiVxxD4GDtoAYYVVuh2A",
  authDomain: "together-fb13d.firebaseapp.com",
  projectId: "together-fb13d",
  storageBucket: "together-fb13d.firebasestorage.app",
  messagingSenderId: "243278037899",
  appId: "1:243278037899:web:c1d1f721790f9eafae258e"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || "Together";
  const options = {
    body: payload.notification?.body || "Your person is now available ❤️",
    icon: `${self.registration.scope}icon.svg`
  };

  self.registration.showNotification(title, options);
});
