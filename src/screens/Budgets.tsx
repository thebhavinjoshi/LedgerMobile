import React, { useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { ChevronLeft, ChevronRight, PiggyBank, TriangleAlert } from 'lucide-react-native';
import { Appear, Button, Card, Chips, Empty, ErrorText, Input, Label, Page, PageHeader, Press, Progress, Sheet, Stat, T } from '../ui/kit';
import { useTheme } from '../theme';
import { useMoney } from '../prefs';
import { useLedger } from '../state/ledger';
import { budgetUsage, categoryOptions, spendByCategory } from '../lib/calc';
import { categoryColor, EXPENSE_CATEGORIES } from '../lib/constants';
import { addMonths, currentMonth } from '../lib/dates';
import { monthLabel } from '../format';
import type { Budget } from '../lib/types';

interface Editing { budget: Budget | null; category?: string }

export default function Budgets() {
  const { c } = useTheme();
  const { money } = useMoney();
  const { data, syncing, refresh } = useLedger();
  const now = currentMonth();
  const [month, setMonth] = useState(now);
  const [editing, setEditing] = useState<Editing | null>(null);

  const usage = useMemo(() => budgetUsage(data.budgets, data.transactions, month), [data.budgets, data.transactions, month]);
  const limit = usage.reduce((s, b) => s + b.limit, 0);
  const spent = usage.reduce((s, b) => s + b.spent, 0);
  const left = limit - spent;
  const unbudgeted = useMemo(() => {
    const has = new Set(data.budgets.map((b) => b.category.toLowerCase()));
    return spendByCategory(data.transactions, month).filter((s) => !has.has(s.label.toLowerCase()));
  }, [data.budgets, data.transactions, month]);

  return (
    <>
      <Page refreshing={syncing} onRefresh={() => void refresh()}>
        <PageHeader eyebrow="Planning" title="Budgets" subtitle="Monthly limits per category." />

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <Pressable hitSlop={12} onPress={() => setMonth((m) => addMonths(m, -1))} accessibilityLabel="Previous month">
            <ChevronLeft size={22} color={c.text} />
          </Pressable>
          <T w="semi" size={15}>{monthLabel(month, 'long')}</T>
          <Pressable hitSlop={12} disabled={month >= now} onPress={() => setMonth((m) => addMonths(m, 1))} accessibilityLabel="Next month">
            <ChevronRight size={22} color={month >= now ? c.lineStrong : c.text} />
          </Pressable>
        </View>

        <Button label="+ Add budget" onPress={() => setEditing({ budget: null })} style={{ marginBottom: 14 }} />

        {usage.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
            <Stat i={1} label="Budgeted" value={limit} format={money} />
            <Stat i={2} label="Spent" value={spent} format={money} />
            <Stat i={3} label={left >= 0 ? 'Remaining' : 'Over budget'} value={Math.abs(left)} format={money} negative={left < 0} />
          </View>
        )}

        {usage.length === 0 ? (
          <Card i={2}>
            <Empty icon={PiggyBank} title="No budgets yet" text="Pick a category and a monthly limit. Ledger shows how much of it you’ve used." />
          </Card>
        ) : (
          usage.map((b, i) => {
            const over = b.pct > 100;
            const warn = !over && b.pct >= 80;
            return (
              <Appear key={b.category} i={i + 3}>
                <Press onPress={() => setEditing({ budget: { category: b.category, limit: b.limit } })} style={{ backgroundColor: c.card, borderColor: c.line, borderWidth: 1, borderRadius: 20, padding: 18, marginBottom: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: categoryColor(b.category) }} />
                    <T w="semi" style={{ flex: 1 }}>{b.category}</T>
                    {(over || warn) && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: over ? c.dangerBg : c.warnBg }}>
                        <TriangleAlert size={12} color={over ? c.danger : c.warn} />
                        <T w="semi" size={11} color={over ? c.danger : c.warn}>{over ? 'Over' : 'Close'}</T>
                      </View>
                    )}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 10 }}>
                    <T w="mono" size={22}>{money(b.spent)}</T>
                    <T w="mono" size={13} color={c.text3} style={{ marginBottom: 3 }}>of {money(b.limit)}</T>
                  </View>
                  <Progress pct={b.pct} color={over ? c.danger : warn ? c.warn : categoryColor(b.category)} />
                  <T size={12} color={over ? c.danger : c.text2} style={{ marginTop: 8 }}>
                    {over ? `${money(b.spent - b.limit)} over` : `${money(b.limit - b.spent)} left`} · {Math.round(b.pct)}%
                  </T>
                </Press>
              </Appear>
            );
          })
        )}

        {unbudgeted.length > 0 && (
          <Card i={5} title="Spending without a budget">
            {unbudgeted.slice(0, 6).map((s) => (
              <View key={s.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: categoryColor(s.label) }} />
                <T style={{ flex: 1 }}>{s.label}</T>
                <T w="mono">{money(s.amount)}</T>
                <Button small variant="secondary" label="Set budget" onPress={() => setEditing({ budget: null, category: s.label })} />
              </View>
            ))}
          </Card>
        )}
      </Page>
      {editing && <BudgetForm editing={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function BudgetForm({ editing, onClose }: { editing: Editing; onClose(): void }) {
  const { data, saveBudget, deleteBudget } = useLedger();
  const original = editing.budget;
  const [category, setCategory] = useState(original?.category ?? editing.category ?? '');
  const [limit, setLimit] = useState(original ? String(original.limit) : '');
  const [error, setError] = useState('');
  const options = useMemo(() => categoryOptions(data.transactions.filter((t) => t.type === 'expense'), EXPENSE_CATEGORIES), [data.transactions]);

  const submit = (close: () => void) => {
    const name = category.trim();
    const value = Math.round(Number(limit) * 100) / 100;
    if (!name) return setError('Choose or type a category.');
    if (!(value > 0)) return setError('Enter a limit greater than zero.');
    const clash = data.budgets.some((b) => b.category.toLowerCase() === name.toLowerCase() && b.category.toLowerCase() !== original?.category.toLowerCase());
    if (clash) return setError(`There is already a budget for ${name}.`);
    close();
    void saveBudget({ category: name, limit: value }, original?.category);
  };

  return (
    <Sheet title={original ? 'Edit budget' : 'Add budget'} onClose={onClose}>
      {(close) => (
        <View>
          <Label>Category</Label>
          <Chips options={options} value={category} onChange={(v) => { setCategory(v); setError(''); }} />
          <Input placeholder="Or type a category" value={category} onChangeText={setCategory} style={{ marginTop: 10 }} />
          <Label>Monthly limit</Label>
          <Input mono keyboardType="decimal-pad" placeholder="0" value={limit} onChangeText={setLimit} style={{ fontSize: 28 }} />
          <ErrorText>{error}</ErrorText>
          <Button label="Save" onPress={() => submit(close)} style={{ marginTop: 20 }} />
          {original && (
            <Button
              variant="danger"
              label="Delete budget"
              style={{ marginTop: 12 }}
              onPress={() =>
                Alert.alert('Delete budget', `Remove the ${original.category} budget?`, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => { close(); void deleteBudget(original.category); } },
                ])
              }
            />
          )}
        </View>
      )}
    </Sheet>
  );
}
