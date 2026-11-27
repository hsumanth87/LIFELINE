import type { SosAlertStatus, TrustedContact } from '../models/types';

export const BLUEPRINT_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]{1,128}$/,
  phonePattern: /^\+?[0-9\s\-()]{7,24}$/,
  emergencyNumberPattern: /^[0-9+*#-]{2,16}$/,
  nameMaxLength: 80,
  relationshipMaxLength: 40,
  labelMaxLength: 100,
  maxNotifiedContacts: 20,
} as const;

export function validatePhoneNumber(phone: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const trimmed = phone.trim();
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'Phone number is required.' };
  }
  if (trimmed.length > 24) {
    return { valid: false, normalized: trimmed, error: 'Phone number must be 24 characters or fewer.' };
  }
  if (!BLUEPRINT_LIMITS.phonePattern.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed,
      error: 'Enter a valid phone number (7–24 digits, spaces, +, -, or parentheses).',
    };
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return {
      valid: false,
      normalized: trimmed,
      error: 'Phone number must contain between 7 and 15 digits.',
    };
  }
  const normalized = trimmed.startsWith('+') ? `+${digits}` : digits;
  return { valid: true, normalized };
}

export function validateContactInput(input: {
  name: string;
  phone: string;
  relationship: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  const relationship = input.relationship.trim();

  if (!name) {
    errors.name = 'Contact name is required.';
  } else if (name.length > BLUEPRINT_LIMITS.nameMaxLength) {
    errors.name = `Name must be ${BLUEPRINT_LIMITS.nameMaxLength} characters or fewer.`;
  }

  const phoneCheck = validatePhoneNumber(input.phone);
  if (!phoneCheck.valid && phoneCheck.error) {
    errors.phone = phoneCheck.error;
  }

  if (!relationship) {
    errors.relationship = 'Relationship is required.';
  } else if (relationship.length > BLUEPRINT_LIMITS.relationshipMaxLength) {
    errors.relationship = `Relationship must be ${BLUEPRINT_LIMITS.relationshipMaxLength} characters or fewer.`;
  }

  return errors;
}

export function validateEmergencyNumber(num: string): boolean {
  const trimmed = num.trim();
  return BLUEPRINT_LIMITS.emergencyNumberPattern.test(trimmed);
}

export function buildGoogleMapsLocationLink(latitude: number, longitude: number): string {
  const lat = Number(latitude.toFixed(6));
  const lng = Number(longitude.toFixed(6));
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

export function buildGoogleMapsDirectionsLink(
  originLat: number,
  originLng: number,
  destLat: number,
  destLng: number
): string {
  return `https://www.google.com/maps/dir/?api=1&origin=${originLat.toFixed(6)},${originLng.toFixed(6)}&destination=${destLat.toFixed(6)},${destLng.toFixed(6)}&travelmode=driving`;
}

export function formatCoordinates(latitude: number, longitude: number): string {
  const latDir = latitude >= 0 ? 'N' : 'S';
  const lngDir = longitude >= 0 ? 'E' : 'W';
  return `${Math.abs(latitude).toFixed(5)}° ${latDir}, ${Math.abs(longitude).toFixed(5)}° ${lngDir}`;
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function formatDistance(meters?: number): string {
  if (meters === undefined || meters === null || Number.isNaN(meters)) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function evaluateSosDispatchPlan(args: {
  hasGpsFix: boolean;
  isOnline: boolean;
  selectedContacts: TrustedContact[];
  isCloudSynced: boolean;
}): {
  status: SosAlertStatus;
  deliverySummary: string;
  canConfirmExternalDelivery: boolean;
} {
  const contactCount = args.selectedContacts.length;
  const names = args.selectedContacts
    .slice(0, 3)
    .map((c) => c.name)
    .join(', ');
  const suffix = contactCount > 3 ? ` +${contactCount - 3} more` : '';

  if (!args.hasGpsFix) {
    return {
      status: 'gps_unavailable',
      deliverySummary:
        'Alert logged without live GPS fix (location permission denied or unavailable). Call emergency services directly and share your street address.',
      canConfirmExternalDelivery: false,
    };
  }

  if (contactCount === 0) {
    return {
      status: 'partial_no_contacts',
      deliverySummary:
        'Alert logged with GPS coordinates, but 0 trusted contacts are enabled for SOS alerts. Dial emergency services or add contacts.',
      canConfirmExternalDelivery: false,
    };
  }

  if (!args.isOnline) {
    return {
      status: 'recorded_local_and_cloud',
      deliverySummary: `Offline: alert queued locally for ${names}${suffix}. Use your device phone dialer or SMS app to send immediately.`,
      canConfirmExternalDelivery: false,
    };
  }

  const storageLabel = args.isCloudSynced
    ? 'Saved to your encrypted Firebase alert log'
    : 'Saved to local session alert log';

  return {
    status: 'recorded_local_and_cloud',
    deliverySummary: `${storageLabel} for ${names}${suffix}. Web browsers cannot send carrier SMS silently — tap Send SMS Alert or Call Emergency below.`,
    canConfirmExternalDelivery: false,
  };
}

export function isCriticalEmergencyPrompt(text: string): boolean {
  const lower = text.toLowerCase();
  const keywords = [
    'bleeding',
    'unconscious',
    'not breathing',
    'chest pain',
    'heart attack',
    'stroke',
    'choking',
    'fire',
    'smoke',
    'crash',
    'accident',
    'assault',
    'weapon',
    'following me',
    'stalking',
    'overdose',
    'suicide',
    'drowning',
    'trapped',
    '911',
    'help me',
  ];
  return keywords.some((kw) => lower.includes(kw));
}

export function buildSmsShareHref(contacts: TrustedContact[], messageBody: string): string {
  const phones = contacts
    .filter((c) => c.notifyOnSos)
    .map((c) => c.phone.replace(/\s+/g, ''))
    .join(',');
  const encoded = encodeURIComponent(messageBody);
  return phones ? `sms:${phones}?&body=${encoded}` : `sms:?&body=${encoded}`;
}

export function createSafeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}
