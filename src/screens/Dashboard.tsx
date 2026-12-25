import React, { useMemo } from 'react';
import { View } from 'react-native';
import { HandCoins, Inbox, Percent, TrendingDown, TrendingUp, Wallet } from 'lucide-react-native';
import { Card, Empty, Page, PageHeader, Progress, Stat, T } from '../ui/kit';
import { AxisChart } from '../ui/charts';
import { TxRow } from '../ui/TxRow';
import { useTheme } from '../theme';
import { useMoney } from '../prefs';
import { useLedger } from '../state/ledger';
import { accountBalances, applyFilters, budgetUsage, cashflow, emptyFilters, summarize, totalBalance } from '../lib/calc';
import { categoryColor } from '../lib/constants';
import { currentMonth } from '../lib/dates';
import { monthLabel, percent } from '../format';
import { isOwing } from '../lib/splits';
import type { ScreenProps } from './types';

function savingsNote(income: number, rate: number): string {
  if (income <= 0) return 'Room to grow';
  if (rate < 0) return 'Spending exceeds income';
  if (rate >= 30) return 'Strong month';
  if (rate >= 10) return 'On track';
  return 'Room to grow';
}

export default function Dashboard({ onOpen, onNavigate }: ScreenProps) {
  const { c } = useTheme();
  const { money } = useMoney();
  const { data, summaries, syncing, refresh } = useLedger();
  const month = currentMonth();

  const summary = useMemo(() => summarize(data.transactions, month), [data.transactions, month]);
  const balance = useMemo(() => totalBalance(data.transactions, data.settlements, data.loans), [data]);
  const flow = useMemo(() => cashflow(data.transactions, month, 6), [data.transactions, month]);
  const budgets = useMemo(() => budgetUsage(data.budgets, data.transactions, month).slice(0, 4), [data.budgets, data.transactions, month]);
  const recent = useMemo(() => applyFilters(data.transactions, emptyFilters).slice(0, 6), [data.transactions]);
  const accounts = useMemo(
    () =>
      Object.entries(accountBalances(data.transactions, data.settlements, data.loans))
        .filter(([, v]) => Math.abs(v) > 0.004)
        .sort((a, b) => b[1] - a[1]),
    [data],
  );
  const owing = useMemo(() => summaries.filter(isOwing).sort((a, b) => b.balance - a.balance), [summaries]);
  const owedTotal = owing.reduce((s, f) => s + f.balance, 0);
  const hasDebts = summaries.some((f) => f.total > 0);

  return (
    <Page refreshing={syncing} onRefresh={() => void refresh()}>
      <PageHeader eyebrow="Overview" title="Good to see you" subtitle="Here’s what’s happening with your money this month." />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
        <Stat i={1} label="Total balance" value={balance} format={money} icon={Wallet} tone="info" negative={balance < 0} />
        <Stat i={2} label="Income this month" value={summary.income} format={money} icon={TrendingUp} tone="good" />
        <Stat i={3} label="Expenses this month" value={summary.expense} format={money} icon={TrendingDown} tone="bad" />
        <Stat i={4} label="Savings rate" value={Math.round(summary.savingsRate * 10) / 10} format={percent} sub={savingsNote(summary.income, summary.savingsRate)} icon={Percent} tone="warn" />
      </View>

      <Card i={5} title="Cash flow, last 6 months" action="More" onAction={() => onNavigate('analytics')}>
        <AxisChart
          type="line"
          labels={flow.map((p) => monthLabel(p.month))}
          series={[
            { key: 'income', label: 'Income', color: c.accent, values: flow.map((p) => p.income) },
            { key: 'expense', label: 'Expenses', color: c.danger, values: flow.map((p) => p.expense) },
          ]}
        />
      </Card>

      <Card i={6} title="Top budgets" action="Manage" onAction={() => onNavigate('budgets')}>
        {budgets.length === 0 ? (
          <Empty title="No budgets yet" text="Set a monthly limit for a category to track it here." />
        ) : (
          budgets.map((b) => (
            <View key={b.category} style={{ marginTop: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <T w="medium">{b.category}</T>
                <T w="mono" size={13} color={b.pct > 100 ? c.danger : c.text2}>{money(b.spent)} / {money(b.limit)}</T>
              </View>
              <Progress pct={b.pct} color={b.pct > 100 ? c.danger : b.pct >= 80 ? c.warn : categoryColor(b.category)} />
            </View>
          ))
        )}
      </Card>

      <Card i={7} title="Recent transactions" action="View all" onAction={() => onNavigate('activity')}>
        {recent.length === 0 ? (
          <Empty icon={Inbox} title="No transactions yet." text="Add your first one to see it here." />
        ) : (
          recent.map((t) => <TxRow key={t.id} t={t} onOpen={onOpen} showDate />)
        )}
      </Card>

      <Card i={8} title="Accounts">
        {accounts.length === 0 ? (
          <Empty title="No account activity" text="Balances by payment method appear here." />
        ) : (
          accounts.map(([name, v]) => (
            <View key={name} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 }}>
              <T>{name}</T>
              <T w="mono" color={v < 0 ? c.danger : c.text}>{money(v)}</T>
            </View>
          ))
        )}
        <T size={12} color={c.text3} style={{ marginTop: 8 }}>Net of income, spending, transfers, loans and money friends paid back.</T>
      </Card>

      {hasDebts && (
        <Card i={8} title="Owed to you" action="View all" onAction={() => onNavigate('friends')}>
          {owing.length === 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <HandCoins size={18} color={c.accent} />
              <T>Everyone’s settled up.</T>
            </View>
          ) : (
            <>
              <T w="mono" size={24} style={{ marginBottom: 6 }}>{money(owedTotal)}</T>
              {owing.slice(0, 4).map((f) => (
                <View key={f.key} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
                  <T>{f.name}</T>
                  <T w="mono">{money(f.balance)}</T>
                </View>
              ))}
              {owing.length > 4 && <T size={12} color={c.text3}>and {owing.length - 4} more</T>}
            </>
          )}
        </Card>
      )}
    </Page>
  );
}
