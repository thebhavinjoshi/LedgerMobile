import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';
import { Button, Chips, DateField, ErrorText, Input, Label, Segmented, Sheet, T } from '../ui/kit';
import { useTheme } from '../theme';
import { useMoney } from '../prefs';
import { useLedger } from '../state/ledger';
import { FriendInput } from './FriendInput';
import { accountOf, buildMethod, categoryOptions, parseMethod } from '../lib/calc';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, METHODS, TRANSFER_CATEGORY } from '../lib/constants';
import { todayISO } from '../lib/dates';
import { findOverpaid, findOverpaidLoan, friendKey, round2 } from '../lib/splits';
import type { Loan, NewTransaction, SplitInput, Transaction, TxType } from '../lib/types';

/** The form covers the three transaction types plus lending money to a friend. */
type Kind = TxType | 'lend';

interface Form {
  type: Kind;
  amount: string;
  date: string;
  category: string;
  note: string;
  description: string;
  method: string;
  other: string;
  from: string;
  to: string;
  /** Lend only. */
  friend: string;
  account: string;
}

const ACCOUNTS: string[] = [...METHODS];

function initial(t: Transaction | null, loan: Loan | null): Form {
  const m = parseMethod(t?.method ?? '');
  return {
    type: loan ? 'lend' : (t?.type ?? 'expense'),
    amount: loan ? String(loan.amount) : t ? String(t.amount) : '',
    date: loan?.date ?? t?.date ?? todayISO(),
    category: t && t.type !== 'transfer' ? t.category : '',
    note: loan?.note ?? t?.note ?? '',
    description: t?.description ?? '',
    friend: loan?.friend ?? '',
    account: loan ? accountOf(loan.account) : 'UPI',
    method: m.choice,
    other: m.other,
    from: t?.type === 'transfer' ? accountOf(t.from) : 'Bank',
    to: t?.type === 'transfer' ? accountOf(t.to) : 'Cash',
  };
}

interface Row {
  key: number;
  friend: string;
  amount: string;
}

let nextKey = 1;
const blankRow = (): Row => ({ key: nextKey++, friend: '', amount: '' });


interface Props {
  /** Editing an existing transaction, or null for a new one. */
  editing?: Transaction | null;
  /** Editing an existing loan. */
  editingLoan?: Loan | null;
  onClose(): void;
}

