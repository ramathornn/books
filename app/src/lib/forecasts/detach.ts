// Books as a source you pull from, not an owner of the forecast.
//   detachFromBooks  — copy every Books-derived number into ordinary stored
//                      rows, then turn the link off. Nothing on screen changes,
//                      but every cell becomes the user's to edit.
//   pullBooksMonth   — overwrite one month of the stored rows with what Books
//                      has for it, on request.
import 'server-only'
import prisma from '@/lib/prisma'
import { loadScenario } from './server'
import { buildBooksExpenses, buildBooksIncome } from './books'
import { buildMonths } from './months'
import { isFormula } from './formula'
import type { CellValue } from './types'

interface RowWrite {
  section: 'income' | 'expense'
  name: string
  /** Expense rows: category header the row sits under. */
  category?: string
  cells: { monthIndex: number; value: CellValue }[]
}

interface WriteOptions {
  /** Move an existing uncategorized expense row under its Books category. */
  adoptCategory: boolean
  /** Scenario fields to change in the same transaction. */
  scenarioPatch?: { booksLinked?: boolean; ownerPayGlAccountIds?: string[] }
}

const isEmpty = (v: CellValue) => !isFormula(v) && !(Number(v) || 0)

async function writeRows(scenarioId: string, writes: RowWrite[], opts: WriteOptions): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const [rows, categories] = await Promise.all([
      tx.forecastRow.findMany({ where: { scenarioId, section: { in: ['income', 'expense'] } }, select: { id: true, section: true, name: true, sortOrder: true, categoryId: true } }),
      tx.forecastCategory.findMany({ where: { scenarioId }, select: { id: true, name: true, sortOrder: true } }),
    ])
    const rowByKey = new Map(rows.map((r) => [`${r.section}/${r.name}`, r]))
    const catByName = new Map(categories.map((c) => [c.name, c.id]))
    const nextSort = { income: 0, expense: 0 }
    for (const r of rows) nextSort[r.section as 'income' | 'expense'] = Math.max(nextSort[r.section as 'income' | 'expense'], r.sortOrder + 1)
    let nextCatSort = categories.reduce((m, c) => Math.max(m, c.sortOrder + 1), 0)

    const categoryId = async (name: string | undefined): Promise<string | null> => {
      if (!name) return null
      const hit = catByName.get(name)
      if (hit) return hit
      const created = await tx.forecastCategory.create({ data: { scenarioId, name, sortOrder: nextCatSort++ }, select: { id: true } })
      catByName.set(name, created.id)
      return created.id
    }

    let written = 0
    for (const w of writes) {
      if (!w.cells.length) continue
      let row = rowByKey.get(`${w.section}/${w.name}`)
      if (!row) {
        // Books has nothing for this row in these months: no point creating an empty line.
        if (w.cells.every((c) => isEmpty(c.value))) continue
        const catId = w.section === 'expense' ? await categoryId(w.category) : null
        row = await tx.forecastRow.create({
          data: { scenarioId, section: w.section, name: w.name, currency: 'CAD', categoryId: catId, sortOrder: nextSort[w.section]++ },
          select: { id: true, section: true, name: true, sortOrder: true, categoryId: true },
        })
        rowByKey.set(`${w.section}/${w.name}`, row)
      } else if (opts.adoptCategory && w.section === 'expense' && !row.categoryId && w.category) {
        await tx.forecastRow.update({ where: { id: row.id }, data: { categoryId: await categoryId(w.category) } })
      }
      const rowId = row.id
      await tx.forecastCell.deleteMany({ where: { rowId, monthIndex: { in: w.cells.map((c) => c.monthIndex) } } })
      const keep = w.cells.filter((c) => !isEmpty(c.value))
      if (keep.length) {
        await tx.forecastCell.createMany({
          data: keep.map((c) => {
            const formula = isFormula(c.value) ? String(c.value).trim() : null
            return { rowId, monthIndex: c.monthIndex, amount: formula ? 0 : Number(c.value) || 0, formula }
          }),
        })
      }
      written++
    }
    if (opts.scenarioPatch) await tx.forecastScenario.update({ where: { id: scenarioId }, data: opts.scenarioPatch })
    return written
  }, { timeout: 60_000, maxWait: 10_000 })
}

/**
 * Snapshot every Books-derived row (income, expenses, and the personal
 * "From Business" owner-pay row) into stored rows, then switch the link off.
 * Returns the number of rows kept, or null when the scenario does not exist.
 */
export async function detachFromBooks(scenarioId: string): Promise<number | null> {
  const data = await loadScenario(scenarioId, false)
  if (!data) return null
  // The loaded scenario already holds the merged numbers the user sees; Books
  // is only asked again for which category header each expense row sits under.
  const categoryOf = new Map<string, string>()
  if (data.booksLinked) {
    for (const r of (await buildBooksExpenses(data.months)).rows) if (r.category) categoryOf.set(r.name, r.category)
  }
  const writes: RowWrite[] = []
  const collect = (section: 'income' | 'expenses') => {
    for (const name of Object.keys(data.linked[section] ?? {})) {
      if (name.startsWith('_')) continue
      const cells = data[section][name]
      if (!cells) continue
      writes.push({
        section: section === 'income' ? 'income' : 'expense',
        name,
        category: section === 'expenses' ? categoryOf.get(name) : undefined,
        cells: cells.map((value, monthIndex) => ({ monthIndex, value })),
      })
    }
  }
  collect('income')
  collect('expenses')
  return writeRows(scenarioId, writes, { adoptCategory: true, scenarioPatch: { booksLinked: false, ownerPayGlAccountIds: [] } })
}

/**
 * Overwrite one month with what Books has for it: collected and expected
 * invoices, bills, recurring items and categorized spend. Only rows Books
 * knows about are touched; rows the user made up are left alone.
 * Returns the number of rows written, or null when the scenario or month does not exist.
 */
export async function pullBooksMonth(scenarioId: string, monthIndex: number): Promise<number | null> {
  const s = await prisma.forecastScenario.findUnique({ where: { id: scenarioId }, select: { startYear: true, startMonth: true, monthCount: true } })
  if (!s || monthIndex < 0 || monthIndex >= s.monthCount) return null
  const months = buildMonths(s.startYear, s.startMonth, s.monthCount)
  const [inc, exp] = await Promise.all([buildBooksIncome(months), buildBooksExpenses(months)])
  // The same name can appear under two Books groups (a vendor with both a bill
  // and a recurring item); a forecast row name is unique, so add them together.
  const byKey = new Map<string, RowWrite>()
  for (const r of [...inc.rows, ...exp.rows]) {
    const section = r.section === 'income' ? 'income' : 'expense'
    const key = `${section}/${r.name}`
    const amount = Number(r.cells[monthIndex]) || 0
    const hit = byKey.get(key)
    if (hit) hit.cells[0].value = Math.round(((Number(hit.cells[0].value) || 0) + amount) * 100) / 100
    else byKey.set(key, { section, name: r.name, category: r.category, cells: [{ monthIndex, value: amount }] })
  }
  return writeRows(scenarioId, [...byKey.values()], { adoptCategory: false })
}
