import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono/500Medium';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ArrowLeft, Ellipsis, LayoutDashboard, List, PiggyBank, Users } from 'lucide-react-native';
import { ThemeProvider, useTheme } from './src/theme';
import { PrefsProvider } from './src/prefs';
import { Appear, Button, ease, Fab, Press, T, ToastProvider } from './src/ui/kit';
import { Logo } from './src/ui/Logo';
import { configureGoogle, signIn, signOut, trySilent } from './src/auth';
import { LedgerProvider, useLedger } from './src/state/ledger';
import { errorMessage } from './src/lib/errors';
import type { Loan, Transaction } from './src/lib/types';
import type { Route, ScreenProps } from './src/screens/types';
import Dashboard from './src/screens/Dashboard';
import Transactions from './src/screens/Transactions';
import Friends from './src/screens/Friends';
import Budgets from './src/screens/Budgets';
import Analytics from './src/screens/Analytics';
import Goals from './src/screens/Goals';
import Settings, { type Account } from './src/screens/Settings';
import More from './src/screens/More';
import Setup from './src/screens/Setup';
import Lock from './src/screens/Lock';
import { TxForm } from './src/screens/TxForm';

configureGoogle();

const RELOCK_AFTER = 60_000;
const sheetKey = (email: string) => `sheet:${email}`;

function Root() {
  const { c, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [locked, setLocked] = useState(true);
  const [auth, setAuth] = useState<'loading' | 'out' | 'setup' | 'in'>('loading');
  const [email, setEmail] = useState('');
  const [sheetId, setSheetId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const leftAt = useRef(0);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') leftAt.current = Date.now();
      else if (s === 'active' && leftAt.current && Date.now() - leftAt.current > RELOCK_AFTER) setLocked(true);
    });
    return () => sub.remove();
  }, []);

  // Each Google account remembers its own sheet. No saved sheet -> show the setup screen.
  const afterAuth = useCallback(async (e: string) => {
    setEmail(e);
    const id = (await AsyncStorage.getItem(sheetKey(e)).catch(() => null)) || '';
    setSheetId(id);
    setAuth(id ? 'in' : 'setup');
  }, []);

  useEffect(() => {
    void trySilent().then((e) => (e ? afterAuth(e) : setAuth('out')));
  }, [afterAuth]);

  const reset = useCallback(() => {
    setEmail('');
    setSheetId('');
    setAuth('out');
  }, []);

  const onAuthLost = useCallback(() => {
    reset();
    setError('Your Google sign-in has expired. Sign in again.');
  }, [reset]);

  const doSignIn = async () => {
    setError('');
    setBusy(true);
    try {
      const e = await signIn();
      if (e) await afterAuth(e);
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };

  const doSignOut = async () => {
    await signOut();
    reset();
  };

  const account: Account = {
    email,
    sheetId,
    onChangeSheet: () => setAuth('setup'),
    onSwitchAccount: () => void doSignOut().then(doSignIn),
    onSignOut: () => void doSignOut(),
  };

  const chooseSheet = async (id: string) => {
    await AsyncStorage.setItem(sheetKey(email), id).catch(() => {});
    setSheetId(id);
    setAuth('in');
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {locked ? (
        <Lock onUnlock={() => { leftAt.current = 0; setLocked(false); }} />
      ) : auth === 'loading' ? (
        <ActivityIndicator style={{ flex: 1 }} color={c.accent} />
      ) : auth === 'out' ? (
        <View style={styles.center}>
          <Appear style={{ alignItems: 'center' }}>
            <Logo size={68} />
            <T w="serif" size={36} style={{ marginTop: 16 }}>Ledger</T>
            <T color={c.text2} style={{ textAlign: 'center', marginTop: 8 }}>Sign in with Google, then create a sheet or connect an existing one.</T>
          </Appear>
          <Appear i={3} style={{ alignSelf: 'stretch' }}>
            <Button label="Sign in with Google" loading={busy} onPress={() => void doSignIn()} style={{ marginTop: 32 }} />
          </Appear>
          {!!error && <T color={c.danger} style={{ marginTop: 16, textAlign: 'center' }}>{error}</T>}
        </View>
      ) : auth === 'setup' ? (
        <Setup email={email} onDone={chooseSheet} onSwitchAccount={account.onSwitchAccount} onCancel={sheetId ? () => setAuth('in') : undefined} />
      ) : (
        <LedgerProvider key={sheetId} spreadsheetId={sheetId} onAuthLost={onAuthLost}>
          <Main account={account} onLock={() => setLocked(true)} />
        </LedgerProvider>
      )}
    </View>
  );
}

const TABS = [
  { key: 'dashboard', label: 'Home', icon: LayoutDashboard },
  { key: 'activity', label: 'Activity', icon: List },
  { key: 'friends', label: 'Friends', icon: Users },
  { key: 'budgets', label: 'Budgets', icon: PiggyBank },
  { key: 'more', label: 'More', icon: Ellipsis },
] as const;

const tabOf = (r: Route) => (r === 'analytics' || r === 'goals' || r === 'settings' ? 'more' : r);

