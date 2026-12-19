import { describe, expect, it } from 'vitest'
import { checkCash, checkCashStage, checkDeposit, checkSpan, readReply, requestClosingCash } from './closingCash'
import type { EmployeeSummary } from './model'

const employee = (userId: string, cash?: number, span = 0): EmployeeSummary => ({
  userId,
  fullName: null,
  shopId: 'WFW430',
  total: 1000,
  transactions: 3,
  byPaymentMethod:
    cash === undefined
      ? { 'Bank Transfer': 1000 }
      : { Cash: cash, 'SPAN Offline': span, 'Bank Transfer': 1000 - cash - span },
  days: [],
})

describe('checkCash', () => {
  const closing = { byUser: { 'BASEM.ALAWALGY': { cash: 400, span: 200, tabs: null, msap: null, difference: null, closings: 1 } }, unmatched: [] }

  it('matches the login whatever its case, and sets cash and SPAN against CACO together', () => {
    expect(checkCash(employee('Basem.Alawalgy', 470, 200), closing)).toEqual({
      cacoCash: 470,
      cacoSpan: 200,
      cash: 400,
      span: 200,
      tabs: null,
      msap: null,
      difference: -70,
    })
  })

  it('lets a SPAN over the terminal make up cash under it, as the closing itself does', () => {
    expect(checkCash(employee('Basem.Alawalgy', 450, 150), closing).difference).toBe(0)
  })

  it('reads a surplus as a positive difference', () => {
    expect(checkCash(employee('Basem.Alawalgy', 350, 200), closing).difference).toBe(50)
  })

  it('with no closing, says what CACO booked for him as a shortage — unless the branch cash matches', () => {
    expect(checkCash(employee('Ali.Test', 120.5, 30), closing)).toEqual({
      cacoCash: 120.5,
      cacoSpan: 30,
      cash: null,
      span: null,
      tabs: null,
      msap: null,
      difference: -150.5,
    })
    expect(checkCash(employee('Ali.Test', 120.5, 30), closing, true).difference).toBeNull()
    expect(checkCash(employee('Ali.Test'), closing).difference).toBeNull()   // CACO booked him nothing in cash or SPAN
  })

  it('treats an employee with no cash or SPAN in CACO as zero', () => {
    expect(checkCash(employee('Basem.Alawalgy'), closing)).toMatchObject({ cacoCash: 0, cacoSpan: 0, difference: 600 })
  })

  it('counts a closing sent without its SPAN as cash alone', () => {
    const cashOnly = { byUser: { 'BASEM.ALAWALGY': { cash: 400, span: null, tabs: null, msap: null, difference: null, closings: 1 } }, unmatched: [] }
    expect(checkCash(employee('Basem.Alawalgy', 400), cashOnly)).toMatchObject({ span: null, difference: 0 })
  })

  it('takes the TABS recorded at closing off, since its cash is in the closing and not in CACO', () => {
    // 10 November 2026: 129.13 of TABS in the closing read as a 129.13 surplus.
    const withTabs = { byUser: { 'MANSOUR.ALREMY': { cash: 341.5, span: 918.72, tabs: 129.13, msap: null, difference: null, closings: 1 } }, unmatched: [] }
    expect(checkCash(employee('Mansour.Alremy', 212.37, 918.72), withTabs)).toMatchObject({
      tabs: 129.13,
      difference: 0,
    })
  })

  it('still shows a real shortage once TABS is accounted for', () => {
    const withTabs = { byUser: { 'MANSOUR.ALREMY': { cash: 300, span: 918.72, tabs: 129.13, msap: null, difference: null, closings: 1 } }, unmatched: [] }
    expect(checkCash(employee('Mansour.Alremy', 212.37, 918.72), withTabs).difference).toBe(-41.5)
  })
})

