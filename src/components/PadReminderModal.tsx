import React, { useState, useEffect } from 'react';
import { View, Text, Pressable } from 'react-native';
import { Button, ListRow, Notice, Sheet } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { useColors } from '@/context/ThemeContext';
import { tw } from '@/theme/tw';
import {
  type ProductType,
  type PadReminderConfig,
  getPadReminderConfig,
  savePadReminderConfig,
  PRODUCT_LIMITS,
} from '@/services/padReminderService';
import { requestNotificationPermissions } from '@/services/notifications';

interface Props {
  visible: boolean;
  onClose: () => void;
  isPeriodActive: boolean;
  isHeavyFlow?: boolean;
  onSaved?: (config: PadReminderConfig) => void;
}

const PRODUCTS: ProductType[] = ['Pad', 'Tampon', 'Cup'];

export function PadReminderModal({ visible, onClose, isPeriodActive, isHeavyFlow = false, onSaved }: Props) {
  const c = useColors();
  const [config, setConfig] = useState<PadReminderConfig | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) getPadReminderConfig().then(setConfig);
  }, [visible]);

  if (!config) return null;
  const limits = PRODUCT_LIMITS[config.productType];

  const selectProduct = (p: ProductType) => {
    const lim = PRODUCT_LIMITS[p];
    setConfig({ ...config, productType: p, intervalHours: Math.min(lim.max, Math.max(lim.min, config.intervalHours)) });
  };

  const adjust = (delta: number) => {
    const next = config.intervalHours + delta;
    if (next < limits.min || next > limits.max) return;
    setConfig({ ...config, intervalHours: next });
  };

  const save = async () => {
    setSaving(true);
    try {
      if (config.enabled) await requestNotificationPermissions();
      const saved = await savePadReminderConfig(config, isPeriodActive, isHeavyFlow);
      onSaved?.(saved);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Change reminders"
      footer={<Button title="Save" onPress={save} loading={saving} />}
    >
      <ListRow
        icon="notifications-outline"
        label="Remind me to change"
        description="Only while you're on your period"
        toggle={{ value: config.enabled, onChange: (v) => setConfig({ ...config, enabled: v }) }}
      />

      <Text className={`text-xs font-extrabold uppercase tracking-wider mt-4 mb-2 ${tw.muted}`}>I'm using</Text>
      <View className="flex-row gap-2 mb-2">
        {PRODUCTS.map((p) => {
          const active = config.productType === p;
          return (
            <Pressable
              key={p}
              onPress={() => selectProduct(p)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              className={`flex-1 py-3 rounded-2xl items-center border-2 ${
                active ? 'border-rose dark:border-rose-night bg-rose-soft dark:bg-rose-night-soft' : `${tw.border} ${tw.surface2}`
              }`}
            >
              <Text className={`text-sm font-bold ${active ? tw.rose : tw.ink}`}>{p}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text className={`text-xs mb-4 ${tw.muted}`}>{limits.desc}</Text>

      <View className={`rounded-2xl p-4 mb-3 ${tw.surface2}`}>
        <Text className={`text-xs font-bold uppercase ${tw.muted}`}>Remind me every</Text>
        <View className="flex-row items-center justify-between mt-2">
          <Text className={`text-2xl font-black ${tw.ink}`}>
            {config.intervalHours} hour{config.intervalHours === 1 ? '' : 's'}
          </Text>
          <View className="flex-row gap-2">
            {[-1, 1].map((d) => (
              <Pressable
                key={d}
                onPress={() => adjust(d)}
                accessibilityLabel={d < 0 ? 'Fewer hours' : 'More hours'}
                className={`w-10 h-10 rounded-full items-center justify-center ${tw.surface} active:opacity-70`}
              >
                <Icon name={d < 0 ? 'remove' : 'add'} size={20} color={c.ink} />
              </Pressable>
            ))}
          </View>
        </View>
      </View>

      {config.productType === 'Tampon' ? (
        <Notice tone="amber" icon="shield-checkmark-outline">
          Never wear a tampon longer than 8 hours. You'll always get an 8-hour safety alert, even during quiet hours.
        </Notice>
      ) : null}

      <ListRow
        icon="water"
        label="Remind sooner on heavy days"
        description="One hour earlier when you log heavy flow"
        toggle={{ value: config.scaleForHeavyFlow, onChange: (v) => setConfig({ ...config, scaleForHeavyFlow: v }) }}
      />
      <ListRow
        icon="moon-outline"
        label="Quiet hours (10 PM – 7 AM)"
        description="Routine reminders wait until morning"
        toggle={{ value: config.quietHoursEnabled, onChange: (v) => setConfig({ ...config, quietHoursEnabled: v }) }}
        last
      />
    </Sheet>
  );
}
