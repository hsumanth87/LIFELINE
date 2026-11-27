import { useState } from 'react';
import {
  AlertOctagon,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MapPin,
  MessageSquareShare,
  PhoneCall,
  X,
} from 'lucide-react';
import type { SosAlert, TrustedContact } from '../models/types';
import { buildSmsShareHref, formatCoordinates } from '../utils/safetyLogic';

interface SosCountdownModalProps {
  open: boolean;
  countdownActive: boolean;
  countdownRemaining: number;
  totalCountdown: number;
  latestAlert: SosAlert | null;
  selectedContacts: TrustedContact[];
  emergencyNumber: string;
  onCancelCountdown: () => void;
  onDispatchNow: () => void;
  onCloseSummary: () => void;
  onResolveAlert: (alertId: string) => void;
  onOpenCallModal: () => void;
}

export function SosCountdownModal({
  open,
  countdownActive,
  countdownRemaining,
  totalCountdown,
  latestAlert,
  selectedContacts,
  emergencyNumber,
  onCancelCountdown,
  onDispatchNow,
  onCloseSummary,
  onResolveAlert,
  onOpenCallModal,
}: SosCountdownModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const progress =
    totalCountdown > 0 ? Math.max(0, Math.min(1, countdownRemaining / totalCountdown)) : 0;
  const circumference = 2 * Math.PI * 56;
  const strokeDashoffset = circumference * (1 - progress);

  const smsBody = latestAlert
    ? `EMERGENCY SOS from LIFELINE: I need immediate help.${
        latestAlert.hasGpsFix
          ? ` Location: ${latestAlert.address} (${latestAlert.mapsLink})`
          : ' GPS fix unavailable — please call me immediately.'
      }`
    : '';
  const smsHref = buildSmsShareHref(selectedContacts, smsBody);

  const copyLocation = async () => {
    if (!latestAlert?.mapsLink) return;
    try {
      await navigator.clipboard.writeText(latestAlert.mapsLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked in headless mode
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sos-modal-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-[#0E1729] border border-slate-800 rounded-3xl p-6 shadow-2xl">
        {countdownActive ? (
          <div className="flex flex-col items-center text-center space-y-6">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-red-400 tracking-wide">
                Emergency SOS Countdown
              </p>
              <h2 id="sos-modal-title" className="text-2xl font-bold text-white">
                Preparing Emergency Alert
              </h2>
              <p className="text-sm text-slate-300">
                Capturing your GPS coordinates and preparing alerts for {selectedContacts.length}{' '}
                trusted {selectedContacts.length === 1 ? 'contact' : 'contacts'}.
              </p>
            </div>

            <div className="relative w-36 h-36 flex items-center justify-center">
              <svg className="w-36 h-36 -rotate-90" viewBox="0 0 128 128" aria-hidden="true">
                <circle
                  cx="64"
                  cy="64"
                  r="56"
                  fill="none"
                  stroke="rgba(148,163,184,0.16)"
                  strokeWidth="8"
                />
                <circle
                  cx="64"
                  cy="64"
                  r="56"
                  fill="none"
                  stroke="#EF4444"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-300"
                />
              </svg>
              <span
                data-testid="sos-countdown-value"
                className="absolute text-5xl font-bold font-mono tabular-nums text-white"
              >
                {countdownRemaining}
              </span>
            </div>

            <div className="w-full space-y-3">
              <button
                type="button"
                onClick={onCancelCountdown}
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-base transition-colors flex items-center justify-center gap-2"
              >
                <X className="w-5 h-5" aria-hidden="true" />
                Cancel SOS
              </button>
              <button
                type="button"
                onClick={onDispatchNow}
                className="w-full min-h-[44px] px-5 py-2.5 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-semibold text-sm transition-colors"
              >
                Send Alert Immediately
              </button>
            </div>
          </div>
        ) : latestAlert ? (
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-red-600/15 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
                  <AlertOctagon className="w-6 h-6" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="sos-modal-title" className="text-lg font-bold text-white">
                    {latestAlert.status === 'resolved'
                      ? 'SOS Alert Resolved'
                      : 'SOS Alert Recorded'}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {latestAlert.triggerType === 'safety_timer_expired'
                      ? 'Safety Timer Expired'
                      : 'Manual SOS Trigger'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseSummary}
                aria-label="Close SOS summary"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#070D19] border border-slate-800 rounded-2xl p-4 space-y-2.5">
              <div className="text-xs font-semibold text-slate-300">Alert Status</div>
              <p className="text-sm text-slate-200 leading-relaxed">{latestAlert.deliverySummary}</p>
            </div>

            <div className="bg-[#070D19] border border-slate-800 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                <MapPin className="w-4 h-4 text-red-400" aria-hidden="true" />
                <span>Location Snapshot</span>
              </div>
              {latestAlert.hasGpsFix ? (
                <>
                  <p className="text-sm text-white">{latestAlert.address}</p>
                  <p className="text-xs font-mono tabular-nums text-slate-400">
                    {formatCoordinates(latestAlert.latitude, latestAlert.longitude)}
                  </p>
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={copyLocation}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition-colors"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copied ? 'Link Copied' : 'Copy Maps Link'}
                    </button>
                    <a
                      href={latestAlert.mapsLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open in Maps
                    </a>
                  </div>
                </>
              ) : (
                <p className="text-sm text-amber-300">
                  Live GPS coordinates could not be acquired. Share your nearest cross street when
                  calling.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onOpenCallModal}
                className="min-h-[48px] px-4 py-3 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <PhoneCall className="w-4 h-4" aria-hidden="true" />
                Call {emergencyNumber}
              </button>
              <a
                href={smsHref}
                className="min-h-[48px] px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <MessageSquareShare className="w-4 h-4" aria-hidden="true" />
                Send SMS Alert
              </a>
            </div>

            {latestAlert.status !== 'resolved' && (
              <button
                type="button"
                onClick={() => onResolveAlert(latestAlert.id)}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl border border-slate-700 hover:bg-slate-800/70 text-slate-200 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                I Am Safe — Mark Alert Resolved
              </button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
