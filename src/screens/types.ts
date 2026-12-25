import type { Loan, Transaction } from '../lib/types';

export type Route = 'dashboard' | 'activity' | 'friends' | 'budgets' | 'more' | 'analytics' | 'goals' | 'settings';

export interface ScreenProps {
  onOpen(t: Transaction): void;
  onOpenLoan(l: Loan): void;
  onNavigate(to: Route): void;
}
