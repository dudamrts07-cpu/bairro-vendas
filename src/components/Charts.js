// src/components/Charts.js
// Gráficos desenhados à mão com react-native-svg (sem biblioteca de gráficos).
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { Card, haptic } from './ui';
import { colors, radius, spacing } from '../theme';

const BAR = colors.primary;
const BAR_TODAY = colors.primaryDark;
const BAR_SELECTED = '#14532D';

// Rótulo curto para o topo das barras: 8,9 | 120 | 1,2k
function compact(v) {
  if (v >= 1000) return `${(v / 1000).toFixed(1).replace('.', ',')}k`;
  if (v >= 100) return String(Math.round(v));
  return Number.isInteger(v) ? String(v) : v.toFixed(1).replace('.', ',');
}

/* ---------------------------- Kpi ---------------------------- */
export function Kpi({ label, value, hint, icon, style }) {
  return (
    <Card style={[styles.kpi, style]}>
      <View style={styles.kpiIcon}>
        <Ionicons name={icon} size={20} color={colors.primaryDark} />
      </View>
      <Text style={styles.kpiLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.kpiValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {hint ? (
        <Text style={styles.kpiHint} numberOfLines={1}>
          {hint}
        </Text>
      ) : null}
    </Card>
  );
}

/* -------------------------- BarChart --------------------------
   data: [{ key, label, fullLabel, value, sub, highlight }]
   Toque em uma barra, ou use as setas ‹ › (alvo de 44 px), para ver o valor de cada dia.
   A área de toque das barras é feita com Pressable (por cima do SVG), porque
   onPress em formas do react-native-svg quebra na web. */
export function BarChart({ data, height = 190, formatValue }) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    setSelected(null);
  }, [data]);

  const fmt = formatValue || ((v) => String(v));
  const n = data.length;
  const max = Math.max(0, ...data.map((d) => d.value));
  const topPad = 18;
  const bottomPad = 28;
  const plotH = height - topPad - bottomPad;
  const slot = width / Math.max(1, n);
  const barW = Math.max(3, Math.min(34, slot * 0.62));
  const showValues = n <= 7;
  const labelEvery = n <= 7 ? 1 : n <= 14 ? 2 : 5;

  const sel = selected !== null ? data[selected] : null;

  function goPrev() {
    haptic.select();
    setSelected((cur) => (cur === null ? n - 1 : Math.max(0, cur - 1)));
  }

  function goNext() {
    haptic.select();
    setSelected((cur) => (cur === null ? n - 1 : Math.min(n - 1, cur + 1)));
  }

  return (
    <View>
      <View style={styles.captionRow}>
        <Pressable
          onPress={goPrev}
          disabled={selected === 0}
          style={[styles.navBtn, selected === 0 ? { opacity: 0.35 } : null]}
          accessibilityRole="button"
          accessibilityLabel="Dia anterior"
        >
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.caption} numberOfLines={2} accessibilityLiveRegion="polite">
          {sel
            ? `${sel.fullLabel}: ${fmt(sel.value)}${sel.sub ? ` · ${sel.sub}` : ''}`
            : 'Toque em uma barra ou use as setas para ver os detalhes.'}
        </Text>
        <Pressable
          onPress={goNext}
          disabled={selected === n - 1}
          style={[styles.navBtn, selected === n - 1 ? { opacity: 0.35 } : null]}
          accessibilityRole="button"
          accessibilityLabel="Próximo dia"
        >
          <Ionicons name="chevron-forward" size={22} color={colors.text} />
        </Pressable>
      </View>

      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height }}>
        {width > 0 ? (
          <>
            <Svg width={width} height={height}>
              {[0, 0.5, 1].map((f) => {
                const y = topPad + plotH * (1 - f);
                return (
                  <Line
                    key={f}
                    x1={0}
                    x2={width}
                    y1={y}
                    y2={y}
                    stroke={colors.border}
                    strokeWidth={1}
                    strokeDasharray={f === 0 ? undefined : '4 4'}
                  />
                );
              })}

              {data.map((d, i) => {
                const h = max > 0 ? (d.value / max) * plotH : 0;
                const barH = d.value > 0 ? Math.max(3, h) : 2;
                const x = i * slot + (slot - barW) / 2;
                const y = topPad + plotH - barH;
                const fill =
                  d.value <= 0
                    ? colors.border
                    : i === selected
                    ? BAR_SELECTED
                    : d.highlight
                    ? BAR_TODAY
                    : BAR;
                return (
                  <G key={d.key}>
                    <Rect x={x} y={y} width={barW} height={barH} rx={Math.min(6, barW / 2)} fill={fill} />
                    {showValues && d.value > 0 ? (
                      <SvgText
                        x={x + barW / 2}
                        y={y - 4}
                        fontSize="11"
                        fontWeight="700"
                        fill={colors.text}
                        textAnchor="middle"
                      >
                        {compact(d.value)}
                      </SvgText>
                    ) : null}
                    {(n - 1 - i) % labelEvery === 0 ? (
                      <SvgText
                        x={x + barW / 2}
                        y={height - 8}
                        fontSize="11"
                        fill={colors.muted}
                        textAnchor="middle"
                      >
                        {d.label}
                      </SvgText>
                    ) : null}
                  </G>
                );
              })}
            </Svg>

            {/* Área de toque de cada dia: uma coluna por barra, por cima do SVG */}
            <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
              {data.map((d, i) => (
                <Pressable
                  key={`hit-${d.key}`}
                  style={{ flex: 1 }}
                  onPress={() => setSelected((cur) => (cur === i ? null : i))}
                  accessibilityRole="button"
                  accessibilityLabel={`${d.fullLabel}: ${fmt(d.value)}`}
                />
              ))}
            </View>
          </>
        ) : null}
      </View>
    </View>
  );
}

