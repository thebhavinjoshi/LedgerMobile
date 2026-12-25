import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Users, X } from 'lucide-react-native';
import { Appear, Button, Card, Empty, Input, Page, PageHeader, Progress, Stat, T } from '../ui/kit';
import { font, useTheme } from '../theme';
import { useMoney } from '../prefs';
import { useLedger } from '../state/ledger';
import { SettleUp } from './SettleUp';
import { initials, shortDay } from '../format';
import { isOwing, type DebtState, type FriendSummary } from '../lib/splits';
import { PALETTE } from '../lib/constants';
import type { Loan, Transaction } from '../lib/types';
import type { ScreenProps } from './types';

const colorFor = (name: string, palette: string[]): string => {
  let h = 0;
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return palette[h % palette.length] ?? '#8f98a3';
};

export default function Friends({ onOpen, onOpenLoan }: ScreenProps) {
  const { money } = useMoney();
  const { summaries, syncing, refresh } = useLedger();
  const [query, setQuery] = useState('');
  const [settling, setSettling] = useState<FriendSummary | null>(null);
  // Saved names, plus anyone who still appears in a split or loan after their name was removed.
  const people = useMemo(
    () =>
      summaries
        .filter((s) => s.id !== null || s.total > 0 || s.repaid > 0)
        .sort((a, b) => Number(isOwing(b)) - Number(isOwing(a)) || b.balance - a.balance || a.name.localeCompare(b.name)),
    [summaries],
  );
  const owed = people.filter(isOwing).reduce((sum, p) => sum + p.balance, 0);
  const owingCount = people.filter(isOwing).length;
  const repaid = people.reduce((sum, p) => sum + p.repaid, 0);

  const q = query.trim().toLowerCase();
  const shown = q ? people.filter((p) => p.key.includes(q)) : people;

  return (
    <>
      <Page refreshing={syncing} onRefresh={() => void refresh()}>
        <PageHeader eyebrow="Shared" title="Friends" subtitle="Who owes you, and what has come back." />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
          <Stat i={1} label="Owed to you" value={owed} format={money} sub={owed > 0 ? 'Still to come back' : 'Nothing outstanding'} />
          <Stat i={2} label="Friends owing" value={owingCount} format={String} sub={`${people.length} saved or in history`} />
          <Stat i={3} label="Repaid so far" value={repaid} format={money} sub="Not counted as income" />
        </View>

        {people.length === 0 ? (
          <Card i={4}>
            <Empty icon={Users} title="Nobody owes you yet" text="Turn on “Split with friends” when you add an expense, or choose Lend to record money you lent." />
          </Card>
        ) : (
          <>
            {people.length > 6 && <Input placeholder="Search friends" value={query} onChangeText={setQuery} autoCorrect={false} style={{ marginBottom: 12 }} />}
            {shown.length === 0 ? (
              <Empty title="No friend matches that name." />
            ) : (
              shown.map((p, i) => (
                <Appear key={p.key} i={i + 3}>
                  <FriendCard p={p} onSettle={() => setSettling(p)} onOpenTx={onOpen} onOpenLoan={onOpenLoan} />
                </Appear>
              ))
            )}
          </>
        )}
      </Page>
      {settling && <SettleUp friend={settling} onClose={() => setSettling(null)} />}
    </>
  );
}

