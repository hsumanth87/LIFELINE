import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BotMessageSquare,
  Flame,
  HeartPulse,
  PhoneCall,
  Send,
  ShieldAlert,
  ShieldCheck,
  Car,
  Plane,
} from 'lucide-react';
import type { AssistantMessage, LocationFix, StructuredGuidance } from '../models/types';
import { isCriticalEmergencyPrompt } from '../utils/safetyLogic';

interface AssistantScreenProps {
  location: LocationFix;
  emergencyNumber: string;
  onTriggerSos: () => void;
  onOpenCallModal: () => void;
}

const SCENARIO_STARTERS = [
  {
    id: 'road',
    label: 'Road Accident',
    icon: Car,
    prompt: 'There has been a road traffic accident with possible injuries. What should I do first?',
  },
  {
    id: 'medical',
    label: 'Medical Emergency',
    icon: HeartPulse,
    prompt: 'Someone near me collapsed and may need urgent medical help. Give me immediate safe steps.',
  },
  {
    id: 'fire',
    label: 'Fire Emergency',
    icon: Flame,
    prompt: 'There is smoke and an active fire inside a building. What are the immediate evacuation steps?',
  },
  {
    id: 'safety',
    label: 'Personal Safety',
    icon: ShieldAlert,
    prompt: 'I am walking alone and feel someone is following me. What immediate personal safety actions should I take?',
  },
  {
    id: 'travel',
    label: 'Travel Emergency',
    icon: Plane,
    prompt: 'I am stranded while travelling alone at night with low phone battery. How should I stay safe?',
  },
];

