import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { ChartPie } from 'lucide-react-native';
import { Card, Chips, Empty, Page, PageHeader, Progress, Stat, T } from '../ui/kit';
import { AxisChart, Donut, type Slice } from '../ui/charts';
import { TxRow } from '../ui/TxRow';
import { useTheme } from '../theme';
import { useMoney } from '../prefs';
import { useLedger } from '../state/ledger';
import { cashflow, spendByCategory, spendByMethod, summarize } from '../lib/calc';
import { categoryColor, PALETTE } from '../lib/constants';
import { addMonths, currentMonth, daysBetween, daysInMonth, monthKey, monthRange, todayISO } from '../lib/dates';
import { monthLabel, percent } from '../format';
import type { ScreenProps } from './types';

type RangeId = 'this' | 'last' | '3' | '6' | '12' | 'all';
const RANGES: { value: RangeId; label: string }[] = [
  { value: 'this', label: 'This month' },
  { value: 'last', label: 'Last month' },
  { value: '3', label: '3 months' },
  { value: '6', label: '6 months' },
  { value: '12', label: '12 months' },
  { value: 'all', label: 'All time' },
];

export default function Analytics({ onOpen }: ScreenProps) {
  const { c } = useTheme();
  const { money } = useMoney();
  const { data, syncing, refresh } = useLedger();
  const [range, setRange] = useState<RangeId>('this');
  const [active, setActive] = useState<number | null>(null);
  const now = currentMonth();

  const { from, to } = useMemo(() => {
    if (range === 'this') return { from: now, to: now };
    if (range === 'last') return { from: addMonths(now, -1), to: addMonths(now, -1) };
    if (range === 'all') {
      return { from: data.transactions.reduce((m, t) => (t.date && monthKey(t.date) < m ? monthKey(t.date) : m), now), to: now };
    }
    return { from: addMonths(now, -(Number(range) - 1)), to: now };
  }, [range, now, data.transactions]);

  const summary = useMemo(() => summarize(data.transactions, from, to), [data.transactions, from, to]);
  const avgDaily = useMemo(() => {
    const end = `${to}-${String(daysInMonth(to)).padStart(2, '0')}`;
    const days = Math.max(1, daysBetween(`${from}-01`, end < todayISO() ? end : todayISO()) + 1);
    return Math.round((summary.expense / days) * 100) / 100;
  }, [from, to, summary.expense]);
  const flow = useMemo(() => {
    const count = monthRange(to, 240).filter((m) => m >= from).length;
    return cashflow(data.transactions, to, Math.min(24, Math.max(6, count)));
  }, [data.transactions, from, to]);
  const categories = useMemo(() => {
    const all = spendByCategory(data.transactions, from, to);
    const slices: Slice[] = all.slice(0, 7).map((s) => ({ ...s, color: categoryColor(s.label) }));
    const rest = all.slice(7).reduce((s, x) => s + x.amount, 0);
    if (rest > 0) slices.push({ label: 'Others', amount: rest, color: PALETTE[9]! });
    return slices;
  }, [data.transactions, from, to]);
  const methods = useMemo(() => spendByMethod(data.transactions, from, to), [data.transactions, from, to]);
  const biggest = useMemo(
    () =>
      data.transactions
        .filter((t) => t.type === 'expense' && monthKey(t.date) >= from && monthKey(t.date) <= to)
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 5),
    [data.transactions, from, to],
  );

  const total = categories.reduce((s, x) => s + x.amount, 0);
  const max = Math.max(1, ...methods.map((m) => m.amount));
  const long = (m: string) => monthLabel(m, 'long');

  return (
    <Page refreshing={syncing} onRefresh={() => void refresh()}>
      <PageHeader eyebrow="Insights" title="Analytics" subtitle={from === to ? long(from) : `${long(from)} to ${long(to)}`} />
      <View style={{ marginBottom: 14 }}>
        <Chips scroll options={RANGES} value={range} onChange={(r) => { setRange(r); setActive(null); }} />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
        <Stat i={1} label="Income" value={summary.income} format={money} />
        <Stat i={2} label="Expenses" value={summary.expense} format={money} />
        <Stat i={3} label="Net" value={summary.net} format={money} negative={summary.net < 0} sub={summary.income > 0 ? `${percent(summary.savingsRate)} of income saved` : 'No income recorded'} />
        <Stat i={4} label="Average per day" value={avgDaily} format={money} sub="Spending" />
      </View>

      {!(summary.income > 0 || summary.expense > 0) ? (
        <Card>
          <Empty icon={ChartPie} title="Nothing to analyse yet" text="There are no income or expense transactions in this period." />
        </Card>
      ) : (
        <>
          <Card i={5} title="Income vs expenses">
            <AxisChart
              type="bar"
              labels={flow.map((p) => monthLabel(p.month))}
              series={[
                { key: 'income', label: 'Income', color: c.accent, values: flow.map((p) => p.income) },
                { key: 'expense', label: 'Expenses', color: c.danger, values: flow.map((p) => p.expense) },
              ]}
            />
          </Card>

          <Card i={6} title="Where your money goes">
            {categories.length === 0 ? (
              <Empty title="No expenses in this period" />
            ) : (
              <>
                <Donut slices={categories} active={active} onActive={setActive} />
                <View style={{ marginTop: 14 }}>
                  {categories.map((s, i) => (
                    <Pressable key={s.label} onPress={() => setActive(active === i ? null : i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 8, borderRadius: 8, backgroundColor: active === i ? c.hover : 'transparent' }}>
                      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: s.color }} />
                      <T style={{ flex: 1 }}>{s.label}</T>
                      <T w="mono">{money(s.amount)}</T>
                      <T w="mono" size={12} color={c.text3} style={{ width: 40, textAlign: 'right' }}>{Math.round((s.amount / total) * 100)}%</T>
                    </Pressable>
                  ))}
                </View>
              </>
            )}
          </Card>

          {methods.length > 0 && (
            <Card i={7} title="By payment method">
              {methods.map((m) => (
                <View key={m.label} style={{ marginTop: 10 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <T w="medium">{m.label}</T>
                    <T w="mono">{money(m.amount)}</T>
                  </View>
                  <Progress pct={(m.amount / max) * 100} color={c.accent} />
                </View>
              ))}
            </Card>
          )}

          {biggest.length > 0 && (
            <Card i={8} title="Largest expenses">
              {biggest.map((t) => <TxRow key={t.id} t={t} onOpen={onOpen} showDate />)}
            </Card>
          )}
        </>
      )}
    </Page>
  );
}
