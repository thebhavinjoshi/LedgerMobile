import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Check } from 'lucide-react-native';
import { Press, T } from './kit';
import { useTheme } from '../theme';
import { useMoney } from '../prefs';
import { useLedger } from '../state/ledger';
import { accountOf, methodLabel } from '../lib/calc';
import { categoryColor } from '../lib/constants';
import { shortDay } from '../format';
import { splitBadge } from '../lib/splits';
import type { Transaction } from '../lib/types';

export function TxRow({ t, onOpen, showDate }: { t: Transaction; onOpen(t: Transaction): void; showDate?: boolean }) {
  const { c } = useTheme();
  const { money } = useMoney();
  const { splitsByTx } = useLedger();
  const states = splitsByTx.get(t.id);
  const badge = states?.length ? splitBadge(states) : null;
  const transfer = t.type === 'transfer';
  const color = transfer ? '#5b8fe0' : categoryColor(t.category);
  const Icon = transfer ? ArrowLeftRight : t.type === 'income' ? ArrowDownLeft : ArrowUpRight;
  const title = t.note || (transfer ? 'Transfer' : t.category || 'Untitled');
  const sub = transfer
    ? `${accountOf(t.from)} → ${accountOf(t.to)}`
    : [t.category, t.method ? methodLabel(t.method) : ''].filter(Boolean).join(' · ');
  return (
    <Press onPress={() => onOpen(t)} scale={0.98} style={styles.row}>
      <View style={[styles.icon, { backgroundColor: `${color}26` }]}>
        <Icon size={18} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <T w="semi" numberOfLines={1}>{title}</T>
        <T size={12} color={c.text3} numberOfLines={1}>{sub}{showDate ? ` · ${shortDay(t.date)}` : ''}</T>
        {badge && (
          <View style={[styles.badge, { backgroundColor: badge.cleared ? c.accentBg : c.warnBg }]}>
            {badge.cleared && <Check size={11} color={c.accent} />}
            <T w="semi" size={11} color={badge.cleared ? c.accent : c.warn}>{badge.cleared ? 'Settled' : `${money(badge.owed)} owed`}</T>
          </View>
        )}
      </View>
      <T w="mono" color={t.type === 'income' ? c.accent : t.type === 'expense' ? c.danger : c.text2}>
        {t.type === 'income' ? '+' : t.type === 'expense' ? '−' : ''}{money(t.amount)}
      </T>
    </Press>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  badge: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 4, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, marginTop: 4 },
});
