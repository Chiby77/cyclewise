import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  View,
  type PressableProps,
  type ScrollViewProps,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Icon, type IconName } from './Icon';
import { useColors } from '@/context/ThemeContext';
import { tw } from '@/theme/tw';

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

type ScreenProps = {
  children: React.ReactNode;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  scroll?: boolean;
  /** Extra bottom padding so content clears the floating tab bar. */
  tabBarPadding?: boolean;
  contentClassName?: string;
  keyboard?: boolean;
  scrollProps?: ScrollViewProps;
};

export function Screen({
  children,
  header,
  footer,
  scroll = true,
  tabBarPadding = false,
  contentClassName = '',
  keyboard = false,
  scrollProps,
}: ScreenProps) {
  const body = scroll ? (
    <ScrollView
      className="flex-1"
      contentContainerClassName={`px-4 pt-3 ${tabBarPadding ? 'pb-32' : 'pb-10'} ${contentClassName}`}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      {...scrollProps}
    >
      {children}
    </ScrollView>
  ) : (
    <View className={`flex-1 ${contentClassName}`}>{children}</View>
  );

  const inner = (
    <>
      {header}
      {body}
      {footer}
    </>
  );

  return (
    <View className={`flex-1 ${tw.canvas}`}>
      {keyboard ? (
        <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {inner}
        </KeyboardAvoidingView>
      ) : (
        inner
      )}
    </View>
  );
}

type HeaderProps = {
  title: string;
  subtitle?: string;
  back?: boolean | 'close';
  onBack?: () => void;
  right?: React.ReactNode;
  large?: boolean;
};

