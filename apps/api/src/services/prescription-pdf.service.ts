import type { PrescriptionItem } from '@clivora/shared';
import PDFDocument from 'pdfkit';

export type PrescriptionPdfInput = {
  clinicName: string;
  branchName: string;
  branchCity: string;
  bookingReference: string;
  visitDateLabel: string;
  doctorLabel: string;
  doctorSpecialty: string;
  patientName: string;
  serviceName: string;
  diagnosis: string | null;
  summary: string | null;
  items: PrescriptionItem[];
  notes: string | null;
  publishedAtLabel: string | null;
  status: 'draft' | 'published';
};

/**
 * Normalizes common Unicode punctuation and currency symbols into WinAnsi-safe text
 * so standard pdfkit Helvetica never emits garbled glyphs without bundling large font files.
 */
function sanitizeWinAnsi(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/₹/g, 'INR ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[^\x20-\xFF\n]/g, '?');
}

export function buildPrescriptionPdfBuffer(data: PrescriptionPdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 48, bottom: 72, left: 48, right: 48 },
      bufferPages: true,
    });
    const chunks: Buffer[] = [];
    const safe = (v: string) => sanitizeWinAnsi(v);

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header band
    doc.rect(0, 0, doc.page.width, 86).fill('#292738');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(20).text('Clivora', 48, 26);
    doc
      .fillColor('#DAD2EC')
      .font('Helvetica')
      .fontSize(10)
      .text(safe(`${data.clinicName} · ${data.branchName}, ${data.branchCity}`), 48, 52);
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(`Ref: ${data.bookingReference}`, 360, 32, { align: 'right', width: 187 });
    doc
      .fillColor('#DAD2EC')
      .font('Helvetica')
      .fontSize(9)
      .text(data.status === 'draft' ? 'DRAFT - NOT PUBLISHED' : 'PRESCRIPTION', 360, 49, {
        align: 'right',
        width: 187,
      });

    doc.y = 110;
    doc.fillColor('#292738');

    const metaPairs: Array<[string, string]> = [
      ['Patient', data.patientName],
      ['Doctor', `${data.doctorLabel} (${data.doctorSpecialty})`],
      ['Service', data.serviceName],
      ['Visit date', data.visitDateLabel],
    ];
    if (data.publishedAtLabel) metaPairs.push(['Published', data.publishedAtLabel]);

    doc.fontSize(10);
    for (const [label, value] of metaPairs) {
      doc.font('Helvetica-Bold').fillColor('#5B5670').text(`${label}: `, { continued: true });
      doc.font('Helvetica').fillColor('#292738').text(safe(value));
    }

    doc.moveDown(1);
    doc
      .moveTo(48, doc.y)
      .lineTo(doc.page.width - 48, doc.y)
      .strokeColor('#DAD2EC')
      .stroke();
    doc.moveDown(0.9);

    if (data.diagnosis) {
      doc.font('Helvetica-Bold').fontSize(11).fillColor('#685A91').text('Diagnosis');
      doc.moveDown(0.25);
      doc.font('Helvetica').fontSize(10).fillColor('#292738').text(safe(data.diagnosis));
      doc.moveDown(0.8);
    }

    if (data.summary) {
      doc.font('Helvetica-Bold').fontSize(11).fillColor('#685A91').text('Consultation summary');
      doc.moveDown(0.25);
      doc.font('Helvetica').fontSize(10).fillColor('#292738').text(safe(data.summary));
      doc.moveDown(0.8);
    }

    doc.font('Helvetica-Bold').fontSize(12).fillColor('#685A91').text('Prescribed medications');
    doc.moveDown(0.5);

    data.items.forEach((item, index) => {
      if (doc.y > doc.page.height - 130) doc.addPage();
      const startY = doc.y;
      doc
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .fillColor('#292738')
        .text(safe(`${index + 1}. ${item.name} - ${item.dosage}`), 56, startY);
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor('#4D4963')
        .text(safe(`Frequency: ${item.frequency}   |   Duration: ${item.duration}`), 68, doc.y + 2);
      if (item.instructions) {
        doc
          .font('Helvetica-Oblique')
          .fontSize(9)
          .fillColor('#5B5670')
          .text(safe(`Instructions: ${item.instructions}`), 68, doc.y + 2);
      }
      doc.moveDown(0.65);
    });

    if (data.notes) {
      if (doc.y > doc.page.height - 120) doc.addPage();
      doc.moveDown(0.4);
      doc.font('Helvetica-Bold').fontSize(11).fillColor('#685A91').text('Additional notes');
      doc.moveDown(0.25);
      doc.font('Helvetica').fontSize(10).fillColor('#292738').text(safe(data.notes));
    }

    // Stamp footer and page numbers cleanly onto every buffered page.
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      const footerY = doc.page.height - 56;
      doc
        .moveTo(48, footerY - 8)
        .lineTo(doc.page.width - 48, footerY - 8)
        .strokeColor('#DAD2EC')
        .stroke();
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#6B6680')
        .text(
          `Clivora demo (synthetic data only) - Not a real medical prescription.   Page ${i + 1} of ${range.count}`,
          48,
          footerY,
          { align: 'center', width: doc.page.width - 96, lineBreak: false },
        );
    }

    doc.end();
  });
}
