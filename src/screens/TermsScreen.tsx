import React from 'react';
import { LegalDocument, LegalSection } from '@/components/LegalDocument';

const SECTIONS: LegalSection[] = [
  {
    heading: '1. Using CycleWise',
    body: [
      'By installing or using CycleWise (“the App”), provided by Bluewave Technologies, you agree to these terms. If you do not agree, please do not use the App.',
    ],
  },
  {
    heading: '2. Not medical advice',
    body: [
      'CycleWise helps you record and understand your menstrual cycle. Predictions of periods, fertile days and ovulation are statistical estimates based on what you log.',
      'The App is not a medical device, is not a contraceptive and must not be used to prevent pregnancy. The AI assistant provides general information only. Always seek the advice of a qualified health professional about any medical question, and contact emergency services in an emergency.',
    ],
  },
  {
    heading: '3. Your account',
    body: [
      'You are responsible for keeping your login details and your phone secure. You can use the App without an account (offline mode), in which case your data exists only on your device.',
      'You must be old enough to consent to the processing of your health data where you live, or have permission from a parent or guardian.',
    ],
  },
  {
    heading: '4. Your content',
    body: [
      'You own the information you log. You give us permission to store and process it only to provide the App’s features to you, as described in the Privacy Policy.',
    ],
  },
  {
    heading: '5. Availability and changes',
    body: [
      'We work to keep CycleWise available and accurate but provide it “as is”, without warranties. To the extent permitted by law, we are not liable for decisions made based on the App’s estimates.',
      'We may update these terms. If changes are significant we will let you know in the App. You can stop using the App and delete your data at any time from Account & data.',
    ],
  },
  { heading: '6. Contact', body: ['Questions? Email support@bluewavetech.com.'] },
];

export function TermsScreen() {
  return <LegalDocument title="Terms of use" updated="December 2026" sections={SECTIONS} />;
}
