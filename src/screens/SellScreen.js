// src/screens/SellScreen.js
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Banner, Button, Chip, Empty, Input, haptic } from '../components/ui';
import { authErrorMessage, useAuth } from '../context/AuthContext';
import { createSale, subscribeProducts } from '../services/db';
import { brl, colors, radius, shadow, spacing } from '../theme';

const PAYMENTS = [
  { key: 'dinheiro', label: 'Dinheiro', icon: 'cash-outline' },
  { key: 'pix', label: 'Pix', icon: 'qr-code-outline' },
  { key: 'cartao', label: 'Cartão', icon: 'card-outline' },
];
const PAYMENT_LABEL = { dinheiro: 'dinheiro', pix: 'Pix', cartao: 'cartão' };
const LOW_STOCK = 5;

// Para busca sem diferença de maiúsculas e acentos: "pão" encontra "Pao".
const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const stockOf = (p) => Math.max(0, Math.trunc(Number(p && p.stock) || 0));

function saleErrorMessage(e) {
  const code = (e && e.code) || '';
  if (code === 'invalid-sale') return e.message;
  if (code === 'permission-denied') {
    return 'A venda não foi registrada. O estoque pode ter mudado em outro aparelho. Confira o carrinho e tente de novo.';
  }
  if (code === 'not-found') {
    return 'A venda não foi registrada: um produto do carrinho foi excluído. Confira o carrinho.';
  }
  return authErrorMessage(e);
}

