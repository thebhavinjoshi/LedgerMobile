import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Input, T } from '../ui/kit';
import { useMoney } from '../prefs';
import { useTheme } from '../theme';
import { useLedger } from '../state/ledger';
import { friendKey, isOwing } from '../lib/splits';

interface Props {
  label: string;
  value: string;
  onChange(name: string): void;
  /** Keys (see friendKey) of friends already used on other rows. */
  taken: Set<string>;
}

/**
 * Name box with suggestions from the saved friends list. A new name can be typed and added.
 * The × removes a saved name, but is locked while that friend still owes money.
 */
export function FriendInput({ label, value, onChange, taken }: Props) {
  const { c } = useTheme();
  const { money } = useMoney();
  const { summaries, deleteFriend } = useLedger();
  const [focused, setFocused] = useState(false);

  const query = focused ? friendKey(value) : '';
  const saved = useMemo(
    () =>
      summaries
        .filter((s) => s.id !== null && !taken.has(s.key) && s.key.includes(query))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [summaries, taken, query],
  );

  const trimmed = value.trim();
  const exists = summaries.some((s) => s.key === friendKey(trimmed) && s.id !== null);
  const duplicate = taken.has(friendKey(trimmed));
  const canAdd = focused && trimmed.length > 0 && !exists && !duplicate;

  return (
    <View>
      <Input
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder="Search or add a friend"
        autoCorrect={false}
        maxLength={40}
      />
      {focused && (saved.length > 0 || canAdd || duplicate) && (
        <View style={styles.list}>
          {saved.map((s) => {
            const locked = isOwing(s);
            return (
              <View key={s.key} style={[styles.chip, { borderColor: c.lineStrong, backgroundColor: c.card }]}>
                <Pressable onPress={() => onChange(s.name)} style={styles.chipMain}>
                  <T style={{ color: c.text, fontSize: 13 }}>
                    {s.name}
                    {locked ? <T style={{ color: c.text3 }}> · owes {money(s.balance)}</T> : null}
                  </T>
                </Pressable>
                {s.id !== null && (
                  <Pressable
                    hitSlop={8}
                    disabled={locked}
                    onPress={() => s.id && void deleteFriend(s.id)}
                    accessibilityLabel={locked ? `${s.name} still owes money` : `Remove ${s.name}`}
                  >
                    <T style={{ color: locked ? c.lineStrong : c.text3, fontSize: 14, marginLeft: 8 }}>×</T>
                  </Pressable>
                )}
              </View>
            );
          })}
          {canAdd && (
            <Pressable
              onPress={() => onChange(trimmed)}
              style={[styles.chip, { borderColor: c.accent, backgroundColor: c.accent }]}
            >
              <T style={{ color: c.primaryFg, fontSize: 13, fontWeight: '600' }}>Add “{trimmed}”</T>
            </Pressable>
          )}
          {duplicate && <T style={{ color: c.text3, fontSize: 12 }}>Already on this expense.</T>}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  chipMain: { flexShrink: 1 },
});
