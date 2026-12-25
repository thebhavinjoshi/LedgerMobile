import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, ErrorText, Input, Page, PageHeader, T } from '../ui/kit';
import { accessToken } from '../auth';
import { useTheme } from '../theme';
import { createSheetsSource, createSpreadsheet, getSpreadsheetInfo, parseSpreadsheetId } from '../lib/sheets';
import { errorMessage } from '../lib/errors';

type Props = {
  email: string;
  onDone: (sheetId: string) => void;
  onSwitchAccount: () => void;
  onCancel?: () => void;
};

/** Makes sure the spreadsheet has every Ledger tab and header row, then hands it back. */
async function prepare(id: string): Promise<string> {
  await createSheetsSource(id, accessToken).init();
  return id;
}

export default function Setup({ email, onDone, onSwitchAccount, onCancel }: Props) {
  const { c } = useTheme();
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState<'' | 'create' | 'connect'>('');
  const [err, setErr] = useState('');

  const create = async () => {
    setErr('');
    setBusy('create');
    try {
      const info = await createSpreadsheet(accessToken, 'Ledger');
      onDone(await prepare(info.id));
    } catch (e) {
      setErr(errorMessage(e));
      setBusy('');
    }
  };

  const connect = async () => {
    setErr('');
    const id = parseSpreadsheetId(link);
    if (!id) return setErr('Paste the full Google Sheets link (or the sheet ID).');
    setBusy('connect');
    try {
      await getSpreadsheetInfo(accessToken, id);
      onDone(await prepare(id));
    } catch (e) {
      setErr(errorMessage(e));
      setBusy('');
    }
  };

  return (
    <Page>
      <PageHeader eyebrow="Your data" title="Choose your sheet" subtitle="Everything is stored in a Google Sheet that you own." />

      <Card i={1}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T size={12} color={c.text3}>Google account</T>
            <T numberOfLines={1}>{email}</T>
          </View>
          <Button small variant="secondary" label="Switch" onPress={onSwitchAccount} disabled={!!busy} />
        </View>
      </Card>

      <Card i={2} title="Create a new sheet">
        <T color={c.text2} style={{ marginBottom: 14 }}>Makes a fresh “Ledger” spreadsheet in this account's Google Drive, with every tab set up.</T>
        <Button label="Create new sheet" onPress={create} loading={busy === 'create'} disabled={!!busy} />
      </Card>

      <Card i={3} title="Use an existing sheet">
        <T color={c.text2}>Paste the link of the spreadsheet your desktop app uses. Ledger adds any missing tabs and never changes existing rows.</T>
        <Input value={link} onChangeText={setLink} placeholder="https://docs.google.com/spreadsheets/d/…" autoCapitalize="none" autoCorrect={false} style={{ marginVertical: 14 }} />
        <Button variant="secondary" label="Connect sheet" onPress={connect} loading={busy === 'connect'} disabled={!!busy} />
      </Card>

      <ErrorText>{err}</ErrorText>
      {onCancel && <Button variant="ghost" label="Cancel" onPress={onCancel} disabled={!!busy} />}
    </Page>
  );
}
