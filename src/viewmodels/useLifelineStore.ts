import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import type {
  LocationFix,
  SafetyTimer,
  SosAlert,
  SosTriggerType,
  TrustedContact,
  UserProfile,
} from '../models/types';
import {
  auth,
  createUserWithEmailAndPassword,
  googleProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  testFirestoreConnection,
  updateProfile as updateFirebaseAuthProfile,
} from '../services/firebase';
import { DEFAULT_FALLBACK_LOCATION, requestCurrentLocation } from '../services/locationService';
import {
  createCloudContact,
  createCloudSafetyTimer,
  createCloudSosAlert,
  DEFAULT_AVATAR_URL,
  deleteCloudContact,
  ensureCloudUserProfile,
  loadLocalAlerts,
  loadLocalContacts,
  loadLocalProfile,
  loadLocalTimer,
  saveLocalAlerts,
  saveLocalContacts,
  saveLocalProfile,
  saveLocalTimer,
  subscribeCloudAlerts,
  subscribeCloudContacts,
  subscribeCloudProfile,
  subscribeCloudTimers,
  updateCloudContact,
  updateCloudSafetyTimerStatus,
  updateCloudSosAlertStatus,
  updateCloudUserProfile,
} from '../repositories/safetyRepository';
import {
  buildGoogleMapsLocationLink,
  createSafeId,
  evaluateSosDispatchPlan,
} from '../utils/safetyLogic';

