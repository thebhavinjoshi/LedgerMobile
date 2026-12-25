import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useToast } from '../ui/kit';
import { accessToken } from '../auth';
import { newId } from '../lib/data';
import { AuthError, SheetsError, errorMessage } from '../lib/errors';
import { createSheetsSource, type SheetsSource } from '../lib/sheets';
import {
  canonicalName,
  friendKey,
  friendSummaries,
  isOwing,
  loansById,
  missingNames,
  splitsByTransaction,
  type FriendSummary,
  type LoanState,
  type SplitState,
} from '../lib/splits';
import type { Budget, Friend, Goal, LedgerData, Loan, NewTransaction, Settlement, Split, SplitInput, Transaction } from '../lib/types';

type Status = 'loading' | 'ready' | 'error';

export interface LedgerValue {
  data: LedgerData;
  status: Status;
  error: string | null;
  syncing: boolean;
  summaries: FriendSummary[];
  splitsByTx: Map<string, SplitState[]>;
  loanStates: Map<string, LoanState>;
  refresh(): Promise<void>;
  addTransaction(t: NewTransaction, splits?: SplitInput[]): Promise<boolean>;
  updateTransaction(t: Transaction, splits: SplitInput[]): Promise<boolean>;
  deleteTransaction(id: string): Promise<boolean>;
  saveBudget(b: Budget, previousCategory?: string): Promise<boolean>;
  deleteBudget(category: string): Promise<boolean>;
  addGoal(g: Omit<Goal, 'id'>): Promise<boolean>;
  updateGoal(g: Goal): Promise<boolean>;
  deleteGoal(id: string): Promise<boolean>;
  deleteFriend(id: string): Promise<boolean>;
  addSettlement(s: Omit<Settlement, 'id'>): Promise<boolean>;
  deleteSettlement(id: string): Promise<boolean>;
  addLoan(l: Omit<Loan, 'id'>): Promise<boolean>;
  updateLoan(l: Loan): Promise<boolean>;
  deleteLoan(id: string): Promise<boolean>;
}

const LedgerContext = createContext<LedgerValue | null>(null);

const empty: LedgerData = {
  transactions: [],
  budgets: [],
  goals: [],
  friends: [],
  splits: [],
  settlements: [],
  loans: [],
};

const isAuthLost = (e: unknown) => e instanceof AuthError || (e instanceof SheetsError && e.status === 401);

interface Props {
  spreadsheetId: string;
  onAuthLost(): void;
  children: ReactNode;
}

