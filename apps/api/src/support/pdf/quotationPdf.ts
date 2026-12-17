import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { amountInWords, Format, Money } from '@company/shared';

import type { Content, createPdf, setFonts } from 'pdfmake';

import type { Customer } from '../../db/schema/customers.js';
import type { CompanySettings } from '../../db/schema/settings.js';
import type { QuotationDetail } from '../../modules/quotations/queries.js';

const require = createRequire(import.meta.url);
const pdfMake = require('pdfmake') as {
  createPdf: typeof createPdf;
  setFonts: typeof setFonts;
};
type PdfContent = Content;
type DocDefinition = Parameters<typeof createPdf>[0];

const fontsDir = fileURLToPath(new URL('../../../assets/fonts', import.meta.url));
const logosDir = fileURLToPath(new URL('../../../uploads/logos', import.meta.url));

let fontsConfigured = false;
function configureFonts(): void {
  if (fontsConfigured) return;
  pdfMake.setFonts({
    Inter: {
      normal: path.join(fontsDir, 'Inter-Regular.ttf'),
      bold: path.join(fontsDir, 'Inter-Medium.ttf'),
      italics: path.join(fontsDir, 'Inter-Italic.ttf'),
      bolditalics: path.join(fontsDir, 'Inter-MediumItalic.ttf'),
    },
  });
  fontsConfigured = true;
}

export interface QuotationPdfInput {
  quotation: QuotationDetail;
  lines: QuotationDetail['lines'];
  settings: CompanySettings;
  customer: Customer;
  watermark: boolean;
}

function formatPlaceOfSupply(detail: QuotationDetail): string {
  if (!detail.placeOfSupplyStateCode) return 'Not set';
  const name = detail.placeOfSupplyStateName
    ? `${detail.placeOfSupplyStateName} (${detail.placeOfSupplyStateCode})`
    : detail.placeOfSupplyStateCode;
  return name;
}

function companyAddress(settings: CompanySettings): string[] {
  return [
    settings.addressLine1,
    settings.addressLine2,
    [settings.city, settings.pincode].filter(Boolean).join(' - '),
  ].filter((line) => line.trim().length > 0);
}

function customerAddress(customer: Customer): string[] {
  return [
    customer.billingAddressLine1,
    customer.billingAddressLine2,
    [customer.billingCity, customer.billingPincode].filter(Boolean).join(' - '),
  ].filter((line) => line.trim().length > 0);
}

function logoDataUri(logoPath: string | null): string | null {
  if (!logoPath) return null;
  const fileName = path.basename(logoPath);
  const filePath = path.join(logosDir, fileName);
  if (!existsSync(filePath)) return null;
  const extension = path.extname(fileName).toLowerCase();
  const mime =
    extension === '.png'
      ? 'image/png'
      : extension === '.webp'
        ? 'image/webp'
        : 'image/jpeg';
  return `data:${mime};base64,${readFileSync(filePath).toString('base64')}`;
}

