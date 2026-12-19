import type { Institute } from '../types/meridian';

export interface ResolvedCurrency {
  currencyCode: string;
  symbol: string;
  locale: string;
}

const CURRENCY_MAP: Record<string, { symbol: string; locale: string }> = {
  INR: { symbol: '₹', locale: 'en-IN' },
  AED: { symbol: 'AED', locale: 'en-AE' },
  GBP: { symbol: '£', locale: 'en-GB' },
  EUR: { symbol: '€', locale: 'en-IE' },
  SGD: { symbol: 'S$', locale: 'en-SG' },
  USD: { symbol: '$', locale: 'en-US' },
};

export function resolveInstituteCurrency(institute?: Partial<Institute> | null): ResolvedCurrency {
  const code = (institute?.currencyCode || 'INR').toUpperCase();
  const entry = CURRENCY_MAP[code] || CURRENCY_MAP.INR;
  return {
    currencyCode: code,
    symbol: entry.symbol,
    locale: entry.locale,
  };
}

export function formatCurrency(amount: number, currencyCode = 'INR'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const code = (currencyCode || 'INR').toUpperCase();
  const entry = CURRENCY_MAP[code] || CURRENCY_MAP.INR;
  try {
    return new Intl.NumberFormat(entry.locale, {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 0,
    }).format(safeAmount);
  } catch {
    return `${entry.symbol}${Math.round(safeAmount).toLocaleString('en-IN')}`;
  }
}
