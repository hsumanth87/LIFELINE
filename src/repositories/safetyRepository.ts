import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  SafetyTimer,
  SafetyTimerStatus,
  SosAlert,
  SosAlertStatus,
  TrustedContact,
  UserProfile,
} from '../models/types';
import { db, handleFirestoreError, OperationType } from '../services/firebase';
import { createSafeId } from '../utils/safetyLogic';

export const DEFAULT_AVATAR_URL = '/src/assets/images/lifeline_default_avatar_1795786580386.jpg';

const LOCAL_KEYS = {
  profile: 'lifeline_local_profile_v1',
  contacts: 'lifeline_local_contacts_v1',
  alerts: 'lifeline_local_alerts_v1',
  timer: 'lifeline_local_timer_v1',
} as const;

export function createSeedProfile(uid = 'local_guest'): UserProfile {
  return {
    uid,
    displayName: 'Alex Mercer',
    email: 'alex.mercer@example.com',
    phoneNumber: '+1 415 555 0114',
    photoUrl: DEFAULT_AVATAR_URL,
    emergencyNumber: '911',
    autoAlertOnTimerExpiry: true,
    shareLiveLocation: true,
    countdownSeconds: 5,
  };
}

export function createSeedContacts(ownerId = 'local_guest'): TrustedContact[] {
  return [
    {
      id: 'contact_maya_patel',
      ownerId,
      name: 'Maya Patel',
      phone: '+1 415 555 0192',
      relationship: 'Sister',
      notifyOnSos: true,
    },
    {
      id: 'contact_liam_chen',
      ownerId,
      name: 'Liam Chen',
      phone: '+1 415 555 0148',
      relationship: 'Partner',
      notifyOnSos: true,
    },
    {
      id: 'contact_elena_rostova',
      ownerId,
      name: 'Dr. Elena Rostova',
      phone: '+1 415 555 0177',
      relationship: 'Physician',
      notifyOnSos: false,
    },
  ];
}

export function loadLocalProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(LOCAL_KEYS.profile);
    if (raw) {
      const parsed = JSON.parse(raw) as UserProfile;
      if (parsed && parsed.displayName) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  const seed = createSeedProfile();
  saveLocalProfile(seed);
  return seed;
}

