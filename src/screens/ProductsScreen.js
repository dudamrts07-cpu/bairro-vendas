// src/screens/ProductsScreen.js
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Banner, Button, Card, Chip, Empty, Input, haptic } from '../components/ui';
import { authErrorMessage, useAuth } from '../context/AuthContext';
import { removeProduct, saveProduct, subscribeProducts } from '../services/db';
import { brl, colors, radius, spacing } from '../theme';

const DEFAULT_CATEGORIES = ['Bebidas', 'Lanches', 'Padaria', 'Mercearia', 'Higiene', 'Outros'];
const LOW_STOCK = 5;

// "12,50" -> 12.5 | "R$ 1.234,50" -> 1234.5 | "3" -> 3. Retorna NaN se inválido.
function parsePrice(text) {
  const cleaned = String(text).replace(/[^\d,.]/g, '');
  if (!cleaned) return NaN;
  const normalized = cleaned.includes(',') ? cleaned.replace(/\./g, '').replace(',', '.') : cleaned;
  const n = Number(normalized);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

function priceToInput(n) {
  return Number(n || 0).toFixed(2).replace('.', ',');
}

function stockInfo(stock) {
  const n = Number(stock) || 0;
  if (n <= 0) return { label: 'Sem estoque', bg: colors.dangerSoft, fg: '#991B1B' };
  if (n <= LOW_STOCK) return { label: `Estoque baixo: ${n}`, bg: '#FEF3C7', fg: '#92400E' };
  return { label: `${n} em estoque`, bg: colors.primarySoft, fg: '#166534' };
}

export default function ProductsScreen({ navigation }) {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const uid = user ? user.uid : null;

  // Lista em tempo real
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  // Modal / formulário
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null); // null = novo produto
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [category, setCategory] = useState('');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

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

  // Categorias sugeridas: padrão + as que já existem nos produtos (sem repetir).
  const categories = useMemo(() => {
    const seen = new Set();
    const result = [];
    [...DEFAULT_CATEGORIES, ...products.map((p) => p.category)].forEach((c) => {
      const label = String(c || '').trim();
      const key = label.toLowerCase();
      if (label && !seen.has(key)) {
        seen.add(key);
        result.push(label);
      }
    });
    return result;
  }, [products]);

  const clearError = (field) => setErrors((prev) => ({ ...prev, [field]: undefined }));

  function resetFeedback() {
    setErrors({});
    setMessage(null);
    setConfirmingDelete(false);
  }

  function openNew() {
    resetFeedback();
    setEditing(null);
    setName('');
    setPrice('');
    setStock('0');
    setCategory('');
    setModalOpen(true);
  }

  function openEdit(product) {
    resetFeedback();
    setEditing(product);
    setName(product.name || '');
    setPrice(priceToInput(product.price));
    setStock(String(product.stock ?? 0));
    setCategory(product.category || '');
    setModalOpen(true);
  }

  function closeModal() {
    if (saving || deleting) return;
    setModalOpen(false);
  }

  function validate() {
    const next = {};

    const cleanName = name.trim().replace(/\s+/g, ' ');
    if (cleanName.length < 2) {
      next.name = 'Informe o nome do produto.';
    } else if (
      products.some(
        (p) =>
          (!editing || p.id !== editing.id) &&
          String(p.name).trim().toLowerCase() === cleanName.toLowerCase()
      )
    ) {
      next.name = 'Você já tem um produto com esse nome.';
    }

    const priceNumber = parsePrice(price);
    if (Number.isNaN(priceNumber)) next.price = 'Informe o preço. Ex.: 12,50';
    else if (priceNumber <= 0) next.price = 'O preço precisa ser maior que zero.';
    else if (priceNumber > 99999.99) next.price = 'Preço muito alto. Confira o valor.';

    const stockText = stock.trim();
    if (!/^\d+$/.test(stockText)) next.stock = 'Informe o estoque em número inteiro. Ex.: 20';
    else if (Number(stockText) > 999999) next.stock = 'Estoque muito alto. Confira o valor.';

    let cleanCategory = category.trim().replace(/\s+/g, ' ');
    if (!cleanCategory) {
      next.category = 'Escolha ou digite uma categoria.';
    } else {
      // Evita "bebidas" e "Bebidas" como categorias diferentes.
      const existing = categories.find((c) => c.toLowerCase() === cleanCategory.toLowerCase());
      cleanCategory = existing || cleanCategory.charAt(0).toUpperCase() + cleanCategory.slice(1);
    }

    setErrors(next);
    if (Object.keys(next).length > 0) return null;

    return {
      name: cleanName,
      price: priceNumber,
      stock: Number(stockText),
      category: cleanCategory,
    };
  }

  async function handleSave() {
    setMessage(null);
    const data = validate();
    if (!data) {
      haptic.error();
      return;
    }
    setSaving(true);
    try {
      await saveProduct(uid, { ...data, id: editing ? editing.id : undefined });
      haptic.success();
      setModalOpen(false);
    } catch (e) {
      haptic.error();
      setMessage({ type: 'error', text: authErrorMessage(e) });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!editing) return;
    setDeleting(true);
    try {
      await removeProduct(uid, editing.id);
      haptic.success();
      setModalOpen(false);
    } catch (e) {
      haptic.error();
      setConfirmingDelete(false);
      setMessage({ type: 'error', text: authErrorMessage(e) });
    } finally {
      setDeleting(false);
    }
  }

  function renderItem({ item }) {
    const info = stockInfo(item.stock);
    return (
      <Pressable
        onPress={() => {
          haptic.light();
          openEdit(item);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Editar ${item.name}, ${brl(item.price)}, ${info.label}`}
        style={({ pressed }) => [{ marginBottom: spacing.md }, pressed ? { opacity: 0.85 } : null]}
      >
        <Card style={styles.row}>
          <View style={styles.rowLeft}>
            <Text style={styles.rowName} numberOfLines={2}>
              {item.name}
            </Text>
            <Text style={styles.rowCategory} numberOfLines={1}>
              {item.category || 'Sem categoria'}
            </Text>
          </View>
          <View style={styles.rowRight}>
            <Text style={styles.rowPrice} numberOfLines={1} adjustsFontSizeToFit>
              {brl(item.price)}
            </Text>
            <View style={[styles.badge, { backgroundColor: info.bg }]}>
              <Text style={[styles.badgeText, { color: info.fg }]} numberOfLines={1}>
                {info.label}
              </Text>
            </View>
          </View>
        </Card>
      </Pressable>
    );
  }

  const canGoBack = navigation && navigation.canGoBack && navigation.canGoBack();
  const busy = saving || deleting;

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
          <Text style={styles.title}>Produtos</Text>
          <Text style={styles.subtitle}>
            {loading
              ? 'Carregando...'
              : products.length === 1
              ? '1 produto cadastrado'
              : `${products.length} produtos cadastrados`}
          </Text>
          <Button title="Novo produto" icon="add-circle-outline" onPress={openNew} style={{ marginTop: spacing.md }} />
        </View>

        <Banner type="error" message={loadError} />

        {/* Lista */}
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} size="large" />
          </View>
        ) : (
          <FlatList
            data={products}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            contentContainerStyle={{ paddingBottom: spacing.xxl + insets.bottom, flexGrow: 1 }}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              loadError ? null : (
                <Empty
                  emoji="📦"
                  title="Nenhum produto ainda"
                  hint="Cadastre os produtos que você vende (nome, preço e estoque) para começar a registrar vendas."
                  style={{ marginTop: spacing.xl }}
                >
                  <Button title="Cadastrar primeiro produto" onPress={openNew} />
                </Empty>
              )
            }
          />
        )}
      </View>

      {/* Modal: criar / editar / excluir */}
      <Modal visible={modalOpen} animationType="slide" transparent onRequestClose={closeModal}>
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === 'web' ? undefined : 'padding'}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeModal}
            accessibilityRole="button"
            accessibilityLabel="Fechar"
          />
          <View style={styles.sheet}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ padding: 20, paddingBottom: 20 + insets.bottom }}
            >
              <Text style={styles.sheetTitle}>{editing ? 'Editar produto' : 'Novo produto'}</Text>

              <Banner type={message ? message.type : undefined} message={message ? message.text : null} />

              <Input
                label="Nome"
                value={name}
                onChangeText={(t) => {
                  setName(t);
                  clearError('name');
                }}
                error={errors.name}
                placeholder="Ex.: Pão francês"
                autoCapitalize="sentences"
                maxLength={60}
                returnKeyType="next"
              />

              <View style={styles.twoCols}>
                <Input
                  label="Preço (R$)"
                  value={price}
                  onChangeText={(t) => {
                    setPrice(t);
                    clearError('price');
                  }}
                  error={errors.price}
                  placeholder="0,00"
                  keyboardType="decimal-pad"
                  maxLength={10}
                  style={styles.col}
                />
                <Input
                  label="Estoque"
                  value={stock}
                  onChangeText={(t) => {
                    setStock(t.replace(/[^\d]/g, ''));
                    clearError('stock');
                  }}
                  error={errors.stock}
                  placeholder="0"
                  keyboardType="number-pad"
                  maxLength={6}
                  style={styles.col}
                />
              </View>

              <Input
                label="Categoria"
                value={category}
                onChangeText={(t) => {
                  setCategory(t);
                  clearError('category');
                }}
                error={errors.category}
                placeholder="Escolha abaixo ou digite uma nova"
                autoCapitalize="sentences"
                maxLength={30}
                style={{ marginBottom: spacing.sm }}
              />
              <View style={styles.chips}>
                {categories.map((c) => (
                  <Chip
                    key={c}
                    label={c}
                    selected={category.trim().toLowerCase() === c.toLowerCase()}
                    onPress={() => {
                      setCategory(c);
                      clearError('category');
                    }}
                    style={{ marginBottom: spacing.sm }}
                  />
                ))}
              </View>

              {confirmingDelete ? (
                <View style={styles.confirmBox}>
                  <Text style={styles.confirmTitle}>Excluir "{editing ? editing.name : ''}"?</Text>
                  <Text style={styles.confirmText}>
                    Esta ação não pode ser desfeita. As vendas já registradas não são afetadas.
                  </Text>
                  <Button
                    title="Sim, excluir"
                    variant="danger"
                    onPress={handleDelete}
                    loading={deleting}
                    style={{ marginTop: spacing.md }}
                  />
                  <Button
                    title="Cancelar"
                    variant="secondary"
                    onPress={() => setConfirmingDelete(false)}
                    disabled={deleting}
                    style={{ marginTop: spacing.sm }}
                  />
                </View>
              ) : (
                <View style={{ marginTop: spacing.md }}>
                  <Button title="Salvar" onPress={handleSave} loading={saving} />
                  <Button
                    title="Cancelar"
                    variant="secondary"
                    onPress={closeModal}
                    disabled={busy}
                    style={{ marginTop: spacing.sm }}
                  />
                  {editing ? (
                    <Button
                      title="Excluir produto"
                      variant="danger"
                      icon="trash-outline"
                      onPress={() => setConfirmingDelete(true)}
                      disabled={busy}
                      style={{ marginTop: spacing.lg }}
                    />
                  ) : null}
                </View>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: spacing.lg },
  header: { paddingTop: spacing.md, paddingBottom: spacing.lg },
  backButton: { alignSelf: 'flex-start', paddingHorizontal: 0, marginBottom: spacing.xs },
  title: { fontSize: 28, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 15, color: colors.muted, marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  row: { flexDirection: 'row', alignItems: 'center', padding: spacing.lg },
  rowLeft: { flex: 1, paddingRight: spacing.md },
  rowName: { fontSize: 17, fontWeight: '800', color: colors.text },
  rowCategory: { fontSize: 14, color: colors.muted, marginTop: 2 },
  rowRight: { alignItems: 'flex-end', maxWidth: '45%' },
  rowPrice: { fontSize: 18, fontWeight: '800', color: colors.primaryDark },
  badge: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, marginTop: 6 },
  badgeText: { fontSize: 12, fontWeight: '700' },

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
  sheetTitle: { fontSize: 22, fontWeight: '800', color: colors.text, marginBottom: spacing.lg },
  twoCols: { flexDirection: 'row', gap: spacing.md },
  col: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },

  confirmBox: {
    marginTop: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
  },
  confirmTitle: { fontSize: 17, fontWeight: '800', color: '#991B1B' },
  confirmText: { fontSize: 14, color: '#991B1B', marginTop: 4, lineHeight: 20 },
});