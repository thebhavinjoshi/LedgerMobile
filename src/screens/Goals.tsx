import React, { useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Target } from 'lucide-react-native';
import { Button, Card, DateField, Empty, ErrorText, Input, Label, Page, PageHeader, Sheet, T, useToast } from '../ui/kit';
import { Ring } from '../ui/charts';
import { useTheme } from '../theme';
import { useMoney } from '../prefs';
import { useLedger } from '../state/ledger';
import { DEFAULT_GOAL_COLOR, PALETTE } from '../lib/constants';
import { daysBetween, todayISO } from '../lib/dates';
import { formatDate } from '../format';
import type { Goal } from '../lib/types';

const isDone = (g: Goal) => g.target > 0 && g.saved >= g.target;

function deadlineText(g: Goal): { text: string; late: boolean } {
  if (isDone(g)) return { text: 'Goal reached', late: false };
  if (!g.deadline) return { text: 'No deadline', late: false };
  const days = daysBetween(todayISO(), g.deadline);
  if (days < 0) return { text: `Overdue by ${-days} ${days === -1 ? 'day' : 'days'}`, late: true };
  if (days === 0) return { text: 'Due today', late: false };
  return { text: `${days} ${days === 1 ? 'day' : 'days'} left · ${formatDate(g.deadline)}`, late: false };
}

export default function Goals() {
  const { c } = useTheme();
  const { money } = useMoney();
  const { data, syncing, refresh } = useLedger();
  const [editing, setEditing] = useState<{ goal: Goal | null } | null>(null);
  const [funding, setFunding] = useState<Goal | null>(null);

  const goals = useMemo(
    () =>
      [...data.goals].sort((a, b) => {
        if (isDone(a) !== isDone(b)) return isDone(a) ? 1 : -1;
        if (a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline);
        return a.deadline ? -1 : b.deadline ? 1 : a.name.localeCompare(b.name);
      }),
    [data.goals],
  );
  const saved = data.goals.reduce((s, g) => s + g.saved, 0);
  const target = data.goals.reduce((s, g) => s + g.target, 0);

  return (
    <>
      <Page refreshing={syncing} onRefresh={() => void refresh()}>
        <PageHeader
          eyebrow="Planning"
          title="Goals"
          subtitle={goals.length ? `${money(saved)} saved of ${money(target)} across ${goals.length} ${goals.length === 1 ? 'goal' : 'goals'}` : 'Save towards the things that matter.'}
        />
        <Button label="+ Add goal" onPress={() => setEditing({ goal: null })} style={{ marginBottom: 14 }} />

        {goals.length === 0 ? (
          <Card i={1}>
            <Empty icon={Target} title="No goals yet" text="Set a target and a deadline, then add money as you save." />
          </Card>
        ) : (
          goals.map((g, i) => {
            const pct = g.target > 0 ? (g.saved / g.target) * 100 : 0;
            const d = deadlineText(g);
            const color = g.color || DEFAULT_GOAL_COLOR;
            return (
              <Card key={g.id} i={i + 1}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  <Ring pct={pct} color={color} />
                  <View style={{ flex: 1 }}>
                    <T w="serif" size={18}>{g.name}</T>
                    <T size={12} color={d.late ? c.danger : c.text3}>{d.text}</T>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginVertical: 14 }}>
                  <T w="mono" size={22}>{money(g.saved)}</T>
                  <T w="mono" size={13} color={c.text3} style={{ marginBottom: 3 }}>of {money(g.target)}</T>
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button small variant={isDone(g) ? 'secondary' : 'primary'} label={isDone(g) ? 'Add more' : 'Add funds'} onPress={() => setFunding(g)} />
                  <Button small variant="ghost" label="Edit" onPress={() => setEditing({ goal: g })} />
                </View>
              </Card>
            );
          })
        )}
      </Page>
      {editing && <GoalForm goal={editing.goal} onClose={() => setEditing(null)} />}
      {funding && <FundForm goal={funding} onClose={() => setFunding(null)} />}
    </>
  );
}

