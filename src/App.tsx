import { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EmergencyCallModal } from './components/EmergencyCallModal';
import { NavigationShell } from './components/NavigationShell';
import { SafetyTimerModal } from './components/SafetyTimerModal';
import { SosCountdownModal } from './components/SosCountdownModal';
import type { EmergencyServiceCategory, NavSection } from './models/types';
import { AssistantScreen } from './screens/AssistantScreen';
import { ContactsScreen } from './screens/ContactsScreen';
import { HomeScreen } from './screens/HomeScreen';
import { MapScreen } from './screens/MapScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { useLifelineStore } from './viewmodels/useLifelineStore';

export function LifelineApp() {
  const store = useLifelineStore();
  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [mapCategory, setMapCategory] = useState<EmergencyServiceCategory>('hospital');
  const [callModalOpen, setCallModalOpen] = useState(false);
  const [timerModalOpen, setTimerModalOpen] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || ''
  );

  // Fetch public Google Maps API key from server if not in Vite build env
  useEffect(() => {
    if (mapsApiKey) return;
    fetch('/api/maps/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { apiKey?: string } | null) => {
        if (data?.apiKey) setMapsApiKey(data.apiKey);
      })
      .catch(() => {
        // ignore if offline
      });
  }, [mapsApiKey]);

  // Google Maps Demo Key quota exceeded listener
  useEffect(() => {
    const handler = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  const handleNavigate = (section: NavSection, category?: EmergencyServiceCategory) => {
    if (category) setMapCategory(category);
    setActiveSection(section);
  };

  return (
    <>
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <NavigationShell
        activeSection={activeSection}
        onSelectSection={handleNavigate}
        onOpenEmergencyCall={() => setCallModalOpen(true)}
        emergencyNumber={store.profile.emergencyNumber}
      >
        {activeSection === 'home' && (
          <HomeScreen
            profile={store.profile}
            location={store.location}
            isLocating={store.isLocating}
            isOnline={store.isOnline}
            selectedContacts={store.selectedSosContacts}
            activeTimer={store.activeTimer}
            timerRemainingSec={store.timerRemainingSec}
            activeAlertsCount={store.activeAlertsCount}
            onTriggerSos={() => store.startSosCountdown('manual_sos')}
            onOpenCallModal={() => setCallModalOpen(true)}
            onOpenTimerModal={() => setTimerModalOpen(true)}
            onConfirmSafeTimer={store.confirmSafeCancelTimer}
            onRefreshLocation={store.refreshLocation}
            onNavigate={handleNavigate}
          />
        )}

        {activeSection === 'assistant' && (
          <AssistantScreen
            location={store.location}
            emergencyNumber={store.profile.emergencyNumber}
            onTriggerSos={() => store.startSosCountdown('assistant_escalation')}
            onOpenCallModal={() => setCallModalOpen(true)}
          />
        )}

        {activeSection === 'map' && (
          <MapScreen
            mapsApiKey={mapsApiKey}
            location={store.location}
            isLocating={store.isLocating}
            initialCategory={mapCategory}
            emergencyNumber={store.profile.emergencyNumber}
            onRefreshLocation={store.refreshLocation}
            onOpenCallModal={() => setCallModalOpen(true)}
          />
        )}

        {activeSection === 'contacts' && (
          <ContactsScreen
            contacts={store.contacts}
            onAddContact={store.addContact}
            onUpdateContact={store.updateContact}
            onDeleteContact={store.removeContact}
          />
        )}

        {activeSection === 'profile' && (
          <ProfileScreen
            authUser={store.authUser}
            isCloudSynced={store.isCloudSynced}
            cloudError={store.cloudError}
            profile={store.profile}
            contacts={store.contacts}
            alerts={store.alerts}
            onSaveProfile={store.saveUserProfile}
            onResolveAlert={store.resolveAlert}
            onSignInWithGoogle={store.signInWithGoogle}
            onLoginWithEmail={store.loginWithEmail}
            onRegisterWithEmail={store.registerWithEmail}
            onResetPassword={store.resetPassword}
            onLogout={store.logout}
          />
        )}
      </NavigationShell>

      <SosCountdownModal
        open={store.sosModalOpen}
        countdownActive={store.sosCountdownActive}
        countdownRemaining={store.sosCountdownRemaining}
        totalCountdown={store.profile.countdownSeconds}
        latestAlert={store.latestSosAlert}
        selectedContacts={store.selectedSosContacts}
        emergencyNumber={store.profile.emergencyNumber}
        onCancelCountdown={store.cancelSosCountdown}
        onDispatchNow={store.dispatchSosImmediately}
        onCloseSummary={() => store.setSosModalOpen(false)}
        onResolveAlert={store.resolveAlert}
        onOpenCallModal={() => setCallModalOpen(true)}
      />

      <EmergencyCallModal
        open={callModalOpen}
        emergencyNumber={store.profile.emergencyNumber}
        contacts={store.contacts}
        onClose={() => setCallModalOpen(false)}
      />

      <SafetyTimerModal
        open={timerModalOpen}
        autoAlertEnabled={store.profile.autoAlertOnTimerExpiry}
        onClose={() => setTimerModalOpen(false)}
        onStartTimer={store.startSafetyTimer}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LifelineApp />
    </ErrorBoundary>
  );
}
