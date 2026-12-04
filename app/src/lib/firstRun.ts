/**
 * First-run defaults for a brand-new set of books: a general small-business chart of
 * accounts, the Canadian GST tax codes, and one bank account to start with.
 *
 * Used by the desktop edition's setup screen. Every step is "create if missing", so it
 * is safe to run again and never overwrites an account the user has changed.
 */
import prisma from '@/lib/prisma'

interface DefaultAccount {
  number: string
  name: string
  accountClass: 'asset' | 'liability' | 'equity' | 'income' | 'expense'
  subclass: string
  detailType: string
  reconcilable?: boolean
}

export const DEFAULT_CHART: DefaultAccount[] = [
  { number: '1000', name: 'Business Chequing', accountClass: 'asset', subclass: 'Bank', detailType: 'Chequing', reconcilable: true },
  { number: '1050', name: 'Business Savings', accountClass: 'asset', subclass: 'Bank', detailType: 'Savings', reconcilable: true },
  { number: '1200', name: 'Accounts Receivable', accountClass: 'asset', subclass: 'Accounts Receivable', detailType: 'Accounts receivable (A/R)' },
  { number: '1250', name: 'GST/HST Receivable (ITCs)', accountClass: 'asset', subclass: 'Current Assets', detailType: 'Current assets' },
  { number: '1300', name: 'Prepaid Expenses', accountClass: 'asset', subclass: 'Current Assets', detailType: 'Prepaid expenses' },
  { number: '1500', name: 'Computer Equipment', accountClass: 'asset', subclass: 'Property, Plant and Equipment', detailType: 'Machinery and equipment' },
  { number: '1510', name: 'Furniture and Fixtures', accountClass: 'asset', subclass: 'Property, Plant and Equipment', detailType: 'Furniture and fixtures' },
  { number: '1600', name: 'Accumulated Depreciation', accountClass: 'asset', subclass: 'Property, Plant and Equipment', detailType: 'Accumulated Depreciation' },
  { number: '2000', name: 'Accounts Payable', accountClass: 'liability', subclass: 'Accounts Payable', detailType: 'Accounts Payable' },
  { number: '2315', name: 'GST/HST Payable', accountClass: 'liability', subclass: 'Other Current Liabilities', detailType: 'GST/HST Payable' },
  { number: '2316', name: 'GST/HST Suspense', accountClass: 'liability', subclass: 'Other Current Liabilities', detailType: 'GST/HST Suspense' },
  { number: '2400', name: 'Business Credit Card', accountClass: 'liability', subclass: 'Credit Card', detailType: 'Credit Card', reconcilable: true },
  { number: '2500', name: 'Corporate Income Tax Payable', accountClass: 'liability', subclass: 'Other Current Liabilities', detailType: 'Income tax payable' },
  { number: '2700', name: 'Shareholder Loan', accountClass: 'liability', subclass: 'Other Current Liabilities', detailType: 'Short term borrowings from related parties' },
  { number: '3000', name: 'Common Shares', accountClass: 'equity', subclass: 'Equity', detailType: 'Share capital' },
  { number: '3300', name: 'Dividends Declared', accountClass: 'equity', subclass: 'Equity', detailType: 'Equity' },
  { number: '3900', name: 'Retained Earnings', accountClass: 'equity', subclass: 'Equity', detailType: 'Retained Earnings' },
  { number: '4000', name: 'Sales', accountClass: 'income', subclass: 'Income', detailType: 'Service/fee income' },
  { number: '4100', name: 'Other Revenue', accountClass: 'income', subclass: 'Income', detailType: 'Service/fee income' },
  { number: '4900', name: 'Interest Income', accountClass: 'income', subclass: 'Other Income', detailType: 'Other Income' },
  { number: '499', name: 'Realized Currency Gains', accountClass: 'income', subclass: 'Other Income', detailType: 'Other Income' },
  { number: '4995', name: 'Unrealized Currency Gains', accountClass: 'income', subclass: 'Other Income', detailType: 'Unrealized Currency Gains' },
  { number: '5000', name: 'Subcontractors', accountClass: 'expense', subclass: 'Cost of Goods Sold', detailType: 'Cost of labour' },
  { number: '6000', name: 'Software Subscriptions', accountClass: 'expense', subclass: 'Operating Expenses', detailType: 'Office/general administrative expenses' },
  { number: '6100', name: 'Advertising and Marketing', accountClass: 'expense', subclass: 'Operating Expenses', detailType: 'Advertising/promotional' },
  { number: '6200', name: 'Insurance', accountClass: 'expense', subclass: 'Operating Expenses', detailType: 'Insurance' },
  { number: '6300', name: 'Meals and Entertainment', accountClass: 'expense', subclass: 'Operating Expenses', detailType: 'Meals and entertainment' },
  { number: '6400', name: 'Office Supplies', accountClass: 'expense', subclass: 'Operating Expenses', detailType: 'Supplies' },
  { number: '6500', name: 'Professional Fees', accountClass: 'expense', subclass: 'Operating Expenses', detailType: 'Legal and professional fees' },
  { number: '6600', name: 'Rent', accountClass: 'expense', subclass: 'Operating Expenses', detailType: 'Rent or lease of buildings' },
  { number: '6650', name: 'Interest Expense', accountClass: 'expense', subclass: 'Operating Expenses', detailType: 'Interest paid' },
  { number: '6660', name: 'Fines and Penalties (non-deductible)', accountClass: 'expense', subclass: 'Operating Expenses', detailType: 'Penalties and settlements' },
  { number: '6700', name: 'Telephone and Internet', accountClass: 'expense', subclass: 'Operating Expenses', detailType: 'Utilities' },
  { number: '6750', name: 'Travel', accountClass: 'expense', subclass: 'Operating Expenses', detailType: 'Travel expenses' },
  { number: '6800', name: 'Bank Fees', accountClass: 'expense', subclass: 'Operating Expenses', detailType: 'Bank charges' },
  { number: '6900', name: 'Depreciation', accountClass: 'expense', subclass: 'Operating Expenses', detailType: 'Depreciation' },
]