/* ---------------------------- Donut ----------------------------
   data: [{ key, label, value, color, sub }]
   A rosca começa às 12h: strokeDashoffset = c/4 - deslocamento acumulado
   (sem rotation/origin no <G>, que geram aviso na web). */
export function Donut({ data, size = 150, strokeWidth = 26, centerTop, centerBottom, formatValue }) {
  const fmt = formatValue || ((v) => String(v));
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const cx = size / 2;

  let acc = 0;
  const arcs =
    total > 0
      ? data
          .filter((d) => d.value > 0)
          .map((d) => {
            const len = (d.value / total) * c;
            const arc = { ...d, len, offset: acc };
            acc += len;
            return arc;
          })
      : [];

  return (
    <View style={styles.donutWrap}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          <Circle cx={cx} cy={cx} r={r} stroke={colors.border} strokeWidth={strokeWidth} fill="none" />
          {arcs.map((a) => (
            <Circle
              key={a.key}
              cx={cx}
              cy={cx}
              r={r}
              stroke={a.color}
              strokeWidth={strokeWidth}
              fill="none"
              strokeDasharray={`${a.len} ${Math.max(0, c - a.len)}`}
              strokeDashoffset={c / 4 - a.offset}
            />
          ))}
        </Svg>
        <View style={[styles.donutCenter, { pointerEvents: 'none' }]}>
          {centerTop ? <Text style={styles.donutTop}>{centerTop}</Text> : null}
          {centerBottom ? (
            <Text style={styles.donutBottom} numberOfLines={1} adjustsFontSizeToFit>
              {centerBottom}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.legend}>
        {data.map((d) => {
          const pct = total > 0 ? Math.round((d.value / total) * 100) : 0;
          return (
            <View key={d.key} style={styles.legendRow}>
              <View style={[styles.dot, { backgroundColor: d.color }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.legendLabel} numberOfLines={1}>
                  {d.label}{' '}
                  <Text style={styles.legendPct}>{pct}%</Text>
                </Text>
                <Text style={styles.legendValue} numberOfLines={1}>
                  {fmt(d.value)}
                  {d.sub ? ` · ${d.sub}` : ''}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/* ---------------------------- RankBars ----------------------------
   data: [{ key, label, value, sub }] já ordenado. */
export function RankBars({ data, formatValue }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <View>
      {data.map((d, i) => (
        <View key={d.key || `${d.label}-${i}`} style={styles.rankRow}>
          <View style={styles.rankTop}>
            <View style={[styles.rankIndex, i === 0 ? { backgroundColor: colors.primaryDark } : null]}>
              <Text style={[styles.rankIndexText, i === 0 ? { color: '#FFFFFF' } : null]}>{i + 1}</Text>
            </View>
            <Text style={styles.rankName} numberOfLines={1}>
              {d.label}
            </Text>
            <Text style={styles.rankValue} numberOfLines={1}>
              {formatValue ? formatValue(d.value) : d.value}
            </Text>
          </View>
          <View style={styles.rankTrack}>
            <View
              style={[
                styles.rankFill,
                {
                  width: `${Math.max(4, (d.value / max) * 100)}%`,
                  backgroundColor: i === 0 ? colors.primaryDark : colors.primary,
                },
              ]}
            />
          </View>
          {d.sub ? <Text style={styles.rankSub}>{d.sub}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  kpi: { padding: spacing.lg, flex: 1 },
  kpiIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  kpiLabel: { fontSize: 13, fontWeight: '700', color: colors.muted },
  kpiValue: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: 2 },
  kpiHint: { fontSize: 12, color: colors.muted, marginTop: 2 },

  captionRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  caption: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted,
    minHeight: 36,
    textAlign: 'center',
    textAlignVertical: 'center',
    paddingHorizontal: spacing.sm,
  },
  navBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  donutWrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  donutCenter: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 34 },
  donutTop: { fontSize: 12, fontWeight: '700', color: colors.muted },
  donutBottom: { fontSize: 18, fontWeight: '800', color: colors.text },
  legend: { flex: 1, minWidth: 150 },
  legendRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 6 },
  dot: { width: 14, height: 14, borderRadius: 7, marginRight: spacing.md },
  legendLabel: { fontSize: 15, fontWeight: '800', color: colors.text },
  legendPct: { fontSize: 13, fontWeight: '700', color: colors.muted },
  legendValue: { fontSize: 13, color: colors.muted, marginTop: 1 },

  rankRow: { marginBottom: spacing.lg },
  rankTop: { flexDirection: 'row', alignItems: 'center' },
  rankIndex: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  rankIndexText: { fontSize: 13, fontWeight: '800', color: colors.primaryDark },
  rankName: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  rankValue: { fontSize: 15, fontWeight: '800', color: colors.text, marginLeft: spacing.sm },
  rankTrack: {
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    marginTop: 6,
    overflow: 'hidden',
  },
  rankFill: { height: 10, borderRadius: radius.pill },
  rankSub: { fontSize: 12, color: colors.muted, marginTop: 4 },
});