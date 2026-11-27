import { useState } from 'react';
import {
  BotMessageSquare,
  Check,
  Clock,
  Copy,
  Hospital,
  MapPin,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type {
  LocationFix,
  NavSection,
  SafetyTimer,
  TrustedContact,
  UserProfile,
} from '../models/types';
import { DEFAULT_AVATAR_URL } from '../repositories/safetyRepository';
import {
  buildGoogleMapsLocationLink,
  formatCoordinates,
  formatCountdown,
} from '../utils/safetyLogic';

interface HomeScreenProps {
  profile: UserProfile;
  location: LocationFix;
  isLocating: boolean;
  isOnline: boolean;
  selectedContacts: TrustedContact[];
  activeTimer: SafetyTimer | null;
  timerRemainingSec: number;
  activeAlertsCount: number;
  onTriggerSos: () => void;
  onOpenCallModal: () => void;
  onOpenTimerModal: () => void;
  onConfirmSafeTimer: () => void;
  onRefreshLocation: () => void;
  onNavigate: (section: NavSection, mapCategory?: 'hospital' | 'police' | 'pharmacy') => void;
}

export function HomeScreen({
  profile,
  location,
  isLocating,
  isOnline,
  selectedContacts,
  activeTimer,
  timerRemainingSec,
  activeAlertsCount,
  onTriggerSos,
  onOpenCallModal,
  onOpenTimerModal,
  onConfirmSafeTimer,
  onRefreshLocation,
  onNavigate,
}: HomeScreenProps) {
  const [copiedLink, setCopiedLink] = useState(false);

  const mapsLink = buildGoogleMapsLocationLink(location.latitude, location.longitude);

  const handleCopyLocation = async () => {
    try {
      await navigator.clipboard.writeText(mapsLink);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  const statusLabel =
    activeAlertsCount > 0
      ? 'Active SOS Alert Logged'
      : activeTimer
        ? `Safety Timer Running · ${formatCountdown(timerRemainingSec)}`
        : 'Standby · Ready for Immediate Help';

  const statusIcon =
    activeAlertsCount > 0 ? (
      <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
    ) : activeTimer ? (
      <Clock className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
    ) : (
      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
    );

  return (
    <div className="space-y-5 sm:space-y-8">
      {/* Greeting & Current Safety Status Row */}
      <section className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 sm:gap-4 pb-4 sm:pb-6 border-b border-slate-800/80">
        <div className="flex items-center gap-3.5 sm:gap-4">
          <img
            src={profile.photoUrl || DEFAULT_AVATAR_URL}
            onError={(e) => {
              e.currentTarget.src = DEFAULT_AVATAR_URL;
            }}
            referrerPolicy="no-referrer"
            alt={`${profile.displayName} profile avatar`}
            className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl object-cover border border-slate-800 bg-[#0E1729]"
          />
          <div>
            <p className="text-xs text-slate-400">One Tap. Immediate Help.</p>
            <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">
              Hello, {profile.displayName.split(' ')[0]}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-sm">
          <div
            data-testid="safety-status-indicator"
            className="inline-flex items-center gap-2 px-3.5 py-1.5 sm:py-2 rounded-xl bg-[#0E1729] border border-slate-800 text-slate-200"
          >
            {statusIcon}
            <span className="font-medium tabular-nums">{statusLabel}</span>
          </div>
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <span>{isOnline ? 'Online' : 'Offline Mode'}</span>
            <span aria-hidden="true">·</span>
            <span>
              {selectedContacts.length} SOS{' '}
              {selectedContacts.length === 1 ? 'contact' : 'contacts'} active
            </span>
          </div>
        </div>
      </section>

      {/* Primary Two-Column Emergency Command Center */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        {/* Dominant Focal Anchor: Central SOS Action */}
        <section className="lg:col-span-6 bg-[#0E1729] border border-slate-800 rounded-3xl p-5 sm:p-8 flex flex-col items-center justify-between text-center space-y-4 sm:space-y-6">
          <div className="space-y-1.5 max-w-sm">
            <h2 className="text-lg sm:text-xl font-bold text-white">Emergency SOS Dispatch</h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Starts a {profile.countdownSeconds}-second cancellable countdown, locks GPS
              coordinates, and logs an alert for your trusted contacts.
            </p>
          </div>

          <div className="relative flex items-center justify-center py-2 sm:py-4">
            <div
              className="absolute w-48 h-48 sm:w-56 sm:h-56 rounded-full border border-red-500/20 pointer-events-none"
              aria-hidden="true"
            />
            <div
              className="absolute w-56 h-56 sm:w-64 sm:h-64 rounded-full border border-red-500/10 pointer-events-none"
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={onTriggerSos}
              data-testid="sos-trigger-button"
              aria-label={`Activate Emergency SOS (${profile.countdownSeconds} second countdown)`}
              className="relative w-40 h-40 sm:w-44 sm:h-44 rounded-full bg-gradient-to-b from-red-500 to-red-700 hover:from-red-400 hover:to-red-600 active:scale-[0.98] text-white shadow-2xl shadow-red-950/60 border-4 border-red-400/30 flex flex-col items-center justify-center transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-400"
            >
              <span className="text-4xl font-extrabold tracking-tight">SOS</span>
              <span className="text-xs font-medium text-red-100 mt-1">
                Tap for {profile.countdownSeconds}s Alert
              </span>
            </button>
          </div>

          <div className="w-full pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-3">
            <button
              type="button"
              onClick={onOpenCallModal}
              className="w-full sm:w-auto flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#070D19] hover:bg-slate-800 border border-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <PhoneCall className="w-4 h-4 text-red-400" aria-hidden="true" />
              Call Emergency ({profile.emergencyNumber})
            </button>
            <button
              type="button"
              onClick={() => onNavigate('contacts')}
              className="w-full sm:w-auto min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#070D19] hover:bg-slate-800 border border-slate-800 text-slate-200 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Users className="w-4 h-4 text-slate-400" aria-hidden="true" />
              Contacts ({selectedContacts.length})
            </button>
          </div>
        </section>

        {/* Right Column: Safety Timer, Quick Shortcuts & Live Location Status */}
        <div className="lg:col-span-6 flex flex-col gap-6">
          {/* Active Safety Timer or Quick Launcher */}
          <section className="bg-[#0E1729] border border-slate-800 rounded-3xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-white">Safety Check-In Timer</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Auto-triggers SOS if you do not confirm safety when time expires
                </p>
              </div>
              <Clock className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
            </div>

            {activeTimer ? (
              <div
                data-testid="active-safety-timer-card"
                className="bg-[#070D19] border border-amber-500/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-amber-300 font-medium">{activeTimer.label}</p>
                  <p
                    data-testid="safety-timer-countdown"
                    className="text-3xl font-bold font-mono tabular-nums text-white mt-1"
                  >
                    {formatCountdown(timerRemainingSec)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onConfirmSafeTimer}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  I Am Safe · Cancel Timer
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#070D19] border border-slate-800 rounded-2xl p-4">
                <p className="text-sm text-slate-300">
                  No active timer. Set a countdown before travelling alone.
                </p>
                <button
                  type="button"
                  onClick={onOpenTimerModal}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Set Safety Timer
                </button>
              </div>
            )}
          </section>

          {/* Quick Assistance Shortcuts */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="text-left bg-[#0E1729] hover:bg-[#131E33] border border-slate-800 rounded-2xl p-5 space-y-2 transition-colors min-h-[112px]"
            >
              <div className="w-9 h-9 rounded-xl bg-red-600/15 text-red-400 flex items-center justify-center">
                <BotMessageSquare className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="text-base font-semibold text-white">AI Emergency Assistant</div>
              <p className="text-xs text-slate-400">
                Calm, step-by-step triage guidance for accidents, medical, and fire safety.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('map', 'hospital')}
              className="text-left bg-[#0E1729] hover:bg-[#131E33] border border-slate-800 rounded-2xl p-5 space-y-2 transition-colors min-h-[112px]"
            >
              <div className="w-9 h-9 rounded-xl bg-slate-800 text-slate-200 flex items-center justify-center">
                <Hospital className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="text-base font-semibold text-white">Nearby Hospitals</div>
              <p className="text-xs text-slate-400">
                View nearest hospitals and emergency clinics on Google Maps with routes.
              </p>
            </button>
          </section>

          {/* Live Location Status Panel */}
          <section className="bg-[#0E1729] border border-slate-800 rounded-3xl p-6 space-y-3 flex-1 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <MapPin className="w-5 h-5 text-red-400 shrink-0" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-bold text-white">Live Location Status</h2>
                  <p className="text-xs text-slate-400">
                    {location.permissionState === 'granted' && !location.isFallback
                      ? `GPS Fix Active${location.accuracyMeters ? ` · ±${location.accuracyMeters} m` : ''}`
                      : location.errorMessage || 'Using preview coordinates until GPS permission is granted'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onRefreshLocation}
                disabled={isLocating}
                aria-label="Refresh GPS location"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#070D19] border border-slate-800 hover:bg-slate-800 flex items-center justify-center text-slate-300 transition-colors"
              >
                <RefreshCw className={`w-4 h-4 ${isLocating ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="space-y-1">
              <p className="text-sm text-slate-200 line-clamp-2">{location.address}</p>
              <p className="text-xs font-mono tabular-nums text-slate-400">
                {formatCoordinates(location.latitude, location.longitude)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleCopyLocation}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#070D19] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-white transition-colors"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedLink ? 'Maps Link Copied' : 'Copy Shareable Link'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('map')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition-colors"
              >
                Open Live Map
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
