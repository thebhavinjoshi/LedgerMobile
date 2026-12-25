import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Chips, DateField, ErrorText, Input, Label, Sheet, T, useToast } from '../ui/kit';
import { useTheme } from '../theme';
import { useMoney } from '../prefs';
import { useLedger } from '../state/ledger';
import { METHODS } from '../lib/constants';
import { todayISO } from '../lib/dates';
import { round2, type FriendSummary } from '../lib/splits';

/** Records money a friend paid back. It lands in an account but is never counted as income. */
export function SettleUp({ friend, onClose }: { friend: FriendSummary; onClose(): void }) {
  const { c } = useTheme();
  const { money } = useMoney();
  const { addSettlement } = useLedger();
  const toast = useToast();
  const [amount, setAmount] = useState(String(round2(Math.max(friend.balance, 0))));
  const [account, setAccount] = useState<string>('UPI');
  const [date, setDate] = useState(todayISO());
  const [error, setError] = useState('');

  const submit = (close: () => void) => {
    const value = round2(Number(amount));
    if (!(value > 0)) return setError('Enter an amount greater than zero.');
    if (value > round2(friend.balance) + 0.004) return setError(`${friend.name} only owes ${money(friend.balance)}.`);
    close();
    void addSettlement({ friend: friend.name, amount: value, account, date }).then((ok) => ok && toast('Payment recorded'));
  };

  return (
    <Sheet title={`Settle up with ${friend.name}`} onClose={onClose}>
      {(close) => (
        <View>
          <T color={c.text2}>{friend.name} owes you {money(friend.balance)}. Part payments are fine; the oldest shares are cleared first.</T>
          <Label>Amount paid</Label>
          <Input mono keyboardType="decimal-pad" value={amount} onChangeText={(v) => { setAmount(v); setError(''); }} style={{ fontSize: 28 }} />
          <Label>Date</Label>
          <DateField value={date} onChange={setDate} />
          <Label>Received in</Label>
          <Chips options={METHODS} value={account} onChange={setAccount} />
          <T size={12} color={c.text3} style={{ marginTop: 10 }}>Added to this account's balance. It isn't counted as income.</T>
          <ErrorText>{error}</ErrorText>
          <Button label="Record payment" onPress={() => submit(close)} style={{ marginTop: 20 }} />
        </View>
      )}
    </Sheet>
  );
}
