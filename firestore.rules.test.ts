import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const blueprint = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')
);
const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

test('firestore.rules includes global default-deny catch-all and rules_version 2', () => {
  assert.match(rules, /rules_version = '2';/);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
});

test('every collection in firebase-blueprint.json has explicit match rules', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.ok(paths.includes('/users/{userId}'));
  assert.ok(paths.includes('/users/{userId}/contacts/{contactId}'));
  assert.ok(paths.includes('/users/{userId}/sosAlerts/{alertId}'));
  assert.ok(paths.includes('/users/{userId}/safetyTimers/{timerId}'));

  assert.match(rules, /match \/users\/\{userId\}/);
  assert.match(rules, /match \/contacts\/\{contactId\}/);
  assert.match(rules, /match \/sosAlerts\/\{alertId\}/);
  assert.match(rules, /match \/safetyTimers\/\{timerId\}/);
});

test('firestore.rules enforces PII isolation, verified email, temporal integrity, and terminal locks', () => {
  assert.match(rules, /allow list: if false;/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rules, /existing\(\)\.status != 'cancelled'/);
  assert.match(rules, /existing\(\)\.status != 'resolved'/);
  assert.match(rules, /userProfileExists\(userId\)/);
});