interface DefaultTaxCode {
  code: string
  name: string
  description: string
  ratePercent: number
  appliesTo: 'sale' | 'purchase' | 'both'
  isReportable: boolean
  isRecoverable: boolean
  deductiblePct: number
  payable?: string
  receivable?: string
}

const DEFAULT_TAX_CODES: DefaultTaxCode[] = [
  { code: 'GST_INCOME', name: 'GST on Income', description: 'GST 5% collected on Canadian sales', ratePercent: 5, appliesTo: 'sale', isReportable: true, isRecoverable: true, deductiblePct: 100, payable: '2315' },
  { code: 'GST_EXPENSE', name: 'GST on Expenses', description: 'GST 5% paid on purchases (full input tax credit)', ratePercent: 5, appliesTo: 'purchase', isReportable: true, isRecoverable: true, deductiblePct: 100, receivable: '1250' },
  { code: 'MEALS_50', name: 'GST on Meals (50%)', description: 'GST 5% on meals and entertainment, half recoverable', ratePercent: 5, appliesTo: 'purchase', isReportable: true, isRecoverable: true, deductiblePct: 50, receivable: '1250' },
  { code: 'ZERO_RATED', name: 'Zero-rated', description: 'Taxable at 0% (for example, exports)', ratePercent: 0, appliesTo: 'both', isReportable: true, isRecoverable: false, deductiblePct: 100 },
  { code: 'EXEMPT', name: 'Exempt', description: 'Exempt supplies', ratePercent: 0, appliesTo: 'both', isReportable: true, isRecoverable: false, deductiblePct: 100 },
  { code: 'OUT_OF_SCOPE', name: 'Out of Scope', description: 'Not subject to GST', ratePercent: 0, appliesTo: 'both', isReportable: false, isRecoverable: false, deductiblePct: 100 },
]

export async function seedDefaultBooks(): Promise<{ accounts: number; taxCodes: number }> {
  let accounts = 0
  let order = 0
  for (const a of DEFAULT_CHART) {
    order += 1
    const existing = await prisma.gLAccount.findUnique({ where: { accountNumber: a.number } })
    if (existing) continue
    await prisma.gLAccount.create({
      data: {
        accountNumber: a.number,
        accountName: a.name,
        accountClass: a.accountClass,
        accountSubclass: a.subclass,
        detailType: a.detailType,
        currency: 'CAD',
        isReconcilable: !!a.reconcilable,
        sortOrder: order,
      },
    })
    accounts += 1
  }

  const byNumber = async (n?: string) =>
    n ? (await prisma.gLAccount.findUnique({ where: { accountNumber: n } }))?.id ?? null : null

  let taxCodes = 0
  for (const t of DEFAULT_TAX_CODES) {
    const existing = await prisma.taxCode.findUnique({ where: { code: t.code } })
    if (existing) continue
    await prisma.taxCode.create({
      data: {
        code: t.code,
        name: t.name,
        description: t.description,
        rate: t.ratePercent / 100,
        appliesTo: t.appliesTo,
        isReportable: t.isReportable,
        isRecoverable: t.isRecoverable,
        deductiblePct: t.deductiblePct,
        payableAccountId: await byNumber(t.payable),
        receivableAccountId: await byNumber(t.receivable),
      },
    })
    taxCodes += 1
  }

  // One bank account, one savings account and one card, so Banking has somewhere to import into.
  const banks = [
    { gl: '1000', bankName: 'Business Chequing', accountType: 'chequing', sortOrder: 1 },
    { gl: '1050', bankName: 'Business Savings', accountType: 'savings', sortOrder: 2 },
    { gl: '2400', bankName: 'Business Credit Card', accountType: 'credit_card', sortOrder: 3 },
  ]
  for (const b of banks) {
    const glId = await byNumber(b.gl)
    if (!glId) continue
    const existing = await prisma.bankAccount.findUnique({ where: { glAccountId: glId } })
    if (existing) continue
    await prisma.bankAccount.create({
      data: { glAccountId: glId, bankName: b.bankName, accountNumberMasked: '', accountType: b.accountType, sortOrder: b.sortOrder },
    })
  }

  // Point the company at the accounts the rest of the app looks up by setting.
  const settings = await prisma.companySettings.findUnique({ where: { id: 'singleton' } })
  if (settings) {
    await prisma.companySettings.update({
      where: { id: 'singleton' },
      data: {
        defaultSalesAccountId: settings.defaultSalesAccountId ?? (await byNumber('4000')),
        defaultGstPayableAccountId: settings.defaultGstPayableAccountId ?? (await byNumber('2315')),
        realizedFxAccountId: settings.realizedFxAccountId ?? (await byNumber('499')),
        dividendsDeclaredAccountId: settings.dividendsDeclaredAccountId ?? (await byNumber('3300')),
        subcontractorExpenseAccountId: settings.subcontractorExpenseAccountId ?? (await byNumber('5000')),
        nonDeductibleExpenseAccountId: settings.nonDeductibleExpenseAccountId ?? (await byNumber('6660')),
        defaultItcReceivableAccountId: settings.defaultItcReceivableAccountId ?? (await byNumber('1250')),
      },
    })
  }

  return { accounts, taxCodes }
}