function FriendCard({
  p,
  onSettle,
  onOpenTx,
  onOpenLoan,
}: {
  p: FriendSummary;
  onSettle(): void;
  onOpenTx(tx: Transaction): void;
  onOpenLoan(loan: Loan): void;
}) {
  const { c } = useTheme();
  const { money } = useMoney();
  const { data, deleteFriend, deleteSettlement } = useLedger();
  const [open, setOpen] = useState(false);
  const owing = isOwing(p);
  const color = colorFor(p.name, PALETTE);
  const pct = p.total > 0 ? p.repaid / p.total : 1;

  const entries = [
    ...p.splits.map((s) => ({ kind: 'split' as const, id: s.id, date: s.date, s })),
    ...p.loans.map((l) => ({ kind: 'loan' as const, id: l.id, date: l.date, l })),
    ...p.settlements.map((s) => ({ kind: 'payment' as const, id: s.id, date: s.date, s })),
  ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  const status = owing
    ? `Owes you ${money(p.balance)}`
    : p.balance < -0.004
      ? `Paid ${money(-p.balance)} extra`
      : p.total > 0
        ? 'All settled up'
        : 'Nothing owed';

  const chip = (st: DebtState) =>
    st.status === 'cleared' ? (
      <T style={{ color: c.accent, fontSize: 12, fontWeight: '600' }}>Cleared</T>
    ) : (
      <T style={{ color: c.warn, fontSize: 12, fontWeight: '600' }}>{money(st.remaining)} left</T>
    );

  const confirmDeleteName = () => {
    if (owing) return Alert.alert('Ledger', `${p.name} still owes money. Settle up first.`);
    if (p.id) void deleteFriend(p.id);
  };

  const confirmDeletePayment = (id: string) =>
    Alert.alert('Delete repayment', 'This removes the payment from the sheet.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteSettlement(id) },
    ]);

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }]}>
      <View style={styles.top}>
        <View style={[styles.avatar, { backgroundColor: `${color}26` }]}>
          <T style={{ color, fontWeight: '700' }}>{initials(p.name)}</T>
        </View>
        <View style={{ flex: 1 }}>
          <T style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{p.name}</T>
          <T style={{ color: owing ? c.accent : c.text3, fontSize: 13, marginTop: 2 }}>{status}</T>
        </View>
        {p.id !== null && (
          <Pressable hitSlop={10} onPress={confirmDeleteName} accessibilityLabel={`Remove ${p.name}`}>
            <X size={18} color={owing ? c.lineStrong : c.text3} />
          </Pressable>
        )}
      </View>

      {p.total > 0 && (
        <View style={{ marginTop: 12 }}>
          <Progress pct={pct * 100} color={c.accent} />
          <View style={styles.foot}>
            <T w="mono" size={12} color={c.text3} style={{ flex: 1 }}>{money(p.repaid)} of {money(p.total)} repaid</T>
            {owing && <Button small label="Settle up" onPress={onSettle} />}
          </View>
        </View>
      )}

      {entries.length > 0 && (
        <>
          <Pressable onPress={() => setOpen((o) => !o)} style={{ marginTop: 12 }}>
            <T style={{ color: c.text3, fontSize: 13 }}>
              History ({entries.length}) {open ? '▴' : '▾'}
            </T>
          </Pressable>
          {open &&
            entries.map((e) => {
              if (e.kind === 'payment') {
                return (
                  <Pressable key={e.id} onLongPress={() => confirmDeletePayment(e.id)} style={styles.hist}>
                    <View style={{ flex: 1 }}>
                      <T style={{ color: c.text, fontSize: 14 }}>Paid you back</T>
                      <T style={{ color: c.text3, fontSize: 12 }}>
                        {shortDay(e.s.date)} · into {e.s.account || 'account'} · hold to delete
                      </T>
                    </View>
                    <T style={{ color: c.accent, fontFamily: font.mono }}>+{money(e.s.amount)}</T>
                  </Pressable>
                );
              }
              if (e.kind === 'loan') {
                return (
                  <Pressable key={e.id} onPress={() => onOpenLoan(e.l)} style={styles.hist}>
                    <View style={{ flex: 1 }}>
                      <T style={{ color: c.text, fontSize: 14 }}>{e.l.note || 'Loan'}</T>
                      <T style={{ color: c.text3, fontSize: 12 }}>
                        {shortDay(e.l.date)} · from {e.l.account || 'account'}
                      </T>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <T style={{ color: c.text, fontFamily: font.mono }}>{money(e.l.amount)}</T>
                      {chip(e.l)}
                    </View>
                  </Pressable>
                );
              }
              const tx = data.transactions.find((t) => t.id === e.s.transactionId);
              return (
                <Pressable
                  key={e.id}
                  disabled={!tx}
                  onPress={() => tx && onOpenTx(tx)}
                  style={styles.hist}
                >
                  <View style={{ flex: 1 }}>
                    <T style={{ color: c.text, fontSize: 14 }}>{tx ? tx.note || tx.category || 'Expense' : 'Expense'}</T>
                    <T style={{ color: c.text3, fontSize: 12 }}>Split · {shortDay(e.s.date)}</T>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <T style={{ color: c.text, fontFamily: font.mono }}>{money(e.s.amount)}</T>
                    {chip(e.s)}
                  </View>
                </Pressable>
              );
            })}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  stat: { flex: 1, borderWidth: 1, borderRadius: 14, padding: 12 },
  search: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15, marginBottom: 12 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, marginBottom: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  foot: { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 8 },
  settle: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  hist: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, gap: 10 },
});
