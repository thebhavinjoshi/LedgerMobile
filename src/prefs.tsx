import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createFormatter, type Formatter } from './format';

type Ctx = Formatter & { currency: string; setCurrency(code: string): void };
const PrefsCtx = createContext<Ctx>({ ...createFormatter('INR'), currency: 'INR', setCurrency: () => {} });

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const [currency, set] = useState('INR');
  useEffect(() => {
    AsyncStorage.getItem('currency')
      .then((v) => v && set(v))
      .catch(() => {});
  }, []);
  const value = useMemo<Ctx>(
    () => ({
      ...createFormatter(currency),
      currency,
      setCurrency: (code) => {
        set(code);
        AsyncStorage.setItem('currency', code).catch(() => {});
      },
    }),
    [currency],
  );
  return <PrefsCtx.Provider value={value}>{children}</PrefsCtx.Provider>;
}

export const useMoney = () => useContext(PrefsCtx);
