import { precacheAndRoute } from "workbox-precaching";
import { initializeApp } from "firebase/app";
import { getMessaging, onBackgroundMessage } from "firebase/messaging/sw";

precacheAndRoute(self.__WB_MANIFEST);

const firebaseConfig = {
  // Yahan firebase.js wala same config object paste karo
};

const app = initializeApp(firebaseConfig);
const messaging = getMessaging(app);

onBackgroundMessage(messaging, (payload) => {
  const title = payload.notification?.title || "Together";
  const body =
    payload.notification?.body || "Your partner is available now.";

  self.registration.showNotification(title, {
    body,
    icon: `${self.registration.scope}icon.svg`
  });
});