function Main({ account, onLock }: { account: Account; onLock(): void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { status, error, syncing, refresh } = useLedger();
  const [route, setRoute] = useState<Route>('dashboard');
  const [form, setForm] = useState<{ tx: Transaction | null; loan: Loan | null } | null>(null);
  const [width, setWidth] = useState(0);
  const enter = useRef(new Animated.Value(1)).current;
  const index = TABS.findIndex((t) => t.key === tabOf(route));
  const slide = useRef(new Animated.Value(index)).current;

  const navigate = useCallback((to: Route) => {
    enter.setValue(0);
    setRoute(to);
    Animated.timing(enter, { toValue: 1, duration: 260, easing: ease, useNativeDriver: true }).start();
  }, [enter]);

  useEffect(() => {
    Animated.spring(slide, { toValue: index, speed: 18, bounciness: 6, useNativeDriver: true }).start();
  }, [index, slide]);

  // Back goes up one level (More pages -> More, tabs -> Home) before leaving the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (route === 'dashboard') return false;
      navigate(tabOf(route) === route ? 'dashboard' : 'more');
      return true;
    });
    return () => sub.remove();
  }, [route, navigate]);

  if (status === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={c.accent} />
        <T color={c.text3} style={{ marginTop: 12 }}>Loading your sheet…</T>
      </View>
    );
  }
  if (status === 'error') {
    return (
      <View style={styles.center}>
        <T w="serif" size={22}>Couldn't load your sheet</T>
        <T color={c.danger} style={{ marginTop: 10, textAlign: 'center' }}>{error}</T>
        <Button label="Try again" onPress={() => void refresh()} style={{ marginTop: 24 }} />
        <Button variant="ghost" label="Choose a different sheet" onPress={account.onChangeSheet} style={{ marginTop: 8 }} />
      </View>
    );
  }

  const props: ScreenProps = {
    onOpen: (tx) => setForm({ tx, loan: null }),
    onOpenLoan: (loan) => setForm({ tx: null, loan }),
    onNavigate: navigate,
  };
  const sub = tabOf(route) !== route;
  const each = width / TABS.length;

  return (
    <>
      <View style={styles.header}>
        {sub ? (
          <Press onPress={() => navigate('more')} label="Back" style={styles.back}><ArrowLeft size={22} color={c.text} /></Press>
        ) : (
          <Logo size={30} />
        )}
        <T w="serif" size={18} style={{ flex: 1 }}>{sub ? '' : 'Ledger'}</T>
        {syncing && <ActivityIndicator size="small" color={c.accent} />}
        {!syncing && error ? <Pressable onPress={() => void refresh()}><T size={12} color={c.warn}>Offline · retry</T></Pressable> : null}
      </View>

      <Animated.View style={{ flex: 1, opacity: enter, transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }}>
        {route === 'dashboard' && <Dashboard {...props} />}
        {route === 'activity' && <Transactions {...props} />}
        {route === 'friends' && <Friends {...props} />}
        {route === 'budgets' && <Budgets />}
        {route === 'analytics' && <Analytics {...props} />}
        {route === 'goals' && <Goals />}
        {route === 'settings' && <Settings {...account} />}
        {route === 'more' && <More {...props} onLock={onLock} />}
        {(route === 'dashboard' || route === 'activity' || route === 'friends') && <Fab onPress={() => setForm({ tx: null, loan: null })} />}
      </Animated.View>

      <View style={{ backgroundColor: c.bar, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line, paddingBottom: insets.bottom + 6 }}>
        <View style={{ flexDirection: 'row' }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 && (
            <Animated.View style={[styles.indicator, { width: each, transform: [{ translateX: Animated.multiply(slide, each) }] }]}>
              <View style={{ width: 52, height: 30, borderRadius: 15, backgroundColor: c.accentBg }} />
            </Animated.View>
          )}
          {TABS.map((t) => {
            const on = tabOf(route) === t.key;
            return (
              <Pressable key={t.key} onPress={() => navigate(t.key)} style={styles.tab} accessibilityRole="tab">
                <View style={{ height: 30, justifyContent: 'center' }}><t.icon size={20} color={on ? c.accent : c.text3} /></View>
                <T w={on ? 'semi' : 'medium'} size={11} color={on ? c.text : c.text3}>{t.label}</T>
              </Pressable>
            );
          })}
        </View>
      </View>

      {form && <TxForm editing={form.tx} editingLoan={form.loan} onClose={() => setForm(null)} />}
    </>
  );
}

export default function App() {
  const [fonts, fontError] = useFonts({
    Fraunces_600SemiBold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, IBMPlexMono_500Medium,
  });
  if (!fonts && !fontError) return null;
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <PrefsProvider>
          <ToastProvider>
            <Root />
          </ToastProvider>
        </PrefsProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 8, minHeight: 50 },
  back: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  tab: { flex: 1, alignItems: 'center', paddingTop: 6 },
  indicator: { position: 'absolute', top: 6, left: 0, alignItems: 'center' },
});
