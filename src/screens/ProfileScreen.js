// src/screens/ProfileScreen.js
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Banner, Button, Card, Input, haptic } from '../components/ui';
import { authErrorMessage, useAuth } from '../context/AuthContext';
import { updateUserProfile } from '../services/db';
import { colors, radius, spacing } from '../theme';

// Formata enquanto digita: (11) 91234-5678 ou (11) 1234-5678
function formatPhone(text) {
  const d = String(text).replace(/\D/g, '').slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

const clean = (s) => String(s || '').trim().replace(/\s+/g, ' ');

export default function ProfileScreen() {
  const { user, profile, profileError, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const uid = user ? user.uid : null;

  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirmingLogout, setConfirmingLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const businessRef = useRef(null);
  const phoneRef = useRef(null);

  // Preenche o formulário quando o perfil chega (uma vez por usuário).
  const profileId = profile ? profile.id : null;
  useEffect(() => {
    if (!profile) return;
    setName(profile.name || '');
    setBusinessName(profile.businessName || '');
    setPhone(profile.phone || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId]);

  const clearError = (field) => {
    setErrors((prev) => ({ ...prev, [field]: undefined }));
    setMessage(null);
  };

  const hasChanges =
    !!profile &&
    (clean(name) !== clean(profile.name) ||
      clean(businessName) !== clean(profile.businessName) ||
      phone.trim() !== String(profile.phone || '').trim());

  // Avatar e títulos usam os dados SALVOS (não o que está sendo digitado).
  const savedName = clean(profile && profile.name) || clean(user && user.displayName);
  const initial = (savedName || (user && user.email) || '?').trim().charAt(0).toUpperCase();

  function validate() {
    const next = {};
    if (clean(name).length < 2) next.name = 'Informe seu nome.';
    if (clean(businessName).length < 2) next.businessName = 'Informe o nome do seu negócio.';
    const digits = phone.replace(/\D/g, '');
    if (digits.length > 0 && digits.length < 10) {
      next.phone = 'Telefone inválido. Use DDD + número. Ex.: (11) 91234-5678';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSave() {
    setMessage(null);
    if (!validate()) {
      haptic.error();
      return;
    }
    setSaving(true);
    try {
      await updateUserProfile(uid, {
        name: clean(name),
        businessName: clean(businessName),
        phone: phone.trim(),
      });
      haptic.success();
      setName(clean(name));
      setBusinessName(clean(businessName));
      setMessage({ type: 'success', text: 'Dados atualizados com sucesso.' });
    } catch (e) {
      haptic.error();
      setMessage({ type: 'error', text: authErrorMessage(e) });
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      haptic.success();
    } catch (e) {
      haptic.error();
      setConfirmingLogout(false);
      setMessage({ type: 'error', text: authErrorMessage(e) });
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: spacing.xxl + insets.bottom }}
        >
          <View style={styles.container}>
            {/* Avatar */}
            <View style={styles.hero}>
              <View style={styles.avatar} accessibilityLabel={`Avatar com a letra ${initial}`}>
                <Text style={styles.avatarText}>{initial}</Text>
              </View>
              <Text style={styles.heroName} numberOfLines={1}>
                {savedName || 'Seu perfil'}
              </Text>
              <Text style={styles.heroBusiness} numberOfLines={1}>
                {(profile && profile.businessName) || 'Seu negócio'}
              </Text>
              <Text style={styles.heroEmail} numberOfLines={1}>
                {(user && user.email) || ''}
              </Text>
            </View>

            <Banner type="error" message={profileError} />

            {/* Editar dados */}
            <Card>
              <Text style={styles.cardTitle}>Meus dados</Text>

              <Banner type={message ? message.type : undefined} message={message ? message.text : null} />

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
                maxLength={60}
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
                maxLength={60}
                returnKeyType="next"
                onSubmitEditing={() => phoneRef.current?.focus()}
              />

              <Input
                ref={phoneRef}
                label="Telefone (opcional)"
                value={phone}
                onChangeText={(t) => {
                  setPhone(formatPhone(t));
                  clearError('phone');
                }}
                error={errors.phone}
                placeholder="(11) 91234-5678"
                keyboardType="phone-pad"
                autoComplete="tel"
                maxLength={15}
                returnKeyType="done"
                onSubmitEditing={handleSave}
              />

              <View style={styles.emailBox}>
                <Text style={styles.emailLabel}>E-mail da conta</Text>
                <Text style={styles.emailValue} numberOfLines={1}>
                  {(user && user.email) || '—'}
                </Text>
                <Text style={styles.emailHint}>O e-mail não pode ser alterado por aqui.</Text>
              </View>

              <Button
                title="Salvar alterações"
                icon="checkmark-circle-outline"
                onPress={handleSave}
                loading={saving}
                disabled={!hasChanges || loggingOut}
                style={{ marginTop: spacing.lg }}
              />
            </Card>

            {/* Sair */}
            <Card style={{ marginTop: spacing.lg }}>
              <Text style={styles.cardTitle}>Sessão</Text>
              {confirmingLogout ? (
                <View style={styles.confirmBox}>
                  <Text style={styles.confirmTitle}>Sair da conta?</Text>
                  <Text style={styles.confirmText}>
                    Você vai precisar entrar de novo com e-mail e senha. Seus dados continuam salvos.
                  </Text>
                  <Button
                    title="Sim, sair"
                    variant="danger"
                    icon="log-out-outline"
                    onPress={handleLogout}
                    loading={loggingOut}
                    style={{ marginTop: spacing.md }}
                  />
                  <Button
                    title="Cancelar"
                    variant="secondary"
                    onPress={() => setConfirmingLogout(false)}
                    disabled={loggingOut}
                    style={{ marginTop: spacing.sm }}
                  />
                </View>
              ) : (
                <Button
                  title="Sair da conta"
                  variant="danger"
                  icon="log-out-outline"
                  onPress={() => setConfirmingLogout(true)}
                  disabled={saving}
                  style={{ marginTop: spacing.md }}
                />
              )}
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: spacing.lg },

  hero: { alignItems: 'center', paddingTop: spacing.xl, paddingBottom: spacing.xl },
  avatar: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  avatarText: { fontSize: 40, fontWeight: '800', color: '#FFFFFF' },
  heroName: { fontSize: 24, fontWeight: '800', color: colors.text, maxWidth: '100%' },
  heroBusiness: { fontSize: 16, fontWeight: '700', color: colors.primaryDark, marginTop: 2, maxWidth: '100%' },
  heroEmail: { fontSize: 14, color: colors.muted, marginTop: 2, maxWidth: '100%' },

  cardTitle: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: spacing.lg },

  emailBox: {
    borderRadius: radius.md,
    backgroundColor: colors.bg,
    padding: spacing.md,
  },
  emailLabel: { fontSize: 13, fontWeight: '700', color: colors.muted },
  emailValue: { fontSize: 16, fontWeight: '600', color: colors.text, marginTop: 2 },
  emailHint: { fontSize: 12, color: colors.muted, marginTop: 2 },

  confirmBox: {
    padding: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
  },
  confirmTitle: { fontSize: 17, fontWeight: '800', color: '#991B1B' },
  confirmText: { fontSize: 14, color: '#991B1B', marginTop: 4, lineHeight: 20 },
});