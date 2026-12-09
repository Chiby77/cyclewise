import type { IconName } from '@/components/Icon';
import type { DailyLog } from '@/db/sqlite';

export type LogOption = { label: string; icon: IconName };

export type ListField = keyof Pick<
  DailyLog,
  'symptoms' | 'moods' | 'sex_activity' | 'physical_activity' | 'other_factors' | 'digestion'
>;

export const FLOW_OPTIONS: LogOption[] = [
  { label: 'Spotting', icon: 'water-outline' },
  { label: 'Light', icon: 'water-outline' },
  { label: 'Medium', icon: 'water' },
  { label: 'Heavy', icon: 'water' },
  { label: 'Blood Clots', icon: 'ellipse' },
];

export const MOOD_OPTIONS: LogOption[] = [
  { label: 'Calm', icon: 'leaf-outline' },
  { label: 'Happy', icon: 'happy-outline' },
  { label: 'Energetic', icon: 'sunny-outline' },
  { label: 'Frisky', icon: 'flame-outline' },
  { label: 'Mood swings', icon: 'swap-horizontal-outline' },
  { label: 'Irritated', icon: 'alert-circle-outline' },
  { label: 'Sad', icon: 'sad-outline' },
  { label: 'Anxious', icon: 'pulse-outline' },
  { label: 'Depressed', icon: 'rainy-outline' },
  { label: 'Feeling guilty', icon: 'help-circle-outline' },
  { label: 'Obsessive thoughts', icon: 'sync-circle-outline' },
  { label: 'Apathetic', icon: 'remove-circle-outline' },
  { label: 'Confused', icon: 'help-outline' },
  { label: 'Very self critical', icon: 'eye-outline' },
  { label: 'Low Energy', icon: 'battery-dead-outline' },
];

export const SYMPTOM_OPTIONS: LogOption[] = [
  { label: 'Everything is fine', icon: 'checkmark-circle-outline' },
  { label: 'Cramps', icon: 'flash-outline' },
  { label: 'Tender breasts', icon: 'heart-half-outline' },
  { label: 'Headache', icon: 'medical-outline' },
  { label: 'Acne', icon: 'ellipse-outline' },
  { label: 'Backache', icon: 'body-outline' },
  { label: 'Fatigue', icon: 'battery-half-outline' },
  { label: 'Cravings', icon: 'nutrition-outline' },
  { label: 'Insomnia', icon: 'bed-outline' },
  { label: 'Abdominal pain', icon: 'alert-circle-outline' },
  { label: 'Bloating', icon: 'ellipse-outline' },
  { label: 'Dizziness', icon: 'refresh-outline' },
  { label: 'Perineum pain', icon: 'medkit-outline' },
  { label: 'Swelling', icon: 'ellipse-outline' },
  { label: 'Vaginal Itching', icon: 'flame-outline' },
  { label: 'Vaginal Dryness', icon: 'sunny-outline' },
];

export const DISCHARGE_OPTIONS: LogOption[] = [
  { label: 'No discharge', icon: 'leaf-outline' },
  { label: 'Sticky', icon: 'water' },
  { label: 'Creamy', icon: 'water-outline' },
  { label: 'Egg White', icon: 'egg-outline' },
  { label: 'Watery', icon: 'water' },
  { label: 'Unusual', icon: 'warning-outline' },
  { label: 'Clumpy White', icon: 'ellipse-outline' },
  { label: 'Gray', icon: 'ellipse' },
];

export const DIGESTION_OPTIONS: LogOption[] = [
  { label: 'Nausea', icon: 'sad-outline' },
  { label: 'Bloating', icon: 'ellipse-outline' },
  { label: 'Constipation', icon: 'remove-circle-outline' },
  { label: 'Diarrhea', icon: 'water' },
];

export const SEX_OPTIONS: LogOption[] = [
  { label: 'Did not have sex', icon: 'close-circle-outline' },
  { label: 'Protected sex', icon: 'shield-checkmark-outline' },
  { label: 'Unprotected sex', icon: 'shield-outline' },
  { label: 'Oral Sex', icon: 'heart-half-outline' },
  { label: 'Masturbation', icon: 'hand-left-outline' },
  { label: 'Sensual Touch', icon: 'hand-right-outline' },
  { label: 'Sex Toys', icon: 'gift-outline' },
  { label: 'Orgasm', icon: 'sparkles-outline' },
  { label: 'High sex drive', icon: 'flame' },
  { label: 'Neutral Sex Drive', icon: 'remove-outline' },
  { label: 'Low Sex Drive', icon: 'moon-outline' },
];

export const PREGNANCY_TEST_OPTIONS: LogOption[] = [
  { label: 'Positive', icon: 'checkmark-circle' },
  { label: 'Negative', icon: 'close-circle' },
  { label: 'Faint Line', icon: 'remove-outline' },
];

export const OVULATION_TEST_OPTIONS: LogOption[] = [
  { label: 'Test: positive', icon: 'checkmark-circle' },
  { label: 'Test: negative', icon: 'close-circle' },
  { label: 'Ovulation: my method', icon: 'sync-outline' },
];

export const ACTIVITY_OPTIONS: LogOption[] = [
  { label: "Didn't exercise", icon: 'close-circle-outline' },
  { label: 'Walking', icon: 'footsteps-outline' },
  { label: 'Running', icon: 'walk-outline' },
  { label: 'Yoga', icon: 'body-outline' },
  { label: 'Gym', icon: 'barbell-outline' },
  { label: 'Aerobics and dancing', icon: 'musical-notes-outline' },
  { label: 'Swimming', icon: 'water-outline' },
  { label: 'Team sports', icon: 'football-outline' },
  { label: 'Cycling', icon: 'bicycle-outline' },
];

export const OTHER_OPTIONS: LogOption[] = [
  { label: 'Stress', icon: 'thunderstorm-outline' },
  { label: 'Travel', icon: 'airplane-outline' },
  { label: 'Disease or injury', icon: 'medkit-outline' },
  { label: 'Alcohol', icon: 'wine-outline' },
  { label: 'Took medication', icon: 'bandage-outline' },
  { label: 'Meditation', icon: 'leaf-outline' },
  { label: 'Journaling', icon: 'book-outline' },
  { label: 'Kegel exercises', icon: 'fitness-outline' },
  { label: 'Breathing exercises', icon: 'partly-sunny-outline' },
];

/** Options that mean "none of the others" — selecting one clears the rest of the section. */
export const EXCLUSIVE_OPTIONS = new Set(['Everything is fine', 'Did not have sex', "Didn't exercise", 'No discharge']);

export const ICON_FOR_LABEL: Record<string, IconName> = Object.fromEntries(
  [
    ...MOOD_OPTIONS,
    ...SYMPTOM_OPTIONS,
    ...DISCHARGE_OPTIONS,
    ...DIGESTION_OPTIONS,
    ...SEX_OPTIONS,
    ...ACTIVITY_OPTIONS,
    ...OTHER_OPTIONS,
  ].map((o) => [o.label, o.icon])
);

/** Signs worth suggesting a doctor's visit for; shown as a gentle note, never as a diagnosis. */
export const WATCH_SYMPTOMS = new Set(['Blood Clots', 'Unusual', 'Gray', 'Clumpy White', 'Dizziness']);
