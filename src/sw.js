import { precacheAndRoute } from "workbox-precaching";
import { initializeApp } from "firebase/app";
import { getMessaging, onBackgroundMessage } from "firebase/messaging/sw";

precacheAndRoute(self.__WB_MANIFEST);

const firebaseConfig = {
  apiKey: "AIzaSyCXwTJsYtRJlSTmiVxxD4GDtoAYYVVuh2A",
  authDomain: "together-fb13d.firebaseapp.com",
  projectId: "together-fb13d",
  messagingSenderId: "243278037899",
  appId: "1:243278037899:web:c1d1f721790f9eafae258e"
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
