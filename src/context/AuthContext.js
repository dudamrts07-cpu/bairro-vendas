// src/context/AuthContext.js
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth } from '../config/firebase';
import {
  createUserProfile,
  ensureUserProfile,
  setOnline as setDbOnline,
  subscribeUserProfile,
} from '../services/db';

const AuthContext = createContext(null);

// Se o perfil não chegar nesse tempo (ex.: sem internet), liberamos o app mesmo assim.
const PROFILE_TIMEOUT_MS = 12000;

// Traduz erros do Firebase para mensagens amigáveis em português.
export function authErrorMessage(error) {
  const code = (error && error.code) || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-login-credentials':
      return 'E-mail ou senha incorretos.';
    case 'auth/invalid-email':
      return 'E-mail inválido. Confira se digitou certo.';
    case 'auth/missing-email':
      return 'Informe seu e-mail.';
    case 'auth/missing-password':
      return 'Informe sua senha.';
    case 'auth/email-already-in-use':
      return 'Este e-mail já está cadastrado. Tente entrar.';
    case 'auth/weak-password':
      return 'Senha muito fraca. Use pelo menos 6 caracteres.';
    case 'auth/network-request-failed':
    case 'offline':
      return 'Sem conexão com a internet. Conecte-se e tente novamente.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
    case 'auth/user-disabled':
      return 'Esta conta foi desativada.';
    case 'auth/operation-not-allowed':
      return 'Login por e-mail e senha não está habilitado no Firebase.';
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid':
      return 'Chave do Firebase inválida. Confira o arquivo .env.';
    case 'permission-denied':
    case 'firestore/permission-denied':
      return 'Sem permissão para acessar os dados. Confira as regras do Firestore.';
    case 'unavailable':
      return 'Serviço indisponível no momento. Tente novamente.';
    default:
      return 'Algo deu errado. Tente novamente.';
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true); // aguardando a sessão salva
  const [profile, setProfile] = useState(null);
  const [profileReady, setProfileReady] = useState(false);
  const [profileError, setProfileError] = useState(null);
  const [registering, setRegistering] = useState(false);
  const [serverOnline, setServerOnline] = useState(true); // dados vindo do servidor (não do cache)
  const [browserOnline, setBrowserOnline] = useState(true); // só na web: navigator.onLine
  const registeringRef = useRef(false);

  // Sessão: o Firebase restaura a sessão salva (AsyncStorage no celular, localStorage na web).
  useEffect(() => {
    auth.languageCode = 'pt-BR'; // e-mails do Firebase (ex.: redefinir senha) em português
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setInitializing(false);
    });
    return unsubscribe;
  }, []);

  // Web: o navegador avisa na hora quando a internet cai ou volta.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.addEventListener) {
      return undefined;
    }
    const update = () => setBrowserOnline(typeof navigator === 'undefined' || navigator.onLine !== false);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  // Perfil: escuta users/{uid} em tempo real enquanto houver usuário logado.
  // Também serve de "termômetro" da conexão: dados vindos do cache = sem conexão com o servidor.
  const uid = user ? user.uid : null;
  useEffect(() => {
    setProfile(null);
    setProfileError(null);
    setProfileReady(false);
    if (!user) {
      setServerOnline(true);
      return undefined;
    }

    const current = user;
    const timer = setTimeout(() => {
      setProfileError('Não foi possível carregar seus dados. Verifique a conexão com a internet.');
      setProfileReady(true);
    }, PROFILE_TIMEOUT_MS);

    const unsubscribe = subscribeUserProfile(
      current.uid,
      (data, meta) => {
        clearTimeout(timer);
        setServerOnline(!meta.fromCache);
        setProfile(data);
        setProfileError(null);
        setProfileReady(true);
        // Conta sem documento (e não é um cadastro em andamento): cria perfil básico.
        if (!data && !meta.fromCache && !registeringRef.current) {
          ensureUserProfile(current).catch(() => {});
        }
      },
      (err) => {
        clearTimeout(timer);
        setProfileError(authErrorMessage(err));
        setProfileReady(true);
      }
    );
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  const online = serverOnline && browserOnline;

  // Avisa a camada de dados (db.js) para recusar gravações sem conexão.
  useEffect(() => {
    setDbOnline(online);
  }, [online]);

  const signUp = useCallback(async ({ name, businessName, email, password }) => {
    registeringRef.current = true;
    setRegistering(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      try {
        await createUserProfile(cred.user.uid, {
          name,
          businessName,
          email: cred.user.email || email,
        });
        await updateProfile(cred.user, { displayName: name.trim() }).catch(() => {});
      } catch (err) {
        // Não deixa conta "órfã" (sem documento de perfil): remove e devolve o erro.
        await deleteUser(cred.user).catch(() => {});
        throw err;
      }
    } finally {
      registeringRef.current = false;
      setRegistering(false);
    }
  }, []);

  const signIn = useCallback(async (email, password) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const resetPassword = useCallback(async (email) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  // Só consideramos "logado" depois que o cadastro terminou de gravar o perfil.
  const isAuthenticated = !!user && !registering;
  const loading = initializing || (isAuthenticated && !profileReady);

  const value = useMemo(
    () => ({
      user,
      profile,
      profileError,
      loading,
      isAuthenticated,
      online,
      signUp,
      signIn,
      resetPassword,
      logout,
    }),
    [user, profile, profileError, loading, isAuthenticated, online, signUp, signIn, resetPassword, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de <AuthProvider>.');
  return ctx;
}