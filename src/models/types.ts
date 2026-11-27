export type NavSection = 'home' | 'assistant' | 'map' | 'contacts' | 'profile';

export type LocationPermissionState = 'prompt' | 'granted' | 'denied' | 'unavailable' | 'fetching';

export interface LocationFix {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  address: string;
  timestampMs: number;
  isFallback: boolean;
  permissionState: LocationPermissionState;
  errorMessage?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phoneNumber: string;
  photoUrl: string;
  emergencyNumber: string;
  autoAlertOnTimerExpiry: boolean;
  shareLiveLocation: boolean;
  countdownSeconds: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TrustedContact {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  relationship: string;
  notifyOnSos: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SosTriggerType = 'manual_sos' | 'safety_timer_expired' | 'assistant_escalation';

export type SosAlertStatus =
  | 'recorded_local_and_cloud'
  | 'partial_no_contacts'
  | 'gps_unavailable'
  | 'cancelled'
  | 'resolved';

export interface SosAlert {
  id: string;
  ownerId: string;
  triggerType: SosTriggerType;
  status: SosAlertStatus;
  latitude: number;
  longitude: number;
  hasGpsFix: boolean;
  address: string;
  mapsLink: string;
  notifiedContactIds: string[];
  deliverySummary: string;
  createdAtIso: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SafetyTimerStatus = 'active' | 'confirmed_safe' | 'expired_triggered' | 'cancelled';

export interface SafetyTimer {
  id: string;
  ownerId: string;
  label: string;
  durationSeconds: number;
  expiresAtMs: number;
  status: SafetyTimerStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type EmergencyServiceCategory = 'hospital' | 'police' | 'pharmacy';

export interface EmergencyPlace {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  phoneNumber?: string;
  openNow?: boolean | null;
  category: EmergencyServiceCategory;
  googleMapsUri?: string;
  distanceMeters?: number;
}

export interface StructuredGuidance {
  urgency: 'critical' | 'urgent' | 'advisory';
  summary: string;
  steps: string[];
  warning: string;
  recommendEmergencyCall: boolean;
  recommendedServices: Array<'ambulance' | 'police' | 'fire' | 'hospital'>;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  guidance?: StructuredGuidance;
  error?: string;
  timestampMs: number;
}