export function saveLocalProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(LOCAL_KEYS.profile, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

export function loadLocalContacts(): TrustedContact[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEYS.contacts);
    if (raw) {
      const parsed = JSON.parse(raw) as TrustedContact[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  const seed = createSeedContacts();
  saveLocalContacts(seed);
  return seed;
}

export function saveLocalContacts(contacts: TrustedContact[]): void {
  try {
    localStorage.setItem(LOCAL_KEYS.contacts, JSON.stringify(contacts));
  } catch {
    // ignore storage errors
  }
}

export function loadLocalAlerts(): SosAlert[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEYS.alerts);
    if (raw) {
      const parsed = JSON.parse(raw) as SosAlert[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveLocalAlerts(alerts: SosAlert[]): void {
  try {
    localStorage.setItem(LOCAL_KEYS.alerts, JSON.stringify(alerts.slice(0, 50)));
  } catch {
    // ignore storage errors
  }
}

export function loadLocalTimer(): SafetyTimer | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEYS.timer);
    if (raw) {
      return JSON.parse(raw) as SafetyTimer;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function saveLocalTimer(timer: SafetyTimer | null): void {
  try {
    if (!timer) {
      localStorage.removeItem(LOCAL_KEYS.timer);
    } else {
      localStorage.setItem(LOCAL_KEYS.timer, JSON.stringify(timer));
    }
  } catch {
    // ignore storage errors
  }
}

// --- Firestore Cloud Operations ---
export async function ensureCloudUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
  photoUrl: string;
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  const ref = doc(db, 'users', params.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profilePayload = {
      uid: params.uid,
      displayName: (params.displayName || 'LIFELINE User').slice(0, 100),
      email: (params.email || 'user@example.com').slice(0, 200),
      phoneNumber: '',
      photoUrl: (params.photoUrl || DEFAULT_AVATAR_URL).slice(0, 500),
      emergencyNumber: '911',
      autoAlertOnTimerExpiry: true,
      shareLiveLocation: true,
      countdownSeconds: 5,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profilePayload);
    return {
      ...profilePayload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateCloudUserProfile(
  uid: string,
  updates: Pick<
    UserProfile,
    | 'displayName'
    | 'email'
    | 'phoneNumber'
    | 'photoUrl'
    | 'emergencyNumber'
    | 'autoAlertOnTimerExpiry'
    | 'shareLiveLocation'
    | 'countdownSeconds'
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: updates.displayName.trim().slice(0, 100) || 'LIFELINE User',
      email: updates.email.trim().slice(0, 200),
      phoneNumber: updates.phoneNumber.trim().slice(0, 24),
      photoUrl: (updates.photoUrl || DEFAULT_AVATAR_URL).slice(0, 500),
      emergencyNumber: updates.emergencyNumber.trim().slice(0, 16) || '911',
      autoAlertOnTimerExpiry: Boolean(updates.autoAlertOnTimerExpiry),
      shareLiveLocation: Boolean(updates.shareLiveLocation),
      countdownSeconds: Math.min(15, Math.max(3, Math.round(updates.countdownSeconds))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeCloudProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onErr: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onErr(wrapped as Error);
      }
    }
  );
}

export function subscribeCloudContacts(
  uid: string,
  onData: (contacts: TrustedContact[]) => void,
  onErr: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/contacts`;
  const q = query(
    collection(db, 'users', uid, 'contacts'),
    where('ownerId', '==', uid),
    orderBy('createdAt', 'asc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as TrustedContact);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onErr(wrapped as Error);
      }
    }
  );
}

export async function createCloudContact(
  uid: string,
  input: { name: string; phone: string; relationship: string; notifyOnSos: boolean }
): Promise<string> {
  const id = createSafeId('contact');
  const path = `users/${uid}/contacts/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'contacts', id), {
      id,
      ownerId: uid,
      name: input.name.trim().slice(0, 80),
      phone: input.phone.trim().slice(0, 24),
      relationship: input.relationship.trim().slice(0, 40),
      notifyOnSos: Boolean(input.notifyOnSos),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudContact(
  uid: string,
  contactId: string,
  input: { name: string; phone: string; relationship: string; notifyOnSos: boolean }
): Promise<void> {
  const path = `users/${uid}/contacts/${contactId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'contacts', contactId), {
      name: input.name.trim().slice(0, 80),
      phone: input.phone.trim().slice(0, 24),
      relationship: input.relationship.trim().slice(0, 40),
      notifyOnSos: Boolean(input.notifyOnSos),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudContact(uid: string, contactId: string): Promise<void> {
  const path = `users/${uid}/contacts/${contactId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'contacts', contactId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeCloudAlerts(
  uid: string,
  onData: (alerts: SosAlert[]) => void,
  onErr: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/sosAlerts`;
  const q = query(
    collection(db, 'users', uid, 'sosAlerts'),
    where('ownerId', '==', uid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data() as SosAlert & { createdAt?: { toDate?: () => Date } };
        const iso =
          data.createdAt && typeof data.createdAt === 'object' && typeof data.createdAt.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : data.createdAtIso || new Date().toISOString();
        return {
          ...data,
          createdAtIso: iso,
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onErr(wrapped as Error);
      }
    }
  );
}

export async function createCloudSosAlert(
  uid: string,
  alert: Omit<SosAlert, 'ownerId' | 'createdAt' | 'updatedAt' | 'createdAtIso'>
): Promise<void> {
  const path = `users/${uid}/sosAlerts/${alert.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'sosAlerts', alert.id), {
      id: alert.id,
      ownerId: uid,
      triggerType: alert.triggerType,
      status: alert.status,
      latitude: alert.latitude,
      longitude: alert.longitude,
      hasGpsFix: alert.hasGpsFix,
      address: alert.address.slice(0, 240),
      mapsLink: alert.mapsLink.slice(0, 300),
      notifiedContactIds: alert.notifiedContactIds.slice(0, 20),
      deliverySummary: alert.deliverySummary.slice(0, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudSosAlertStatus(
  uid: string,
  alertId: string,
  status: Extract<SosAlertStatus, 'resolved' | 'cancelled'>,
  deliverySummary: string
): Promise<void> {
  const path = `users/${uid}/sosAlerts/${alertId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'sosAlerts', alertId), {
      status,
      deliverySummary: deliverySummary.slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeCloudTimers(
  uid: string,
  onData: (timers: SafetyTimer[]) => void,
  onErr: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/safetyTimers`;
  const q = query(
    collection(db, 'users', uid, 'safetyTimers'),
    where('ownerId', '==', uid),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as SafetyTimer));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onErr(wrapped as Error);
      }
    }
  );
}

export async function createCloudSafetyTimer(
  uid: string,
  timer: Omit<SafetyTimer, 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}/safetyTimers/${timer.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'safetyTimers', timer.id), {
      id: timer.id,
      ownerId: uid,
      label: timer.label.slice(0, 100),
      durationSeconds: Math.round(timer.durationSeconds),
      expiresAtMs: Math.round(timer.expiresAtMs),
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudSafetyTimerStatus(
  uid: string,
  timerId: string,
  status: Exclude<SafetyTimerStatus, 'active'>
): Promise<void> {
  const path = `users/${uid}/safetyTimers/${timerId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'safetyTimers', timerId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
