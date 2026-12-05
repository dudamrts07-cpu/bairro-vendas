// src/screens/AuthScreens.js
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Banner, Button, Card, Input, haptic } from '../components/ui';
import { authErrorMessage, useAuth } from '../context/AuthContext';
import { colors, spacing } from '../theme';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function AuthLayout({ title, subtitle, children }) {
  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.container}>
            <View style={styles.header}>
              <View style={styles.logo}>
                <Text style={styles.logoEmoji}>🛒</Text>
              </View>
              <Text style={styles.brand}>Bairro Vendas</Text>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
            </View>
            <Card>{children}</Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ======================= LOGIN =======================
export function LoginScreen({ navigation }) {
  const { signIn, resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null); // { type: 'error' | 'success', text }
  const [submitting, setSubmitting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const passwordRef = useRef(null);

  const clearError = (field) => setErrors((prev) => ({ ...prev, [field]: undefined }));

  function validate() {
    const next = {};
    if (!email.trim()) next.email = 'Informe seu e-mail.';
    else if (!EMAIL_RE.test(email.trim())) next.email = 'E-mail inválido. Confira se digitou certo.';
    if (!password) next.password = 'Informe sua senha.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleLogin() {
    setMessage(null);
    if (!validate()) {
      haptic.error();
      return;
    }
    setSubmitting(true);
    try {
      await signIn(email, password);
      haptic.success();
    } catch (e) {
      haptic.error();
      setMessage({ type: 'error', text: authErrorMessage(e) });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReset() {
    setMessage(null);
    const value = email.trim();
    if (!value || !EMAIL_RE.test(value)) {
      haptic.error();
      setErrors({ email: 'Digite seu e-mail acima para receber o link de redefinição.' });
      return;
    }
    setErrors({});
    setResetting(true);
    try {
      await resetPassword(value);
      setMessage({
        type: 'success',
        text: 'Se existir uma conta com este e-mail, enviamos um link para redefinir a senha. Veja também a caixa de spam.',
      });
    } catch (e) {
      haptic.error();
      setMessage({ type: 'error', text: authErrorMessage(e) });
    } finally {
      setResetting(false);
    }
  }

  return (
    <AuthLayout title="Bem-vindo de volta" subtitle="Entre para acompanhar as vendas do seu negócio.">
      <Banner type={message?.type} message={message?.text} />

      <Input
        label="E-mail"
        value={email}
        onChangeText={(t) => {
          setEmail(t);
          clearError('email');
        }}
        error={errors.email}
        placeholder="voce@exemplo.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />

      <Input
        ref={passwordRef}
        label="Senha"
        value={password}
        onChangeText={(t) => {
          setPassword(t);
          clearError('password');
        }}
        error={errors.password}
        placeholder="Sua senha"
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        returnKeyType="done"
        onSubmitEditing={handleLogin}
      />

      <Button title="Entrar" onPress={handleLogin} loading={submitting} disabled={resetting} />

      <Button
        title="Esqueci minha senha"
        variant="ghost"
        compact
        onPress={handleReset}
        loading={resetting}
        disabled={submitting}
        style={{ marginTop: spacing.sm }}
      />

      <View style={styles.divider} />

      <Text style={styles.switchText}>Ainda não tem conta?</Text>
      <Button
        title="Criar conta"
        variant="secondary"
        onPress={() => navigation.navigate('Register')}
        disabled={submitting}
        style={{ marginTop: spacing.sm }}
      />
    </AuthLayout>
  );
}

// ======================= CADASTRO =======================
export function RegisterScreen({ navigation }) {
  const { signUp } = useAuth();
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const businessRef = useRef(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);

  const clearError = (field) => setErrors((prev) => ({ ...prev, [field]: undefined }));

  function validate() {
    const next = {};
    if (name.trim().length < 2) next.name = 'Informe seu nome.';
    if (businessName.trim().length < 2) next.businessName = 'Informe o nome do seu negócio.';
    if (!email.trim()) next.email = 'Informe seu e-mail.';
    else if (!EMAIL_RE.test(email.trim())) next.email = 'E-mail inválido. Confira se digitou certo.';
    if (!password) next.password = 'Crie uma senha.';
    else if (password.length < 6) next.password = 'A senha precisa ter pelo menos 6 caracteres.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleRegister() {
    setMessage(null);
    if (!validate()) {
      haptic.error();
      return;
    }
    setSubmitting(true);
    try {
      await signUp({ name, businessName, email, password });
      haptic.success();
    } catch (e) {
      haptic.error();
      setMessage({ type: 'error', text: authErrorMessage(e) });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Criar conta" subtitle="Leva menos de um minuto. Depois é só cadastrar seus produtos.">
      <Banner type={message?.type} message={message?.text} />

      <Input
        label="Seu nome"
        value={name}
        onChangeText={(t) => {
          setName(t);
          clearError('name');
        }}
        error={errors.name}
        placeholder="Ex.: Maria Silva"
        autoCapitalize="words"
        autoComplete="name"
        returnKeyType="next"
        onSubmitEditing={() => businessRef.current?.focus()}
      />

      <Input
        ref={businessRef}
        label="Nome do negócio"
        value={businessName}
        onChangeText={(t) => {
          setBusinessName(t);
          clearError('businessName');
        }}
        error={errors.businessName}
        placeholder="Ex.: Padaria do Bairro"
        autoCapitalize="words"
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
      />

      <Input
        ref={emailRef}
        label="E-mail"
        value={email}
        onChangeText={(t) => {
          setEmail(t);
          clearError('email');
        }}
        error={errors.email}
        placeholder="voce@exemplo.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />

      <Input
        ref={passwordRef}
        label="Senha"
        value={password}
        onChangeText={(t) => {
          setPassword(t);
          clearError('password');
        }}
        error={errors.password}
        placeholder="Mínimo de 6 caracteres"
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
        returnKeyType="done"
        onSubmitEditing={handleRegister}
      />

      <Button title="Criar conta" onPress={handleRegister} loading={submitting} />

      <View style={styles.divider} />

      <Text style={styles.switchText}>Já tem uma conta?</Text>
      <Button
        title="Voltar para o login"
        variant="secondary"
        onPress={() => navigation.navigate('Login')}
        disabled={submitting}
        style={{ marginTop: spacing.sm }}
      />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl },
  container: { width: '100%', maxWidth: 480, alignSelf: 'center' },
  header: { alignItems: 'center', marginBottom: spacing.xl },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  logoEmoji: { fontSize: 34 },
  brand: { fontSize: 30, fontWeight: '800', color: colors.primaryDark },
  title: { fontSize: 20, fontWeight: '800', color: colors.text, marginTop: spacing.sm },
  subtitle: { fontSize: 15, color: colors.muted, textAlign: 'center', marginTop: 4, lineHeight: 21 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.lg },
  switchText: { fontSize: 15, color: colors.muted, textAlign: 'center' },
});