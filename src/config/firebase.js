// Configuração do Firebase para CELULAR (iOS/Android via Expo Go).
// Na web, o Metro usa automaticamente o arquivo firebase.web.js.
import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, initializeAuth, getReactNativePersistence } from 'firebase/auth';
import { initializeFirestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';

// As variáveis precisam ser lidas de forma estática (process.env.NOME)
// para o Expo conseguir embuti-las no app.
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
  console.warn(
    '[Firebase] Variáveis EXPO_PUBLIC_FIREBASE_* ausentes. Preencha o .env e reinicie com: npx expo start -c'
  );
}

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// initializeAuth lança erro se já foi chamado (ex.: Fast Refresh).
// Nesse caso, reaproveitamos a instância existente.
let auth;
try {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
} catch (e) {
  auth = getAuth(app);
}

// Detecta automaticamente quando é preciso usar long polling (mais estável em redes móveis).
let db;
try {
  db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
} catch (e) {
  const { getFirestore } = require('firebase/firestore');
  db = getFirestore(app);
}

export { app, auth, db };