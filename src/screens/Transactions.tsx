import React, { useMemo, useState } from 'react';
import { RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { Inbox, Search, SlidersHorizontal } from 'lucide-react-native';
import { Button, Chips, DateField, Empty, Input, Label, PageHeader, Press, Sheet, T } from '../ui/kit';
import { TxRow } from '../ui/TxRow';
import { useTheme } from '../theme';
import { useMoney } from '../prefs';
import { useLedger } from '../state/ledger';
import { activeFilterCount, applyFilters, categoryOptions, emptyFilters, type SortKey, type TxFilters } from '../lib/calc';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, METHODS } from '../lib/constants';
import { currentMonth, daysInMonth, monthRange } from '../lib/dates';
import { dayHeading, monthLabel } from '../format';
import type { ScreenProps } from './types';
import type { Transaction } from '../lib/types';

const SORTS: { value: SortKey; label: string }[] = [
  { value: 'date-desc', label: 'Newest' },
  { value: 'date-asc', label: 'Oldest' },
  { value: 'amount-desc', label: 'Highest' },
  { value: 'amount-asc', label: 'Lowest' },
];

export default function Transactions({ onOpen }: ScreenProps) {
  const { c } = useTheme();
  const { money } = useMoney();
  const { data, syncing, refresh } = useLedger();
  const [filters, setFilters] = useState<TxFilters>(emptyFilters);
  const [sheet, setSheet] = useState(false);
  const patch = (p: Partial<TxFilters>) => setFilters((f) => ({ ...f, ...p }));

  const rows = useMemo(() => applyFilters(data.transactions, filters), [data.transactions, filters]);
  const categories = useMemo(() => categoryOptions(data.transactions, [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES]), [data.transactions]);
  const byDate = filters.sort.startsWith('date');
  const sections = useMemo(() => {
    if (!byDate) return rows.length ? [{ title: '', data: rows }] : [];
    const out: { title: string; data: Transaction[] }[] = [];
    for (const t of rows) {
      const last = out[out.length - 1];
      if (last && last.title === t.date) last.data.push(t);
      else out.push({ title: t.date, data: [t] });
    }
    return out;
  }, [rows, byDate]);

  const income = rows.reduce((s, t) => s + (t.type === 'income' ? t.amount : 0), 0);
  const expense = rows.reduce((s, t) => s + (t.type === 'expense' ? t.amount : 0), 0);
  const count = activeFilterCount(filters);
  const months = monthRange(currentMonth(), 12).reverse();
  const monthRangeOf = (m: string) => ({ from: `${m}-01`, to: `${m}-${String(daysInMonth(m)).padStart(2, '0')}` });
  const month = months.find((m) => monthRangeOf(m).from === filters.from && monthRangeOf(m).to === filters.to) ?? '';

  return (
    <View style={{ flex: 1 }}>
      <SectionList
        sections={sections}
        keyExtractor={(t) => t.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ padding: 16, paddingBottom: 110 }}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={14}
        refreshControl={<RefreshControl refreshing={syncing} onRefresh={() => void refresh()} colors={[c.accent]} tintColor={c.accent} progressBackgroundColor={c.card} />}
        ListHeaderComponent={
          <View>
            <PageHeader eyebrow="Activity" title="Transactions" />
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
              <View style={{ flex: 1, justifyContent: 'center' }}>
                <Input placeholder="Search" value={filters.search} onChangeText={(search) => patch({ search })} style={{ paddingLeft: 40 }} />
                <View pointerEvents="none" style={{ position: 'absolute', left: 14 }}><Search size={16} color={c.text3} /></View>
              </View>
              <Press onPress={() => setSheet(true)} label="Filters" style={[styles.filterBtn, { backgroundColor: count ? c.accentBg : c.card2, borderColor: count ? c.accent : c.line }]}>
                <SlidersHorizontal size={18} color={count ? c.accent : c.text} />
                {count > 0 && <T w="bold" size={12} color={c.accent}>{count}</T>}
              </Press>
            </View>
            <Chips scroll options={SORTS} value={filters.sort} onChange={(sort) => patch({ sort })} />
            <View style={styles.totals}>
              <T size={12} color={c.text3} style={{ flex: 1 }}>{rows.length} {rows.length === 1 ? 'entry' : 'entries'}</T>
              <T w="mono" size={12} color={c.accent}>+{money(income)}</T>
              <T w="mono" size={12} color={c.danger}>−{money(expense)}</T>
            </View>
          </View>
        }
        renderSectionHeader={({ section }) =>
          section.title ? <T w="semi" size={12} color={c.text2} style={styles.day}>{dayHeading(section.title)}</T> : null
        }
        renderItem={({ item }) => (
          <View style={[styles.item, { backgroundColor: c.card, borderColor: c.line }]}>
            <TxRow t={item} onOpen={onOpen} showDate={!byDate} />
          </View>
        )}
        ListEmptyComponent={
          <Empty icon={Inbox} title={data.transactions.length ? 'No matches' : 'No transactions yet.'} text={data.transactions.length ? 'Try changing the search or filters.' : 'Tap + to add your first one.'} />
        }
      />

      {sheet && (
        <Sheet title="Filters" onClose={() => setSheet(false)}>
          {(close) => (
            <View>
              <Label>Type</Label>
              <Chips
                options={[{ value: 'all', label: 'All' }, { value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }, { value: 'transfer', label: 'Transfer' }] as const}
                value={filters.type}
                onChange={(type) => patch({ type })}
              />
              <Label>Category</Label>
              <Chips options={[{ value: '', label: 'All' }, ...categories.map((x) => ({ value: x, label: x }))]} value={filters.category} onChange={(category) => patch({ category })} />
              <Label>Payment method</Label>
              <Chips options={[{ value: '', label: 'All' }, ...METHODS.map((x) => ({ value: x as string, label: x as string }))]} value={filters.method} onChange={(method) => patch({ method })} />
              <Label>Month</Label>
              <Chips
                scroll
                options={[{ value: '', label: 'Any' }, ...months.map((m) => ({ value: m, label: `${monthLabel(m)} ${m.slice(2, 4)}` }))]}
                value={month}
                onChange={(m) => patch(m ? monthRangeOf(m) : { from: '', to: '' })}
              />
              <Label>Date range</Label>
              <View style={{ gap: 8 }}>
                <DateField value={filters.from} onChange={(from) => patch({ from })} placeholder="From" clearable />
                <DateField value={filters.to} onChange={(to) => patch({ to })} placeholder="To" clearable />
              </View>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 22 }}>
                <Button label="Clear" variant="secondary" style={{ flex: 1 }} onPress={() => setFilters({ ...emptyFilters, search: filters.search, sort: filters.sort })} />
                <Button label={`Show ${rows.length}`} style={{ flex: 1 }} onPress={close} />
              </View>
            </View>
          )}
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  filterBtn: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', minWidth: 48, height: 48, paddingHorizontal: 12, borderWidth: 1, borderRadius: 12 },
  totals: { flexDirection: 'row', gap: 12, marginTop: 14, marginBottom: 2 },
  day: { marginTop: 14, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.6 },
  item: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, marginBottom: 6 },
});
