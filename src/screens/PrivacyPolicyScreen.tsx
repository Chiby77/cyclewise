import React from 'react';
import { LegalDocument, LegalSection } from '@/components/LegalDocument';

const SECTIONS: LegalSection[] = [
  {
    heading: 'What we collect',
    body: [
      'Account details: your name and email address (not needed in offline mode).',
      'Health data you choose to log: period dates and flow, symptoms, moods, discharge, sexual activity, tests, temperature, weight, sleep, water and notes, plus your cycle settings and goal.',
      'We do not collect your location, contacts or advertising identifiers, and we do not sell or rent your data — ever.',
    ],
  },
  {
    heading: 'Where it is stored',
    body: [
      'Everything is saved first in a database on your phone, so the App works without internet.',
      'If you have an account, your data is also backed up to our secure cloud database (Supabase). Row-level security ensures only your signed-in account can read or change your records. Data is encrypted in transit (HTTPS) and at rest.',
    ],
  },
  {
    heading: 'The AI assistant',
    body: [
      'When you send a question, the App shares your message, the recent conversation and a short cycle summary (goal, cycle day, averages and symptoms from the last 7 days) with our AI provider to generate an answer. Your name and email are never included. Conversations are not saved by CycleWise.',
    ],
  },
  {
    heading: 'Notifications and App Lock',
    body: [
      'Reminders are scheduled on your phone and never contain the details of what you logged. App Lock uses your phone’s own fingerprint, face or PIN check — biometric data never leaves the device and is never available to us.',
    ],
  },
  {
    heading: 'Your choices',
    body: [
      'Export: download a copy of everything you logged from Account & data.',
      'Delete: “Delete all my data” erases your logs and settings from your phone and our backup immediately. To close your login completely, email support@bluewavetech.com.',
      'Reports: doctor reports are created on your phone and only shared where you choose to send them.',
    ],
  },
  { heading: 'Contact', body: ['Bluewave Technologies — support@bluewavetech.com'] },
];

export function PrivacyPolicyScreen() {
  return <LegalDocument title="Privacy policy" updated="December 2026" sections={SECTIONS} />;
}
