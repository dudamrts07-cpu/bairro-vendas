// src/screens/DashboardScreen.js
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Banner, Button, Card, Chip, Empty } from '../components/ui';
import { BarChart, Donut, Kpi, RankBars } from '../components/Charts';
import { authErrorMessage, useAuth } from '../context/AuthContext';
import { subscribeSales } from '../services/db';
import { brl, colors, spacing } from '../theme';

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const PAYMENT_META = {
  dinheiro: { label: 'Dinheiro', color: '#16A34A' },
  pix: { label: 'Pix', color: '#0EA5E9' },
  cartao: { label: 'Cartão', color: '#F59E0B' },
};

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const round2 = (n) => Math.round(n * 100) / 100;
const salesLabel = (n) => (n === 0 ? 'nenhuma venda' : n === 1 ? '1 venda' : `${n} vendas`);

export default function DashboardScreen({ navigation }) {
  const { user, profile } = useAuth();
  const insets = useSafeAreaInsets();
  const uid = user ? user.uid : null;

  const [days, setDays] = useState(7);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  // Início do período: 00:00 do primeiro dia (hoje conta como o último dia).
  const since = useMemo(() => {
    const t = new Date();
    return new Date(t.getFullYear(), t.getMonth(), t.getDate() - (days - 1));
  }, [days]);

  useEffect(() => {
    if (!uid) return undefined;
    setLoading(true);
    const unsubscribe = subscribeSales(
      uid,
      since,
      (list) => {
        setSales(list);
        setLoadError(null);
        setLoading(false);
      },
      (err) => {
        setLoadError(authErrorMessage(err));
        setLoading(false);
      }
    );
    return unsubscribe;
  }, [uid, since]);

  // Todos os agregados do painel são calculados aqui, de uma vez.
  const stats = useMemo(() => {
    const dayList = [];
    const index = {};
    for (let i = 0; i < days; i++) {
      const date = new Date(since.getFullYear(), since.getMonth(), since.getDate() + i);
      const key = dayKey(date);
      index[key] = i;
      dayList.push({
        key,
        label: days <= 7 ? WEEKDAYS[date.getDay()] : `${pad(date.getDate())}/${pad(date.getMonth() + 1)}`,
        fullLabel: `${WEEKDAYS[date.getDay()]} ${pad(date.getDate())}/${pad(date.getMonth() + 1)}`,
        value: 0,
        count: 0,
      });
    }

    const pay = {
      dinheiro: { value: 0, count: 0 },
      pix: { value: 0, count: 0 },
      cartao: { value: 0, count: 0 },
    };
    const byProduct = {};
    let revenue = 0;
    let count = 0;

    sales.forEach((s) => {
      const i = index[dayKey(s.createdAt)];
      if (i === undefined) return; // fora do período
      const total = Number(s.total) || 0;
      revenue += total;
      count += 1;
      dayList[i].value += total;
      dayList[i].count += 1;

      if (pay[s.payment]) {
        pay[s.payment].value += total;
        pay[s.payment].count += 1;
      }

      (s.items || []).forEach((item) => {
        const key = item.productId || item.name;
        if (!byProduct[key]) byProduct[key] = { key, name: item.name || 'Produto', qty: 0, revenue: 0 };
        const qty = Number(item.qty) || 0;
        byProduct[key].qty += qty;
        byProduct[key].revenue += (Number(item.price) || 0) * qty;
      });
    });

    const last = dayList.length - 1;
    const today = dayList[last];

    let best = null;
    dayList.forEach((d) => {
      if (d.value > 0 && (!best || d.value > best.value)) best = d;
    });

    const barData = dayList.map((d, i) => ({
      key: d.key,
      label: d.label,
      fullLabel: d.fullLabel,
      value: round2(d.value),
      sub: d.count ? salesLabel(d.count) : 'sem vendas',
      highlight: i === last,
    }));

    const donutData = Object.keys(PAYMENT_META).map((k) => ({
      key: k,
      label: PAYMENT_META[k].label,
      color: PAYMENT_META[k].color,
      value: round2(pay[k].value),
      sub: salesLabel(pay[k].count),
    }));

    const rankData = Object.values(byProduct)
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 5)
      .map((p) => ({ key: p.key, label: p.name, value: p.qty, sub: `${brl(round2(p.revenue))} em vendas` }));

    return {
      revenue: round2(revenue),
      count,
      avg: count ? round2(revenue / count) : 0,
      todayValue: round2(today.value),
      todayCount: today.count,
      best,
      barData,
      donutData,
      rankData,
    };
  }, [sales, since, days]);

  const canGoBack = navigation && navigation.canGoBack && navigation.canGoBack();
  const period = `Últimos ${days} dias`;
  const firstLoad = loading && sales.length === 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: spacing.xxl + insets.bottom }}
      >
        <View style={styles.container}>
          {/* Cabeçalho */}
          <View style={styles.header}>
            {canGoBack ? (
              <Button
                title="Voltar"
                icon="chevron-back"
                variant="ghost"
                compact
                onPress={() => navigation.goBack()}
                style={styles.backButton}
              />
            ) : null}
            <Text style={styles.title}>Painel</Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {profile && profile.businessName ? `Resumo de ${profile.businessName}` : 'Resumo do seu negócio'}
            </Text>
          </View>

          {/* Filtro 7 / 30 dias */}
          <View style={styles.filter}>
            <Chip label="7 dias" selected={days === 7} onPress={() => setDays(7)} />
            <Chip label="30 dias" selected={days === 30} onPress={() => setDays(30)} />
          </View>

          <Banner type="error" message={loadError} />

          {firstLoad ? (
            <View style={styles.center}>
              <ActivityIndicator color={colors.primary} size="large" />
            </View>
          ) : (
            <View style={{ opacity: loading ? 0.5 : 1 }}>
              {/* 4 cartões */}
              <View style={styles.kpiRow}>
                <Kpi label="Faturamento" value={brl(stats.revenue)} hint={period} icon="cash-outline" />
                <Kpi
                  label="Vendas de hoje"
                  value={brl(stats.todayValue)}
                  hint={salesLabel(stats.todayCount)}
                  icon="today-outline"
                />
              </View>
              <View style={styles.kpiRow}>
                <Kpi label="Nº de vendas" value={String(stats.count)} hint={period} icon="receipt-outline" />
                <Kpi label="Ticket médio" value={brl(stats.avg)} hint="por venda" icon="trending-up-outline" />
              </View>

              {stats.count === 0 && !loading ? (
                <Card style={{ marginTop: spacing.lg }}>
                  <Empty
                    emoji="📊"
                    title="Nenhuma venda neste período"
                    hint="Registre vendas na tela Vender e os gráficos aparecem aqui."
                  >
                    <Button title="Ir para Vender" onPress={() => navigation.navigate('Vender')} />
                  </Empty>
                </Card>
              ) : (
                <>
                  <Card style={styles.section}>
                    <Text style={styles.cardTitle}>Vendas por dia</Text>
                    <Text style={styles.cardSub}>
                      {stats.best
                        ? `Melhor dia: ${stats.best.fullLabel} · ${brl(round2(stats.best.value))}`
                        : 'Faturamento diário'}
                    </Text>
                    <BarChart data={stats.barData} formatValue={brl} />
                  </Card>

                  <Card style={styles.section}>
                    <Text style={styles.cardTitle}>Formas de pagamento</Text>
                    <Text style={styles.cardSub}>Quanto entrou em cada uma</Text>
                    <Donut
                      data={stats.donutData}
                      formatValue={brl}
                      centerTop="Total"
                      centerBottom={brl(stats.revenue)}
                    />
                  </Card>

                  <Card style={styles.section}>
                    <Text style={styles.cardTitle}>Mais vendidos</Text>
                    <Text style={styles.cardSub}>Top 5 por quantidade</Text>
                    <RankBars data={stats.rankData} formatValue={(q) => `${q} un.`} />
                  </Card>
                </>
              )}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: spacing.lg },
  header: { paddingTop: spacing.md, paddingBottom: spacing.md },
  backButton: { alignSelf: 'flex-start', paddingHorizontal: 0, marginBottom: spacing.xs },
  title: { fontSize: 28, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 15, color: colors.muted, marginTop: 2 },
  filter: { flexDirection: 'row', marginBottom: spacing.lg },
  center: { paddingVertical: spacing.xxl, alignItems: 'center', justifyContent: 'center' },
  kpiRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  section: { marginTop: spacing.md },
  cardTitle: { fontSize: 18, fontWeight: '800', color: colors.text },
  cardSub: { fontSize: 14, color: colors.muted, marginTop: 2, marginBottom: spacing.lg },
});