/** Mount this component only while the form is open; its state starts fresh each time. */
export function TxForm({ editing = null, editingLoan = null, onClose }: Props) {
  const { c } = useTheme();
  const { money } = useMoney();
  const overpaidMessage = (name: string, repaid: number) =>
    `${name} has already paid back ${money(repaid)}, so their total can't go below that.`;
  const { data, splitsByTx, addTransaction, updateTransaction, deleteTransaction, addLoan, updateLoan, deleteLoan } =
    useLedger();

  const [f, setF] = useState<Form>(() => initial(editing, editingLoan));
  const existing = editing ? (splitsByTx.get(editing.id) ?? []) : [];
  const [splitOn, setSplitOn] = useState(existing.length > 0);
  const [rows, setRows] = useState<Row[]>(() =>
    existing.map((s) => ({ key: nextKey++, friend: s.friend, amount: String(s.amount) })),
  );
  const [error, setError] = useState('');

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((s) => ({ ...s, [k]: v }));
    setError('');
  };

  const categories = useMemo(
    () =>
      categoryOptions(
        data.transactions.filter((t) => t.type === f.type),
        f.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES,
      ),
    [data.transactions, f.type],
  );

  const statusOf = (name: string) => existing.find((s) => friendKey(s.friend) === friendKey(name));
  const amountNum = round2(Number(f.amount) || 0);
  const friendsTotal = round2(rows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0));
  const yourShare = round2(amountNum - friendsTotal);

  const patchRow = (key: number, patch: Partial<Row>) => {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    setError('');
  };

  const toggleSplit = (on: boolean) => {
    setSplitOn(on);
    if (on && rows.length === 0) setRows([blankRow()]);
    setError('');
  };

  const changeType = (type: Kind) => {
    setF((s) => ({
      ...s,
      type,
      category: type === s.type && type !== 'transfer' && type !== 'lend' ? s.category : '',
    }));
    setError('');
  };

  const submit = (close: () => void) => {
    const amount = round2(Number(f.amount));
    if (!(amount > 0)) return setError('Enter an amount greater than zero.');
    if (!f.date) return setError('Pick a date.');

    if (f.type === 'lend') {
      const friend = f.friend.trim();
      if (!friend) return setError('Choose who you lent the money to.');
      if (editingLoan) {
        const over = findOverpaidLoan(data, editingLoan.id, { friend, amount });
        if (over) return setError(overpaidMessage(over.name, over.repaid));
      }
      const loan = { friend, amount, account: f.account, date: f.date, note: f.note.trim() };
      close();
      if (editingLoan) void updateLoan({ ...loan, id: editingLoan.id });
      else void addLoan(loan);
      return;
    }

    const transfer = f.type === 'transfer';
    if (transfer && f.from === f.to) return setError('Choose two different accounts.');
    if (!transfer && !f.category.trim()) return setError('Choose or type a category.');

    // Friends' shares only apply to expenses you paid.
    const useSplits = f.type === 'expense' && splitOn;
    const splits: SplitInput[] = [];
    if (useSplits) {
      const seen = new Set<string>();
      for (const r of rows) {
        const name = r.friend.trim();
        const share = round2(Number(r.amount));
        if (!name || !(share > 0)) return setError('Give every friend a name and an amount, or remove the row.');
        if (seen.has(friendKey(name))) return setError(`${name} is listed twice. Combine them into one row.`);
        seen.add(friendKey(name));
        splits.push({ friend: name, amount: share });
      }
      if (splits.length === 0) return setError('Add at least one friend, or turn off splitting.');
      if (Math.round(friendsTotal * 100) > Math.round(amount * 100)) {
        return setError(`Friends' shares (${money(friendsTotal)}) can't be more than the amount (${money(amount)}).`);
      }
    }
    if (editing) {
      const over = findOverpaid(data, editing.id, splits);
      if (over) return setError(overpaidMessage(over.name, over.repaid));
    }

    const base: NewTransaction = {
      type: f.type,
      amount,
      category: transfer ? TRANSFER_CATEGORY : f.category.trim(),
      note: f.note.trim(),
      description: f.description.trim(),
      date: f.date,
      method: transfer ? '' : buildMethod(f.method, f.other),
      from: transfer ? f.from : '',
      to: transfer ? f.to : '',
    };
    close();
    if (editing) void updateTransaction({ ...base, id: editing.id }, splits);
    else void addTransaction(base, splits);
  };

  const confirmDelete = (close: () => void) => {
    const what = editingLoan ? 'loan' : 'transaction';
    Alert.alert(`Delete ${what}`, `This removes the ${what} from the sheet.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (editingLoan) {
            const over = findOverpaidLoan(data, editingLoan.id, null);
            if (over) return setError(overpaidMessage(over.name, over.repaid));
            close();
            void deleteLoan(editingLoan.id);
          } else if (editing) {
            const over = findOverpaid(data, editing.id, []);
            if (over) return setError(overpaidMessage(over.name, over.repaid));
            close();
            void deleteTransaction(editing.id);
          }
        },
      },
    ]);
  };

  const transfer = f.type === 'transfer';
  const lend = f.type === 'lend';
  const kinds: { value: Kind; label: string }[] = [
    { value: 'expense', label: 'Expense' },
    { value: 'income', label: 'Income' },
    { value: 'transfer', label: 'Transfer' },
    // A saved transaction can't turn into a loan, so Lend is only offered for new entries.
    ...(editing || editingLoan ? [] : [{ value: 'lend' as const, label: 'Lend' }]),
  ];
  const title = editingLoan ? 'Edit loan' : editing ? 'Edit transaction' : 'Add transaction';

  const accounts = (value: string, onPick: (v: string) => void) => (
    <Chips options={ACCOUNTS} value={value} onChange={onPick} />
  );

  return (
    <Sheet title={title} onClose={onClose}>
      {(close) => (
        <View>
          {!editingLoan && <Segmented options={kinds} value={f.type} onChange={changeType} />}

          <Label>Amount</Label>
          <Input mono keyboardType="decimal-pad" placeholder="0" value={f.amount} onChangeText={(v) => set('amount', v)} autoFocus={!editing && !editingLoan} style={{ fontSize: 28 }} />

          <Label>Date</Label>
          <DateField value={f.date} onChange={(v) => set('date', v)} />

          {lend ? (
            <>
              <Label>Lent to</Label>
              <FriendInput label="Lent to" value={f.friend} taken={new Set()} onChange={(v) => set('friend', v)} />
              <Label>Paid from</Label>
              {accounts(f.account, (v) => set('account', v))}
            </>
          ) : transfer ? (
            <>
              <Label>From</Label>
              {accounts(f.from, (v) => set('from', v))}
              <Label>To</Label>
              {accounts(f.to, (v) => set('to', v))}
            </>
          ) : (
            <>
              <Label>Category</Label>
              <Chips options={categories} value={f.category} onChange={(v) => set('category', v)} />
              <Input placeholder="Or type a category" value={f.category} onChangeText={(v) => set('category', v)} style={{ marginTop: 10 }} />
              <Label>Payment method</Label>
              {accounts(f.method, (v) => set('method', v))}
              {f.method === 'Other' && (
                <Input placeholder="Specify method, e.g. Paytm wallet" maxLength={40} value={f.other} onChangeText={(v) => set('other', v)} style={{ marginTop: 10 }} />
              )}
            </>
          )}

          {f.type === 'expense' && (
            <View style={[styles.box, { borderColor: c.line }]}>
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <T w="semi">Split with friends</T>
                  <T size={12} color={c.text3}>You paid for others. Track what they owe you.</T>
                </View>
                <Switch value={splitOn} onValueChange={toggleSplit} trackColor={{ true: c.accent, false: c.lineStrong }} thumbColor="#ffffff" />
              </View>

              {splitOn && (
                <>
                  {rows.map((r, i) => {
                    const st = statusOf(r.friend);
                    const taken = new Set(rows.filter((x) => x.key !== r.key).map((x) => friendKey(x.friend)));
                    return (
                      <View key={r.key} style={{ marginTop: 14 }}>
                        <T size={11} color={c.text3} style={{ textTransform: 'uppercase', marginBottom: 6 }}>Friend {i + 1}</T>
                        <FriendInput label={`Friend ${i + 1}`} value={r.friend} taken={taken} onChange={(friend) => patchRow(r.key, { friend })} />
                        <View style={styles.rowLine}>
                          <Input mono accessibilityLabel={`Amount for friend ${i + 1}`} style={{ flex: 1 }} keyboardType="decimal-pad" placeholder="Amount" value={r.amount} onChangeText={(a) => patchRow(r.key, { amount: a })} />
                          {st && (
                            <T size={12} color={st.status === 'cleared' ? c.accent : c.warn}>
                              {st.status === 'cleared' ? 'Cleared' : `${money(st.remaining)} left`}
                            </T>
                          )}
                          <Pressable hitSlop={8} onPress={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                            <T w="semi" color={c.danger}>Remove</T>
                          </Pressable>
                        </View>
                      </View>
                    );
                  })}
                  <View style={styles.rowLine}>
                    <Button small variant="secondary" label="+ Add friend" onPress={() => setRows((rs) => [...rs, blankRow()])} />
                    <T size={12} color={yourShare < 0 ? c.danger : c.text3} style={{ flex: 1, textAlign: 'right' }}>
                      You {money(yourShare)} · Friends {money(friendsTotal)}
                    </T>
                  </View>
                </>
              )}
            </View>
          )}

          <Label>Note</Label>
          <Input placeholder={lend ? 'What was it for?' : 'Short note'} maxLength={120} value={f.note} onChangeText={(v) => set('note', v)} />

          {!lend && (
            <>
              <Label>Description (optional)</Label>
              <Input placeholder="Optional details" multiline maxLength={500} value={f.description} onChangeText={(v) => set('description', v)} style={{ minHeight: 72, textAlignVertical: 'top' }} />
            </>
          )}

          {lend && (
            <T size={12} color={c.text3} style={{ marginTop: 12 }}>
              Lending isn't counted as spending. The money leaves the account above and comes back when your friend pays you (use Settle up in Friends).
            </T>
          )}

          <ErrorText>{error}</ErrorText>
          <Button label={editing || editingLoan ? 'Save changes' : 'Add'} onPress={() => submit(close)} style={{ marginTop: 20 }} />
          {(editing || editingLoan) && (
            <Button variant="danger" label={editingLoan ? 'Delete loan' : 'Delete transaction'} onPress={() => confirmDelete(close)} style={{ marginTop: 12 }} />
          )}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: 14, padding: 14, marginTop: 18 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowLine: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
});
