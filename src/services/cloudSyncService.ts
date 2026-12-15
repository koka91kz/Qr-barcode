import {
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { InventoryItem, WarehouseTariffSettings } from '../types/inventory';

export interface WarehouseInfo {
  id: string;
  name: string;
  ownerId: string;
  inviteCode: string;
  role: 'owner' | 'staff';
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function buildParcelPayload(
  item: InventoryItem,
  createdByUid: string,
  isCreate: boolean
): Record<string, unknown> {
  const safeId = sanitizeId(item.id);
  const safeHistory = (Array.isArray(item.history) ? item.history : [])
    .slice(-25)
    .map((h, idx) => ({
      id: String(h.id || `h_${idx}`).slice(0, 120),
      timestamp: String(h.timestamp || new Date().toISOString()).slice(0, 64),
      action: h.action || 'arrival',
      statusLabel: String(h.statusLabel || 'Операция').slice(0, 230),
      quantity: Number.isFinite(Number(h.quantity)) ? Math.max(0, Number(h.quantity)) : 1,
      ...(h.recipient ? { recipient: String(h.recipient).slice(0, 180) } : {}),
      ...(h.note ? { note: String(h.note).slice(0, 200) } : {}),
    }));

  const payload: Record<string, unknown> = {
    id: safeId,
    barcode: String(item.barcode || 'NO-CODE').slice(0, 118),
    name: String(item.name || 'Посылка').slice(0, 238),
    country: String(item.country || 'Китай').slice(0, 78),
    countryCode: String(item.countryCode || 'CN').slice(0, 15),
    flag: String(item.flag || '🇨🇳').slice(0, 15),
    status: item.status || 'inbound',
    quantity: Math.max(1, Math.min(1000000, Number(item.quantity) || 1)),
    currency: item.currency || 'KZT',
    inboundDate: String(item.inboundDate || new Date().toISOString()).slice(0, 60),
    history: safeHistory,
    createdBy: sanitizeId(createdByUid),
    updatedAt: serverTimestamp(),
  };

  if (isCreate) {
    payload.createdAt = serverTimestamp();
  }
  if (typeof item.weightKg === 'number' && Number.isFinite(item.weightKg) && item.weightKg >= 0) {
    payload.weightKg = Math.min(100000, item.weightKg);
  }
  if (typeof item.price === 'number' && Number.isFinite(item.price) && item.price >= 0) {
    payload.price = Math.min(100000000, item.price);
  }
  if (item.outboundDate) {
    payload.outboundDate = String(item.outboundDate).slice(0, 60);
  }
  if (item.recipient !== undefined) {
    payload.recipient = String(item.recipient).slice(0, 195);
  }
  if (item.phone !== undefined) {
    payload.phone = String(item.phone).slice(0, 38);
  }
  if (item.clientCode !== undefined) {
    payload.clientCode = String(item.clientCode).slice(0, 58);
  }
  if (item.paymentStatus) {
    payload.paymentStatus = item.paymentStatus;
  }
  if (typeof item.paidAmount === 'number' && Number.isFinite(item.paidAmount) && item.paidAmount >= 0) {
    payload.paidAmount = Math.min(100000000, item.paidAmount);
  }
  if (item.warehouseLocation !== undefined) {
    payload.warehouseLocation = String(item.warehouseLocation).slice(0, 118);
  }
  if (item.notes !== undefined) {
    payload.notes = String(item.notes).slice(0, 490);
  }

  return payload;
}

export async function signInWithGoogleWarehouse(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutWarehouse(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserWarehouse(user: User): Promise<WarehouseInfo> {
  const uid = sanitizeId(user.uid);
  const userPath = `users/${uid}`;
  let activeWarehouseId = `wh_${uid}`;

  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      const data = userSnap.data();
      if (typeof data.activeWarehouseId === 'string' && data.activeWarehouseId.trim()) {
        activeWarehouseId = sanitizeId(data.activeWarehouseId);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  // Ensure warehouse exists if using personal warehouse, or fetch existing shared warehouse
  const whPath = `warehouses/${activeWarehouseId}`;
  try {
    const whSnap = await getDoc(doc(db, 'warehouses', activeWarehouseId));
    if (whSnap.exists()) {
      const whData = whSnap.data();
      const memberSnap = await getDoc(doc(db, 'warehouses', activeWarehouseId, 'members', uid));
      const role =
        whData.ownerId === uid
          ? 'owner'
          : (memberSnap.exists() && memberSnap.data().role === 'owner' ? 'owner' : 'staff');

      // Update user profile activeWarehouseId if needed
      await ensureUserProfileDoc(user, activeWarehouseId);

      return {
        id: activeWarehouseId,
        name: String(whData.name || 'Мой КаргоСклад'),
        ownerId: String(whData.ownerId || uid),
        inviteCode: String(whData.inviteCode || ''),
        role,
      };
    }
  } catch {
    // If activeWarehouseId is no longer accessible (e.g. removed from team), fall back to personal warehouse
    activeWarehouseId = `wh_${uid}`;
  }

  // Bootstrap personal warehouse + owner member + invite doc + user profile
  const inviteCode = generateInviteCode();
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Оператор').slice(0, 115);
  const email = (user.email || '').slice(0, 195);

  try {
    const personalWhRef = doc(db, 'warehouses', activeWarehouseId);
    const personalWhSnap = await getDoc(personalWhRef);
    if (!personalWhSnap.exists()) {
      await setDoc(personalWhRef, {
        id: activeWarehouseId,
        name: 'Мой КаргоСклад',
        ownerId: uid,
        inviteCode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'warehouses', activeWarehouseId, 'members', uid), {
        uid,
        email,
        displayName,
        role: 'owner',
        createdAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'invites', inviteCode), {
        code: inviteCode,
        warehouseId: activeWarehouseId,
        ownerId: uid,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      // Ensure owner member doc exists
      const memRef = doc(db, 'warehouses', activeWarehouseId, 'members', uid);
      const memSnap = await getDoc(memRef);
      if (!memSnap.exists()) {
        await setDoc(memRef, {
          uid,
          email,
          displayName,
          role: 'owner',
          createdAt: serverTimestamp(),
        });
      }
    }

    await ensureUserProfileDoc(user, activeWarehouseId);

    const finalWhSnap = await getDoc(personalWhRef);
    const finalData = finalWhSnap.data() || {};
    return {
      id: activeWarehouseId,
      name: String(finalData.name || 'Мой КаргоСклад'),
      ownerId: String(finalData.ownerId || uid),
      inviteCode: String(finalData.inviteCode || inviteCode),
      role: 'owner',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, whPath);
  }
}

async function ensureUserProfileDoc(user: User, activeWarehouseId: string): Promise<void> {
  const uid = sanitizeId(user.uid);
  const userRef = doc(db, 'users', uid);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Оператор').slice(0, 115);
  const email = (user.email || '').slice(0, 195);

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid,
        email,
        displayName,
        activeWarehouseId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (snap.data().activeWarehouseId !== activeWarehouseId) {
      await updateDoc(userRef, {
        email,
        displayName,
        activeWarehouseId,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function joinWarehouseByInviteCode(
  user: User,
  rawCode: string
): Promise<WarehouseInfo> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z0-9]{6,12}$/.test(code)) {
    throw new Error('Код приглашения должен содержать 6–12 латинских букв и цифр.');
  }

  const uid = sanitizeId(user.uid);
  const inviteRef = doc(db, 'invites', code);
  let warehouseId = '';

  try {
    const inviteSnap = await getDoc(inviteRef);
    if (!inviteSnap.exists() || !inviteSnap.data().active) {
      throw new Error('Код приглашения не найден или больше не активен.');
    }
    warehouseId = sanitizeId(String(inviteSnap.data().warehouseId));
  } catch (error) {
    if (error instanceof Error && error.message.includes('Код приглашения')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, `invites/${code}`);
  }

  const memberRef = doc(db, 'warehouses', warehouseId, 'members', uid);
  try {
    const existingMember = await getDoc(memberRef);
    if (!existingMember.exists()) {
      await setDoc(memberRef, {
        uid,
        email: (user.email || '').slice(0, 195),
        displayName: (user.displayName || user.email?.split('@')[0] || 'Сотрудник').slice(0, 115),
        role: 'staff',
        inviteCodeUsed: code,
        createdAt: serverTimestamp(),
      });
    }
    await ensureUserProfileDoc(user, warehouseId);
    const whSnap = await getDoc(doc(db, 'warehouses', warehouseId));
    const whData = whSnap.data() || {};
    return {
      id: warehouseId,
      name: String(whData.name || 'Общий КаргоСклад'),
      ownerId: String(whData.ownerId || ''),
      inviteCode: String(whData.inviteCode || code),
      role: whData.ownerId === uid ? 'owner' : 'staff',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `warehouses/${warehouseId}/members/${uid}`);
  }
}

export async function switchBackToPersonalWarehouse(user: User): Promise<WarehouseInfo> {
  const uid = sanitizeId(user.uid);
  const personalId = `wh_${uid}`;
  await ensureUserProfileDoc(user, personalId);
  return ensureUserWarehouse(user);
}

export function subscribeWarehouseParcels(
  warehouseId: string,
  onData: (items: InventoryItem[]) => void
): Unsubscribe {
  const path = `warehouses/${warehouseId}/parcels`;
  const q = query(
    collection(db, 'warehouses', warehouseId, 'parcels'),
    orderBy('inboundDate', 'desc'),
    limit(250)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: InventoryItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          barcode: String(data.barcode || ''),
          name: String(data.name || 'Посылка'),
          country: String(data.country || 'Китай'),
          countryCode: String(data.countryCode || 'CN'),
          flag: String(data.flag || '🇨🇳'),
          status: data.status || 'inbound',
          quantity: Number(data.quantity) || 1,
          weightKg: typeof data.weightKg === 'number' ? data.weightKg : undefined,
          price: typeof data.price === 'number' ? data.price : undefined,
          currency: data.currency || 'KZT',
          inboundDate: String(data.inboundDate || new Date().toISOString()),
          outboundDate: data.outboundDate ? String(data.outboundDate) : undefined,
          recipient: data.recipient ? String(data.recipient) : undefined,
          phone: data.phone ? String(data.phone) : undefined,
          clientCode: data.clientCode ? String(data.clientCode) : undefined,
          paymentStatus: data.paymentStatus || undefined,
          paidAmount: typeof data.paidAmount === 'number' ? data.paidAmount : undefined,
          warehouseLocation: data.warehouseLocation ? String(data.warehouseLocation) : undefined,
          notes: data.notes ? String(data.notes) : undefined,
          history: Array.isArray(data.history) ? data.history : [],
        };
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createCloudParcel(
  warehouseId: string,
  userId: string,
  item: InventoryItem
): Promise<void> {
  const safeId = sanitizeId(item.id);
  const path = `warehouses/${warehouseId}/parcels/${safeId}`;
  try {
    await setDoc(
      doc(db, 'warehouses', warehouseId, 'parcels', safeId),
      buildParcelPayload({ ...item, id: safeId }, userId, true)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudParcel(
  warehouseId: string,
  userId: string,
  item: InventoryItem
): Promise<void> {
  const safeId = sanitizeId(item.id);
  const ref = doc(db, 'warehouses', warehouseId, 'parcels', safeId);
  const path = `warehouses/${warehouseId}/parcels/${safeId}`;
  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, buildParcelPayload({ ...item, id: safeId }, userId, true));
      return;
    }
    const existingData = existingSnap.data();
    const payload = buildParcelPayload(
      { ...item, id: safeId },
      String(existingData.createdBy || userId),
      false
    );
    delete payload.createdBy;
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudParcel(
  warehouseId: string,
  parcelId: string
): Promise<void> {
  const safeId = sanitizeId(parcelId);
  const path = `warehouses/${warehouseId}/parcels/${safeId}`;
  try {
    await deleteDoc(doc(db, 'warehouses', warehouseId, 'parcels', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function uploadLocalItemsBatchToCloud(
  warehouseId: string,
  userId: string,
  localItems: InventoryItem[]
): Promise<number> {
  if (localItems.length === 0) return 0;
  const path = `warehouses/${warehouseId}/parcels`;
  try {
    const chunk = localItems.slice(0, 100);
    const batch = writeBatch(db);
    for (const item of chunk) {
      const safeId = sanitizeId(item.id);
      const ref = doc(db, 'warehouses', warehouseId, 'parcels', safeId);
      batch.set(ref, buildParcelPayload({ ...item, id: safeId }, userId, true));
    }
    await batch.commit();
    return chunk.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudTariffSettings(
  warehouseId: string
): Promise<WarehouseTariffSettings | null> {
  const path = `warehouses/${warehouseId}/settings/tariff`;
  try {
    const snap = await getDoc(doc(db, 'warehouses', warehouseId, 'settings', 'tariff'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      ratePerKgUsd: Number(d.ratePerKgUsd) || 4.5,
      usdToKzt: Number(d.usdToKzt) || 500,
      usdToRub: Number(d.usdToRub) || 98,
      defaultCurrency: d.defaultCurrency === 'RUB' || d.defaultCurrency === 'USD' ? d.defaultCurrency : 'KZT',
      autoCalculateCost: Boolean(d.autoCalculateCost),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudTariffSettings(
  warehouseId: string,
  userId: string,
  settings: WarehouseTariffSettings
): Promise<void> {
  const path = `warehouses/${warehouseId}/settings/tariff`;
  try {
    await setDoc(doc(db, 'warehouses', warehouseId, 'settings', 'tariff'), {
      ratePerKgUsd: Number(settings.ratePerKgUsd) || 0,
      usdToKzt: Math.max(1, Number(settings.usdToKzt) || 500),
      usdToRub: Math.max(1, Number(settings.usdToRub) || 98),
      defaultCurrency: settings.defaultCurrency,
      autoCalculateCost: Boolean(settings.autoCalculateCost),
      updatedBy: sanitizeId(userId),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