export function LedgerProvider({ spreadsheetId, onAuthLost, children }: Props) {
  const source = useMemo<SheetsSource>(() => createSheetsSource(spreadsheetId, accessToken), [spreadsheetId]);
  const [data, setData] = useState<LedgerData>(empty);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const toast = useToast();
  const cacheKey = `cache:${spreadsheetId}`;

  // Show the last synced copy immediately while a fresh one loads.
  useEffect(() => {
    AsyncStorage.getItem(cacheKey)
      .then((raw) => {
        if (!raw) return;
        setStatus((s) => {
          if (s === 'ready') return s;
          setData({ ...empty, ...JSON.parse(raw) });
          return 'ready';
        });
      })
      .catch(() => {});
  }, [cacheKey]);

  useEffect(() => {
    if (status === 'ready') AsyncStorage.setItem(cacheKey, JSON.stringify(data)).catch(() => {});
  }, [data, status, cacheKey]);

  const load = useCallback(async () => {
    setPending((p) => p + 1);
    try {
      await source.init();
      setData(await source.load());
      setStatus('ready');
      setError(null);
    } catch (e) {
      if (isAuthLost(e)) {
        onAuthLost();
        return;
      }
      setError(errorMessage(e));
      setStatus((s) => (s === 'ready' ? s : 'error'));
    } finally {
      setPending((p) => p - 1);
    }
  }, [source, onAuthLost]);

  useEffect(() => {
    void load();
  }, [load]);

  /**
   * Updates the screen immediately, then performs the change in the sheet. Changes run one at a
   * time so row lookups never race. If one fails, the sheet is reloaded so the screen is accurate.
   */
  const run = useCallback(
    async (apply: (d: LedgerData) => LedgerData, remote: () => Promise<void>, failure: string): Promise<boolean> => {
      setData(apply);
      setPending((p) => p + 1);
      const job = queue.current.then(remote);
      queue.current = job.catch(() => undefined);
      try {
        await job;
        return true;
      } catch (e) {
        if (isAuthLost(e)) onAuthLost();
        else {
          toast(`${failure} ${errorMessage(e)}`, 'error');
          void load();
        }
        return false;
      } finally {
        setPending((p) => p - 1);
      }
    },
    [load, onAuthLost, toast],
  );

  const summaries = useMemo(() => friendSummaries(data), [data]);
  const splitsByTx = useMemo(() => splitsByTransaction(summaries), [summaries]);
  const loanStates = useMemo(() => loansById(summaries), [summaries]);

  const value = useMemo<LedgerValue>(() => {
    const prepareSplits = (transactionId: string, date: string, inputs: SplitInput[]) => {
      const named = inputs.map((i) => ({ ...i, friend: canonicalName(i.friend, data.friends) }));
      const newFriends: Friend[] = missingNames(data.friends, named).map((name) => ({ id: newId(), name }));
      const splits: Split[] = named.map((i) => ({ id: newId(), transactionId, friend: i.friend, amount: i.amount, date }));
      return { newFriends, splits };
    };

    return {
      data,
      status,
      error,
      syncing: pending > 0,
      summaries,
      splitsByTx,
      loanStates,
      refresh: load,

      addTransaction: (input, inputs = []) => {
        const t: Transaction = { ...input, id: newId() };
        const { newFriends, splits } = prepareSplits(t.id, t.date, inputs);
        return run(
          (d) => ({
            ...d,
            transactions: [...d.transactions, t],
            friends: [...d.friends, ...newFriends],
            splits: [...d.splits, ...splits],
          }),
          async () => {
            await source.addTransaction(t);
            for (const f of newFriends) await source.addFriend(f);
            if (splits.length) await source.addSplits(splits);
          },
          "Couldn't save the transaction.",
        );
      },

      updateTransaction: (t, inputs) => {
        const old = data.splits.filter((s) => s.transactionId === t.id);
        const sig = (rows: { friend: string; amount: number }[]) =>
          rows
            .map((r) => `${friendKey(r.friend)}:${Math.round(r.amount * 100)}`)
            .sort()
            .join('|');
        const unchanged = sig(old) === sig(inputs) && old.every((s) => s.date === t.date);
        const { newFriends, splits } = unchanged
          ? { newFriends: [] as Friend[], splits: [] as Split[] }
          : prepareSplits(t.id, t.date, inputs);
        const oldIds = unchanged ? [] : old.map((s) => s.id);
        return run(
          (d) => ({
            ...d,
            transactions: d.transactions.map((x) => (x.id === t.id ? t : x)),
            friends: [...d.friends, ...newFriends],
            splits: unchanged ? d.splits : [...d.splits.filter((s) => s.transactionId !== t.id), ...splits],
          }),
          async () => {
            await source.updateTransaction(t);
            for (const f of newFriends) await source.addFriend(f);
            // New rows go in first, so a failure part-way never loses what friends owe.
            if (splits.length) await source.addSplits(splits);
            if (oldIds.length) await source.deleteSplits(oldIds);
          },
          "Couldn't update the transaction.",
        );
      },

      deleteTransaction: (id) => {
        const splitIds = data.splits.filter((s) => s.transactionId === id).map((s) => s.id);
        return run(
          (d) => ({
            ...d,
            transactions: d.transactions.filter((x) => x.id !== id),
            splits: d.splits.filter((s) => s.transactionId !== id),
          }),
          async () => {
            await source.deleteTransaction(id);
            if (splitIds.length) await source.deleteSplits(splitIds);
          },
          "Couldn't delete the transaction.",
        );
      },

      deleteFriend: async (id) => {
        const friend = data.friends.find((f) => f.id === id);
        if (!friend) return true;
        const summary = summaries.find((s) => s.key === friendKey(friend.name));
        if (summary && isOwing(summary)) {
          toast(`${friend.name} still owes money. Settle up first.`, 'error');
          return false;
        }
        return run(
          (d) => ({ ...d, friends: d.friends.filter((f) => f.id !== id) }),
          () => source.deleteFriend(id),
          "Couldn't remove the name.",
        );
      },

      addSettlement: (input) => {
        const st: Settlement = { ...input, friend: canonicalName(input.friend, data.friends), id: newId() };
        return run(
          (d) => ({ ...d, settlements: [...d.settlements, st] }),
          () => source.addSettlement(st),
          "Couldn't save the repayment.",
        );
      },

      deleteSettlement: (id) =>
        run(
          (d) => ({ ...d, settlements: d.settlements.filter((x) => x.id !== id) }),
          () => source.deleteSettlement(id),
          "Couldn't delete the repayment.",
        ),

      addLoan: (input) => {
        const loan: Loan = { ...input, friend: canonicalName(input.friend, data.friends), id: newId() };
        const newFriends: Friend[] = missingNames(data.friends, [loan]).map((name) => ({ id: newId(), name }));
        return run(
          (d) => ({ ...d, loans: [...d.loans, loan], friends: [...d.friends, ...newFriends] }),
          async () => {
            await source.addLoan(loan);
            for (const f of newFriends) await source.addFriend(f);
          },
          "Couldn't save the loan.",
        );
      },

      updateLoan: (input) => {
        const loan: Loan = { ...input, friend: canonicalName(input.friend, data.friends) };
        const newFriends: Friend[] = missingNames(data.friends, [loan]).map((name) => ({ id: newId(), name }));
        return run(
          (d) => ({
            ...d,
            loans: d.loans.map((x) => (x.id === loan.id ? loan : x)),
            friends: [...d.friends, ...newFriends],
          }),
          async () => {
            await source.updateLoan(loan);
            for (const f of newFriends) await source.addFriend(f);
          },
          "Couldn't update the loan.",
        );
      },

      deleteLoan: (id) =>
        run(
          (d) => ({ ...d, loans: d.loans.filter((x) => x.id !== id) }),
          () => source.deleteLoan(id),
          "Couldn't delete the loan.",
        ),

      saveBudget: (b, previous) =>
        run(
          (d) => {
            const key = (previous ?? b.category).toLowerCase();
            const exists = d.budgets.some((x) => x.category.toLowerCase() === key);
            return {
              ...d,
              budgets: exists ? d.budgets.map((x) => (x.category.toLowerCase() === key ? b : x)) : [...d.budgets, b],
            };
          },
          () => source.saveBudget(b, previous),
          "Couldn't save the budget.",
        ),

      deleteBudget: (category) =>
        run(
          (d) => ({ ...d, budgets: d.budgets.filter((x) => x.category.toLowerCase() !== category.toLowerCase()) }),
          () => source.deleteBudget(category),
          "Couldn't delete the budget.",
        ),

      addGoal: (input) => {
        const g: Goal = { ...input, id: newId() };
        return run(
          (d) => ({ ...d, goals: [...d.goals, g] }),
          () => source.addGoal(g),
          "Couldn't save the goal.",
        );
      },

      updateGoal: (g) =>
        run(
          (d) => ({ ...d, goals: d.goals.map((x) => (x.id === g.id ? g : x)) }),
          () => source.updateGoal(g),
          "Couldn't update the goal.",
        ),

      deleteGoal: (id) =>
        run(
          (d) => ({ ...d, goals: d.goals.filter((x) => x.id !== id) }),
          () => source.deleteGoal(id),
          "Couldn't delete the goal.",
        ),
    };
  }, [data, status, error, pending, summaries, splitsByTx, loanStates, load, run, source, toast]);

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}

export function useLedger(): LedgerValue {
  const ctx = useContext(LedgerContext);
  if (!ctx) throw new Error('useLedger must be used inside <LedgerProvider>');
  return ctx;
}
