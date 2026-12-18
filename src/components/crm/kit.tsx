import React, { useRef, useState, type ReactNode } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, View, StyleSheet, Platform } from 'react-native';
import { router, type Href } from 'expo-router';
import { ScreenContainer } from '../ui/ScreenContainer';
import TabBar from '../ui/TabBar';
import { FormInput } from '../ui/FormInput';
import { colors, textStyles } from '../../theme';
import { queryClient } from '../../services/auth/bootstrap';
import { InputError, safeMessage, useWorkspace } from '../../services/crm/data';
import { useAppStore } from '../../store/appStore';
export { FormInput as Field };
export { PrimaryButton as Save } from '../ui/Button';

export function useAction() {
  const { uid, ws } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const run = async (work: () => Promise<unknown>, done?: () => void) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await work();
      const state = useAppStore.getState();
      if (state.user?.id !== uid || state.account?.membership?.workspace_id !== ws) return;
      await queryClient.invalidateQueries({ queryKey: ['crm', uid, ws] });
      if (useAppStore.getState().account?.membership?.workspace_id === ws) done?.();
    } catch (error) {
      Alert.alert('Unable to save', safeMessage(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return { busy, run };
}

export function confirmAction(label: string, action: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(label)) action();
    return;
  }
  Alert.alert(label, 'This changes the shared workspace.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Confirm', style: 'destructive', onPress: action },
  ]);
}
export function back(fallback: Href = '/(crm)/dashboard') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
export function Page({
  title,
  children,
  action,
  detail = false,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
  detail?: boolean;
}) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenContainer contentStyle={{ gap: 16 }}>
        {detail && <Action label="‹  Back" onPress={() => back()} />}
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Text style={[textStyles.screenHeading, { color: colors.textPrimary, flexShrink: 1 }]}>
            {title}
          </Text>
          {action}
        </View>
        {children}
      </ScreenContainer>
      {!detail && <TabBar />}
    </View>
  );
}
export function Group({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}
export function Card({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.72 }]}
    >
      {children}
    </Pressable>
  ) : (
    <View style={styles.card}>{children}</View>
  );
}
export function Title({ children }: { children: ReactNode }) {
  return <Text style={[textStyles.cardTitle, { color: colors.textPrimary }]}>{children}</Text>;
}
export function Info({ children, warn = false }: { children: ReactNode; warn?: boolean }) {
  return (
    <Text
      selectable
      style={[textStyles.body, { color: warn ? colors.textError : colors.textSecondary }]}
    >
      {children}
    </Text>
  );
}
export function Action({
  label,
  onPress,
  disabled = false,
  primary = false,
  danger = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: primary ? colors.primary : colors.bgMuted,
          opacity: disabled ? 0.45 : pressed ? 0.72 : 1,
        },
      ]}
    >
      <Text
        style={[
          textStyles.label,
          { color: primary ? colors.textInverse : danger ? colors.textError : colors.primary },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
type Option<T> = { id: T; label: string };
export function Pick<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (T | Option<T>)[];
  value: T;
  onChange: (value: T) => void;
}) {
  const [filter, setFilter] = useState('');
  const choices = options.map((opt) =>
    typeof opt === 'string' ? { id: opt, label: opt.replace(/-/g, ' ') } : opt,
  );
  const visible = choices.filter(
    (opt) =>
      choices.length <= 12 || !filter || opt.label.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  return (
    <View style={{ gap: 7 }}>
      <Text style={[textStyles.label, { color: colors.textPrimary }]}>{label}</Text>
      {choices.length > 12 && (
        <FormInput
          label={choices.find((o) => o.id === value)?.label ?? 'Search'}
          value={filter}
          onChangeText={setFilter}
          placeholder="Type to narrow choices"
        />
      )}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 7 }}
      >
        {visible.slice(0, 40).map((item) => {
          return (
            <Action
              key={item.id}
              label={item.label}
              primary={item.id === value}
              onPress={() => onChange(item.id)}
            />
          );
        })}
      </ScrollView>
      {visible.length > 40 && <Info>Type to narrow {visible.length} choices.</Info>}
    </View>
  );
}
export function List<T extends { id: string }>({
  items,
  render,
  empty = 'No records yet.',
}: {
  items: T[];
  render: (item: T) => ReactNode;
  empty?: string;
}) {
  const [count, limit] = useState(30);
  return (
    <>
      {items.length === 0 && <Info>{empty}</Info>}
      {items.slice(0, count).map((item) => (
        <React.Fragment key={item.id}>{render(item)}</React.Fragment>
      ))}
      {items.length > count && <Action label="Show more" onPress={() => limit(count + 30)} />}
    </>
  );
}
export function Communication({ phone, email }: { phone: string; email?: string | null }) {
  const open = (url: string) => Linking.openURL(url).catch(() => Alert.alert('No compatible app found'));
  const digits = phone.replace(/[^0-9]/g, '');
  return (
    <Group>
      <Action label="Call" onPress={() => open('tel:' + phone.replace(/[^+0-9]/g, ''))} />
      <Action label="WhatsApp" onPress={() => open('https://wa.me/' + digits)} />
      {!!email && (
        <Action
          label="Email"
          onPress={() => open('mailto:' + encodeURIComponent(email).replace('%40', '@'))}
        />
      )}
    </Group>
  );
}
export function money(amount: number, currency: string) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}
export function localTime(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ');
}
export function timestamp(input: string) {
  const date = new Date(input.trim().replace(' ', 'T'));
  if (!Number.isFinite(date.getTime()) || localTime(date.toISOString()) !== input.trim())
    throw new InputError('Use YYYY-MM-DD HH:mm in local time.');
  return date.toISOString();
}
export function TimeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <View style={{ gap: 8 }}>
      <FormInput
        label={label + ' · local time'}
        placeholder="YYYY-MM-DD HH:mm"
        value={value}
        onChangeText={onChange}
      />
      <Group>
        {[1, 24, 168].map((n, i) => (
          <Action
            key={n}
            label={['In 1 hour', 'In 24 hours', 'In 7 days'][i]}
            onPress={() => onChange(localTime(new Date(Date.now() + n * 3600000).toISOString()))}
          />
        ))}
      </Group>
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  chip: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    minHeight: 42,
    justifyContent: 'center',
    borderRadius: 18,
  },
  card: {
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
});
