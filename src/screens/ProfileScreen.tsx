import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Cloud,
  ExternalLink,
  History,
  LogIn,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import type { SosAlert, TrustedContact, UserProfile } from '../models/types';
import { DEFAULT_AVATAR_URL } from '../repositories/safetyRepository';
import { formatCoordinates, validateEmergencyNumber } from '../utils/safetyLogic';

interface ProfileScreenProps {
  authUser: User | null;
  isCloudSynced: boolean;
  cloudError: string | null;
  profile: UserProfile;
  contacts: TrustedContact[];
  alerts: SosAlert[];
  onSaveProfile: (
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
  ) => Promise<void>;
  onResolveAlert: (alertId: string) => Promise<void>;
  onSignInWithGoogle: () => Promise<void>;
  onLoginWithEmail: (email: string, password: string) => Promise<User>;
  onRegisterWithEmail: (name: string, email: string, password: string) => Promise<User>;
  onResetPassword: (email: string) => Promise<void>;
  onLogout: () => Promise<void>;
}

type AuthTab = 'google' | 'login' | 'register' | 'reset';

export function ProfileScreen({
  authUser,
  isCloudSynced,
  cloudError,
  profile,
  contacts,
  alerts,
  onSaveProfile,
  onResolveAlert,
  onSignInWithGoogle,
  onLoginWithEmail,
  onRegisterWithEmail,
  onResetPassword,
  onLogout,
}: ProfileScreenProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [phoneNumber, setPhoneNumber] = useState(profile.phoneNumber);
  const [email, setEmail] = useState(profile.email);
  const [emergencyNumber, setEmergencyNumber] = useState(profile.emergencyNumber);
  const [countdownSeconds, setCountdownSeconds] = useState(profile.countdownSeconds);
  const [autoAlertOnTimerExpiry, setAutoAlertOnTimerExpiry] = useState(
    profile.autoAlertOnTimerExpiry
  );
  const [shareLiveLocation, setShareLiveLocation] = useState(profile.shareLiveLocation);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Auth form state
  const [authTab, setAuthTab] = useState<AuthTab>('google');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setPhoneNumber(profile.phoneNumber);
    setEmail(profile.email);
    setEmergencyNumber(profile.emergencyNumber);
    setCountdownSeconds(profile.countdownSeconds);
    setAutoAlertOnTimerExpiry(profile.autoAlertOnTimerExpiry);
    setShareLiveLocation(profile.shareLiveLocation);
  }, [profile]);

  const handleSavePreferences = async (e: FormEvent) => {
    e.preventDefault();
    setSaveMessage(null);
    setSaveError(null);

    if (!displayName.trim()) {
      setSaveError('Display name is required.');
      return;
    }
    if (!validateEmergencyNumber(emergencyNumber)) {
      setSaveError('Enter a valid emergency dial number (e.g., 911, 112, 999).');
      return;
    }

    setSaving(true);
    try {
      await onSaveProfile({
        displayName: displayName.trim(),
        phoneNumber: phoneNumber.trim(),
        email: email.trim(),
        photoUrl: profile.photoUrl || DEFAULT_AVATAR_URL,
        emergencyNumber: emergencyNumber.trim(),
        autoAlertOnTimerExpiry,
        shareLiveLocation,
        countdownSeconds: Number(countdownSeconds) || 5,
      });
      setSaveMessage('Profile and safety preferences saved.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const formatAuthError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('auth/operation-not-allowed')) {
      return 'Email/Password sign-in is not yet enabled in Firebase Console. Enable it under Authentication > Sign-in method, or use Continue with Google.';
    }
    if (raw.includes('auth/popup-closed-by-user')) {
      return 'Google sign-in popup was closed before completion.';
    }
    return raw;
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setAuthError(null);
    setAuthMessage(null);
    try {
      await onSignInWithGoogle();
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailAuth = async (e: FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    setAuthMessage(null);
    try {
      if (authTab === 'login') {
        const u = await onLoginWithEmail(authEmail, authPassword);
        if (!u.emailVerified) {
          setAuthMessage('Verification email sent. Verify your email address to sync Firestore.');
        }
      } else if (authTab === 'register') {
        await onRegisterWithEmail(authName || 'LIFELINE User', authEmail, authPassword);
        setAuthMessage('Account created. Verification email sent — verify your email to sync Firestore.');
      } else if (authTab === 'reset') {
        await onResetPassword(authEmail);
        setAuthMessage('Password reset email sent if an account exists for that address.');
      }
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const activeSosContacts = contacts.filter((c) => c.notifyOnSos);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
        <div>
          <h1 className="text-2xl font-bold text-white">Profile, Preferences &amp; History</h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage personal emergency details, Firebase cloud sync, and SOS alert records.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0E1729] border border-slate-800 text-xs font-medium text-slate-200">
          <Cloud className={`w-4 h-4 ${isCloudSynced ? 'text-emerald-400' : 'text-slate-400'}`} />
          <span>{isCloudSynced ? 'Firebase Cloud Synced' : 'Local Device Session'}</span>
        </div>
      </div>

      {cloudError && (
        <div role="alert" className="rounded-2xl bg-red-950/40 border border-red-800/60 p-4 text-xs text-red-200">
          {cloudError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: User Profile & Safety Preferences */}
        <section className="lg:col-span-7 bg-[#0E1729] border border-slate-800 rounded-3xl p-6 space-y-6">
          <div className="flex items-center gap-4">
            <img
              src={profile.photoUrl || DEFAULT_AVATAR_URL}
              onError={(e) => {
                e.currentTarget.src = DEFAULT_AVATAR_URL;
              }}
              referrerPolicy="no-referrer"
              alt={`${profile.displayName} avatar`}
              className="w-16 h-16 rounded-2xl object-cover border border-slate-700 bg-[#070D19]"
            />
            <div>
              <h2 className="text-lg font-bold text-white">{profile.displayName}</h2>
              <p className="text-xs text-slate-400">
                {profile.email}
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                {activeSosContacts.length} SOS contacts configured
              </p>
            </div>
          </div>

          <form onSubmit={handleSavePreferences} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="profile-name" className="block text-xs font-medium text-slate-300">
                  Full Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070D19] border border-slate-800 text-sm text-white focus:outline-none focus:border-slate-500"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-phone" className="block text-xs font-medium text-slate-300">
                  Phone Number
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+1 415 555 0114"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070D19] border border-slate-800 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-slate-500"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-email" className="block text-xs font-medium text-slate-300">
                  Email Address
                </label>
                <input
                  id="profile-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070D19] border border-slate-800 text-sm text-white focus:outline-none focus:border-slate-500"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-emergency-number"
                  className="block text-xs font-medium text-slate-300"
                >
                  Local Emergency Number
                </label>
                <input
                  id="profile-emergency-number"
                  type="text"
                  value={emergencyNumber}
                  onChange={(e) => setEmergencyNumber(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070D19] border border-slate-800 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-slate-500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="profile-countdown"
                className="block text-xs font-medium text-slate-300"
              >
                SOS Countdown Duration
              </label>
              <select
                id="profile-countdown"
                value={countdownSeconds}
                onChange={(e) => setCountdownSeconds(Number(e.target.value))}
                className="w-full sm:w-56 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070D19] border border-slate-800 text-sm text-white focus:outline-none focus:border-slate-500"
              >
                <option value={3}>3 seconds</option>
                <option value={5}>5 seconds (Recommended)</option>
                <option value={10}>10 seconds</option>
              </select>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-800">
              <label className="flex items-center justify-between gap-4 min-h-[44px] cursor-pointer">
                <span className="text-sm text-slate-200">
                  Auto-trigger SOS if Safety Timer expires without check-in
                </span>
                <input
                  type="checkbox"
                  checked={autoAlertOnTimerExpiry}
                  onChange={(e) => setAutoAlertOnTimerExpiry(e.target.checked)}
                  className="w-4 h-4 accent-red-600"
                />
              </label>

              <label className="flex items-center justify-between gap-4 min-h-[44px] cursor-pointer">
                <span className="text-sm text-slate-200">
                  Include live GPS link in SOS alert payloads
                </span>
                <input
                  type="checkbox"
                  checked={shareLiveLocation}
                  onChange={(e) => setShareLiveLocation(e.target.checked)}
                  className="w-4 h-4 accent-red-600"
                />
              </label>
            </div>

            {saveError && (
              <p role="alert" className="text-xs text-red-400">
                {saveError}
              </p>
            )}
            {saveMessage && (
              <p className="text-xs text-emerald-400">{saveMessage}</p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-sm font-semibold text-white transition-colors"
            >
              {saving ? 'Saving…' : 'Save Preferences'}
            </button>
          </form>
        </section>

        {/* Right: Firebase Authentication Panel */}
        <section className="lg:col-span-5 bg-[#0E1729] border border-slate-800 rounded-3xl p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-red-400 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-white">Account &amp; Cloud Sync</h2>
              <p className="text-xs text-slate-400">
                Sign in with Firebase Authentication to sync contacts and SOS history
              </p>
            </div>
          </div>

          {authUser ? (
            <div className="space-y-4">
              <div className="bg-[#070D19] border border-slate-800 rounded-2xl p-4 space-y-1">
                <p className="text-sm font-semibold text-white">
                  {authUser.displayName || authUser.email}
                </p>
                <p className="text-xs text-slate-400">{authUser.email}</p>
                <p className="text-xs text-emerald-400 pt-1">
                  {authUser.emailVerified
                    ? 'Email verified · Encrypted Firestore sync active'
                    : 'Email verification pending — check your inbox to enable Firestore sync'}
                </p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-4 gap-1 p-1 bg-[#070D19] border border-slate-800 rounded-xl">
                {(['google', 'login', 'register', 'reset'] as AuthTab[]).map((tab) => {
                  const tabLabel =
                    tab === 'google'
                      ? 'Google'
                      : tab === 'login'
                        ? 'Login'
                        : tab === 'register'
                          ? 'Register'
                          : 'Forgot';
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setAuthTab(tab);
                        setAuthError(null);
                        setAuthMessage(null);
                      }}
                      className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold transition-colors ${
                        authTab === tab ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {tabLabel}
                    </button>
                  );
                })}
              </div>

              {authTab === 'google' ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Google Sign-In is pre-configured for instant verified cloud backup of your
                    trusted contacts, safety timers, and SOS logs.
                  </p>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleGoogleSignIn}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    {authBusy ? 'Signing in…' : 'Continue with Google'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleEmailAuth} className="space-y-3">
                  {authTab === 'register' && (
                    <div className="space-y-1">
                      <label htmlFor="auth-name" className="block text-xs text-slate-300">
                        Full Name
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        required
                        value={authName}
                        onChange={(e) => setAuthName(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#070D19] border border-slate-800 text-sm text-white"
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <label htmlFor="auth-email" className="block text-xs text-slate-300">
                      Email
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#070D19] border border-slate-800 text-sm text-white"
                    />
                  </div>

                  {authTab !== 'reset' && (
                    <div className="space-y-1">
                      <label htmlFor="auth-password" className="block text-xs text-slate-300">
                        Password
                      </label>
                      <input
                        id="auth-password"
                        type="password"
                        required
                        minLength={6}
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#070D19] border border-slate-800 text-sm text-white"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-sm font-semibold text-white transition-colors"
                  >
                    {authBusy
                      ? 'Working…'
                      : authTab === 'login'
                        ? 'Sign In'
                        : authTab === 'register'
                          ? 'Create Account'
                          : 'Send Reset Link'}
                  </button>
                </form>
              )}

              {authError && (
                <p role="alert" className="text-xs text-red-400 leading-relaxed">
                  {authError}
                </p>
              )}
              {authMessage && (
                <p className="text-xs text-emerald-400 leading-relaxed">{authMessage}</p>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Emergency SOS History */}
      <section className="bg-[#0E1729] border border-slate-800 rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <History className="w-5 h-5 text-red-400 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-white">Emergency SOS History</h2>
              <p className="text-xs text-slate-400">
                Chronological log of SOS activations, GPS snapshots, and alert statuses
              </p>
            </div>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {alerts.length} {alerts.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        {alerts.length === 0 ? (
          <div className="bg-[#070D19] border border-slate-800 rounded-2xl p-6 text-sm text-slate-400 text-center">
            No SOS activations recorded yet. Triggered SOS alerts and expired safety timers appear
            here.
          </div>
        ) : (
          <div data-testid="emergency-history-list" className="space-y-3">
            {alerts.map((alert) => {
              const dt = new Date(alert.createdAtIso);
              const dateText = Number.isNaN(dt.getTime())
                ? alert.createdAtIso
                : dt.toLocaleString();
              return (
                <article
                  key={alert.id}
                  className="bg-[#070D19] border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          alert.status === 'resolved'
                            ? 'text-emerald-400'
                            : alert.status === 'gps_unavailable'
                              ? 'text-amber-300'
                              : 'text-red-400'
                        }`}
                      >
                        {alert.status === 'resolved'
                          ? 'Resolved'
                          : alert.status === 'gps_unavailable'
                            ? 'GPS Unavailable'
                            : alert.status === 'cancelled'
                              ? 'Cancelled'
                              : 'Alert Logged'}
                      </span>
                      <span className="text-slate-500" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-400 font-mono tabular-nums">{dateText}</span>
                      <span className="text-slate-500" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-400">
                        {alert.triggerType === 'safety_timer_expired'
                          ? 'Safety Timer Expired'
                          : 'Manual SOS'}
                      </span>
                    </div>

                    <p className="text-sm text-slate-200">{alert.deliverySummary}</p>

                    {alert.hasGpsFix && (
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                        <span className="font-mono tabular-nums">
                          {formatCoordinates(alert.latitude, alert.longitude)}
                        </span>
                        {alert.mapsLink && (
                          <a
                            href={alert.mapsLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-red-400 hover:text-red-300 underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            View Location
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {alert.status !== 'resolved' && alert.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => onResolveAlert(alert.id)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                      Mark Resolved
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
