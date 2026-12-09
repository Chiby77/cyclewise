import React, { useMemo, useState } from 'react';
import { View, Text, Share, Alert, Platform } from 'react-native';
import { Screen, Header, Footer, Card, SectionTitle, Segmented, ListRow, Button } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useHealth } from '@/context/HealthContext';
import { tw } from '@/theme/tw';
import { buildDoctorReport } from '@/lib/report';

type Range = '3' | '6' | '12';

export function ExportReportScreen() {
  const { userName } = useAuth();
  const { profile, model, logs, today } = useHealth();
  const [months, setMonths] = useState<Range>('6');
  const [includeSex, setIncludeSex] = useState(false);
  const [includeNotes, setIncludeNotes] = useState(true);

  const report = useMemo(
    () =>
      buildDoctorReport({
        name: profile.full_name || userName,
        profile,
        model,
        logs,
        today,
        options: { months: Number(months), includeSexualActivity: includeSex, includeNotes },
      }),
    [profile, userName, model, logs, today, months, includeSex, includeNotes]
  );

  const share = async () => {
    try {
      await Share.share({ title: 'CycleWise health summary', message: report });
    } catch (e: any) {
      Alert.alert('Could not share', e?.message || 'Please try again.');
    }
  };

  return (
    <Screen
      header={<Header title="Report for your doctor" />}
      footer={
        <Footer>
          <Button title="Share report" icon="share-outline" onPress={share} />
        </Footer>
      }
    >
      <Text className={`text-sm leading-5 mb-1 ${tw.muted}`}>
        A clear summary of your cycles, symptoms and measurements. Share it by email, WhatsApp or print it from there.
      </Text>

      <SectionTitle title="Include" />
      <Card>
        <Text className={`text-[15px] font-semibold mb-2 ${tw.ink}`}>Time period</Text>
        <Segmented options={['3', '6', '12'] as const} labels={{ '3': '3 months', '6': '6 months', '12': '12 months' }} value={months} onChange={setMonths} />
        <View className="mt-2">
          <ListRow label="Notes" toggle={{ value: includeNotes, onChange: setIncludeNotes }} />
          <ListRow label="Sexual activity" description="Off by default for privacy" toggle={{ value: includeSex, onChange: setIncludeSex }} last />
        </View>
      </Card>

      <SectionTitle title="Preview" />
      <Card>
        <Text className={`text-[12px] leading-5 ${tw.ink}`} style={{ fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' }} selectable>
          {report}
        </Text>
      </Card>
    </Screen>
  );
}
