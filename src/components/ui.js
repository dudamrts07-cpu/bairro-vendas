// src/components/ui.js
import { forwardRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors, radius, shadow, spacing } from '../theme';

// ---------- Feedback tátil (nunca quebra o app se não houver suporte) ----------
function safe(fn) {
  try {
    const result = fn();
    if (result && typeof result.catch === 'function') result.catch(() => {});
  } catch (e) {
    // sem suporte a haptics (ex.: web): ignora
  }
}

export const haptic = {
  light: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  select: () => safe(() => Haptics.selectionAsync()),
  success: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  error: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};

// ---------- Button ----------
const buttonVariants = {
  primary: { bg: colors.primary, fg: '#FFFFFF', border: null },
  secondary: { bg: '#FFFFFF', fg: colors.primaryDark, border: colors.primary },
  danger: { bg: colors.danger, fg: '#FFFFFF', border: null },
  ghost: { bg: 'transparent', fg: colors.primaryDark, border: null },
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  compact = false, // versão de 44 de altura, para links
  icon, // nome de ícone do Ionicons (opcional)
  style,
  accessibilityLabel,
}) {
  const v = buttonVariants[variant] || buttonVariants.primary;
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={() => {
        haptic.light();
        if (onPress) onPress();
      }}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: v.bg },
        v.border ? { borderWidth: 1.5, borderColor: v.border } : null,
        pressed ? { opacity: 0.85 } : null,
        isDisabled ? { opacity: 0.55 } : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} accessibilityLabel="Carregando" />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={22} color={v.fg} style={{ marginRight: spacing.sm }} /> : null}
          <Text style={[styles.buttonText, { color: v.fg }]} numberOfLines={1} adjustsFontSizeToFit>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

// ---------- Input ----------
export const Input = forwardRef(function Input(
  { label, error, secureTextEntry, onFocus, onBlur, style, ...props },
  ref
) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(!!secureTextEntry);

  // O leitor de tela anuncia o nome do campo junto com o erro.
  const baseLabel = props.accessibilityLabel || label;
  const a11yLabel = error && baseLabel ? `${baseLabel}. ${error}` : baseLabel;

  return (
    <View style={[styles.field, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.inputWrap, focused && styles.inputFocused, !!error && styles.inputError]}>
        <TextInput
          ref={ref}
          style={[styles.input, secureTextEntry ? { paddingRight: 0 } : null]}
          placeholderTextColor={colors.placeholder}
          secureTextEntry={hidden}
          onFocus={(e) => {
            setFocused(true);
            if (onFocus) onFocus(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            if (onBlur) onBlur(e);
          }}
          {...props}
          accessibilityLabel={a11yLabel}
        />
        {secureTextEntry ? (
          <Pressable
            onPress={() => {
              haptic.select();
              setHidden((h) => !h);
            }}
            style={styles.eye}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Mostrar senha' : 'Ocultar senha'}
          >
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={24} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
});

// ---------- Card ----------
export function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

// ---------- Empty (estado vazio amigável) ----------
export function Empty({ emoji = '🙂', title, hint, children, style }) {
  return (
    <View style={[styles.empty, style]}>
      <Text style={styles.emptyEmoji}>{emoji}</Text>
      {title ? <Text style={styles.emptyTitle}>{title}</Text> : null}
      {hint ? <Text style={styles.emptyHint}>{hint}</Text> : null}
      {children ? <View style={{ marginTop: spacing.lg, alignSelf: 'stretch' }}>{children}</View> : null}
    </View>
  );
}

// ---------- Chip (filtros) ----------
export function Chip({ label, selected = false, onPress, style }) {
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        if (onPress) onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        selected ? styles.chipSelected : null,
        pressed ? { opacity: 0.85 } : null,
        style,
      ]}
    >
      <Text
        style={[styles.chipText, selected ? styles.chipTextSelected : null]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

// ---------- Banner (mensagem de erro / sucesso / info) ----------
const bannerTypes = {
  error: { bg: colors.dangerSoft, fg: '#991B1B', icon: 'alert-circle' },
  success: { bg: colors.primarySoft, fg: '#166534', icon: 'checkmark-circle' },
  info: { bg: colors.infoSoft, fg: '#1E3A8A', icon: 'information-circle' },
};

export function Banner({ type = 'info', message, style }) {
  if (!message) return null;
  const t = bannerTypes[type] || bannerTypes.info;
  return (
    <View
      style={[styles.banner, { backgroundColor: t.bg }, style]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Ionicons name={t.icon} size={22} color={t.fg} style={{ marginRight: spacing.sm, marginTop: 1 }} />
      <Text style={[styles.bannerText, { color: t.fg }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: radius.md,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  buttonCompact: { minHeight: 44, paddingHorizontal: spacing.lg },
  // 19px em negrito conta como "texto grande" (contraste mínimo de 3:1)
  buttonText: { fontSize: 19, fontWeight: '800', flexShrink: 1 },

  field: { marginBottom: spacing.lg },
  label: { fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 6 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: '#FFFFFF',
    paddingLeft: spacing.lg,
  },
  inputFocused: { borderColor: colors.primary },
  inputError: { borderColor: colors.danger },
  input: {
    flex: 1,
    minHeight: 50,
    fontSize: 17,
    color: colors.text,
    paddingRight: spacing.lg,
    ...Platform.select({ web: { outlineStyle: 'none' } }),
  },
  eye: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  error: { color: colors.danger, fontSize: 13, fontWeight: '600', marginTop: 6 },

  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 20,
    ...shadow,
  },

  empty: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  emptyEmoji: { fontSize: 52, marginBottom: spacing.md },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.text, textAlign: 'center' },
  emptyHint: { fontSize: 15, color: colors.muted, textAlign: 'center', marginTop: spacing.xs, lineHeight: 21 },

  chip: {
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: colors.border,
    marginRight: spacing.sm,
  },
  chipSelected: { backgroundColor: colors.primaryDark, borderColor: colors.primaryDark },
  chipText: { fontSize: 15, fontWeight: '700', color: colors.text },
  chipTextSelected: { color: '#FFFFFF' },

  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  bannerText: { flex: 1, fontSize: 14, fontWeight: '600', lineHeight: 20 },
});