import type { TabsReport } from './sources/tabs'
import { checkTabsShop } from './tabsShop'

/** A TABS export and the file it came from. */
export interface TabsFile {
  fileName: string
  report: TabsReport
}

export interface TabsCollected {
  /** The TABS figures to count: the files added up, or `undefined` when none counts. */
  tabs: TabsReport | undefined
  /** Red messages: a file pulled for another warehouse is left out of the sum. */
  errors: string[]
  /** What was done with more than one file, said in so many words. */
  notes: string[]
  /** A TABS file was uploaded but turned away — «not uploaded» would contradict the red message. */
  rejected: boolean
}

const EPSILON = 0.005
const same = (a: number, b: number) => Math.abs(a - b) < EPSILON

const totalsMatch = (a: TabsReport, b: TabsReport) =>
  same(a.totals.billPayment, b.totals.billPayment) &&
  same(a.totals.ordering, b.totals.ordering) &&
  same(a.totals.cashCollection, b.totals.cashCollection)

const sameUsers = (a: TabsReport, b: TabsReport) =>
  a.userIds.length > 0 &&
  a.userIds.length === b.userIds.length &&
  [...a.userIds].sort().every((id, i) => id === [...b.userIds].sort()[i])

const label = (report: TabsReport) =>
  report.userIds.length > 0 ? `المستخدم ${report.userIds.join('، ')}` : 'بلا مستخدم مقروء'

/**
 * More than one TABS file is normal — a day can have a file per TABS user. The
 * rule (the owner's, 30 November 2026):
 *
 *  - the same user(s) with the same figures is one report pulled twice, even
 *    when the bytes differ: it is counted once and the operator is told;
 *  - different users, or the same user with different figures: different
 *    money, so the figures are added up.
 *
 * A file with no readable `User Id:` has nothing to compare users by, so it is
 * judged on its figures and warehouse alone: equal to another such file is the
 * same report, otherwise it adds.
 */
export function mergeTabs(files: readonly TabsFile[]): { tabs: TabsReport | undefined; notes: string[] } {
  const kept: TabsFile[] = []
  const notes: string[] = []

  for (const file of files) {
    const twin = kept.find(
      (other) =>
        totalsMatch(other.report, file.report) &&
        (sameUsers(other.report, file.report) ||
          (other.report.userIds.length === 0 &&
            file.report.userIds.length === 0 &&
            (other.report.warehouse ?? '') === (file.report.warehouse ?? ''))),
    )
    if (twin !== undefined) {
      notes.push(
        `«${file.fileName}» هو نفس تقرير TABS «${twin.fileName}» (${label(file.report)} ونفس الأرقام) — حُسب مرة واحدة.`,
      )
      continue
    }
    const sameUser = kept.find((other) => sameUsers(other.report, file.report))
    if (sameUser !== undefined) {
      notes.push(
        `«${file.fileName}» و«${sameUser.fileName}» لنفس المستخدم (${file.report.userIds.join('، ')}) بأرقام مختلفة — جُمعا. ` +
          'إن كان أحدهما سحبًا محدَّثًا للآخر فاحذف الأقدم منهما.',
      )
    }
    kept.push(file)
  }

  if (kept.length === 0) return { tabs: undefined, notes }
  if (kept.length === 1) return { tabs: kept[0].report, notes }

  const dates = kept.map((f) => f.report.generatedOn).filter((d): d is Date => d !== null)
  const merged: TabsReport = {
    totals: {
      billPayment: kept.reduce((sum, f) => sum + f.report.totals.billPayment, 0),
      ordering: kept.reduce((sum, f) => sum + f.report.totals.ordering, 0),
      cashCollection: kept.reduce((sum, f) => sum + f.report.totals.cashCollection, 0),
    },
    warehouse: kept.find((f) => f.report.warehouse)?.report.warehouse ?? null,
    generatedOn: dates.length > 0 ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null,
    userIds: [...new Set(kept.flatMap((f) => f.report.userIds))],
    sectionsFound: [...new Set(kept.flatMap((f) => f.report.sectionsFound))],
  }
  notes.push(
    `جُمعت ${kept.length} ملفات TABS في أرقام واحدة (${kept.map((f) => `«${f.fileName}» — ${label(f.report)}`).join('؛ ')}): ` +
      `Bill Payment ${merged.totals.billPayment.toFixed(2)}، Ordering ${merged.totals.ordering.toFixed(2)}، ` +
      `Cash ${merged.totals.cashCollection.toFixed(2)}.`,
  )
  return { tabs: merged, notes }
}

/**
 * Every TABS file of the day: each checked against the report's shop on its
 * own (one pulled for another warehouse is left out, the rest still count),
 * then the rest merged by `mergeTabs`.
 */
export function collectTabs(files: readonly TabsFile[], shopId: string | null | undefined): TabsCollected {
  const errors: string[] = []
  const accepted: TabsFile[] = []
  for (const file of files) {
    const check = checkTabsShop(file.report, shopId)
    if (check.ok) accepted.push(file)
    else errors.push(files.length > 1 ? `«${file.fileName}»: ${check.error}` : check.error!)
  }
  const { tabs, notes } = mergeTabs(accepted)
  return { tabs, errors, notes, rejected: errors.length > 0 }
}
