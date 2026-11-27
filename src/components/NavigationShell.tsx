import type { ReactNode } from 'react';
import {
  BotMessageSquare,
  Home,
  MapPin,
  PhoneCall,
  ShieldAlert,
  UserRound,
  Users,
} from 'lucide-react';
import type { NavSection } from '../models/types';

interface NavigationShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onOpenEmergencyCall: () => void;
  emergencyNumber: string;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'assistant', label: 'AI Assistant', icon: BotMessageSquare },
  { id: 'map', label: 'Map', icon: MapPin },
  { id: 'contacts', label: 'Contacts', icon: Users },
  { id: 'profile', label: 'Profile', icon: UserRound },
];

export function NavigationShell({
  activeSection,
  onSelectSection,
  onOpenEmergencyCall,
  emergencyNumber,
  children,
}: NavigationShellProps) {
  return (
    <div className="min-h-screen bg-[#070D19] text-slate-100 flex flex-col">
      {/* Three-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-14 bg-[#070D19]/90 backdrop-blur-md border-b border-slate-800/80 px-4 md:px-8 flex items-center justify-between gap-8">
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            onSelectSection('home');
          }}
          className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          <ShieldAlert className="w-5 h-5 text-red-500 shrink-0" aria-hidden="true" />
          <span>LIFELINE</span>
        </a>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors min-h-[44px] flex items-center ${
                  active
                    ? 'text-white border-red-500'
                    : 'text-slate-400 border-transparent hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenEmergencyCall}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs md:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Call {emergencyNumber}</span>
          </button>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-8 pt-6 pb-24 md:pb-12">
        {children}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (< 15% viewport height) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#0B1222]/95 backdrop-blur-md border-t border-slate-800/90 grid grid-cols-5 items-center px-1"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center min-h-[48px] rounded-xl transition-colors ${
                active ? 'text-red-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="text-[11px] font-medium tracking-tight mt-1 whitespace-nowrap">
                {item.label === 'AI Assistant' ? 'Assistant' : item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