export function AssistantScreen({
  location,
  emergencyNumber,
  onTriggerSos,
  onOpenCallModal,
}: AssistantScreenProps) {
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Describe your situation or choose an emergency category below for immediate, clear safety steps.',
      timestampMs: Date.now(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    const userMsg: AssistantMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestampMs: Date.now(),
    };

    const updatedHistory = [...messages, userMsg];
    setMessages(updatedHistory);
    setInput('');
    setLastFailedPrompt(null);
    setLoading(true);

    try {
      const response = await fetch('/api/ai/emergency-guidance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          locationContext: location.isFallback
            ? undefined
            : `${location.address} (${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)})`,
          history: updatedHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const data = (await response.json()) as {
        guidance?: StructuredGuidance;
        error?: string;
      };

      if (!response.ok || !data.guidance) {
        throw new Error(data.error || `Guidance request failed (${response.status}).`);
      }

      const assistantMsg: AssistantMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: data.guidance.summary,
        guidance: data.guidance,
        timestampMs: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : 'Unable to reach AI guidance service. Call emergency services if in danger.';
      setLastFailedPrompt(trimmed);
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          text: errMsg,
          error: errMsg,
          timestampMs: Date.now(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendPrompt(input);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
        <div>
          <h1 className="text-2xl font-bold text-white">AI Emergency Assistant</h1>
          <p className="text-sm text-slate-400 mt-1">
            Immediate safety guidance only — never a substitute for paramedics, doctors, or{' '}
            {emergencyNumber}.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenCallModal}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <PhoneCall className="w-4 h-4" aria-hidden="true" />
            Call {emergencyNumber}
          </button>
          <button
            type="button"
            onClick={onTriggerSos}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0E1729] hover:bg-slate-800 border border-slate-800 text-slate-200 text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Trigger SOS
          </button>
        </div>
      </div>

      {/* Scenario Quick Triage Buttons */}
      <div className="flex flex-wrap gap-2">
        {SCENARIO_STARTERS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              disabled={loading}
              onClick={() => sendPrompt(item.prompt)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0E1729] hover:bg-[#131E33] border border-slate-800 text-xs md:text-sm font-medium text-slate-200 inline-flex items-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Icon className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Conversation Thread */}
      <div
        data-testid="assistant-messages"
        className="bg-[#0E1729] border border-slate-800 rounded-3xl p-4 md:p-6 space-y-4 min-h-[380px] max-h-[540px] overflow-y-auto"
      >
        {messages.map((msg) => {
          if (msg.role === 'user') {
            const criticalPrompt = isCriticalEmergencyPrompt(msg.text);
            return (
              <div key={msg.id} className="flex flex-col items-end space-y-2">
                <div className="max-w-xl rounded-2xl rounded-br-sm bg-slate-800 px-4 py-3 text-sm text-white">
                  {msg.text}
                </div>
                {criticalPrompt && (
                  <p className="text-xs text-red-400 font-medium">
                    Critical keywords detected — official emergency dispatch recommended.
                  </p>
                )}
              </div>
            );
          }

          if (msg.error) {
            return (
              <div
                key={msg.id}
                role="alert"
                className="max-w-2xl rounded-2xl bg-red-950/40 border border-red-800/60 p-4 space-y-3"
              >
                <div className="flex items-center gap-2 text-red-300 text-sm font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Guidance Service Unavailable</span>
                </div>
                <p className="text-sm text-slate-200">{msg.error}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onOpenCallModal}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    Call {emergencyNumber} Now
                  </button>
                  {lastFailedPrompt && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => sendPrompt(lastFailedPrompt)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                    >
                      Retry Guidance
                    </button>
                  )}
                </div>
              </div>
            );
          }

          if (msg.guidance) {
            const g = msg.guidance;
            const urgencyLabel =
              g.urgency === 'critical'
                ? 'Critical Priority'
                : g.urgency === 'urgent'
                  ? 'Urgent Safety Guidance'
                  : 'Safety Advisory';
            return (
              <div
                key={msg.id}
                className="max-w-2xl rounded-2xl rounded-bl-sm bg-[#070D19] border border-slate-800 p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-2 text-xs font-semibold ${
                      g.urgency === 'critical'
                        ? 'text-red-400'
                        : g.urgency === 'urgent'
                          ? 'text-amber-300'
                          : 'text-slate-300'
                    }`}
                  >
                    {g.urgency === 'critical' ? (
                      <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    )}
                    {urgencyLabel}
                  </span>
                  {g.recommendedServices.length > 0 && (
                    <span className="text-xs text-slate-400 capitalize">
                      {g.recommendedServices.join(' · ')}
                    </span>
                  )}
                </div>

                <p className="text-sm font-medium text-white leading-relaxed">{g.summary}</p>

                <ol className="space-y-2">
                  {g.steps.map((step, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm text-slate-200">
                      <span className="font-mono tabular-nums text-xs font-bold text-red-400 mt-0.5 shrink-0">
                        0{i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>

                {g.warning && (
                  <div className="rounded-xl bg-amber-950/30 border border-amber-800/40 px-3.5 py-2.5 text-xs text-amber-200">
                    <span className="font-semibold">Do Not: </span>
                    {g.warning}
                  </div>
                )}

                {g.recommendEmergencyCall && (
                  <div className="pt-2 border-t border-slate-800 flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={onOpenCallModal}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                    >
                      <PhoneCall className="w-4 h-4" aria-hidden="true" />
                      Call Emergency ({emergencyNumber})
                    </button>
                    <button
                      type="button"
                      onClick={onTriggerSos}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition-colors"
                    >
                      Activate SOS Alert
                    </button>
                  </div>
                )}
              </div>
            );
          }

          return (
            <div
              key={msg.id}
              className="max-w-xl rounded-2xl rounded-bl-sm bg-[#070D19] border border-slate-800 px-4 py-3 text-sm text-slate-200 flex items-start gap-3"
            >
              <BotMessageSquare className="w-5 h-5 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{msg.text}</span>
            </div>
          );
        })}

        {loading && (
          <div className="max-w-md rounded-2xl bg-[#070D19] border border-slate-800 px-4 py-3 text-sm text-slate-400">
            Generating immediate safety steps…
          </div>
        )}
      </div>

      {/* Input Bar */}
      <form onSubmit={handleSubmit} className="flex items-center gap-3">
        <label htmlFor="assistant-query-input" className="sr-only">
          Describe your emergency situation
        </label>
        <input
          id="assistant-query-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Describe what happened (e.g., sprained ankle on trail, car breakdown)…"
          maxLength={1500}
          className="flex-1 min-h-[48px] px-4 py-3 rounded-2xl bg-[#0E1729] border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-slate-500"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send emergency query"
          className="min-w-[48px] min-h-[48px] px-5 py-3 rounded-2xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shrink-0"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Ask</span>
        </button>
      </form>
    </div>
  );
}
