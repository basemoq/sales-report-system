import { describe, expect, it } from 'vitest'
import type { TabsReport } from './sources/tabs'
import { collectTabs, mergeTabs, type TabsFile } from './tabsMerge'

const file = (
  fileName: string,
  userIds: string[],
  totals: [number, number, number],
  warehouse: string | null = 'WFW430',
): TabsFile => ({
  fileName,
  report: {
    totals: { billPayment: totals[0], ordering: totals[1], cashCollection: totals[2] },
    warehouse,
    generatedOn: null,
    userIds,
    sectionsFound: [],
  } satisfies TabsReport,
})

describe('mergeTabs', () => {
  it('counts one file as it is', () => {
    const { tabs, notes } = mergeTabs([file('a.pdf', ['SW1'], [100, 10, 5])])
    expect(tabs?.totals).toEqual({ billPayment: 100, ordering: 10, cashCollection: 5 })
    expect(notes).toEqual([])
  })

  it('adds up two files of different users', () => {
    const { tabs, notes } = mergeTabs([file('a.pdf', ['SW1'], [100, 10, 5]), file('b.pdf', ['SW2'], [50, 0, 20])])
    expect(tabs?.totals).toEqual({ billPayment: 150, ordering: 10, cashCollection: 25 })
    expect(tabs?.userIds).toEqual(['SW1', 'SW2'])
    expect(notes.join(' ')).toContain('جُمعت 2 ملفات TABS')
  })

  it('adds up different users even when their figures happen to be equal', () => {
    const { tabs } = mergeTabs([file('a.pdf', ['SW1'], [100, 10, 5]), file('b.pdf', ['SW2'], [100, 10, 5])])
    expect(tabs?.totals.billPayment).toBe(200)
  })

  it('counts the same user with the same figures once, and says why', () => {
    const { tabs, notes } = mergeTabs([
      file('first.pdf', ['SW1'], [100, 10, 5]),
      file('second.pdf', ['SW1'], [100, 10, 5]),
    ])
    expect(tabs?.totals).toEqual({ billPayment: 100, ordering: 10, cashCollection: 5 })
    expect(notes).toHaveLength(1)
    expect(notes[0]).toContain('نفس تقرير TABS')
    expect(notes[0]).toContain('SW1')
  })

  it('adds up the same user with different figures, and warns it may be a refreshed pull', () => {
    const { tabs, notes } = mergeTabs([
      file('morning.pdf', ['SW1'], [100, 10, 5]),
      file('evening.pdf', ['SW1'], [160, 10, 5]),
    ])
    expect(tabs?.totals.billPayment).toBe(260)
    expect(notes.join(' ')).toContain('أرقام مختلفة')
    expect(notes.join(' ')).toContain('سحبًا محدَّثًا')
  })

  it('judges files with no readable user on figures and warehouse', () => {
    const same = mergeTabs([file('a.pdf', [], [100, 10, 5]), file('b.pdf', [], [100, 10, 5])])
    expect(same.tabs?.totals.billPayment).toBe(100)
    const differ = mergeTabs([file('a.pdf', [], [100, 10, 5]), file('b.pdf', [], [30, 0, 0])])
    expect(differ.tabs?.totals.billPayment).toBe(130)
  })

  it('compares the set of users, whatever their order', () => {
    const { tabs } = mergeTabs([file('a.pdf', ['SW1', 'SW2'], [100, 0, 0]), file('b.pdf', ['SW2', 'SW1'], [100, 0, 0])])
    expect(tabs?.totals.billPayment).toBe(100)
  })

  it('three files: a repeat is dropped and the other adds', () => {
    const { tabs } = mergeTabs([
      file('a.pdf', ['SW1'], [100, 0, 0]),
      file('a-again.pdf', ['SW1'], [100, 0, 0]),
      file('b.pdf', ['SW2'], [40, 0, 0]),
    ])
    expect(tabs?.totals.billPayment).toBe(140)
  })

  it('has nothing to count with no file', () => {
    expect(mergeTabs([]).tabs).toBeUndefined()
  })
})

describe('collectTabs', () => {
  it('leaves out only the file pulled for another warehouse', () => {
    const result = collectTabs(
      [file('mine.pdf', ['SW1'], [100, 0, 0], 'WFW430'), file('other.pdf', ['SW9'], [900, 0, 0], 'WFW499')],
      'WFW430',
    )
    expect(result.tabs?.totals.billPayment).toBe(100)
    expect(result.rejected).toBe(true)
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toContain('other.pdf')
    expect(result.errors[0]).toContain('WFW499')
  })

  it('a single wrong-warehouse file counts nothing and is rejected', () => {
    const result = collectTabs([file('other.pdf', ['SW9'], [900, 0, 0], 'WFW499')], 'WFW430')
    expect(result.tabs).toBeUndefined()
    expect(result.rejected).toBe(true)
  })

  it('does not reject when nothing was uploaded', () => {
    const result = collectTabs([], 'WFW430')
    expect(result.tabs).toBeUndefined()
    expect(result.rejected).toBe(false)
  })
})
