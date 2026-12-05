// src/navigation/index.js
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Banner, haptic } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { LoginScreen, RegisterScreen } from '../screens/AuthScreens';
import DashboardScreen from '../screens/DashboardScreen';
import ProductsScreen from '../screens/ProductsScreen';
import ProfileScreen from '../screens/ProfileScreen';
import SellScreen from '../screens/SellScreen';
import { colors, spacing } from '../theme';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.bg,
    card: colors.card,
    text: colors.text,
    border: colors.border,
  },
};

// Ícone cheio quando a aba está ativa, contornado quando não está.
const TAB_ICONS = {
  Painel: { active: 'stats-chart', inactive: 'stats-chart-outline' },
  Vender: { active: 'cart', inactive: 'cart-outline' },
  Produtos: { active: 'cube', inactive: 'cube-outline' },
  Perfil: { active: 'person', inactive: 'person-outline' },
};

function Splash() {
  return (
    <View style={styles.splash}>
      <Text style={styles.splashEmoji}>🛒</Text>
      <Text style={styles.splashTitle}>Bairro Vendas</Text>
      <ActivityIndicator
        color={colors.primary}
        size="large"
        accessibilityLabel="Carregando"
        style={{ marginTop: spacing.lg }}
      />
    </View>
  );
}

// Aviso de falta de conexão, por cima de qualquer tela. Só aparece depois de 2,5 s offline
// (evita piscar em quedas rápidas) e não bloqueia os toques.
function OfflineNotice() {
  const { online } = useAuth();
  const insets = useSafeAreaInsets();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (online) {
      setShow(false);
      return undefined;
    }
    const timer = setTimeout(() => setShow(true), 2500);
    return () => clearTimeout(timer);
  }, [online]);

  if (!show) return null;

  return (
    <View style={[styles.offline, { top: insets.top + spacing.sm, pointerEvents: 'none' }]}>
      <Banner
        type="error"
        message="Sem conexão com a internet. Você pode consultar os dados, mas só consegue salvar quando a conexão voltar."
        style={{ marginBottom: 0 }}
      />
    </View>
  );
}

// Usuário deslogado: login e cadastro.
function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
    </Stack.Navigator>
  );
}

// Usuário logado: 4 abas.
// backBehavior="none": o botão "Voltar" das telas só aparece onde existe para onde voltar.
function MainTabs() {
  return (
    <Tab.Navigator
      initialRouteName="Painel"
      backBehavior="none"
      screenListeners={{ tabPress: () => haptic.select() }}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primaryDark,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '700' },
        tabBarStyle: { backgroundColor: '#FFFFFF', borderTopColor: colors.border },
        tabBarIcon: ({ focused, color, size }) => (
          <Ionicons
            name={focused ? TAB_ICONS[route.name].active : TAB_ICONS[route.name].inactive}
            size={size}
            color={color}
          />
        ),
      })}
    >
      <Tab.Screen name="Painel" component={DashboardScreen} />
      <Tab.Screen name="Vender" component={SellScreen} />
      <Tab.Screen name="Produtos" component={ProductsScreen} />
      <Tab.Screen name="Perfil" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

export default function Navigation() {
  const { loading, isAuthenticated } = useAuth();

  if (loading) return <Splash />;

  return (
    <View style={{ flex: 1 }}>
      <NavigationContainer theme={navTheme}>{isAuthenticated ? <MainTabs /> : <AuthStack />}</NavigationContainer>
      {isAuthenticated ? <OfflineNotice /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  splashEmoji: { fontSize: 56 },
  splashTitle: { fontSize: 28, fontWeight: '800', color: colors.primaryDark, marginTop: spacing.sm },
  offline: { position: 'absolute', left: spacing.lg, right: spacing.lg, zIndex: 50 },
});