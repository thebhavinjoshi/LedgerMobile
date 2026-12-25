import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Download, ExternalLink, Monitor, Moon, RefreshCw, Sun } from 'lucide-react-native';
import { Button, Card, Chips, ErrorText, Input, Label, Page, PageHeader, Segmented, Sheet, T, useToast } from '../ui/kit';
import { useTheme } from '../theme';
import { useMoney } from '../prefs';
import { useLedger } from '../state/ledger';
import { lockChange } from '../lock';
import { transactionsToCSV } from '../lib/csv';
import { CURRENCIES } from '../lib/constants';
import { todayISO } from '../lib/dates';
import { errorMessage } from '../lib/errors';

export interface Account {
  email: string;
  sheetId: string;
  onChangeSheet(): void;
  onSwitchAccount(): void;
  onSignOut(): void;
}

export default function Settings({ email, sheetId, onChangeSheet, onSwitchAccount, onSignOut }: Account) {
  const { c, mode, setMode } = useTheme();
  const { currency, setCurrency, money } = useMoney();
  const { data, syncing, refresh } = useLedger();
  const toast = useToast();
  const [password, setPassword] = useState(false);

  const exportCsv = async () => {
    try {
      const file = new File(Paths.cache, `ledger-${todayISO()}.csv`);
      file.create({ overwrite: true });
      await file.write(transactionsToCSV(data.transactions));
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export transactions' });
    } catch (e) {
      toast(`Couldn't export. ${errorMessage(e)}`, 'error');
    }
  };

  return (
    <>
      <Page>
        <PageHeader eyebrow="Ledger" title="Settings" />

        <Card i={1} title="Appearance">
          <Segmented
            options={[{ value: 'dark', label: 'Dark', icon: Moon }, { value: 'light', label: 'Light', icon: Sun }, { value: 'system', label: 'System', icon: Monitor }]}
            value={mode}
            onChange={setMode}
          />
          <Label>Currency</Label>
          <Chips options={CURRENCIES.map((x) => ({ value: x.code, label: x.code }))} value={currency} onChange={setCurrency} />
          <T size={12} color={c.text3} style={{ marginTop: 10 }}>Shown as {money(123456.5)}. Amounts aren't converted.</T>
        </Card>

        <Card i={2} title="Google Sheet">
          <T size={12} color={c.text3}>Signed in as</T>
          <T style={{ marginBottom: 12 }}>{email}</T>
          <View style={{ gap: 10 }}>
            <Button variant="secondary" icon={ExternalLink} label="Open spreadsheet" onPress={() => void Linking.openURL(`https://docs.google.com/spreadsheets/d/${sheetId}/edit`)} />
            <Button variant="secondary" icon={RefreshCw} label="Sync now" loading={syncing} onPress={() => void refresh()} />
            <Button variant="secondary" label="Change sheet" onPress={onChangeSheet} />
            <Button variant="secondary" label="Switch Google account" onPress={onSwitchAccount} />
            <Button variant="ghost" label="Sign out" onPress={onSignOut} />
          </View>
        </Card>

        <Card i={3} title="Security">
          <T color={c.text2} style={{ marginBottom: 12 }}>Ledger asks for your password when it opens and after a minute in the background.</T>
          <Button variant="secondary" label="Change password" onPress={() => setPassword(true)} />
        </Card>

        <Card i={4} title="Export">
          <T color={c.text2} style={{ marginBottom: 12 }}>{data.transactions.length} transactions as a CSV file.</T>
          <Button variant="secondary" icon={Download} label="Export CSV" onPress={() => void exportCsv()} disabled={!data.transactions.length} />
        </Card>
      </Page>
      {password && <PasswordForm onClose={() => setPassword(false)} />}
    </>
  );
}

function PasswordForm({ onClose }: { onClose(): void }) {
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (close: () => void) => {
    if (next.length < 6) return setError('Use at least 6 characters.');
    if (next !== again) return setError("The new passwords don't match.");
    setBusy(true);
    try {
      await lockChange(current, next);
      close();
      toast('Password changed');
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Sheet title="Change password" onClose={onClose}>
      {(close) => (
        <View>
          <Label>Current password</Label>
          <Input secureTextEntry value={current} onChangeText={setCurrent} />
          <Label>New password</Label>
          <Input secureTextEntry value={next} onChangeText={setNext} />
          <Label>Repeat new password</Label>
          <Input secureTextEntry value={again} onChangeText={setAgain} />
          <ErrorText>{error}</ErrorText>
          <Button label="Save" loading={busy} onPress={() => void save(close)} style={{ marginTop: 20 }} />
        </View>
      )}
    </Sheet>
  );
}
