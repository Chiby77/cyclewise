import React from 'react';
import { Text } from 'react-native';
import { Screen, Header, Card } from './ui';
import { tw } from '@/theme/tw';

export type LegalSection = { heading: string; body: string[] };

export function LegalDocument({ title, updated, sections }: { title: string; updated: string; sections: LegalSection[] }) {
  return (
    <Screen header={<Header title={title} />}>
      <Text className={`text-xs font-semibold mb-3 px-1 ${tw.muted}`}>Last updated: {updated}</Text>
      {sections.map((s) => (
        <Card key={s.heading}>
          <Text className={`text-base font-extrabold mb-2 ${tw.ink}`} accessibilityRole="header">
            {s.heading}
          </Text>
          {s.body.map((p, i) => (
            <Text key={i} className={`text-sm leading-6 ${i ? 'mt-2' : ''} ${tw.ink}`}>
              {p}
            </Text>
          ))}
        </Card>
      ))}
    </Screen>
  );
}
