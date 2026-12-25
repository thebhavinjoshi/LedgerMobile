import React from 'react';
import { View } from 'react-native';
import { ChartPie, ChevronRight, Lock, Monitor, Moon, Settings, Sun, Target } from 'lucide-react-native';
import { Appear, Card, Page, PageHeader, Press, Segmented, T } from '../ui/kit';
import { useTheme } from '../theme';
import type { ScreenProps } from './types';

export default function More({ onNavigate, onLock }: ScreenProps & { onLock(): void }) {
  const { c, mode, setMode } = useTheme();
  const items = [
    { label: 'Analytics', text: 'Trends, categories and largest expenses', icon: ChartPie, go: () => onNavigate('analytics') },
    { label: 'Goals', text: 'Savings targets and deadlines', icon: Target, go: () => onNavigate('goals') },
    { label: 'Settings', text: 'Sheet, currency, password, export', icon: Settings, go: () => onNavigate('settings') },
    { label: 'Lock', text: 'Lock Ledger now', icon: Lock, go: onLock },
  ];
  return (
    <Page>
      <PageHeader eyebrow="Ledger" title="More" />
      {items.map((it, i) => (
        <Appear key={it.label} i={i + 1}>
          <Press onPress={it.go} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, marginBottom: 10, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
            <it.icon size={20} color={c.accent} />
            <View style={{ flex: 1 }}>
              <T w="semi" size={16}>{it.label}</T>
              <T size={12} color={c.text3}>{it.text}</T>
            </View>
            <ChevronRight size={18} color={c.text3} />
          </Press>
        </Appear>
      ))}
      <Card i={6} title="Theme">
        <Segmented
          options={[{ value: 'dark', label: 'Dark', icon: Moon }, { value: 'light', label: 'Light', icon: Sun }, { value: 'system', label: 'System', icon: Monitor }]}
          value={mode}
          onChange={setMode}
        />
      </Card>
    </Page>
  );
}