export function useLifelineStore() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile>(() => loadLocalProfile());
  const [contacts, setContacts] = useState<TrustedContact[]>(() => loadLocalContacts());
  const [alerts, setAlerts] = useState<SosAlert[]>(() => loadLocalAlerts());
  const [activeTimer, setActiveTimer] = useState<SafetyTimer | null>(() => {
    const saved = loadLocalTimer();
    return saved && saved.status === 'active' ? saved : null;
  });
  const [timerRemainingSec, setTimerRemainingSec] = useState<number>(0);

  const [location, setLocation] = useState<LocationFix>(DEFAULT_FALLBACK_LOCATION);
  const [isLocating, setIsLocating] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // SOS Countdown state
  const [sosCountdownActive, setSosCountdownActive] = useState(false);
  const [sosCountdownRemaining, setSosCountdownRemaining] = useState(5);
  const [sosTriggerType, setSosTriggerType] = useState<SosTriggerType>('manual_sos');
  const [latestSosAlert, setLatestSosAlert] = useState<SosAlert | null>(null);
  const [sosModalOpen, setSosModalOpen] = useState(false);

  const isCloudSynced = Boolean(authUser && authUser.emailVerified);

  const refreshLocation = useCallback(async () => {
    setIsLocating(true);
    setLocation((prev) => ({ ...prev, permissionState: 'fetching' }));
    const fix = await requestCurrentLocation();
    setLocation(fix);
    setIsLocating(false);
    return fix;
  }, []);

  // Startup Firestore connection validation + online listener + initial GPS fix
  useEffect(() => {
    testFirestoreConnection();
    refreshLocation();

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshLocation]);

  // Firebase Auth listener & Firestore subscriptions
  useEffect(() => {
    let unsubProfile: (() => void) | undefined;
    let unsubContacts: (() => void) | undefined;
    let unsubAlerts: (() => void) | undefined;
    let unsubTimers: (() => void) | undefined;

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);
      setCloudError(null);

      unsubProfile?.();
      unsubContacts?.();
      unsubAlerts?.();
      unsubTimers?.();

      if (user && user.emailVerified) {
        try {
          const initial = await ensureCloudUserProfile({
            uid: user.uid,
            displayName: user.displayName || 'LIFELINE User',
            email: user.email || '',
            photoUrl: user.photoURL || DEFAULT_AVATAR_URL,
          });
          setProfile(initial);

          unsubProfile = subscribeCloudProfile(
            user.uid,
            (cloudProfile) => {
              if (cloudProfile) setProfile(cloudProfile);
            },
            (err) => setCloudError(err.message)
          );

          unsubContacts = subscribeCloudContacts(
            user.uid,
            (cloudContacts) => setContacts(cloudContacts),
            (err) => setCloudError(err.message)
          );

          unsubAlerts = subscribeCloudAlerts(
            user.uid,
            (cloudAlerts) => setAlerts(cloudAlerts),
            (err) => setCloudError(err.message)
          );

          unsubTimers = subscribeCloudTimers(
            user.uid,
            (cloudTimers) => {
              const running = cloudTimers.find((t) => t.status === 'active') || null;
              setActiveTimer(running);
            },
            (err) => setCloudError(err.message)
          );
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : 'Unable to sync with Firebase.');
        }
      } else {
        setProfile(loadLocalProfile());
        setContacts(loadLocalContacts());
        setAlerts(loadLocalAlerts());
        const savedTimer = loadLocalTimer();
        setActiveTimer(savedTimer && savedTimer.status === 'active' ? savedTimer : null);
      }
    });

    return () => {
      unsubAuth();
      unsubProfile?.();
      unsubContacts?.();
      unsubAlerts?.();
      unsubTimers?.();
    };
  }, []);

  // Dispatch SOS Alert (called when countdown finishes or timer expires)
  const executeSosDispatch = useCallback(
    async (trigger: SosTriggerType) => {
      setSosCountdownActive(false);

      const fix = await refreshLocation();
      const hasGpsFix = !fix.isFallback && fix.permissionState === 'granted';
      const selectedContacts = contacts.filter((c) => c.notifyOnSos);
      const plan = evaluateSosDispatchPlan({
        hasGpsFix,
        isOnline: typeof navigator !== 'undefined' ? navigator.onLine : isOnline,
        selectedContacts,
        isCloudSynced,
      });

      const mapsLink = hasGpsFix
        ? buildGoogleMapsLocationLink(fix.latitude, fix.longitude)
        : '';

      const alertId = createSafeId('sos');
      const newAlert: SosAlert = {
        id: alertId,
        ownerId: isCloudSynced && authUser ? authUser.uid : profile.uid,
        triggerType: trigger,
        status: plan.status,
        latitude: hasGpsFix ? fix.latitude : 0,
        longitude: hasGpsFix ? fix.longitude : 0,
        hasGpsFix,
        address: hasGpsFix ? fix.address : 'GPS unavailable',
        mapsLink,
        notifiedContactIds: selectedContacts.map((c) => c.id).slice(0, 20),
        deliverySummary: plan.deliverySummary,
        createdAtIso: new Date().toISOString(),
      };

      setLatestSosAlert(newAlert);
      setSosModalOpen(true);

      if (isCloudSynced && authUser) {
        await createCloudSosAlert(authUser.uid, newAlert);
      } else {
        setAlerts((prev) => {
          const next = [newAlert, ...prev];
          saveLocalAlerts(next);
          return next;
        });
      }
    },
    [authUser, contacts, isCloudSynced, isOnline, profile.uid, refreshLocation]
  );

  const executeSosDispatchRef = useRef(executeSosDispatch);
  executeSosDispatchRef.current = executeSosDispatch;

  // SOS 5-second countdown ticker
  useEffect(() => {
    if (!sosCountdownActive) return;

    if (sosCountdownRemaining <= 0) {
      executeSosDispatchRef.current(sosTriggerType);
      return;
    }

    const timer = window.setTimeout(() => {
      setSosCountdownRemaining((prev) => prev - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [sosCountdownActive, sosCountdownRemaining, sosTriggerType]);

  const startSosCountdown = useCallback(
    (trigger: SosTriggerType = 'manual_sos') => {
      setSosTriggerType(trigger);
      setLatestSosAlert(null);
      setSosCountdownRemaining(profile.countdownSeconds || 5);
      setSosCountdownActive(true);
      setSosModalOpen(true);
    },
    [profile.countdownSeconds]
  );

  const cancelSosCountdown = useCallback(() => {
    setSosCountdownActive(false);
    setSosModalOpen(false);
  }, []);

  const dispatchSosImmediately = useCallback(() => {
    executeSosDispatch(sosTriggerType);
  }, [executeSosDispatch, sosTriggerType]);

  const resolveAlert = useCallback(
    async (alertId: string) => {
      const target = alerts.find((a) => a.id === alertId);
      if (!target) return;
      const summary = `${target.deliverySummary} Marked safe by user.`;

      if (isCloudSynced && authUser) {
        await updateCloudSosAlertStatus(authUser.uid, alertId, 'resolved', summary);
      } else {
        setAlerts((prev) => {
          const next = prev.map((a) =>
            a.id === alertId ? { ...a, status: 'resolved' as const, deliverySummary: summary } : a
          );
          saveLocalAlerts(next);
          return next;
        });
      }
      setLatestSosAlert((prev) =>
        prev && prev.id === alertId ? { ...prev, status: 'resolved', deliverySummary: summary } : prev
      );
    },
    [alerts, authUser, isCloudSynced]
  );

  // Safety Timer countdown & automatic expiry handling
  const handleTimerExpiry = useCallback(
    async (timer: SafetyTimer) => {
      if (isCloudSynced && authUser) {
        await updateCloudSafetyTimerStatus(authUser.uid, timer.id, 'expired_triggered');
      } else {
        saveLocalTimer(null);
      }
      setActiveTimer(null);
      setTimerRemainingSec(0);

      if (profile.autoAlertOnTimerExpiry) {
        await executeSosDispatchRef.current('safety_timer_expired');
      }
    },
    [authUser, isCloudSynced, profile.autoAlertOnTimerExpiry]
  );

  const handleTimerExpiryRef = useRef(handleTimerExpiry);
  handleTimerExpiryRef.current = handleTimerExpiry;

  useEffect(() => {
    if (!activeTimer || activeTimer.status !== 'active') {
      setTimerRemainingSec(0);
      return;
    }

    const tick = () => {
      const remaining = Math.ceil((activeTimer.expiresAtMs - Date.now()) / 1000);
      if (remaining <= 0) {
        setTimerRemainingSec(0);
        handleTimerExpiryRef.current(activeTimer);
        return false;
      }
      setTimerRemainingSec(remaining);
      return true;
    };

    if (!tick()) return;
    const interval = window.setInterval(() => {
      if (!tick()) {
        window.clearInterval(interval);
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [activeTimer]);

  const startSafetyTimer = useCallback(
    async (durationSeconds: number, label: string) => {
      const clampedSec = Math.min(86400, Math.max(5, Math.round(durationSeconds)));
      const timer: SafetyTimer = {
        id: createSafeId('timer'),
        ownerId: isCloudSynced && authUser ? authUser.uid : profile.uid,
        label: label.trim() || 'Solo Travel Check-In',
        durationSeconds: clampedSec,
        expiresAtMs: Date.now() + clampedSec * 1000,
        status: 'active',
      };

      if (isCloudSynced && authUser) {
        if (activeTimer) {
          await updateCloudSafetyTimerStatus(authUser.uid, activeTimer.id, 'cancelled');
        }
        await createCloudSafetyTimer(authUser.uid, timer);
      } else {
        saveLocalTimer(timer);
        setActiveTimer(timer);
      }
    },
    [activeTimer, authUser, isCloudSynced, profile.uid]
  );

  const confirmSafeCancelTimer = useCallback(async () => {
    if (!activeTimer) return;
    if (isCloudSynced && authUser) {
      await updateCloudSafetyTimerStatus(authUser.uid, activeTimer.id, 'confirmed_safe');
    } else {
      saveLocalTimer(null);
      setActiveTimer(null);
    }
    setTimerRemainingSec(0);
  }, [activeTimer, authUser, isCloudSynced]);

  // Contacts CRUD
  const addContact = useCallback(
    async (input: { name: string; phone: string; relationship: string; notifyOnSos: boolean }) => {
      if (isCloudSynced && authUser) {
        await createCloudContact(authUser.uid, input);
      } else {
        const created: TrustedContact = {
          id: createSafeId('contact'),
          ownerId: profile.uid,
          name: input.name.trim(),
          phone: input.phone.trim(),
          relationship: input.relationship.trim(),
          notifyOnSos: input.notifyOnSos,
        };
        setContacts((prev) => {
          const next = [...prev, created];
          saveLocalContacts(next);
          return next;
        });
      }
    },
    [authUser, isCloudSynced, profile.uid]
  );

  const updateContact = useCallback(
    async (
      contactId: string,
      input: { name: string; phone: string; relationship: string; notifyOnSos: boolean }
    ) => {
      if (isCloudSynced && authUser) {
        await updateCloudContact(authUser.uid, contactId, input);
      } else {
        setContacts((prev) => {
          const next = prev.map((c) =>
            c.id === contactId
              ? {
                  ...c,
                  name: input.name.trim(),
                  phone: input.phone.trim(),
                  relationship: input.relationship.trim(),
                  notifyOnSos: input.notifyOnSos,
                }
              : c
          );
          saveLocalContacts(next);
          return next;
        });
      }
    },
    [authUser, isCloudSynced]
  );

  const removeContact = useCallback(
    async (contactId: string) => {
      if (isCloudSynced && authUser) {
        await deleteCloudContact(authUser.uid, contactId);
      } else {
        setContacts((prev) => {
          const next = prev.filter((c) => c.id !== contactId);
          saveLocalContacts(next);
          return next;
        });
      }
    },
    [authUser, isCloudSynced]
  );

  const saveUserProfile = useCallback(
    async (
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
    ) => {
      if (isCloudSynced && authUser) {
        await updateCloudUserProfile(authUser.uid, updates);
      } else {
        setProfile((prev) => {
          const next = { ...prev, ...updates };
          saveLocalProfile(next);
          return next;
        });
      }
    },
    [authUser, isCloudSynced]
  );

  // Auth helpers
  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    if (!cred.user.emailVerified) {
      await sendEmailVerification(cred.user);
    }
    return cred.user;
  }, []);

  const registerWithEmail = useCallback(async (name: string, email: string, password: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await updateFirebaseAuthProfile(cred.user, { displayName: name.trim() });
    await sendEmailVerification(cred.user);
    return cred.user;
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const selectedSosContacts = useMemo(
    () => contacts.filter((c) => c.notifyOnSos),
    [contacts]
  );

  const activeAlertsCount = useMemo(
    () => alerts.filter((a) => a.status !== 'resolved' && a.status !== 'cancelled').length,
    [alerts]
  );

  return {
    authUser,
    authReady,
    isCloudSynced,
    cloudError,
    profile,
    contacts,
    selectedSosContacts,
    alerts,
    activeAlertsCount,
    activeTimer,
    timerRemainingSec,
    location,
    isLocating,
    isOnline,
    sosCountdownActive,
    sosCountdownRemaining,
    sosTriggerType,
    latestSosAlert,
    sosModalOpen,
    setSosModalOpen,
    refreshLocation,
    startSosCountdown,
    cancelSosCountdown,
    dispatchSosImmediately,
    resolveAlert,
    startSafetyTimer,
    confirmSafeCancelTimer,
    addContact,
    updateContact,
    removeContact,
    saveUserProfile,
    signInWithGoogle,
    loginWithEmail,
    registerWithEmail,
    resetPassword,
    logout,
  };
}
