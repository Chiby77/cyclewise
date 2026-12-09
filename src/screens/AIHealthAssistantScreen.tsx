import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, TextInput, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator, Keyboard } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRoute } from '@react-navigation/native';
import { Header, IconButton, Notice } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { sendGroqChat, ChatMessage, AiUnavailableError, getAiBackend } from '@/lib/groq';
import { useHealth } from '@/context/HealthContext';
import { useColors } from '@/context/ThemeContext';
import { tw } from '@/theme/tw';
import { PHASE_INFO } from '@/lib/cycleEngine';
import { addDaysKey, formatShort } from '@/lib/dates';

const GREETING: ChatMessage = {
  role: 'assistant',
  content: "Hi! I'm the CycleWise assistant. Ask me about your cycle, symptoms, fertility or wellbeing. I can see your cycle summary but I'm not a doctor.",
};

type UiMessage = ChatMessage & { error?: boolean };

export function AIHealthAssistantScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<any>();
  const c = useColors();
  const { status, model, logs, today, profile, pregnancy } = useHealth();
  const [messages, setMessages] = useState<UiMessage[]>([GREETING]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<any>(null);
  const available = getAiBackend() !== 'none';

  // A compact, non-identifying summary so answers can be personal.
  const context = useMemo(() => {
    const parts: string[] = [`Goal: ${profile.goal}.`];
    if (pregnancy) parts.push(`Pregnant, ${pregnancy.weeks} weeks ${pregnancy.days} days, trimester ${pregnancy.trimester}.`);
    else if (status.hasData) {
      parts.push(`Cycle day ${status.cycleDay}; phase: ${status.phase ? PHASE_INFO[status.phase].label : 'unknown'}.`);
      parts.push(`Average cycle ${model.avgCycleLength} days, period ${model.avgPeriodLength} days, regularity: ${model.regularity}.`);
      if (status.isLate) parts.push(`Period is ${status.daysLate} days late.`);
      else if (status.daysUntilPeriod !== null) parts.push(`Next period in about ${status.daysUntilPeriod} days.`);
    } else parts.push('No periods logged yet.');
    const since = addDaysKey(today, -7);
    const recent = logs.filter((l) => l.log_date >= since);
    const symptoms = Array.from(new Set(recent.flatMap((l) => [...l.symptoms, ...l.moods, ...l.digestion]))).slice(0, 12);
    if (symptoms.length) parts.push(`Logged in the last 7 days: ${symptoms.join(', ')}.`);
    return parts.join(' ');
  }, [profile.goal, pregnancy, status, model, logs, today]);

  const suggestions = useMemo(() => {
    const s: string[] = [];
    if (status.isLate) s.push(`My period is ${status.daysLate} days late — what could cause that?`);
    if (status.phase === 'menstrual') s.push('How can I ease period cramps naturally?');
    if (status.phase === 'luteal') s.push('How can I manage PMS this week?');
    if (status.phase === 'fertile' || status.phase === 'ovulation') s.push('What are the signs I’m ovulating?');
    if (profile.goal === 'Try to conceive') s.push('How can I improve my chances of conceiving?');
    if (pregnancy) s.push(`What should I expect at ${pregnancy.weeks} weeks pregnant?`);
    s.push('What’s a normal cycle length?', 'Which foods help with low energy on my period?');
    return Array.from(new Set(s)).slice(0, 4);
  }, [status, profile.goal, pregnancy]);

  const scrollToEnd = () => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);

  useEffect(() => {
    const sub = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', scrollToEnd);
    return () => sub.remove();
  }, []);

  const send = async (text?: string) => {
    const query = (text ?? input).trim();
    if (!query || loading) return;
    const history = messages.filter((m) => !m.error && m !== GREETING);
    const next: UiMessage[] = [...messages, { role: 'user', content: query }];
    setMessages(next);
    setInput('');
    setLoading(true);
    scrollToEnd();
    try {
      const reply = await sendGroqChat(query, history, context);
      setMessages([...next, { role: 'assistant', content: reply }]);
    } catch (err: any) {
      const msg =
        err instanceof AiUnavailableError
          ? 'The assistant isn’t switched on in this version of the app yet.'
          : 'I couldn’t reach the assistant. Check your connection and try again.';
      setMessages([...next, { role: 'assistant', content: msg, error: true }]);
    } finally {
      setLoading(false);
      scrollToEnd();
    }
  };

  // Allow other screens to open the assistant with a question.
  useEffect(() => {
    if (route.params?.prompt) send(route.params.prompt);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const lastUser = [...messages].reverse().find((m) => m.role === 'user');

  return (
    <View className={`flex-1 ${tw.canvas}`}>
      <Header
        title="CycleWise AI"
        subtitle="Personal guidance, not medical advice"
        right={<IconButton icon="refresh" accessibilityLabel="Start a new chat" onPress={() => setMessages([GREETING])} size={36} />}
      />
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scrollRef} className="flex-1" contentContainerClassName="px-4 pt-2 pb-4" keyboardShouldPersistTaps="handled">
          {!available ? (
            <Notice tone="amber" icon="construct-outline" title="Assistant not configured">
              This build doesn’t have an AI service connected. See the README to deploy the ai-chat function.
            </Notice>
          ) : null}

          {messages.map((m, i) => {
            const mine = m.role === 'user';
            return (
              <View key={i} className={`mb-3 flex-row ${mine ? 'justify-end' : 'justify-start'}`}>
                {!mine ? (
                  <View className={`w-8 h-8 rounded-full items-center justify-center mr-2 mt-1 ${tw.violetSoftBg}`}>
                    <Icon name={m.error ? 'alert-circle-outline' : 'sparkles'} size={15} color={m.error ? c.amber : c.violet} />
                  </View>
                ) : null}
                <View
                  className={`max-w-[82%] rounded-3xl px-4 py-3 ${mine ? `${tw.roseBg} rounded-br-md` : `${tw.surface} border ${tw.border} rounded-bl-md`}`}
                >
                  <Text className={`text-[15px] leading-[22px] ${mine ? 'text-white' : tw.ink}`} selectable>
                    {m.content}
                  </Text>
                  {m.error && lastUser ? (
                    <Pressable onPress={() => send(lastUser.content)} className="mt-2 active:opacity-60" hitSlop={6}>
                      <Text className={`text-sm font-bold ${tw.rose}`}>Try again</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            );
          })}

          {loading ? (
            <View className="flex-row items-center mb-3">
              <View className={`w-8 h-8 rounded-full items-center justify-center mr-2 ${tw.violetSoftBg}`}>
                <ActivityIndicator size="small" color={c.violet} />
              </View>
              <Text className={`text-sm ${tw.muted}`}>Thinking…</Text>
            </View>
          ) : null}

          {messages.length === 1 && !loading ? (
            <View className="mt-2">
              <Text className={`text-xs font-bold uppercase tracking-wider mb-2 ${tw.muted}`}>Try asking</Text>
              {suggestions.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => send(s)}
                  className={`flex-row items-center rounded-2xl px-4 py-3 mb-2 border ${tw.surface} ${tw.border} active:opacity-70`}
                >
                  <Icon name="chatbubble-ellipses-outline" size={16} color={c.rose} style={{ marginRight: 10 }} />
                  <Text className={`flex-1 text-sm font-semibold ${tw.ink}`}>{s}</Text>
                </Pressable>
              ))}
              <Text className={`text-xs mt-3 leading-4 ${tw.muted}`}>
                Shared with the assistant: your goal, cycle day, averages and symptoms from the last week (as of {formatShort(today)}). Never your name
                or email. In an emergency, contact local emergency services.
              </Text>
            </View>
          ) : null}
        </ScrollView>

        <View className={`px-3 pt-2 border-t ${tw.surface} ${tw.border}`} style={{ paddingBottom: Math.max(insets.bottom, 10) }}>
          <View className="flex-row items-end">
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Ask a question…"
              placeholderTextColor="#A89BA4"
              multiline
              maxLength={600}
              className={`flex-1 max-h-28 rounded-3xl px-4 py-3 text-[15px] ${tw.surface2} ${tw.ink}`}
              accessibilityLabel="Message"
            />
            <Pressable
              onPress={() => send()}
              disabled={!input.trim() || loading}
              accessibilityRole="button"
              accessibilityLabel="Send"
              className={`w-11 h-11 rounded-full items-center justify-center ml-2 ${input.trim() && !loading ? tw.roseBg : tw.surface2}`}
            >
              <Icon name="arrow-up" size={20} color={input.trim() && !loading ? '#FFFFFF' : c.muted} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