export default function SellScreen({ navigation }) {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const uid = user ? user.uid : null;

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Todas');

  const [cart, setCart] = useState({}); // { [productId]: quantidade }
  const [cartOpen, setCartOpen] = useState(false);
  const [payment, setPayment] = useState('dinheiro');
  const [selling, setSelling] = useState(false);
  const [modalMessage, setModalMessage] = useState(null); // erro dentro do carrinho
  const [notice, setNotice] = useState(null); // aviso rápido na tela principal

  const cartRef = useRef(cart);
  cartRef.current = cart;
  const sellingRef = useRef(false);
  const noticeTimer = useRef(null);

  const showNotice = useCallback((type, text) => {
    setNotice({ type, text });
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), type === 'success' ? 4500 : 3000);
  }, []);

  useEffect(() => () => noticeTimer.current && clearTimeout(noticeTimer.current), []);

  // Produtos em tempo real (o estoque exibido sempre é o atual).
  useEffect(() => {
    if (!uid) return undefined;
    setLoading(true);
    const unsubscribe = subscribeProducts(
      uid,
      (list) => {
        setProducts(list);
        setLoadError(null);
        setLoading(false);
      },
      (err) => {
        setLoadError(authErrorMessage(err));
        setLoading(false);
      }
    );
    return unsubscribe;
  }, [uid]);

  const productsById = useMemo(() => {
    const map = {};
    products.forEach((p) => {
      map[p.id] = p;
    });
    return map;
  }, [products]);

  // Se o estoque mudar (ou o produto for excluído) com itens no carrinho, ajusta o carrinho.
  useEffect(() => {
    if (sellingRef.current) return;
    const current = cartRef.current;
    const next = {};
    let changed = false;
    Object.keys(current).forEach((id) => {
      const max = productsById[id] ? stockOf(productsById[id]) : 0;
      const qty = Math.min(current[id], max);
      if (qty !== current[id]) changed = true;
      if (qty > 0) next[id] = qty;
    });
    if (changed) {
      setCart(next);
      showNotice('error', 'O estoque mudou e o carrinho foi ajustado.');
    }
  }, [productsById, showNotice]);

  // Fecha o carrinho se ele esvaziar.
  useEffect(() => {
    if (cartOpen && Object.keys(cart).length === 0) setCartOpen(false);
  }, [cart, cartOpen]);

  const categories = useMemo(() => {
    const set = new Set();
    products.forEach((p) => {
      if (p.category) set.add(String(p.category).trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));
  }, [products]);

  // Se a categoria escolhida deixar de existir, volta para "Todas".
  useEffect(() => {
    if (category !== 'Todas' && !categories.includes(category)) setCategory('Todas');
  }, [categories, category]);

  const filtered = useMemo(() => {
    const q = norm(search.trim());
    return products.filter((p) => {
      if (category !== 'Todas' && String(p.category || '').trim() !== category) return false;
      if (q && !norm(p.name).includes(q)) return false;
      return true;
    });
  }, [products, search, category]);

  // Mantém a grade de 2 colunas alinhada quando a quantidade é ímpar.
  const gridData = useMemo(
    () => (filtered.length % 2 === 1 ? [...filtered, { id: '__spacer__', spacer: true }] : filtered),
    [filtered]
  );

  const cartLines = useMemo(
    () =>
      Object.keys(cart)
        .map((id) => ({ product: productsById[id], qty: cart[id] }))
        .filter((line) => line.product),
    [cart, productsById]
  );
  const count = cartLines.reduce((sum, l) => sum + l.qty, 0);
  const total = Math.round(cartLines.reduce((sum, l) => sum + Number(l.product.price) * l.qty, 0) * 100) / 100;

  function addToCart(product) {
    const stock = stockOf(product);
    const current = cartRef.current[product.id] || 0;
    if (stock <= 0) {
      haptic.error();
      showNotice('error', `${product.name} está sem estoque.`);
      return;
    }
    if (current >= stock) {
      haptic.error();
      showNotice('error', `Só há ${stock} em estoque de ${product.name}.`);
      return;
    }
    haptic.light();
    setCart((prev) => ({ ...prev, [product.id]: (prev[product.id] || 0) + 1 }));
  }

  function changeQty(product, delta) {
    const stock = stockOf(product);
    const current = cartRef.current[product.id] || 0;
    const next = current + delta;
    if (delta > 0 && next > stock) {
      haptic.error();
      setModalMessage(`Só há ${stock} em estoque de ${product.name}.`);
      return;
    }
    haptic.light();
    setModalMessage(null);
    setCart((prev) => {
      const copy = { ...prev };
      if (next <= 0) delete copy[product.id];
      else copy[product.id] = next;
      return copy;
    });
  }

  function openCart() {
    haptic.light();
    setModalMessage(null);
    setCartOpen(true);
  }

  function closeCart() {
    if (selling) return;
    setCartOpen(false);
  }

  function clearCart() {
    setCart({});
    setCartOpen(false);
  }

  async function handleFinalize() {
    if (cartLines.length === 0 || selling) return;

    // Conferência final com o estoque mais recente.
    const over = cartLines.find((l) => l.qty > stockOf(l.product));
    if (over) {
      haptic.error();
      setModalMessage(`Só há ${stockOf(over.product)} em estoque de ${over.product.name}. Ajuste a quantidade.`);
      return;
    }

    const items = cartLines.map(({ product, qty }) => ({
      productId: product.id,
      name: product.name,
      price: Number(product.price),
      qty,
      category: product.category || '',
    }));
    const paid = payment;
    const saleTotal = total;

    sellingRef.current = true;
    setSelling(true);
    setModalMessage(null);
    try {
      await createSale(uid, { items, payment: paid });
      haptic.success();
      setCart({});
      setCartOpen(false);
      setPayment('dinheiro');
      showNotice('success', `Venda de ${brl(saleTotal)} registrada (${PAYMENT_LABEL[paid]}).`);
    } catch (e) {
      haptic.error();
      setModalMessage(saleErrorMessage(e));
    } finally {
      sellingRef.current = false;
      setSelling(false);
    }
  }

  function renderItem({ item }) {
    if (item.spacer) return <View style={{ flex: 1 }} />;

    const stock = stockOf(item);
    const qty = cart[item.id] || 0;
    const out = stock <= 0;
    const stockLabel = out ? 'Sem estoque' : stock <= LOW_STOCK ? `Restam ${stock}` : `${stock} em estoque`;
    const stockColor = out ? '#991B1B' : stock <= LOW_STOCK ? '#92400E' : colors.muted;

    return (
      <Pressable
        onPress={() => addToCart(item)}
        accessibilityRole="button"
        accessibilityLabel={`${item.name}, ${brl(item.price)}, ${stockLabel}${qty ? `, ${qty} no carrinho` : ''}`}
        accessibilityState={{ disabled: out }}
        style={({ pressed }) => [
          styles.tile,
          qty > 0 ? { borderColor: colors.primary } : null,
          out ? { opacity: 0.55 } : null,
          pressed ? { opacity: 0.85 } : null,
        ]}
      >
        <Text style={styles.tileCategory} numberOfLines={1}>
          {item.category || 'Sem categoria'}
        </Text>
        <Text style={styles.tileName} numberOfLines={2}>
          {item.name}
        </Text>
        <View style={{ flex: 1 }} />
        <Text style={styles.tilePrice} numberOfLines={1} adjustsFontSizeToFit>
          {brl(item.price)}
        </Text>
        <Text style={[styles.tileStock, { color: stockColor }]} numberOfLines={1}>
          {stockLabel}
        </Text>
        {qty > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{qty}</Text>
          </View>
        ) : null}
      </Pressable>
    );
  }

  const canGoBack = navigation && navigation.canGoBack && navigation.canGoBack();
  const showFab = count > 0 && !cartOpen;
  const noticeBottom = 16 + insets.bottom + (showFab ? 76 : 0);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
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
          <Text style={styles.title}>Vender</Text>
          <Text style={styles.subtitle}>Toque em um produto para adicionar ao carrinho.</Text>
        </View>

        <Input
          value={search}
          onChangeText={setSearch}
          placeholder="Buscar produto"
          accessibilityLabel="Buscar produto"
          returnKeyType="search"
          autoCorrect={false}
          style={{ marginBottom: spacing.sm }}
        />

        {products.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ paddingBottom: spacing.md }}
          >
            {['Todas', ...categories].map((c) => (
              <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />
            ))}
          </ScrollView>
        ) : null}

        <Banner type="error" message={loadError} />

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} size="large" />
          </View>
        ) : products.length === 0 ? (
          loadError ? null : (
            <Empty
              emoji="📦"
              title="Cadastre produtos primeiro"
              hint="Para vender, você precisa ter produtos com preço e estoque."
              style={{ marginTop: spacing.xl }}
            >
              <Button title="Ir para Produtos" onPress={() => navigation.navigate('Produtos')} />
            </Empty>
          )
        ) : filtered.length === 0 ? (
          <Empty
            emoji="🔎"
            title="Nada encontrado"
            hint="Tente outro nome ou escolha outra categoria."
            style={{ marginTop: spacing.xl }}
          >
            <Button
              title="Limpar filtros"
              variant="secondary"
              onPress={() => {
                setSearch('');
                setCategory('Todas');
              }}
            />
          </Empty>
        ) : (
          <FlatList
            data={gridData}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            numColumns={2}
            columnWrapperStyle={{ gap: spacing.md, marginBottom: spacing.md }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}
          />
        )}

        {/* Aviso rápido (erro de estoque, venda registrada...) */}
        {notice ? (
          <View style={[styles.toast, { bottom: noticeBottom }]} pointerEvents="none">
            <Banner type={notice.type} message={notice.text} style={{ marginBottom: 0 }} />
          </View>
        ) : null}

        {/* Botão flutuante do carrinho */}
        {showFab ? (
          <Pressable
            onPress={openCart}
            accessibilityRole="button"
            accessibilityLabel={`Abrir carrinho, ${count} ${count === 1 ? 'item' : 'itens'}, total ${brl(total)}`}
            style={({ pressed }) => [styles.fab, { bottom: 16 + insets.bottom }, pressed ? { opacity: 0.9 } : null]}
          >
            <View style={styles.fabLeft}>
              <Ionicons name="cart" size={26} color="#FFFFFF" />
              <View style={styles.fabCount}>
                <Text style={styles.fabCountText}>{count}</Text>
              </View>
              <Text style={styles.fabText}>Ver carrinho</Text>
            </View>
            <Text style={styles.fabTotal} numberOfLines={1} adjustsFontSizeToFit>
              {brl(total)}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* Modal do carrinho */}
      <Modal visible={cartOpen} animationType="slide" transparent onRequestClose={closeCart}>
        <View style={styles.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeCart}
            accessibilityRole="button"
            accessibilityLabel="Fechar carrinho"
          />
          <View style={styles.sheet}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ padding: 20, paddingBottom: 20 + insets.bottom }}
            >
              <Text style={styles.sheetTitle}>Carrinho</Text>

              <Banner type="error" message={modalMessage} />

              {cartLines.map(({ product, qty }) => {
                const stock = stockOf(product);
                const atMax = qty >= stock;
                return (
                  <View key={product.id} style={styles.line}>
                    <View style={{ flex: 1, paddingRight: spacing.md }}>
                      <Text style={styles.lineName} numberOfLines={2}>
                        {product.name}
                      </Text>
                      <Text style={styles.lineSub} numberOfLines={1}>
                        {brl(product.price)} × {qty} = {brl(Number(product.price) * qty)}
                      </Text>
                    </View>
                    <View style={styles.stepper}>
                      <Pressable
                        onPress={() => changeQty(product, -1)}
                        disabled={selling}
                        style={styles.stepBtn}
                        accessibilityRole="button"
                        accessibilityLabel={qty === 1 ? `Remover ${product.name}` : `Diminuir ${product.name}`}
                      >
                        <Ionicons
                          name={qty === 1 ? 'trash-outline' : 'remove'}
                          size={22}
                          color={qty === 1 ? colors.danger : colors.text}
                        />
                      </Pressable>
                      <Text style={styles.qty}>{qty}</Text>
                      <Pressable
                        onPress={() => changeQty(product, 1)}
                        disabled={selling || atMax}
                        style={[styles.stepBtn, atMax ? { opacity: 0.35 } : null]}
                        accessibilityRole="button"
                        accessibilityLabel={`Aumentar ${product.name}`}
                        accessibilityState={{ disabled: selling || atMax }}
                      >
                        <Ionicons name="add" size={22} color={colors.text} />
                      </Pressable>
                    </View>
                  </View>
                );
              })}

              <Text style={styles.sectionLabel}>Forma de pagamento</Text>
              <View style={styles.payRow}>
                {PAYMENTS.map((p) => {
                  const selected = payment === p.key;
                  return (
                    <Pressable
                      key={p.key}
                      onPress={() => {
                        haptic.select();
                        setPayment(p.key);
                      }}
                      disabled={selling}
                      accessibilityRole="radio"
                      accessibilityLabel={p.label}
                      accessibilityState={{ selected }}
                      style={[styles.payTile, selected ? styles.payTileSelected : null]}
                    >
                      <Ionicons name={p.icon} size={26} color={selected ? colors.primaryDark : colors.muted} />
                      <Text style={[styles.payLabel, selected ? { color: colors.primaryDark } : null]}>{p.label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Total</Text>
                <Text style={styles.totalValue} numberOfLines={1} adjustsFontSizeToFit>
                  {brl(total)}
                </Text>
              </View>

              <Button title="Finalizar venda" icon="checkmark-circle-outline" onPress={handleFinalize} loading={selling} />
              <Button
                title="Continuar vendendo"
                variant="secondary"
                onPress={closeCart}
                disabled={selling}
                style={{ marginTop: spacing.sm }}
              />
              <Button
                title="Limpar carrinho"
                variant="ghost"
                compact
                onPress={clearCart}
                disabled={selling}
                style={{ marginTop: spacing.sm }}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: spacing.lg },
  header: { paddingTop: spacing.md, paddingBottom: spacing.md },
  backButton: { alignSelf: 'flex-start', paddingHorizontal: 0, marginBottom: spacing.xs },
  title: { fontSize: 28, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 15, color: colors.muted, marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  tile: {
    flex: 1,
    minHeight: 136,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: 'transparent',
    padding: 14,
    ...shadow,
  },
  tileCategory: { fontSize: 12, fontWeight: '600', color: colors.muted, paddingRight: 32 },
  tileName: { fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 2 },
  tilePrice: { fontSize: 18, fontWeight: '800', color: colors.primaryDark, marginTop: spacing.sm },
  tileStock: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  badge: {
    position: 'absolute',
    top: 10,
    right: 10,
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    paddingHorizontal: 6,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },

  toast: { position: 'absolute', left: spacing.lg, right: spacing.lg },
  fab: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    minHeight: 60,
    borderRadius: 20,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...shadow,
  },
  fabLeft: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  fabCount: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 6,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
  fabCountText: { color: colors.primaryDark, fontSize: 13, fontWeight: '800' },
  fabText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800', marginLeft: spacing.md },
  fabTotal: { color: '#FFFFFF', fontSize: 19, fontWeight: '800', marginLeft: spacing.md, flexShrink: 1 },

  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(17, 24, 39, 0.45)' },
  sheet: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    maxHeight: '92%',
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  sheetTitle: { fontSize: 22, fontWeight: '800', color: colors.text, marginBottom: spacing.md },

  line: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  lineName: { fontSize: 16, fontWeight: '700', color: colors.text },
  lineSub: { fontSize: 14, color: colors.muted, marginTop: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qty: { minWidth: 36, textAlign: 'center', fontSize: 18, fontWeight: '800', color: colors.text },

  sectionLabel: { fontSize: 14, fontWeight: '700', color: colors.text, marginTop: spacing.xl, marginBottom: spacing.sm },
  payRow: { flexDirection: 'row', gap: spacing.sm },
  payTile: {
    flex: 1,
    minHeight: 68,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
  },
  payTileSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  payLabel: { fontSize: 14, fontWeight: '700', color: colors.muted, marginTop: 2 },

  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: spacing.xl,
  },
  totalLabel: { fontSize: 16, fontWeight: '700', color: colors.muted },
  totalValue: { fontSize: 30, fontWeight: '800', color: colors.text, flexShrink: 1, marginLeft: spacing.lg },
});