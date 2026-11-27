import { useState, type FormEvent } from 'react';
import { Clock, ShieldCheck, X } from 'lucide-react';

interface SafetyTimerModalProps {
  open: boolean;
  autoAlertEnabled: boolean;
  onClose: () => void;
  onStartTimer: (durationSeconds: number, label: string) => Promise<void>;
}

const PRESETS = [
  { label: '5 min', seconds: 300 },
  { label: '15 min', seconds: 900 },
  { label: '30 min', seconds: 1800 },
  { label: '60 min', seconds: 3600 },
];

export function SafetyTimerModal({
  open,
  autoAlertEnabled,
  onClose,
  onStartTimer,
}: SafetyTimerModalProps) {
  const [label, setLabel] = useState('Solo Commute Check-In');
  const [durationSeconds, setDurationSeconds] = useState<number>(900);
  const [customMinutes, setCustomMinutes] = useState<string>('15');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handlePresetSelect = (seconds: number) => {
    setDurationSeconds(seconds);
    setCustomMinutes(String(Math.round(seconds / 60)));
    setError(null);
  };

  const handleCustomChange = (val: string) => {
    setCustomMinutes(val);
    const parsed = Number(val);
    if (Number.isFinite(parsed) && parsed > 0) {
      setDurationSeconds(Math.round(parsed * 60));
      setError(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedLabel = label.trim();
    if (!trimmedLabel) {
      setError('Enter a brief description for this check-in timer.');
      return;
    }
    if (!Number.isFinite(durationSeconds) || durationSeconds < 5 || durationSeconds > 86400) {
      setError('Duration must be between 5 seconds and 24 hours.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onStartTimer(durationSeconds, trimmedLabel);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start safety timer.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="safety-timer-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-[#0E1729] border border-slate-800 rounded-3xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-slate-800 flex items-center justify-center text-slate-200">
              <Clock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="safety-timer-title" className="text-lg font-bold text-white">
                Start Safety Timer
              </h2>
              <p className="text-xs text-slate-400">
                Confirm you are safe before time runs out
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close safety timer modal"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="timer-label-input" className="block text-xs font-medium text-slate-300">
              Trip or Activity Label
            </label>
            <input
              id="timer-label-input"
              type="text"
              maxLength={100}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., Walking home from station"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070D19] border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-slate-500"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-300">Duration Presets</span>
            <div className="grid grid-cols-4 gap-2">
              {PRESETS.map((preset) => {
                const selected = durationSeconds === preset.seconds;
                return (
                  <button
                    key={preset.seconds}
                    type="button"
                    onClick={() => handlePresetSelect(preset.seconds)}
                    className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                      selected
                        ? 'bg-red-600 text-white'
                        : 'bg-[#070D19] border border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="timer-minutes-input" className="block text-xs font-medium text-slate-300">
              Custom Duration (minutes)
            </label>
            <input
              id="timer-minutes-input"
              type="number"
              min={1}
              max={1440}
              value={customMinutes}
              onChange={(e) => handleCustomChange(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#070D19] border border-slate-800 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-slate-500"
            />
          </div>

          <div className="rounded-2xl bg-[#070D19] border border-slate-800 p-3.5 flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-xs text-slate-300 leading-relaxed">
              {autoAlertEnabled
                ? 'If this timer expires without confirmation, LIFELINE automatically initiates an SOS alert for your trusted contacts.'
                : 'Auto-SOS on expiry is currently disabled in Profile preferences. You will see an expiry prompt.'}
            </p>
          </div>

          {error && (
            <p role="alert" className="text-xs text-red-400">
              {error}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-medium text-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-sm font-semibold text-white transition-colors"
            >
              {submitting ? 'Starting…' : 'Start Timer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