describe('the difference from CACO, and the mada reconciliation (14 December 2026)', () => {
  // The owner's call, 14 December 2026: the difference stored in the closing and the BSS typed are not used. Each
  // employee's difference is what he closed with (cash + SPAN) against what CACO books for him.
  const closings = {
    byUser: {
      'BADER.ALTHUBYANI': { cash: 1158, span: 360.26, tabs: 0, msap: 0, difference: -0.35, closings: 1 },
      'MALEK.ALSHAREEF': { cash: 725, span: 505.89, tabs: 0, msap: 75.5, difference: 0, closings: 1 },
      'BASEM.ALAWALGY': { cash: 465, span: 134.36, tabs: null, msap: 0, difference: -56.5, closings: 1 },
    },
    unmatched: [],
  }

  it('sets what he closed with against CACO, whatever the closing itself says (Basem: -145.86, not -56.50)', () => {
    expect(checkCash(employee('Basem.Alawalgy', 536.51, 208.71), closings).difference).toBe(-145.86)
    expect(checkCash(employee('Malek.Alshareef', 990.87, 120.02), closings).difference).toBe(120)
    expect(checkCash(employee('Bader.Althubyani', 1408.35, 110.26), closings).difference).toBe(-0.35)
  })

  it('is zero for every employee once the branch cash matches the deposit', () => {
    expect(checkCash(employee('Basem.Alawalgy', 536.51, 208.71), closings, true).difference).toBe(0)
    expect(checkCash(employee('Ali.Test', 10, 10), closings, true).difference).toBeNull()
    expect(checkCash(employee('Ali.Test', 10, 10), closings).difference).toBe(-20)
  })

  it('carries the MSAP (app) sales recorded at closing, for its own column', () => {
    expect(checkCash(employee('Malek.Alshareef', 0), closings).msap).toBe(75.5)
    expect(checkCash(employee('Ali.Test', 0), closings).msap).toBeNull()
  })

  it('proves the day’s SPAN against the reconciliation, and says by how much it is off', () => {
    const checks = [
      checkCash(employee('Malek.Alshareef', 0), closings),
      checkCash(employee('Bader.Althubyani', 0), closings),
    ]
    expect(checkSpan(checks, 866.15)).toEqual({ closingSpan: 866.15, reconciliation: 866.15, difference: 0 })
    expect(checkSpan(checks, 900).difference).toBe(-33.85)
  })
})

describe('stage one: the branch cash against the deposit', () => {
  const closing = {
    byUser: {
      'A.USER': { cash: 465, span: 100, tabs: null, msap: null, difference: null, closings: 1 },
      'B.USER': { cash: 535, span: 0, tabs: 20, msap: null, difference: null, closings: 1 },
    },
    unmatched: [],
  }
  const staff = [employee('A.User', 480, 100), employee('B.User', 500, 0)]

  it('is settled when the cash matches the deposit, and not otherwise', () => {
    expect(checkCashStage(closing, staff, 1000)).toMatchObject({ closingCash: 1000, deposit: 1000, difference: 0, ok: true, fromDeposit: true })
    expect(checkCashStage(closing, staff, 1100)).toMatchObject({ difference: -100, ok: false })
    expect(checkCashStage(closing, staff, 900)).toMatchObject({ difference: 100, ok: false })
  })

  it('stands CACO’s cash plus the TABS recorded at closing in when no deposit was read', () => {
    // CACO cash 480 + 500 = 980, TABS 20 ⇒ 1000 against the 1000 counted
    expect(checkCashStage(closing, staff, null)).toMatchObject({ deposit: 1000, difference: 0, ok: true, fromDeposit: false })
    expect(checkCashStage(closing, [employee('A.User', 480, 100), employee('B.User', 560, 0)], null).ok).toBe(false)
  })
})

describe('readReply', () => {
  it('ignores other messages and other requests', () => {
    expect(readReply(null, 'a')).toBeUndefined()
    expect(readReply({ type: 'sales-report:final' }, 'a')).toBeUndefined()
    expect(readReply({ type: 'sales-report:closing-cash', id: 'b', byUser: {} }, 'a')).toBeUndefined()
  })

  it('reads a branch that is not switched on as no columns', () => {
    expect(readReply({ type: 'sales-report:closing-cash', id: 'a', byUser: null }, 'a')).toBeNull()
  })

  it('keeps numbers only and upper-cases the logins', () => {
    const reply = readReply(
      {
        type: 'sales-report:closing-cash',
        id: 'a',
        byUser: {
          'basem.alawalgy': { cash: '400.5', span: '120', tabs: '50.25', msap: '30', difference: '-3', closings: 2 },
          'ali.test': { cash: 10 },
          bad: { cash: 'x' },
        },
        unmatched: ['خالد', 7],
      },
      'a',
    )
    expect(reply).toEqual({
      byUser: {
        'BASEM.ALAWALGY': { cash: 400.5, span: 120, tabs: 50.25, msap: 30, difference: -3, unchecked: 0, closings: 2 },
        'ALI.TEST': { cash: 10, span: null, tabs: null, msap: null, difference: null, unchecked: 0, closings: 0 },
      },
      unmatched: ['خالد'],
    })
  })
})