export function buildQuotationDocDefinition(input: QuotationPdfInput): DocDefinition {
  const { quotation, lines, settings, customer, watermark } = input;
  const summaryGroups = new Map<
    string,
    {
      hsnSac: string;
      gstRate: string;
      taxableAmount: Money;
      cgst: Money;
      sgst: Money;
      igst: Money;
    }
  >();
  for (const line of lines) {
    const key = `${line.hsnSac}|${line.gstRate}`;
    const existing = summaryGroups.get(key);
    if (existing) {
      existing.taxableAmount = existing.taxableAmount.plus(line.taxableAmount);
      existing.cgst = existing.cgst.plus(line.cgst);
      existing.sgst = existing.sgst.plus(line.sgst);
      existing.igst = existing.igst.plus(line.igst);
    } else {
      summaryGroups.set(key, {
        hsnSac: line.hsnSac,
        gstRate: String(line.gstRate),
        taxableAmount: Money.from(line.taxableAmount),
        cgst: Money.from(line.cgst),
        sgst: Money.from(line.sgst),
        igst: Money.from(line.igst),
      });
    }
  }
  const logo = logoDataUri(settings.logoPath);

  const companyLines: string[] = [];
  if (settings.legalName) companyLines.push(settings.legalName);
  if (settings.tradeName && settings.tradeName !== settings.legalName) {
    companyLines.push(settings.tradeName);
  }
  companyLines.push(...companyAddress(settings));
  if (settings.email) companyLines.push(`Email: ${settings.email}`);
  if (settings.phone) companyLines.push(`Phone: ${settings.phone}`);
  if (settings.gstin) companyLines.push(`GSTIN: ${settings.gstin}`);
  if (settings.pan) companyLines.push(`PAN: ${settings.pan}`);

  const lineRows = lines.map((line, index) => [
    String(index + 1),
    { text: line.description, style: 'cell' },
    line.hsnSac || '-',
    `${Format.qty(line.quantity)} ${line.unit}`,
    { text: Format.inr(line.unitPrice), alignment: 'right' },
    `${line.gstRate}%`,
    { text: Format.inr(line.taxableAmount), alignment: 'right' },
    { text: Format.inr(line.cgst), alignment: 'right' },
    { text: Format.inr(line.sgst), alignment: 'right' },
    { text: Format.inr(line.igst), alignment: 'right' },
    { text: Format.inr(line.lineTotal), alignment: 'right' },
  ]);

  const summaryRows = [...summaryGroups.values()].map((group) => [
    group.hsnSac || '-',
    `${Number(group.gstRate)}%`,
    { text: Format.inr(group.taxableAmount.toString()), alignment: 'right' },
    { text: Format.inr(group.cgst.toString()), alignment: 'right' },
    { text: Format.inr(group.sgst.toString()), alignment: 'right' },
    { text: Format.inr(group.igst.toString()), alignment: 'right' },
  ]);

  const totalsRows = [
    ['Subtotal', Format.inr(quotation.subtotal)],
    ['CGST', Format.inr(quotation.cgstTotal)],
    ['SGST', Format.inr(quotation.sgstTotal)],
    ['IGST', Format.inr(quotation.igstTotal)],
    ['Round off', Format.inr(quotation.roundOff)],
    [
      { text: 'Grand total', bold: true },
      { text: Format.inr(quotation.grandTotal), bold: true },
    ],
  ].map(([label, value]) => [
    { text: label, alignment: 'right' },
    { text: value, alignment: 'right', noWrap: true },
  ]);

  const bankLines: string[] = [];
  if (settings.bankName) bankLines.push(`Bank: ${settings.bankName}`);
  if (settings.accountName) bankLines.push(`Account name: ${settings.accountName}`);
  if (settings.accountNumber) bankLines.push(`Account number: ${settings.accountNumber}`);
  if (settings.ifsc) bankLines.push(`IFSC: ${settings.ifsc}`);
  if (settings.upiId) bankLines.push(`UPI ID: ${settings.upiId}`);

  const content = [
    {
      columns: [
        logo ? { image: logo, width: 90, fit: [90, 60] } : { text: '', width: 0 },
        {
          width: '*',
          alignment: 'right',
          stack: [
            { text: 'QUOTATION', style: 'title' },
            {
              text: `${quotation.quotationNumber}  |  Rev ${quotation.revision}`,
              bold: true,
            },
            { text: `Issue date: ${Format.date(quotation.issueDate)}` },
            { text: `Valid until: ${Format.date(quotation.validUntil)}` },
          ],
        },
      ],
      columnGap: 12,
    },
    { text: '', margin: [0, 6, 0, 0] },
    {
      columns: [
        {
          width: '*',
          stack: [
            { text: 'From', style: 'sectionTitle' },
            ...companyLines.map((line) => ({ text: line })),
          ],
        },
        {
          width: '*',
          stack: [
            { text: 'Bill to', style: 'sectionTitle' },
            { text: customer.companyName || customer.name, bold: true },
            ...(customer.companyName && customer.name !== customer.companyName
              ? [{ text: customer.name }]
              : []),
            ...customerAddress(customer).map((line) => ({ text: line })),
            ...(customer.gstin ? [{ text: `GSTIN: ${customer.gstin}` }] : []),
            ...(customer.email ? [{ text: `Email: ${customer.email}` }] : []),
            ...(customer.phone ? [{ text: `Phone: ${customer.phone}` }] : []),
          ],
        },
      ],
      columnGap: 16,
    },
    {
      text: `Place of supply: ${formatPlaceOfSupply(quotation)}`,
      margin: [0, 8, 0, 8],
      bold: true,
    },
    {
      table: {
        headerRows: 1,
        widths: [14, '*', 42, 46, 54, 30, 54, 44, 44, 44, 56],
        body: [
          [
            { text: '#', style: 'th' },
            { text: 'Description', style: 'th' },
            { text: 'HSN/SAC', style: 'th' },
            { text: 'Qty', style: 'th' },
            { text: 'Rate', style: 'th' },
            { text: 'GST', style: 'th' },
            { text: 'Taxable', style: 'th' },
            { text: 'CGST', style: 'th' },
            { text: 'SGST', style: 'th' },
            { text: 'IGST', style: 'th' },
            { text: 'Total', style: 'th' },
          ],
          ...lineRows,
        ],
      },
      layout: 'lightHorizontalLines',
      fontSize: 7,
    },
    { text: 'Tax summary', style: 'sectionTitle', margin: [0, 12, 0, 4] },
    {
      table: {
        headerRows: 1,
        widths: [60, 40, '*', '*', '*', '*'],
        body: [
          [
            { text: 'HSN/SAC', style: 'th' },
            { text: 'GST rate', style: 'th' },
            { text: 'Taxable', style: 'th' },
            { text: 'CGST', style: 'th' },
            { text: 'SGST', style: 'th' },
            { text: 'IGST', style: 'th' },
          ],
          ...summaryRows,
        ],
      },
      layout: 'lightHorizontalLines',
      fontSize: 8,
    },
    {
      columns: [
        {
          width: '*',
          stack: [
            { text: 'Amount in words', style: 'sectionTitle' },
            { text: amountInWords(quotation.grandTotal), italics: true },
            ...(quotation.notes
              ? [
                  { text: 'Notes', style: 'sectionTitle', margin: [0, 8, 0, 0] },
                  { text: quotation.notes },
                ]
              : []),
          ],
        },
        {
          width: 220,
          table: { widths: [90, '*'], body: totalsRows },
          layout: 'noBorders',
          fontSize: 9,
        },
      ],
      columnGap: 18,
      margin: [0, 12, 0, 0],
    },
    ...(bankLines.length > 0
      ? [
          { text: 'Bank details', style: 'sectionTitle', margin: [0, 10, 0, 2] },
          ...bankLines.map((line) => ({ text: line })),
        ]
      : []),
    ...(quotation.terms
      ? [
          { text: 'Terms and conditions', style: 'sectionTitle', margin: [0, 10, 0, 2] },
          { text: quotation.terms },
        ]
      : []),
    ...(quotation.rejectionComment
      ? [{ text: `Rejection comment: ${quotation.rejectionComment}` }]
      : []),
  ] as unknown as PdfContent[];

  return {
    pageSize: 'A4',
    pageMargins: [36, 36, 36, 42],
    info: {
      title: `${quotation.quotationNumber} Rev ${quotation.revision}`,
      subject: 'Quotation',
    },
    ...(watermark
      ? {
          watermark: {
            text: 'DRAFT',
            color: '#9CA3AF',
            opacity: 0.35,
            bold: true,
            italics: false,
          },
        }
      : {}),
    defaultStyle: { font: 'Inter', fontSize: 8.5, lineHeight: 1.2 },
    styles: {
      title: { fontSize: 20, bold: true, color: '#1D4ED8' },
      sectionTitle: { bold: true, fontSize: 9.5, margin: [0, 0, 0, 2] },
      th: { bold: true, fillColor: '#EFF6FF', fontSize: 7.5 },
      cell: { fontSize: 7.5 },
    },
    footer: (currentPage: number, pageCount: number) => ({
      columns: [
        {
          text: 'This is a computer-generated document.',
          fontSize: 7.5,
          color: '#6B7280',
        },
        {
          text: `Page ${currentPage} of ${pageCount}`,
          alignment: 'right',
          fontSize: 7.5,
          color: '#6B7280',
        },
      ],
      margin: [36, 12, 36, 0],
    }),
    content,
  } as unknown as DocDefinition;
}

export async function buildQuotationPdfBuffer(input: QuotationPdfInput): Promise<Buffer> {
  configureFonts();
  const definition = buildQuotationDocDefinition(input);
  return pdfMake.createPdf(definition).getBuffer();
}
