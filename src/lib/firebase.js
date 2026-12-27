
import { initializeApp } from "firebase/app";
import {
  getMessaging,
  getToken,
  isSupported,
  onMessage
} from "firebase/messaging";

const config = {
     apiKey: "AIzaSyCXwTJsYtRJlSTmiVxxD4GDtoAYYVVuh2A",
  authDomain: "together-fb13d.firebaseapp.com",
  projectId: "together-fb13d",
  messagingSenderId: "243278037899",
  appId: "1:243278037899:web:c1d1f721790f9eafae258e"
};

const app = initializeApp(config);

export async function enablePush() {
  if (!("Notification" in window) || !("serviceWorker" in navigator)) {
    throw new Error("Push notifications are not supported by this browser.");
  }

  if (!(await isSupported())) {
    throw new Error("Firebase messaging is not supported here.");
  }

  const permission = await Notification.requestPermission();

  if (permission !== "granted") {
    throw new Error("Notification permission was not granted.");
  }

  const messaging = getMessaging(app);

  const registration = await navigator.serviceWorker.register(
    `${import.meta.env.BASE_URL}firebase-messaging-sw.js`,
    { scope: import.meta.env.BASE_URL }
  );

  await navigator.serviceWorker.ready;

  const token = await getToken(messaging, {
    vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY,
    serviceWorkerRegistration: registration
  });

  if (!token) {
    throw new Error("Could not create a push token. Try again.");
  }

  return token;
}

export async function listenForMessages() {
  if (!(await isSupported())) return;

  const messaging = getMessaging(app);

  return onMessage(messaging, async (payload) => {
    const title = payload.notification?.title || "Together";
    const body =
      payload.notification?.body || "Your partner is available now.";
if (Notification.permission === "granted") {
  const registration = await navigator.serviceWorker.ready;

  await registration.showNotification(title, {
    body,
    icon: `${import.meta.env.BASE_URL}icon.svg`
  });
}
  });
}



