import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Mascot } from './Mascot';
import { Icon, type IconName } from './Icon';
import { useColors } from '@/context/ThemeContext';
import { tw } from '@/theme/tw';

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <KeyboardAvoidingView className={`flex-1 ${tw.canvas}`} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerClassName="flex-grow" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <LinearGradient colors={c.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}>
          <SafeAreaView edges={['top']}>
            <View className="items-center pt-8 pb-8 px-6">
              <Mascot />
              <Text className={`text-3xl font-black mt-3 ${tw.ink}`}>CycleWise</Text>
              <Text className={`text-sm font-semibold mt-1 ${tw.muted}`}>Know your cycle. Own your data.</Text>
            </View>
          </SafeAreaView>
        </LinearGradient>
        <SafeAreaView edges={['bottom']} className="flex-1 px-6 pt-2">
          <Text className={`text-2xl font-extrabold ${tw.ink}`}>{title}</Text>
          <Text className={`text-sm mt-1 mb-6 ${tw.muted}`}>{subtitle}</Text>
          {children}
        </SafeAreaView>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Field({
  icon,
  label,
  value,
  onChangeText,
  placeholder,
  secure,
  keyboardType,
  autoComplete,
  textContentType,
  autoCapitalize = 'none',
  returnKeyType,
  onSubmitEditing,
}: {
  icon: IconName;
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  secure?: boolean;
  keyboardType?: 'default' | 'email-address';
  autoComplete?: string;
  textContentType?: string;
  autoCapitalize?: 'none' | 'words';
  returnKeyType?: 'next' | 'done' | 'go';
  onSubmitEditing?: () => void;
}) {
  const c = useColors();
  const [show, setShow] = useState(false);
  return (
    <View className="mb-4">
      <Text className={`text-xs font-bold mb-1.5 ${tw.muted}`}>{label}</Text>
      <View className={`flex-row items-center rounded-2xl px-4 border ${tw.surface} ${tw.border}`}>
        <Icon name={icon} size={18} color={c.muted} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#A89BA4"
          secureTextEntry={secure && !show}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          keyboardType={keyboardType}
          autoComplete={autoComplete}
          textContentType={textContentType}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          accessibilityLabel={label}
          className={`flex-1 py-4 px-3 text-base ${tw.ink}`}
        />
        {secure ? (
          <Pressable onPress={() => setShow((v) => !v)} hitSlop={10} accessibilityLabel={show ? 'Hide password' : 'Show password'}>
            <Icon name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={c.muted} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function Divider({ label }: { label: string }) {
  return (
    <View className="flex-row items-center my-5">
      <View className="flex-1 h-px bg-line dark:bg-line-night" />
      <Text className={`text-xs font-bold mx-3 ${tw.muted}`}>{label}</Text>
      <View className="flex-1 h-px bg-line dark:bg-line-night" />
    </View>
  );
}
