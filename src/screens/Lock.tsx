import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { Appear, Button, ErrorText, Input, Label, T } from '../ui/kit';
import { Logo } from '../ui/Logo';
import { useTheme } from '../theme';
import { lockSetup, lockStatus, lockVerify } from '../lock';
import { errorMessage } from '../lib/errors';

/** First run: choose a username and password. After that: unlock. */
export default function Lock({ onUnlock }: { onUnlock(): void }) {
  const { c } = useTheme();
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    lockStatus()
      .then((s) => {
        setConfigured(s.configured);
        setUsername(s.username);
      })
      .catch(() => setConfigured(false));
  }, []);

  if (configured === null) return null;

  const submit = async () => {
    setError('');
    if (!username.trim()) return setError('Enter a username.');
    if (!configured) {
      if (password.length < 6) return setError('Use at least 6 characters.');
      if (password !== again) return setError("The passwords don't match.");
    }
    setBusy(true);
    try {
      if (!configured) await lockSetup(username, password);
      else if (!(await lockVerify(username, password))) {
        setBusy(false);
        setPassword('');
        return setError('Wrong username or password.');
      }
      onUnlock();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }} keyboardShouldPersistTaps="handled">
        <Appear style={{ alignItems: 'center', marginBottom: 24 }}>
          <Logo size={60} />
          <T w="serif" size={30} style={{ marginTop: 14 }}>{configured ? 'Welcome back' : 'Secure your Ledger'}</T>
          <T color={c.text2} style={{ textAlign: 'center', marginTop: 4 }}>
            {configured ? 'Unlock to continue.' : 'Choose a username and password for this phone.'}
          </T>
        </Appear>
        <Appear i={2}>
          <View>
            <Label>Username</Label>
            <Input value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} />
            <Label>Password</Label>
            <Input secureTextEntry value={password} onChangeText={setPassword} onSubmitEditing={() => void submit()} />
            {!configured && (
              <>
                <Label>Repeat password</Label>
                <Input secureTextEntry value={again} onChangeText={setAgain} onSubmitEditing={() => void submit()} />
              </>
            )}
            <ErrorText>{error}</ErrorText>
            <Button label={configured ? 'Unlock' : 'Continue'} loading={busy} onPress={() => void submit()} style={{ marginTop: 22 }} />
          </View>
        </Appear>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