describe('requestClosingCash', () => {
  it('resolves nothing standalone, without a parent to ask', async () => {
    expect(await requestClosingCash({ shopId: 'WFW430', from: '2026-10-18', to: '2026-10-18' })).toBeNull()
  })
})

describe('closings without the BSS total, and the cash proved against the deposit (1 December 2026)', () => {
  // Basem closed with BSS 0: cash 855 + SPAN 1247.85. CACO booked 740.01 + 2077.12 under his login, which is not the
  // money his till took. Set against CACO that read -714.28, while the day's cash matched the deposit exactly.
  const entry = (unchecked: number, difference: number | null = null) => ({
    cash: 855, span: 1247.85, tabs: null, msap: 0, difference, unchecked, closings: 1,
  })
  const caco = employee('Basem.Alawalgy', 740.01, 2077.12)

  it('does not use the BSS-less closing’s stored difference: it is set against CACO like any other', () => {
    const check = checkCash(caco, { byUser: { 'BASEM.ALAWALGY': entry(1) }, unmatched: [] })
    expect(check.difference).toBe(-714.28)
    expect(check.cash).toBe(855)
  })

  it('shows no false shortage when the branch cash matches the deposit (settled)', () => {
    expect(checkCash(caco, { byUser: { 'BASEM.ALAWALGY': entry(1) }, unmatched: [] }, true).difference).toBe(0)
  })

  it('reads the unchecked count from the reply, and none from an older reply', () => {
    const reply = readReply(
      { type: 'sales-report:closing-cash', id: 'a', byUser: { X: { cash: 1, span: 1, difference: null, unchecked: 2, closings: 2 }, Y: { cash: 1, closings: 1 } }, unmatched: [] },
      'a',
    )
    expect(reply?.byUser.X.unchecked).toBe(2)
    expect(reply?.byUser.Y.unchecked).toBe(0)
  })

  it('proves the branch cash once: the employees\' cash against the deposit, whoever rang the sale', () => {
    const closing = {
      byUser: { 'BADER.ALTHUBYANI': { ...entry(1), cash: 2810.5 }, 'BASEM.ALAWALGY': entry(1), 'MALEK.ALSHAREEF': { ...entry(0, 0), cash: 1125 } },
      unmatched: [],
    }
    expect(checkDeposit(closing, 4790.5)).toEqual({ closingCash: 4790.5, deposit: 4790.5, difference: 0 })
  })

  it('reads a real shortage against the deposit, and a surplus', () => {
    const closing = { byUser: { A: { ...entry(0, 0), cash: 900 } }, unmatched: [] }
    expect(checkDeposit(closing, 1000).difference).toBe(-100)
    expect(checkDeposit(closing, 850).difference).toBe(50)
  })
})

describe('the day an employee has no closing (15 December 2026)', () => {
  // The totals card read 0.98 green and «الكاش مطابق»: the closing cash (934.00) was 531.87 short of CACO's cash
  // (1,465.87) because one login never closed, but only the logins with a closing were summed.
  const closing = {
    byUser: {
      'A.USER': { cash: 500, span: 400, tabs: null, msap: null, difference: null, closings: 1 },
      'B.USER': { cash: 434, span: 576.96, tabs: null, msap: null, difference: null, closings: 1 },
    },
    unmatched: [],
  }
  const staff = [employee('A.User', 480, 400), employee('B.User', 453, 449.62), employee('C.User', 532.87, 0)]

  it('says the cash is off even with no deposit read, in the cash CACO booked', () => {
    const stage = checkCashStage(closing, staff, null)
    expect(stage).toMatchObject({ closingCash: 934, deposit: 1465.87, difference: -531.87, ok: false, fromDeposit: false })
  })

  it('shows the login that never closed its CACO total as a shortage, so the totals are not left looking matched', () => {
    const checks = staff.map((e) => checkCash(e, closing))
    expect(checks.map((c) => c.difference)).toEqual([20, 108.34, -532.87])
    expect(checks.reduce((sum, c) => sum + (c.difference ?? 0), 0)).toBeCloseTo(-404.53, 2)
  })
})
