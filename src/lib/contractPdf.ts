import type { ContractRecord } from '../types.ts';
import { formatCurrency } from './api.ts';

function toPdfSafeAscii(input: string): string {
  return String(input || '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function escapePdfString(str: string): string {
  return toPdfSafeAscii(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars = 78): string[] {
  const clean = toPdfSafeAscii(text).trim();
  if (!clean) return [''];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function buildContractPdfBytes(contract: ContractRecord): Uint8Array {
  const ops: string[] = [];
  let y = 745;

  const drawText = (
    text: string,
    x: number,
    yPos: number,
    font: 'F1' | 'F2' = 'F1',
    size = 11,
  ) => {
    ops.push(`BT /${font} ${size} Tf ${x} ${yPos} Td (${escapePdfString(text)}) Tj ET`);
  };

  const drawRule = (yPos: number) => {
    ops.push(`0.85 0.88 0.92 RG 1 w 54 ${yPos} m 558 ${yPos} l S`);
  };

  // Header
  drawText('VENDORPULSE SERVICE AGREEMENT', 54, y, 'F2', 18);
  y -= 20;
  drawText(
    `Contract Code: ${contract.contractCode}   |   Status: ${contract.status}   |   Document: ${contract.documentName}`,
    54,
    y,
    'F1',
    10,
  );
  y -= 14;
  drawRule(y);
  y -= 26;

  // Title
  drawText('Project / Agreement Title', 54, y, 'F2', 11);
  y -= 16;
  for (const line of wrapText(contract.title, 76)) {
    drawText(line, 54, y, 'F1', 12);
    y -= 16;
  }
  y -= 8;
  drawRule(y);
  y -= 24;

  // Parties & Schedule
  drawText('Parties & Schedule', 54, y, 'F2', 12);
  y -= 18;
  drawText(`Client Company: ${contract.companyName || 'Company'}`, 54, y, 'F1', 11);
  y -= 16;
  drawText(`Service Vendor: ${contract.vendorName || 'Vendor'}`, 54, y, 'F1', 11);
  y -= 16;
  drawText(`Effective Period: ${contract.startDate} to ${contract.endDate}`, 54, y, 'F1', 11);
  y -= 22;
  drawRule(y);
  y -= 24;

  // Financials
  drawText('Financial Summary', 54, y, 'F2', 12);
  y -= 18;
  drawText(`Total Contract Value: ${formatCurrency(contract.totalAmount)}`, 54, y, 'F1', 11);
  y -= 16;
  drawText(`Amount Paid to Date:  ${formatCurrency(contract.amountPaid)}`, 54, y, 'F1', 11);
  y -= 16;
  drawText(`Remaining Amount Due: ${formatCurrency(contract.amountDue)}`, 54, y, 'F2', 11);
  y -= 22;
  drawRule(y);
  y -= 24;

  // Key Contractual Terms
  drawText('Key Contractual Terms', 54, y, 'F2', 12);
  y -= 18;
  const terms =
    contract.termsSummary ||
    'Standard Master Service Agreement terms apply. Deliverables, milestone approvals, and payment schedules are governed by VendorPulse project records.';
  for (const line of wrapText(terms, 80)) {
    if (y < 140) break;
    drawText(line, 54, y, 'F1', 10.5);
    y -= 15;
  }

  // Signature Footer
  y = Math.min(y - 24, 150);
  drawRule(y + 24);
  drawText('Authorized Company Representative', 54, y, 'F1', 10);
  drawText('Authorized Vendor Representative', 330, y, 'F1', 10);
  y -= 28;
  drawText('_______________________________', 54, y, 'F1', 10);
  drawText('_______________________________', 330, y, 'F1', 10);
  y -= 24;
  drawText(`Generated via VendorPulse on ${new Date().toISOString().slice(0, 10)}`, 54, y, 'F1', 9);

  const streamContent = ops.join('\n');
  const encoder = new TextEncoder();
  const streamByteLen = encoder.encode(streamContent).length;

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamByteLen} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(encoder.encode(pdf).length);
    pdf += obj;
  }

  const xrefOffset = encoder.encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return encoder.encode(pdf);
}

export function downloadContractPdf(contract: ContractRecord): string {
  const bytes = buildContractPdfBytes(contract);
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const filename = `${contract.contractCode.replace(/[^a-zA-Z0-9_-]/g, '_')}_Agreement.pdf`;

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

export function printOrDownloadContract(
  contract: ContractRecord,
  onToast: (type: 'success' | 'error', message: string) => void,
) {
  const inIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();

  if (inIframe) {
    const filename = downloadContractPdf(contract);
    onToast('success', `Downloaded ${filename} for printing (iframe blocks browser print dialog).`);
    return;
  }

  // Standalone browser tab: render clean isolated print frame via safe DOM APIs
  const frame = document.createElement('iframe');
  frame.style.position = 'fixed';
  frame.style.right = '0';
  frame.style.bottom = '0';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  document.body.appendChild(frame);

  const doc = frame.contentDocument || frame.contentWindow?.document;
  if (!doc || !frame.contentWindow) {
    document.body.removeChild(frame);
    const filename = downloadContractPdf(contract);
    onToast('success', `Downloaded ${filename}.`);
    return;
  }

  const style = doc.createElement('style');
  style.textContent = `
    body { font-family: Arial, sans-serif; color: #0f172a; padding: 36px; line-height: 1.5; }
    h1 { font-size: 20px; margin: 0 0 6px; }
    .meta { font-size: 12px; color: #475569; margin-bottom: 18px; border-bottom: 1px solid #cbd5e1; padding-bottom: 12px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 24px; margin: 16px 0; font-size: 13px; }
    .terms { margin-top: 18px; padding-top: 14px; border-top: 1px solid #cbd5e1; font-size: 13px; }
    .sig { display: flex; justify-content: space-between; margin-top: 48px; font-size: 12px; }
  `;
  doc.head.appendChild(style);

  const h1 = doc.createElement('h1');
  h1.textContent = contract.title;
  doc.body.appendChild(h1);

  const meta = doc.createElement('div');
  meta.className = 'meta';
  meta.textContent = `${contract.contractCode} | Status: ${contract.status} | Document: ${contract.documentName}`;
  doc.body.appendChild(meta);

  const grid = doc.createElement('div');
  grid.className = 'grid';
  const rows: Array<[string, string]> = [
    ['Company', contract.companyName || 'Company'],
    ['Vendor', contract.vendorName || 'Vendor'],
    ['Effective Period', `${contract.startDate} to ${contract.endDate}`],
    ['Total Value', formatCurrency(contract.totalAmount)],
    ['Amount Paid', formatCurrency(contract.amountPaid)],
    ['Amount Due', formatCurrency(contract.amountDue)],
  ];
  for (const [label, value] of rows) {
    const item = doc.createElement('div');
    const strong = doc.createElement('strong');
    strong.textContent = `${label}: `;
    item.appendChild(strong);
    item.appendChild(doc.createTextNode(value));
    grid.appendChild(item);
  }
  doc.body.appendChild(grid);

  const terms = doc.createElement('div');
  terms.className = 'terms';
  const termsHeading = doc.createElement('strong');
  termsHeading.textContent = 'Key Contractual Terms';
  const termsPara = doc.createElement('p');
  termsPara.textContent = contract.termsSummary || 'Standard Master Service Agreement terms apply.';
  terms.appendChild(termsHeading);
  terms.appendChild(termsPara);
  doc.body.appendChild(terms);

  const sig = doc.createElement('div');
  sig.className = 'sig';
  const s1 = doc.createElement('div');
  s1.textContent = 'Company Signature: ________________________';
  const s2 = doc.createElement('div');
  s2.textContent = 'Vendor Signature: ________________________';
  sig.appendChild(s1);
  sig.appendChild(s2);
  doc.body.appendChild(sig);

  frame.contentWindow.focus();
  frame.contentWindow.print();
  setTimeout(() => {
    if (frame.parentNode) document.body.removeChild(frame);
  }, 1500);
}
