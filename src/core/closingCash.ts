import type { EmployeeSummary } from './model'

/**
 * The cash each employee recorded when closing their shift, as the control
 * center holds it. The report has no server of its own: inside the control
 * center it asks the frame's parent, which answers for the branches it has
 * switched on; standalone there is no parent and the columns never appear.
 */
export interface ClosingCash {
  /** Keyed by the login (the CACO user id), upper-cased. */
  byUser: Record<
    string,
    {
      cash: number
      span: number | null
      /**
       * TABS recorded at closing. The closing's cash holds TABS money too, and
       * CACO does not, so without it every TABS sale reads as a surplus
       * (10 November 2026: 129.13 on one employee). `null` from a control
       * center that does not send it yet.
       */
      tabs: number | null
      /** MSAP (app) sales recorded at closing; `null` from a control center that does not send it. */
      msap: number | null
      /**
       * The closing's own difference (actual cash − required cash), as the
       * employee saw it when closing. The owner's call (11 November 2026): the
       * check is the closing itself and the day's mada reconciliation, not
       * CACO. `null` from a control center that does not send it yet.
       */
      difference: number | null
      /**
       * Closings saved without the BSS total (it reads 0), so they have no
       * difference of their own to trust: the form reports the whole day as a
       * surplus. They are left out of `difference`, and the report must not
       * stand CACO in for it — CACO books a sale under the login that rang it,
       * which is not always the till that took the money (1 December 2026:
       * -714.28 on one employee while the day's cash matched the deposit).
       * Their cash is proved once for the branch, against the deposit.
       */
      unchecked?: number
      closings: number
    }
  >
  /** Closings in the range that could not be tied to a login, by the name typed. */
  unmatched: string[]
}

/** The payment method CACO records cash under. */
export const CASH_METHOD = 'Cash'
/** And the card terminal (SPAN) under. */
export const SPAN_METHOD = 'SPAN Offline'

const REQUEST = 'sales-report:closing-cash?'
const REPLY = 'sales-report:closing-cash'

export interface CashCheck {
  /** Cash and SPAN in CACO for the employee. */
  cacoCash: number
  cacoSpan: number
  /** Cash recorded at closing; `null` when no closing was recorded. */
  cash: number | null
  /** SPAN recorded at closing; `null` when no closing was recorded, or it was not sent. */
  span: number | null
  /** TABS recorded at closing; `null` when no closing was recorded, or it was not sent. */
  tabs: number | null
  /** MSAP (app) sales recorded at closing; `null` when no closing was recorded, or it was not sent. */
  msap: number | null
  /**
   * The closing's own difference: below zero is a shortage. `null` when no
   * closing was recorded, or when every closing lacked its BSS total
   * (`unchecked`). From a control center that does not send either, the older
   * sum against CACO stands in.
   */
  difference: number | null
}

const round2 = (value: number) => Math.round(value * 100) / 100

/**
 * The difference per employee (the owner's call, 14 December 2026 — it replaces the 11 November one that took it
 * from the closing itself): cash is checked first, for the branch, against the deposit. When it matches, every
 * difference is zero and nothing else is looked at (`settled`). When it does not, each employee's difference is
 * what he closed with (cash + SPAN) against what CACO books for him — which is also his BSS corrected, so the BSS he
 * typed and the difference stored in his closing are not used at all.
 */
export function checkCash(employee: EmployeeSummary, closing: ClosingCash, settled = false): CashCheck {
  const cacoCash = employee.byPaymentMethod[CASH_METHOD] ?? 0
  const cacoSpan = employee.byPaymentMethod[SPAN_METHOD] ?? 0
  const entry = closing.byUser[employee.userId.trim().toUpperCase()]
  const cash = entry ? round2(entry.cash) : null
  const span = entry && entry.span !== null ? round2(entry.span) : null
  const tabs = entry && entry.tabs !== null && entry.tabs !== undefined ? round2(entry.tabs) : null
  const msap = entry && entry.msap !== null && entry.msap !== undefined ? round2(entry.msap) : null
  return {
    cacoCash,
    cacoSpan,
    cash,
    span,
    tabs,
    msap,
    // `|| 0`: a match can round to -0, which would print as «-0.00». With no closing, nothing was counted against what
    // CACO booked for him (15 December 2026) — unless the branch cash matches, or CACO booked him nothing in cash or SPAN.
    difference: !entry
      ? settled || cacoCash + cacoSpan === 0 ? null : round2(-(cacoCash + cacoSpan)) || 0
      : settled ? 0 : round2((cash ?? 0) + (span ?? 0) - cacoCash - cacoSpan - (tabs ?? 0)) || 0,
  }
}

