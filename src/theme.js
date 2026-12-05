// src/theme.js
import { Platform } from 'react-native';

export const colors = {
  primary: '#16A34A',
  primaryDark: '#15803D',
  primarySoft: '#DCFCE7',
  bg: '#F6F7F9',
  card: '#FFFFFF',
  text: '#111827',
  muted: '#6B7280',
  placeholder: '#6B7280', // contraste mínimo de 4,5:1 sobre branco
  border: '#E5E7EB',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  info: '#1D4ED8',
  infoSoft: '#DBEAFE',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const radius = { sm: 12, md: 16, lg: 24, pill: 999 };

// Sombra suave. Na web usamos boxShadow (as props shadow* geram aviso no react-native-web).
export const shadow = Platform.select({
  web: { boxShadow: '0px 4px 16px rgba(17, 24, 39, 0.08)' },
  default: {
    shadowColor: '#111827',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
});

// Formata número como moeda brasileira: 1234.5 -> "R$ 1.234,50".
// Implementação manual para ficar igual em Android, iOS e web.
export function brl(value) {
  const n = Number(value) || 0;
  const [int, dec] = Math.abs(n).toFixed(2).split('.');
  const withDots = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${n < 0 ? '-' : ''}R$ ${withDots},${dec}`;
}