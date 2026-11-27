import { Flame, HeartPulse, PhoneCall, Shield, X } from 'lucide-react';
import type { TrustedContact } from '../models/types';

interface EmergencyCallModalProps {
  open: boolean;
  emergencyNumber: string;
  contacts: TrustedContact[];
  onClose: () => void;
}

export function EmergencyCallModal({
  open,
  emergencyNumber,
  contacts,
  onClose,
}: EmergencyCallModalProps) {
  if (!open) return null;

  const quickServices = [
    { label: 'Primary Emergency', number: emergencyNumber, icon: PhoneCall, primary: true },
    { label: 'Medical / Ambulance', number: emergencyNumber, icon: HeartPulse, primary: false },
    { label: 'Police Dispatch', number: emergencyNumber, icon: Shield, primary: false },
    { label: 'Fire Department', number: emergencyNumber, icon: Flame, primary: false },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="call-modal-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-[#0E1729] border border-slate-800 rounded-3xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="call-modal-title" className="text-xl font-bold text-white">
              Direct Emergency Call
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Opens your device phone dialer immediately. No simulated calls.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close emergency dialer"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2.5">
          {quickServices.map((svc) => {
            const Icon = svc.icon;
            return (
              <a
                key={svc.label}
                href={`tel:${svc.number}`}
                className={`w-full min-h-[52px] px-4 py-3 rounded-2xl flex items-center justify-between transition-colors ${
                  svc.primary
                    ? 'bg-red-600 hover:bg-red-500 text-white'
                    : 'bg-[#070D19] hover:bg-slate-800 border border-slate-800 text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3 font-semibold text-sm">
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  {svc.label}
                </span>
                <span className="font-mono tabular-nums text-sm font-bold">{svc.number}</span>
              </a>
            );
          })}
        </div>

        {contacts.length > 0 && (
          <div className="pt-2 border-t border-slate-800 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-400">Trusted Contacts</h3>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {contacts.map((contact) => (
                <a
                  key={contact.id}
                  href={`tel:${contact.phone.replace(/\s+/g, '')}`}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#070D19] hover:bg-slate-800 border border-slate-800 flex items-center justify-between text-sm transition-colors"
                >
                  <div>
                    <div className="font-medium text-white">{contact.name}</div>
                    <div className="text-xs text-slate-400">{contact.relationship}</div>
                  </div>
                  <span className="font-mono tabular-nums text-xs text-slate-300">
                    {contact.phone}
                  </span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