/** The reply as sent, or `null` when it is not one: a malformed answer shows no columns. */
export function readReply(data: unknown, id: string): ClosingCash | null | undefined {
  if (!data || typeof data !== 'object') return undefined
  const message = data as Record<string, unknown>
  if (message.type !== REPLY || message.id !== id) return undefined
  if (!message.byUser || typeof message.byUser !== 'object') return null
  const byUser: ClosingCash['byUser'] = {}
  for (const [user, value] of Object.entries(message.byUser as Record<string, unknown>)) {
    const entry = value as
      | { cash?: unknown; span?: unknown; tabs?: unknown; msap?: unknown; difference?: unknown; unchecked?: unknown; closings?: unknown }
      | null
    const cash = Number(entry?.cash)
    if (!Number.isFinite(cash)) continue
    const span = entry?.span === null || entry?.span === undefined ? null : Number(entry.span)
    const tabs = entry?.tabs === null || entry?.tabs === undefined ? null : Number(entry.tabs)
    const msap = entry?.msap === null || entry?.msap === undefined ? null : Number(entry.msap)
    const difference =
      entry?.difference === null || entry?.difference === undefined ? null : Number(entry.difference)
    byUser[user.trim().toUpperCase()] = {
      cash,
      span: span !== null && Number.isFinite(span) ? span : null,
      tabs: tabs !== null && Number.isFinite(tabs) ? tabs : null,
      msap: msap !== null && Number.isFinite(msap) ? msap : null,
      difference: difference !== null && Number.isFinite(difference) ? difference : null,
      unchecked: Math.max(0, Number(entry?.unchecked) || 0),
      closings: Math.max(0, Number(entry?.closings) || 0),
    }
  }
  const unmatched = Array.isArray(message.unmatched)
    ? message.unmatched.filter((name): name is string => typeof name === 'string').slice(0, 20)
    : []
  return { byUser, unmatched }
}

/**
 * Asks the control center for the closings of `shopId` between two dates
 * (`YYYY-MM-DD`, inclusive). Resolves `null` standalone, for a branch the
 * control center has not switched on, or when no answer comes.
 */
export function requestClosingCash(
  query: { shopId: string | null; from: string; to: string },
  timeoutMs = 10000,
): Promise<ClosingCash | null> {
  if (typeof window === 'undefined' || window.parent === window || !query.shopId) {
    return Promise.resolve(null)
  }
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return new Promise((resolve) => {
    const done = (value: ClosingCash | null) => {
      window.removeEventListener('message', onMessage)
      clearTimeout(timer)
      resolve(value)
    }
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent || event.origin !== window.location.origin) return
      const reply = readReply(event.data, id)
      if (reply !== undefined) done(reply)
    }
    const timer = setTimeout(() => done(null), timeoutMs)
    window.addEventListener('message', onMessage)
    try {
      window.parent.postMessage({ type: REQUEST, id, ...query }, window.location.origin)
    } catch {
      done(null)
    }
  })
}

/**
 * The day's SPAN, checked once for the branch: what the employees recorded
 * at closing against the mada reconciliation (mada + Visa + MasterCard). The
 * terminal closes one slip for the whole branch, so this is where SPAN is
 * proved — not against CACO, which can miss a payment or carry a cancelled one.
 */
export interface SpanCheck {
  closingSpan: number
  reconciliation: number
  /** Closing SPAN − reconciliation: zero when they agree. */
  difference: number
}

export function checkSpan(checks: readonly CashCheck[], reconciliation: number): SpanCheck {
  const closingSpan = round2(checks.reduce((sum, check) => sum + (check.span ?? 0), 0))
  return {
    closingSpan,
    reconciliation: round2(reconciliation),
    difference: round2(closingSpan - reconciliation) || 0,
  }
}

/**
 * The day's cash, checked once for the branch like SPAN: the cash the
 * employees counted at closing against the deposit the report works out
 * (sales less cards). A shortage is only ever read here — a till that rang
 * another login's sale is not a shortage, the missing money is.
 */
export interface DepositCheck {
  closingCash: number
  deposit: number
  /** Closing cash − deposit: below zero is a shortage. */
  difference: number
}

export function checkDeposit(closing: ClosingCash, deposit: number): DepositCheck {
  const closingCash = round2(Object.values(closing.byUser).reduce((sum, entry) => sum + entry.cash, 0))
  return {
    closingCash,
    deposit: round2(deposit),
    difference: round2(closingCash - deposit) || 0,
  }
}

/**
 * Stage one, for the branch: the cash the employees counted against the deposit the report works out. With no
 * deposit (the total report was not read) CACO's cash plus the TABS recorded at closing stands in. `ok`: nothing is
 * short or over, so nothing more is looked at.
 */
export interface CashStage extends DepositCheck {
  ok: boolean
  /** The deposit was read from the report; otherwise CACO's cash (plus TABS) stood in for it. */
  fromDeposit: boolean
}

export function checkCashStage(closing: ClosingCash, employees: readonly EmployeeSummary[], deposit: number | null): CashStage {
  const expected =
    deposit !== null
      ? deposit
      : employees.reduce((sum, employee) => sum + (employee.byPaymentMethod[CASH_METHOD] ?? 0), 0) +
        Object.values(closing.byUser).reduce((sum, entry) => sum + (entry.tabs ?? 0), 0)
  const stage = checkDeposit(closing, expected)
  return { ...stage, ok: Math.abs(stage.difference) < 0.005, fromDeposit: deposit !== null }
}