export function Header({ title, subtitle, back = true, onBack, right, large = false }: HeaderProps) {
  const navigation = useNavigation();
  const handleBack = onBack ?? (() => navigation.goBack());
  return (
    <SafeAreaView edges={['top']} className={tw.canvas}>
      <View className="flex-row items-center px-4 pt-2 pb-2 min-h-[52px]">
        {back ? (
          <IconButton
            icon={back === 'close' ? 'close' : 'chevron-back'}
            onPress={handleBack}
            accessibilityLabel={back === 'close' ? 'Close' : 'Go back'}
          />
        ) : null}
        <View className={`flex-1 ${back ? 'items-center' : ''}`}>
          <Text
            className={`${large ? 'text-3xl' : 'text-lg'} font-extrabold ${tw.ink}`}
            numberOfLines={1}
            accessibilityRole="header"
          >
            {title}
          </Text>
          {subtitle ? (
            <Text className={`text-xs font-semibold mt-0.5 ${tw.muted}`} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {back ? <View className="min-w-[40px] items-end">{right}</View> : right}
      </View>
    </SafeAreaView>
  );
}

export function Footer({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      className={`px-4 pt-3 border-t ${tw.border} ${tw.surface}`}
      style={{ paddingBottom: Math.max(insets.bottom, 12) }}
    >
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Surfaces & text
// ---------------------------------------------------------------------------

export function Card({
  children,
  className = '',
  onPress,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  className?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        className={`${tw.card} p-4 mb-3 active:opacity-80 ${className}`}
      >
        {children}
      </Pressable>
    );
  }
  return <View className={`${tw.card} p-4 mb-3 ${className}`}>{children}</View>;
}

export function SectionTitle({
  title,
  action,
  onAction,
  className = '',
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  className?: string;
}) {
  return (
    <View className={`flex-row items-center justify-between mt-3 mb-2 px-1 ${className}`}>
      <Text className={`text-xs font-extrabold uppercase tracking-wider ${tw.muted}`}>{title}</Text>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={8} className="active:opacity-60">
          <Text className={`text-sm font-bold ${tw.rose}`}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Muted({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <Text className={`text-sm ${tw.muted} ${className}`}>{children}</Text>;
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';

type ButtonProps = Omit<PressableProps, 'children'> & {
  title: string;
  variant?: ButtonVariant;
  icon?: IconName;
  loading?: boolean;
  size?: 'md' | 'sm';
  className?: string;
};

export function Button({
  title,
  variant = 'primary',
  icon,
  loading,
  disabled,
  size = 'md',
  className = '',
  ...rest
}: ButtonProps) {
  const c = useColors();
  const isDisabled = disabled || loading;
  const base = `flex-row items-center justify-center rounded-full ${size === 'sm' ? 'px-4 py-2.5' : 'px-5 py-4'}`;
  const styles: Record<ButtonVariant, { box: string; text: string; icon: string }> = {
    primary: { box: tw.roseBg, text: 'text-white', icon: '#FFFFFF' },
    secondary: { box: tw.roseSoftBg, text: tw.rose, icon: c.rose },
    outline: { box: `border-2 border-rose dark:border-rose-night`, text: tw.rose, icon: c.rose },
    ghost: { box: '', text: tw.ink, icon: c.ink },
    danger: { box: 'bg-red-50 dark:bg-red-950', text: 'text-red-600 dark:text-red-400', icon: '#DC2626' },
  };
  const s = styles[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      className={`${base} ${s.box} ${isDisabled ? 'opacity-50' : 'active:opacity-80'} ${className}`}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={s.icon} size="small" />
      ) : (
        <>
          {icon ? <Icon name={icon} size={size === 'sm' ? 16 : 18} color={s.icon} style={{ marginRight: 8 }} /> : null}
          <Text className={`${size === 'sm' ? 'text-sm' : 'text-base'} font-bold ${s.text}`}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  tone = 'default',
  size = 40,
}: {
  icon: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  tone?: 'default' | 'rose' | 'plain';
  size?: number;
}) {
  const c = useColors();
  const bg = tone === 'rose' ? tw.roseSoftBg : tone === 'plain' ? '' : tw.surface2;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      className={`rounded-full items-center justify-center active:opacity-70 ${bg}`}
      style={{ width: size, height: size }}
    >
      <Icon name={icon} size={size * 0.5} color={tone === 'rose' ? c.rose : c.ink} />
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Lists & controls
// ---------------------------------------------------------------------------

type ListRowProps = {
  icon?: IconName;
  iconColor?: string;
  label: string;
  description?: string;
  value?: string;
  onPress?: () => void;
  toggle?: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean };
  destructive?: boolean;
  last?: boolean;
};

export function ListRow({ icon, iconColor, label, description, value, onPress, toggle, destructive, last }: ListRowProps) {
  const c = useColors();
  const content = (
    <View className={`flex-row items-center py-3.5 ${last ? '' : `border-b ${tw.border}`}`}>
      {icon ? (
        <View className={`w-9 h-9 rounded-xl items-center justify-center mr-3 ${destructive ? 'bg-red-50 dark:bg-red-950' : tw.roseSoftBg}`}>
          <Icon name={icon} size={18} color={destructive ? '#DC2626' : iconColor ?? c.rose} />
        </View>
      ) : null}
      <View className="flex-1 pr-2">
        <Text className={`text-[15px] font-semibold ${destructive ? 'text-red-600 dark:text-red-400' : tw.ink}`}>{label}</Text>
        {description ? <Text className={`text-xs mt-0.5 ${tw.muted}`}>{description}</Text> : null}
      </View>
      {value ? <Text className={`text-sm font-semibold mr-1 ${tw.muted}`}>{value}</Text> : null}
      {toggle ? (
        <Switch
          value={toggle.value}
          onValueChange={toggle.onChange}
          disabled={toggle.disabled}
          trackColor={{ false: c.line, true: c.rose }}
          thumbColor="#FFFFFF"
          accessibilityLabel={label}
        />
      ) : onPress ? (
        <Icon name="chevron-forward" size={16} color={c.muted} />
      ) : null}
    </View>
  );
  if (onPress && !toggle) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" className="active:opacity-60">
        {content}
      </Pressable>
    );
  }
  return content;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  labels,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  labels?: Partial<Record<T, string>>;
}) {
  return (
    <View className={`flex-row p-1 rounded-2xl ${tw.surface2}`}>
      {options.map((opt) => {
        const active = opt === value;
        return (
          <Pressable
            key={opt}
            onPress={() => onChange(opt)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            className={`flex-1 py-2.5 rounded-xl items-center ${active ? `${tw.surface} shadow-sm` : ''}`}
          >
            <Text className={`text-sm font-bold ${active ? tw.rose : tw.muted}`}>{labels?.[opt] ?? opt}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Stepper({
  label,
  value,
  unit,
  min,
  max,
  onChange,
  description,
  step = 1,
  formatValue,
}: {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  onChange: (v: number) => void;
  description?: string;
  step?: number;
  formatValue?: (v: number) => string;
}) {
  const c = useColors();
  return (
    <View className={`flex-row items-center justify-between py-3 border-b ${tw.border}`}>
      <View className="flex-1 pr-3">
        <Text className={`text-[15px] font-semibold ${tw.ink}`}>{label}</Text>
        {description ? <Text className={`text-xs mt-0.5 ${tw.muted}`}>{description}</Text> : null}
      </View>
      <View className="flex-row items-center">
        <Pressable
          onPress={() => onChange(Math.max(min, value - step))}
          disabled={value <= min}
          accessibilityLabel={`Decrease ${label}`}
          className={`w-9 h-9 rounded-full items-center justify-center ${tw.surface2} ${value <= min ? 'opacity-40' : 'active:opacity-70'}`}
        >
          <Icon name="remove" size={18} color={c.ink} />
        </Pressable>
        <Text className={`min-w-[80px] px-1 text-center text-base font-extrabold ${tw.ink}`}>
          {formatValue ? formatValue(value) : `${value} ${unit}`}
        </Text>
        <Pressable
          onPress={() => onChange(Math.min(max, value + step))}
          disabled={value >= max}
          accessibilityLabel={`Increase ${label}`}
          className={`w-9 h-9 rounded-full items-center justify-center ${tw.surface2} ${value >= max ? 'opacity-40' : 'active:opacity-70'}`}
        >
          <Icon name="add" size={18} color={c.ink} />
        </Pressable>
      </View>
    </View>
  );
}

export function Chip({
  label,
  icon,
  selected,
  onPress,
  tone = 'rose',
}: {
  label: string;
  icon?: IconName;
  selected: boolean;
  onPress: () => void;
  tone?: 'rose' | 'teal' | 'violet';
}) {
  const c = useColors();
  const toneColor = tone === 'teal' ? c.teal : tone === 'violet' ? c.violet : c.rose;
  const selectedBox =
    tone === 'teal'
      ? 'bg-teal border-teal'
      : tone === 'violet'
      ? 'bg-violet border-violet'
      : 'bg-rose border-rose dark:bg-rose-night dark:border-rose-night';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      className={`flex-row items-center px-3.5 py-2.5 rounded-full border mr-2 mb-2 active:opacity-80 ${
        selected ? selectedBox : `${tw.surface2} border-transparent`
      }`}
    >
      {icon ? <Icon name={icon} size={16} color={selected ? '#FFFFFF' : toneColor} style={{ marginRight: 6 }} /> : null}
      <Text className={`text-sm font-semibold ${selected ? 'text-white' : tw.ink}`}>{label}</Text>
    </Pressable>
  );
}

export function Badge({ label, tone = 'rose' }: { label: string; tone?: 'rose' | 'teal' | 'violet' | 'amber' | 'muted' }) {
  const styles = {
    rose: { bg: tw.roseSoftBg, text: tw.rose },
    teal: { bg: tw.tealSoftBg, text: 'text-teal' },
    violet: { bg: tw.violetSoftBg, text: 'text-violet' },
    amber: { bg: tw.amberSoftBg, text: tw.amber },
    muted: { bg: tw.surface2, text: tw.muted },
  }[tone];
  return (
    <View className={`self-start px-2.5 py-1 rounded-full ${styles.bg}`}>
      <Text className={`text-[11px] font-bold ${styles.text}`}>{label}</Text>
    </View>
  );
}

export function Notice({
  tone = 'rose',
  icon = 'information-circle-outline',
  title,
  children,
  action,
  onAction,
}: {
  tone?: 'rose' | 'amber' | 'teal';
  icon?: IconName;
  title?: string;
  children: React.ReactNode;
  action?: string;
  onAction?: () => void;
}) {
  const c = useColors();
  const bg = tone === 'amber' ? tw.amberSoftBg : tone === 'teal' ? tw.tealSoftBg : tw.roseSoftBg;
  const color = tone === 'amber' ? c.amber : tone === 'teal' ? c.teal : c.rose;
  return (
    <View className={`rounded-2xl p-3.5 mb-3 flex-row ${bg}`}>
      <Icon name={icon} size={20} color={color} style={{ marginRight: 10, marginTop: 1 }} />
      <View className="flex-1">
        {title ? <Text className={`text-sm font-bold mb-0.5 ${tw.ink}`}>{title}</Text> : null}
        <Text className={`text-[13px] leading-5 ${tw.ink}`}>{children}</Text>
        {action && onAction ? (
          <Pressable onPress={onAction} className="mt-2 self-start active:opacity-60" hitSlop={6}>
            <Text className="text-sm font-bold" style={{ color }}>
              {action}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
  onAction,
}: {
  icon: IconName;
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
}) {
  const c = useColors();
  return (
    <View className="items-center py-8 px-6">
      <View className={`w-16 h-16 rounded-full items-center justify-center mb-3 ${tw.roseSoftBg}`}>
        <Icon name={icon} size={28} color={c.rose} />
      </View>
      <Text className={`text-base font-extrabold text-center ${tw.ink}`}>{title}</Text>
      <Text className={`text-sm text-center mt-1 leading-5 ${tw.muted}`}>{body}</Text>
      {action && onAction ? <Button title={action} onPress={onAction} size="sm" className="mt-4" /> : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Bottom sheet
// ---------------------------------------------------------------------------

export function Sheet({
  visible,
  onClose,
  title,
  children,
  footer,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable className="flex-1 bg-black/50" onPress={onClose} accessibilityLabel="Close" />
        <View
          className={`rounded-t-4xl px-5 pt-3 max-h-[88%] ${tw.surface}`}
          style={{ paddingBottom: Math.max(insets.bottom, 16) }}
        >
          <View className="items-center mb-2">
            <View className="w-10 h-1.5 rounded-full bg-line dark:bg-line-night" />
          </View>
          <View className="flex-row items-center justify-between mb-3">
            <Text className={`text-lg font-extrabold ${tw.ink}`}>{title}</Text>
            <IconButton icon="close" onPress={onClose} accessibilityLabel="Close" size={34} />
          </View>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View className="pt-3">{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function LegendDot({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <View className="flex-row items-center mr-4 mb-1">
      <View
        className="w-3 h-3 rounded-full mr-1.5"
        style={dashed ? { borderWidth: 1.5, borderColor: color, borderStyle: 'dashed' } : { backgroundColor: color }}
      />
      <Text className={`text-xs font-semibold ${tw.muted}`}>{label}</Text>
    </View>
  );
}

export function ProgressBar({ value, color, className = '' }: { value: number; color: string; className?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View className={`h-2.5 rounded-full overflow-hidden ${tw.surface2} ${className}`}>
      <View className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
    </View>
  );
}
