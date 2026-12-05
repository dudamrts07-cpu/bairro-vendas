// src/services/db.js
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';

const userRef = (uid) => doc(db, 'users', uid);
const productsCol = (uid) => collection(db, 'users', uid, 'products');
const productRef = (uid, id) => doc(db, 'users', uid, 'products', id);
const salesCol = (uid) => collection(db, 'users', uid, 'sales');

/* ====================== CONEXÃO ====================== */

// O AuthContext atualiza este valor (via setOnline) conforme detecta a conexão.
// Sem internet, o Firestore deixa a gravação "esperando" e o botão ficaria girando.
// Por isso recusamos a gravação logo de início, com uma mensagem clara.
let online = true;

export function setOnline(value) {
  online = !!value;
}

function assertOnline() {
  if (!online) {
    const error = new Error('Sem conexão com a internet.');
    error.code = 'offline';
    throw error;
  }
}

/* ====================== PERFIL ====================== */

// Cria users/{uid} no cadastro.
export async function createUserProfile(uid, { name, businessName, email, phone = '' }) {
  await setDoc(userRef(uid), {
    name: name.trim(),
    businessName: businessName.trim(),
    email: email.trim(),
    phone: phone.trim(),
    role: 'owner',
    createdAt: serverTimestamp(),
  });
}

// Rede de segurança: se a conta existir no Auth mas o documento não existir
// (ex.: conta criada pelo console), cria um perfil básico.
export async function ensureUserProfile(user) {
  const ref = userRef(user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return;
  await setDoc(ref, {
    name: user.displayName || '',
    businessName: '',
    email: user.email || '',
    phone: '',
    role: 'owner',
    createdAt: serverTimestamp(),
  });
}

export async function getUserProfile(uid) {
  const snap = await getDoc(userRef(uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// Escuta o perfil em tempo real. Retorna a função para cancelar a escuta.
// includeMetadataChanges: também avisa quando os dados passam a vir do cache (sem conexão).
export function subscribeUserProfile(uid, onData, onError) {
  return onSnapshot(
    userRef(uid),
    { includeMetadataChanges: true },
    (snap) =>
      onData(snap.exists() ? { id: snap.id, ...snap.data() } : null, {
        fromCache: snap.metadata.fromCache,
      }),
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function updateUserProfile(uid, { name, businessName, phone }) {
  assertOnline();
  await updateDoc(userRef(uid), {
    name: name.trim(),
    businessName: businessName.trim(),
    phone: (phone || '').trim(),
  });
}

/* ====================== PRODUTOS ====================== */

// Escuta os produtos em tempo real (ordenados por nome, ignorando os inativos).
// Ordenamos aqui no app, assim não é preciso criar índice no Firestore.
export function subscribeProducts(uid, onData, onError) {
  return onSnapshot(
    productsCol(uid),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) => p.active !== false)
        .sort((a, b) =>
          String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR', { sensitivity: 'base' })
        );
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

// Cria (sem id) ou atualiza (com id) um produto. Retorna o id.
export async function saveProduct(uid, product) {
  assertOnline();
  const data = {
    name: String(product.name).trim(),
    price: Number(product.price),
    stock: Math.trunc(Number(product.stock)),
    category: String(product.category).trim(),
  };

  if (product.id) {
    await updateDoc(productRef(uid, product.id), data);
    return product.id;
  }

  const ref = await addDoc(productsCol(uid), {
    ...data,
    active: true,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

// Exclusão definitiva. As vendas guardam uma cópia (snapshot) do nome e do preço,
// então o histórico de vendas não é afetado.
export async function removeProduct(uid, id) {
  assertOnline();
  await deleteDoc(productRef(uid, id));
}

/* ====================== VENDAS ====================== */

const PAYMENT_METHODS = ['dinheiro', 'pix', 'cartao'];

function saleError(message) {
  const error = new Error(message);
  error.code = 'invalid-sale';
  return error;
}

// Registra a venda e baixa o estoque de forma ATÔMICA: ou grava tudo, ou nada.
// items: [{ productId, name, price, qty, category }]
// payment: 'dinheiro' | 'pix' | 'cartao'
export async function createSale(uid, { items, payment }) {
  assertOnline();
  if (!PAYMENT_METHODS.includes(payment)) throw saleError('Escolha uma forma de pagamento válida.');
  if (!Array.isArray(items) || items.length === 0) throw saleError('O carrinho está vazio.');
  if (items.length > 400) throw saleError('Itens demais em uma venda. Divida em duas vendas.');

  const seen = new Set();
  const clean = items.map((item) => {
    const qty = Number(item.qty);
    const price = Number(item.price);
    if (!item.productId || seen.has(item.productId)) throw saleError('Item inválido no carrinho.');
    if (!Number.isInteger(qty) || qty < 1) throw saleError('Quantidade inválida no carrinho.');
    if (!Number.isFinite(price) || price < 0) throw saleError('Preço inválido no carrinho.');
    seen.add(item.productId);
    // Snapshot do nome/preço: o histórico não muda se o produto for editado ou excluído.
    return {
      productId: item.productId,
      name: String(item.name || '').trim(),
      price,
      qty,
      category: String(item.category || '').trim(),
    };
  });

  const total = Math.round(clean.reduce((sum, i) => sum + i.price * i.qty, 0) * 100) / 100;

  const batch = writeBatch(db);
  const saleRef = doc(salesCol(uid)); // gera o id sem gravar ainda
  batch.set(saleRef, {
    items: clean,
    total,
    payment,
    createdAt: serverTimestamp(),
  });
  clean.forEach((i) => {
    batch.update(productRef(uid, i.productId), { stock: increment(-i.qty) });
  });
  await batch.commit();

  return { id: saleRef.id, total };
}

// Escuta, em tempo real, as vendas com createdAt >= desde (um Date), da mais nova para a mais antiga.
// Cada venda chega com createdAt já convertido para Date.
export function subscribeSales(uid, since, onData, onError) {
  const q = query(
    salesCol(uid),
    where('createdAt', '>=', Timestamp.fromDate(since)),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          // 'estimate': uma venda recém-criada (ainda sem o horário do servidor) já entra com a hora estimada.
          const data = d.data({ serverTimestamps: 'estimate' });
          const createdAt =
            data.createdAt && typeof data.createdAt.toDate === 'function' ? data.createdAt.toDate() : null;
          return { id: d.id, ...data, createdAt };
        })
        .filter((s) => s.createdAt);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}