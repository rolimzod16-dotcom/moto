// Daily rates in EUR. An empty tier shows "on request"; 22+ days is always a special quotation.
export type RentalRates = {
  upTo7: number | null;
  days8To14: number | null;
  days15To21: number | null;
};

export const rentalTiers = [
  { key: "upTo7", en: "1–7 days", ru: "1–7 дней" },
  { key: "days8To14", en: "8–14 days", ru: "8–14 дней" },
  { key: "days15To21", en: "15–21 days", ru: "15–21 день" },
  { key: "days22Plus", en: "22+ days", ru: "от 22 дней" },
] as const;

export type RentalTierKey = (typeof rentalTiers)[number]["key"];

export const crf300lRentalRates: RentalRates = {
  upTo7: 120,
  days8To14: 110,
  days15To21: 100,
};

export function getRentalRateTier(days: number): RentalTierKey | null {
  if (!Number.isInteger(days) || days < 1) return null;
  if (days <= 7) return "upTo7";
  if (days <= 14) return "days8To14";
  if (days <= 21) return "days15To21";
  return "days22Plus";
}

export function rentalTierRate(rates: RentalRates, tier: RentalTierKey) {
  return tier === "days22Plus" ? null : rates[tier];
}

export function rentalTierLabel(rates: RentalRates, tier: RentalTierKey, ru: boolean) {
  if (tier === "days22Plus") return ru ? "Индивидуальный расчёт" : "Special quotation";
  const rate = rates[tier];
  return rate == null ? (ru ? "По запросу" : "On request") : `€${rate}`;
}

export function hasRentalRate(rates: RentalRates) {
  return rates.upTo7 != null || rates.days8To14 != null || rates.days15To21 != null;
}

function sameRentalRates(a: RentalRates, b: RentalRates) {
  return a.upTo7 === b.upTo7 && a.days8To14 === b.days8To14 && a.days15To21 === b.days15To21;
}

export function sharedRentalRates(all: RentalRates[]): RentalRates {
  const empty: RentalRates = { upTo7: null, days8To14: null, days15To21: null };
  const priced = all.filter(hasRentalRate);
  if (!priced.length) return empty;
  const first = priced[0];
  return priced.every((item) => sameRentalRates(item, first)) ? first : empty;
}

export function dailyFromLabel(rates: RentalRates, ru: boolean) {
  const amounts = [rates.upTo7, rates.days8To14, rates.days15To21].filter((amount): amount is number => amount != null);
  if (!amounts.length) {
    return ru ? "Ставка зависит от срока · по запросу" : "Daily rate depends on duration · on request";
  }
  const from = Math.min(...amounts);
  return ru ? `от €${from} / день` : `from €${from} / day`;
}

// A CRF300L-class bike rents for far more than this in Central Asia; anything lower is a draft or a typo
// in the admin, so the public site shows "on request" until a real rate is entered.
export const MIN_PUBLIC_DAILY_RATE = 20;

export function publicRentalRates(rates: RentalRates): RentalRates {
  const keep = (amount: number | null) => (amount != null && amount >= MIN_PUBLIC_DAILY_RATE ? amount : null);
  return { upTo7: keep(rates.upTo7), days8To14: keep(rates.days8To14), days15To21: keep(rates.days15To21) };
}