function FundForm({ goal, onClose }: { goal: Goal; onClose(): void }) {
  const { c } = useTheme();
  const { money } = useMoney();
  const { updateGoal } = useLedger();
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  return (
    <Sheet title={`Add to ${goal.name}`} onClose={onClose}>
      {(close) => (
        <View>
          <T color={c.text2}>{money(goal.saved)} saved of {money(goal.target)}.</T>
          <Label>Amount to add</Label>
          <Input mono autoFocus keyboardType="decimal-pad" placeholder="0" value={amount} onChangeText={(v) => { setAmount(v); setError(''); }} style={{ fontSize: 28 }} />
          <ErrorText>{error}</ErrorText>
          <Button
            label="Add funds"
            style={{ marginTop: 20 }}
            onPress={() => {
              const v = Math.round(Number(amount) * 100) / 100;
              if (!(v > 0)) return setError('Enter an amount greater than zero.');
              close();
              const next = Math.round((goal.saved + v) * 100) / 100;
              void updateGoal({ ...goal, saved: next }).then((ok) => ok && toast(next >= goal.target ? `${goal.name}: goal reached!` : 'Funds added'));
            }}
          />
        </View>
      )}
    </Sheet>
  );
}

function GoalForm({ goal, onClose }: { goal: Goal | null; onClose(): void }) {
  const { c } = useTheme();
  const { data, addGoal, updateGoal, deleteGoal } = useLedger();
  const [name, setName] = useState(goal?.name ?? '');
  const [target, setTarget] = useState(goal ? String(goal.target) : '');
  const [saved, setSaved] = useState(goal ? String(goal.saved) : '');
  const [color, setColor] = useState(goal?.color || PALETTE[data.goals.length % PALETTE.length] || DEFAULT_GOAL_COLOR);
  const [deadline, setDeadline] = useState(goal?.deadline ?? '');
  const [error, setError] = useState('');

  const submit = (close: () => void) => {
    const t = Number(target);
    const s = saved.trim() === '' ? 0 : Number(saved);
    if (!name.trim()) return setError('Give the goal a name.');
    if (!(t > 0)) return setError('Enter a target greater than zero.');
    if (!(s >= 0)) return setError('Saved amount must be zero or more.');
    const payload = { name: name.trim(), target: t, saved: s, color, deadline };
    close();
    if (goal) void updateGoal({ ...payload, id: goal.id });
    else void addGoal(payload);
  };

  return (
    <Sheet title={goal ? 'Edit goal' : 'New goal'} onClose={onClose}>
      {(close) => (
        <View>
          <Label>Name</Label>
          <Input placeholder="e.g. New laptop" value={name} onChangeText={setName} />
          <Label>Target</Label>
          <Input mono keyboardType="decimal-pad" placeholder="0" value={target} onChangeText={setTarget} />
          <Label>Saved so far</Label>
          <Input mono keyboardType="decimal-pad" placeholder="0" value={saved} onChangeText={setSaved} />
          <Label>Deadline (optional)</Label>
          <DateField value={deadline} onChange={setDeadline} clearable />
          <Label>Colour</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {PALETTE.map((p) => (
              <Pressable key={p} onPress={() => setColor(p)} accessibilityLabel={`Colour ${p}`} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: p, borderWidth: 3, borderColor: color === p ? c.text : 'transparent' }} />
            ))}
          </View>
          <ErrorText>{error}</ErrorText>
          <Button label="Save" onPress={() => submit(close)} style={{ marginTop: 20 }} />
          {goal && (
            <Button
              variant="danger"
              label="Delete goal"
              style={{ marginTop: 12 }}
              onPress={() =>
                Alert.alert('Delete goal', `Remove “${goal.name}”?`, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => { close(); void deleteGoal(goal.id); } },
                ])
              }
            />
          )}
        </View>
      )}
    </Sheet>
  );
}
