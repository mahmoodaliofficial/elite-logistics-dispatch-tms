/**
 * Elite Logistics Dispatch LLC - High-End PDF Generation Engine
 * Generates Luxury Landscape Load Manifests and Branded Freight Dispatch Invoices
 */

const PDFGenerator = {
  getJsPDF() {
    const { jsPDF } = window.jspdf || {};
    if (!jsPDF) {
      throw new Error('jsPDF library is not loaded. Please ensure jspdf.umd.min.js is present.');
    }
    return jsPDF;
  },

  /**
   * Helper to format currency
   */
  formatCurrency(val) {
    const num = Number(val) || 0;
    return '$' + num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  },

  /**
   * Helper to draw vector truck / luxury crest logo on PDF canvas
   */
  drawVectorTruckLogo(doc, x, y, size = 1) {
    doc.saveGraphicsState();
    
    // Gold emblem circle
    doc.setFillColor(234, 179, 8); // #eab308
    doc.circle(x, y, 14 * size, 'F');
    
    // Inner obsidian circle
    doc.setFillColor(10, 15, 28); // #0a0f1c
    doc.circle(x, y, 12 * size, 'F');
    
    // Metallic E crest
    doc.setTextColor(250, 204, 21); // #facc15
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16 * size);
    doc.text('E', x, y + (5 * size), { align: 'center' });
    
    doc.restoreGraphicsState();
  },

  /**
   * MODULE 3: Landscape PDF Manifest ("LOAD MANIFEST")
   * @param {Array} loads - List of load objects to export
   * @param {String} titleSuffix - Optional suffix like "(Filtered)" or "(All)"
   */
  generateLoadManifestPDF(loads, titleSuffix = '') {
    const jsPDF = this.getJsPDF();
    // Landscape Letter (11 x 8.5 inches -> 279.4 x 215.9 mm)
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'letter'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const now = new Date();
    const formattedDate = now.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    // Calculate totals
    let totalGrossRate = 0;
    let totalDispatchFee = 0;
    loads.forEach(l => {
      totalGrossRate += Number(l.rate || 0);
      totalDispatchFee += Number(l.feeAmount || 0);
    });

    // 1. TOP HEADER BANNER (Dark Obsidian & Carbon Navy)
    doc.setFillColor(7, 10, 18); // #070a12
    doc.rect(0, 0, pageWidth, 28, 'F');

    // Metallic gold accent bottom line
    doc.setFillColor(234, 179, 8); // #eab308
    doc.rect(0, 28, pageWidth, 1.2, 'F');

    // Logo & Brand Name
    this.drawVectorTruckLogo(doc, 16, 14, 0.9);

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('ELITE LOGISTICS DISPATCH LLC', 32, 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184); // #94a3b8
    doc.text('Your Road. Our Mission.  ·  Official Operations Dispatch Manifest', 32, 18);
    doc.text('30 N Gould St #43788, Sheridan, WY 82801  ·  +1 (307) 445-3241  ·  dispatch@elitelogisticsdispatch.com', 32, 23);

    // Title on the right
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(250, 204, 21); // #facc15
    doc.text(`LOAD MANIFEST ${titleSuffix}`.trim(), pageWidth - 14, 12, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(203, 213, 225);
    doc.text(`Generated: ${formattedDate}  ·  Active Records: ${loads.length}`, pageWidth - 14, 18, { align: 'right' });
    doc.text('Dispatcher: Alex Morgan (Dispatch Department)', pageWidth - 14, 23, { align: 'right' });

    // 2. TABLE PREPARATION
    const tableHeaders = [
      ['LOAD #', 'BOOKED', 'BROKERAGE', 'ROUTE (ORIGIN → DESTINATION)', 'DRIVER / TRUCK', 'RATE ($)', 'FEE ($ / %)', 'STATUS', 'DOCS']
    ];

    const tableData = loads.map(l => {
      // Docs string representation
      const docsArr = [];
      if (l.docs?.rateCon?.pageCount > 0) docsArr.push('RC');
      if (l.docs?.pod?.pageCount > 0) docsArr.push('POD');
      if (l.docs?.bol?.pageCount > 0) docsArr.push('BOL');
      const docsStr = docsArr.length ? docsArr.join(' · ') : '—';

      const feeStr = `${this.formatCurrency(l.feeAmount)}\n(${l.feePercent || 8}%)`;
      const routeStr = `${l.origin || 'TBD'}\n→ ${l.destination || 'TBD'}`;

      return [
        l.id || 'N/A',
        l.bookedDate || '—',
        l.brokerName || '—',
        routeStr,
        l.driver || 'Unassigned',
        this.formatCurrency(l.rate),
        feeStr,
        (l.status || 'Booked').toUpperCase(),
        docsStr
      ];
    });

    // 3. RENDER AUTO-TABLE
    doc.autoTable({
      head: tableHeaders,
      body: tableData,
      startY: 34,
      margin: { left: 14, right: 14, bottom: 26 },
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.8,
        cellPadding: 2.4,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.15,
        valign: 'middle'
      },
      headStyles: {
        fillColor: [10, 15, 28], // #0a0f1c
        textColor: [250, 204, 21], // #facc15
        fontStyle: 'bold',
        fontSize: 8,
        halign: 'left',
        lineWidth: 0.2,
        lineColor: [234, 179, 8]
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      },
      columnStyles: {
        0: { cellWidth: 20, fontStyle: 'bold', textColor: [15, 23, 42] }, // LOAD #
        1: { cellWidth: 22 }, // BOOKED
        2: { cellWidth: 38 }, // BROKERAGE
        3: { cellWidth: 58 }, // ROUTE
        4: { cellWidth: 32 }, // DRIVER
        5: { cellWidth: 24, halign: 'right', fontStyle: 'bold' }, // RATE
        6: { cellWidth: 26, halign: 'right', textColor: [161, 98, 7] }, // FEE
        7: { cellWidth: 22, halign: 'center' }, // STATUS
        8: { cellWidth: 15, halign: 'center' } // DOCS
      },
      didParseCell: (data) => {
        // Color-code statuses
        if (data.section === 'body' && data.column.index === 7) {
          const val = (data.cell.raw || '').toString().toLowerCase();
          if (val.includes('paid')) {
            data.cell.styles.textColor = [22, 101, 52];
            data.cell.styles.fontStyle = 'bold';
          } else if (val.includes('delivered')) {
            data.cell.styles.textColor = [16, 185, 129];
          } else if (val.includes('transit')) {
            data.cell.styles.textColor = [180, 83, 9];
            data.cell.styles.fontStyle = 'bold';
          } else if (val.includes('invoiced')) {
            data.cell.styles.textColor = [126, 34, 206];
          }
        }
      },
      didDrawPage: (data) => {
        // Page footer
        const pageNum = doc.internal.getCurrentPageInfo().pageNumber;
        const totalPages = doc.internal.getNumberOfPages();

        doc.saveGraphicsState();
        doc.setFillColor(7, 10, 18);
        doc.rect(0, pageHeight - 12, pageWidth, 12, 'F');

        doc.setFillColor(234, 179, 8);
        doc.rect(0, pageHeight - 12, pageWidth, 0.6, 'F');

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(148, 163, 184);
        doc.text('Elite Logistics Dispatch LLC  ·  Confidential Transportation Manifest  ·  All Rights Reserved', 14, pageHeight - 5);
        doc.text(`Page ${pageNum} of ${totalPages}`, pageWidth - 14, pageHeight - 5, { align: 'right' });
        doc.restoreGraphicsState();
      }
    });

    // 4. GRAND TOTALS BANNER AT THE END
    let finalY = doc.lastAutoTable.finalY + 6;
    if (finalY + 22 > pageHeight - 14) {
      doc.addPage();
      finalY = 20;
    }

    // Totals Card Box
    const totalsWidth = 120;
    const totalsX = pageWidth - 14 - totalsWidth;

    doc.setFillColor(18, 25, 38);
    doc.roundedRect(totalsX, finalY, totalsWidth, 18, 2, 2, 'F');
    doc.setDrawColor(234, 179, 8);
    doc.setLineWidth(0.5);
    doc.roundedRect(totalsX, finalY, totalsWidth, 18, 2, 2, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184);
    doc.text('TOTAL MANIFEST LOADS:', totalsX + 6, finalY + 6);
    doc.setTextColor(255, 255, 255);
    doc.text(`${loads.length} Loads`, totalsX + 52, finalY + 6);

    doc.setTextColor(148, 163, 184);
    doc.text('GROSS FREIGHT RATE:', totalsX + 6, finalY + 11.5);
    doc.setTextColor(255, 255, 255);
    doc.text(this.formatCurrency(totalGrossRate), totalsX + 52, finalY + 11.5);

    doc.setTextColor(250, 204, 21);
    doc.text('TOTAL DISPATCH FEE:', totalsX + 6, finalY + 16);
    doc.setFontSize(10);
    doc.text(this.formatCurrency(totalDispatchFee), totalsX + 52, finalY + 16);

    // Save and return
    const filename = `Elite-Manifest-${now.toISOString().slice(0, 10)}.pdf`;
    doc.save(filename);
    return filename;
  },

  /**
   * MODULE 4: Branded Invoice PDF Generator ("INVOICE")
   * @param {Object} invoice - Invoice object with routes and client data
   */
  generateInvoicePDF(invoice) {
    const jsPDF = this.getJsPDF();
    // Standard Letter Portrait (8.5 x 11 inches -> 215.9 x 279.4 mm)
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'letter'
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;

    // 1. DARK NAVY & METALLIC GOLD TOP HEADER
    doc.setFillColor(7, 10, 18); // #070a12
    doc.rect(0, 0, pageWidth, 40, 'F');

    // Metallic gold line
    doc.setFillColor(234, 179, 8);
    doc.rect(0, 40, pageWidth, 1.4, 'F');

    // Crest Logo
    this.drawVectorTruckLogo(doc, margin + 8, 20, 1.1);

    // Company Header Info
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text('ELITE LOGISTICS DISPATCH LLC', margin + 26, 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(234, 179, 8); // Gold motto
    doc.text('"Your Road. Our Mission."', margin + 26, 21.5);

    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184); // Slate address
    doc.text('30 N Gould St #43788, Sheridan, WY 82801  ·  +1 (307) 445-3241', margin + 26, 27);
    doc.text('dispatch@elitelogisticsdispatch.com  ·  www.example.com', margin + 26, 32);

    // Right Header: INVOICE title & Status Badge
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(250, 204, 21);
    doc.text('INVOICE', pageWidth - margin, 18, { align: 'right' });

    // Status Pill
    const isPaid = (invoice.status || 'Pending').toLowerCase() === 'paid';
    const statusText = isPaid ? 'PAID' : 'PAYMENT PENDING';
    const pillWidth = isPaid ? 22 : 36;
    const pillX = pageWidth - margin - pillWidth;

    if (isPaid) {
      doc.setFillColor(22, 101, 52); // Green
    } else {
      doc.setFillColor(180, 83, 9); // Amber
    }
    doc.roundedRect(pillX, 23, pillWidth, 7, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(statusText, pillX + (pillWidth / 2), 27.5, { align: 'center' });

    // 2. INVOICE META & TWO-COLUMN DETAILS SECTION
    const metaY = 48;

    // Left Column: BILL TO (Client)
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(margin, metaY, 88, 38, 2, 2, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, metaY, 88, 38, 2, 2, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(202, 138, 4); // gold label
    doc.text('BILL TO CLIENT', margin + 5, metaY + 7);

    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(invoice.clientCompany || 'Client Carrier LLC', margin + 5, metaY + 14);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`Attn: ${invoice.clientContact || 'Accounts Payable'}`, margin + 5, metaY + 20);
    const addr = invoice.clientAddress || '123 Logistics Corridor, Suite 400';
    doc.text(doc.splitTextToSize(addr, 78), margin + 5, metaY + 25);
    if (invoice.clientEmail) {
      doc.text(`Email: ${invoice.clientEmail}`, margin + 5, metaY + 33);
    }

    // Right Column: INVOICE DETAILS & ISSUED BY
    const rightColX = pageWidth - margin - 88;
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(rightColX, metaY, 88, 38, 2, 2, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(rightColX, metaY, 88, 38, 2, 2, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(202, 138, 4);
    doc.text('INVOICE SPECIFICATIONS', rightColX + 5, metaY + 7);

    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Invoice Number:', rightColX + 5, metaY + 14);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(invoice.id || 'INV-0001', rightColX + 38, metaY + 14);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('Invoice Date:', rightColX + 5, metaY + 20);
    doc.setTextColor(15, 23, 42);
    doc.text(invoice.date || '—', rightColX + 38, metaY + 20);

    doc.setTextColor(100, 116, 139);
    doc.text('Payment Due:', rightColX + 5, metaY + 26);
    doc.setTextColor(15, 23, 42);
    doc.text(invoice.dueDate || 'Upon Receipt', rightColX + 38, metaY + 26);

    doc.setTextColor(100, 116, 139);
    doc.text('Issued By:', rightColX + 5, metaY + 32);
    doc.setTextColor(15, 23, 42);
    doc.text(`${invoice.issuedBy?.name || 'Alex Morgan'} (${invoice.issuedBy?.department || 'Dispatch'})`, rightColX + 38, metaY + 32);

    // 3. ROUTES TABLE
    const tableStartY = metaY + 44;
    const routes = invoice.routes && invoice.routes.length ? invoice.routes : [
      { from: 'Chicago, IL', to: 'Dallas, TX', rate: 2400, feePercent: 8, feeAmount: 192 }
    ];

    const routeHeaders = [
      ['ITEM #', 'FREIGHT ROUTE & DESCRIPTION', 'GROSS RATE ($)', 'FEE %', 'DISPATCH FEE DUE ($)']
    ];

    let totalGross = 0;
    let totalFeeDue = 0;

    const routeData = routes.map((r, idx) => {
      const rate = Number(r.rate) || 0;
      const feePct = Number(r.feePercent) || 8;
      const feeAmt = Number(r.feeAmount) || (rate * feePct / 100);
      totalGross += rate;
      totalFeeDue += feeAmt;

      return [
        String(idx + 1).padStart(2, '0'),
        `Route: ${r.from || 'Origin'}  →  ${r.to || 'Destination'}${r.loadId ? ` (Ref: ${r.loadId})` : ''}`,
        this.formatCurrency(rate),
        `${feePct.toFixed(1)}%`,
        this.formatCurrency(feeAmt)
      ];
    });

    doc.autoTable({
      head: routeHeaders,
      body: routeData,
      startY: tableStartY,
      margin: { left: margin, right: margin, bottom: 45 },
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        cellPadding: 3,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.15
      },
      headStyles: {
        fillColor: [10, 15, 28],
        textColor: [250, 204, 21],
        fontStyle: 'bold',
        fontSize: 8.5,
        halign: 'left',
        lineWidth: 0.2,
        lineColor: [234, 179, 8]
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      },
      columnStyles: {
        0: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: 88 },
        2: { cellWidth: 28, halign: 'right' },
        3: { cellWidth: 20, halign: 'center' },
        4: { cellWidth: 36, halign: 'right', fontStyle: 'bold', textColor: [161, 98, 7] }
      }
    });

    // 4. TOTAL DUE & BANK PAYMENT DETAILS
    let finalTableY = doc.lastAutoTable.finalY + 6;

    // Check if we need space or new page
    if (finalTableY + 70 > pageHeight - 15) {
      doc.addPage();
      finalTableY = 20;
    }

    // A. TOTALS BOX (Right)
    const totalsBoxWidth = 88;
    const totalsBoxX = pageWidth - margin - totalsBoxWidth;

    doc.setFillColor(18, 25, 38);
    doc.roundedRect(totalsBoxX, finalTableY, totalsBoxWidth, 26, 2, 2, 'F');
    doc.setDrawColor(234, 179, 8);
    doc.setLineWidth(0.6);
    doc.roundedRect(totalsBoxX, finalTableY, totalsBoxWidth, 26, 2, 2, 'S');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text('Subtotal Gross Freight:', totalsBoxX + 6, finalTableY + 7);
    doc.setTextColor(255, 255, 255);
    doc.text(this.formatCurrency(totalGross), totalsBoxX + totalsBoxWidth - 6, finalTableY + 7, { align: 'right' });

    doc.setDrawColor(234, 179, 8, 0.4);
    doc.line(totalsBoxX + 4, finalTableY + 11, totalsBoxX + totalsBoxWidth - 4, finalTableY + 11);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(250, 204, 21);
    doc.text('TOTAL DUE (DISPATCH FEE):', totalsBoxX + 6, finalTableY + 19);
    doc.setFontSize(12);
    doc.text(this.formatCurrency(totalFeeDue), totalsBoxX + totalsBoxWidth - 6, finalTableY + 19, { align: 'right' });

    // B. BANK PAYMENT DETAILS (Left)
    const pmt = invoice.paymentDetails || {
      bankName: 'Demo Commercial Bank',
      beneficiary: 'ELITE LOGISTICS DISPATCH LLC',
      accountNumber: '0000000000',
      routingNumber: '000000000',
      swift: 'DEMOUS33',
      transferType: 'Local Transfer',
      accountType: 'Checking',
      bankAddress: '100 Main Street, Demo City, NY 10001'
    };

    const pmtWidth = 92;
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(margin, finalTableY, pmtWidth, 44, 2, 2, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, finalTableY, pmtWidth, 44, 2, 2, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(202, 138, 4);
    doc.text('BANK WIRE / ACH PAYMENT INSTRUCTIONS', margin + 5, finalTableY + 6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);

    doc.text(`Bank Name: ${pmt.bankName}`, margin + 5, finalTableY + 12);
    doc.text(`Account Holder: ${pmt.beneficiary}`, margin + 5, finalTableY + 16.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`Account #: ${pmt.accountNumber}  ·  Routing #: ${pmt.routingNumber}`, margin + 5, finalTableY + 21);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`SWIFT / BIC: ${pmt.swift}  ·  Type: ${pmt.accountType} (${pmt.transferType})`, margin + 5, finalTableY + 25.5);
    doc.text(`Bank Address: ${pmt.bankAddress}`, margin + 5, finalTableY + 30);
    doc.setTextColor(100, 116, 139);
    doc.text('Please include Invoice # in payment reference memo.', margin + 5, finalTableY + 38);

    // Notes if present
    if (invoice.notes) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`Notes: ${invoice.notes}`, margin, finalTableY + 49);
    }

    // 5. BOTTOM FOOTER
    doc.setFillColor(7, 10, 18);
    doc.rect(0, pageHeight - 12, pageWidth, 12, 'F');
    doc.setFillColor(234, 179, 8);
    doc.rect(0, pageHeight - 12, pageWidth, 0.6, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('Thank you for choosing Elite Logistics Dispatch LLC. Your road is our dedicated mission.', margin, pageHeight - 5);
    doc.text(`Invoice: ${invoice.id || 'INV-0001'}  ·  Page 1 of 1`, pageWidth - margin, pageHeight - 5, { align: 'right' });

    // Save and download
    const filename = `Elite-Invoice-${invoice.id || 'INV'}.pdf`;
    doc.save(filename);
    return filename;
  }
};

window.PDFGenerator = PDFGenerator;
