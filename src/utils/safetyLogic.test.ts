import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLUEPRINT_LIMITS,
  buildGoogleMapsDirectionsLink,
  buildGoogleMapsLocationLink,
  buildSmsShareHref,
  evaluateSosDispatchPlan,
  formatCoordinates,
  formatCountdown,
  formatDistance,
  haversineDistanceMeters,
  isCriticalEmergencyPrompt,
  validateContactInput,
  validateEmergencyNumber,
  validatePhoneNumber,
} from './safetyLogic';
import type { TrustedContact } from '../models/types';

const sampleContacts: TrustedContact[] = [
  {
    id: 'c_1',
    ownerId: 'u_1',
    name: 'Maya Patel',
    phone: '+1 415 555 0192',
    relationship: 'Sister',
    notifyOnSos: true,
  },
  {
    id: 'c_2',
    ownerId: 'u_1',
    name: 'Liam Chen',
    phone: '+14155550148',
    relationship: 'Partner',
    notifyOnSos: false,
  },
];

test('validatePhoneNumber accepts valid international and local formats', () => {
  const intl = validatePhoneNumber('+1 (415) 555-0192');
  assert.equal(intl.valid, true);
  assert.equal(intl.normalized, '+14155550192');

  const local = validatePhoneNumber('9876543210');
  assert.equal(local.valid, true);
  assert.equal(local.normalized, '9876543210');
});

test('validatePhoneNumber rejects empty, short, and non-numeric values', () => {
  assert.equal(validatePhoneNumber('').valid, false);
  assert.equal(validatePhoneNumber('123').valid, false);
  assert.equal(validatePhoneNumber('not-a-phone').valid, false);
  assert.equal(validatePhoneNumber('1234567890123456789012345').valid, false);
});

test('validateContactInput flags missing fields and invalid phones', () => {
  const errs = validateContactInput({ name: '', phone: 'abc', relationship: '' });
  assert.ok(errs.name);
  assert.ok(errs.phone);
  assert.ok(errs.relationship);

  const ok = validateContactInput({
    name: 'Dr. Elena Rostova',
    phone: '+44 20 7946 0958',
    relationship: 'Doctor',
  });
  assert.deepEqual(ok, {});
});

test('validateEmergencyNumber enforces valid dial strings', () => {
  assert.equal(validateEmergencyNumber('911'), true);
  assert.equal(validateEmergencyNumber('112'), true);
  assert.equal(validateEmergencyNumber('999'), true);
  assert.equal(validateEmergencyNumber(''), false);
  assert.equal(validateEmergencyNumber('abc'), false);
});

test('Google Maps links and coordinate formatting are exact', () => {
  const link = buildGoogleMapsLocationLink(37.774929, -122.419416);
  assert.equal(link, 'https://www.google.com/maps/search/?api=1&query=37.774929,-122.419416');

  const dir = buildGoogleMapsDirectionsLink(37.7749, -122.4194, 37.7625, -122.4581);
  assert.ok(dir.includes('origin=37.774900,-122.419400'));
  assert.ok(dir.includes('destination=37.762500,-122.458100'));

  assert.equal(formatCoordinates(37.77493, -122.41942), '37.77493° N, 122.41942° W');
});

test('formatCountdown and formatDistance format values cleanly', () => {
  assert.equal(formatCountdown(5), '00:05');
  assert.equal(formatCountdown(905), '15:05');
  assert.equal(formatCountdown(3661), '01:01:01');
  assert.equal(formatDistance(450), '450 m');
  assert.equal(formatDistance(2350), '2.4 km');
  assert.ok(haversineDistanceMeters(37.7749, -122.4194, 37.7625, -122.4581) > 3000);
});

test('evaluateSosDispatchPlan never fakes external SMS delivery', () => {
  const noGps = evaluateSosDispatchPlan({
    hasGpsFix: false,
    isOnline: true,
    selectedContacts: [sampleContacts[0]],
    isCloudSynced: true,
  });
  assert.equal(noGps.status, 'gps_unavailable');
  assert.equal(noGps.canConfirmExternalDelivery, false);

  const noContacts = evaluateSosDispatchPlan({
    hasGpsFix: true,
    isOnline: true,
    selectedContacts: [],
    isCloudSynced: true,
  });
  assert.equal(noContacts.status, 'partial_no_contacts');
  assert.equal(noContacts.canConfirmExternalDelivery, false);

  const recorded = evaluateSosDispatchPlan({
    hasGpsFix: true,
    isOnline: true,
    selectedContacts: [sampleContacts[0]],
    isCloudSynced: true,
  });
  assert.equal(recorded.status, 'recorded_local_and_cloud');
  assert.equal(recorded.canConfirmExternalDelivery, false);
  assert.match(recorded.deliverySummary, /Maya Patel/);
});

test('buildSmsShareHref includes only notifyOnSos contacts', () => {
  const href = buildSmsShareHref(sampleContacts, 'SOS Help');
  assert.ok(href.startsWith('sms:+14155550192?'));
  assert.ok(!href.includes('0148'));
});

test('isCriticalEmergencyPrompt detects life-safety scenarios', () => {
  assert.equal(isCriticalEmergencyPrompt('Someone is not breathing after a car crash'), true);
  assert.equal(isCriticalEmergencyPrompt('What should I pack for a daytime hike?'), false);
});

test('blueprint regex limits match expected constraints', () => {
  assert.equal(BLUEPRINT_LIMITS.idPattern.test('contact_170000_abc'), true);
  assert.equal(BLUEPRINT_LIMITS.idPattern.test('bad/id'), false);
});
