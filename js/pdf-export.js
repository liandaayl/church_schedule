// Export schedule to PDF with logo, custom header, and auto-fitted font (max 2 pages)
async function exportSchedulePDF(scheduleData, year, semester) {
    const { jsPDF } = window.jspdf;

    // 1cm margin on all sides
    const margin = 10;
    const contentWidth = 210 - (margin * 2); // 190mm on A4 portrait
    const logoSize = 12;

    // Load logo image as base64
    let logoBase64 = '';
    try {
        const response = await fetch('assets/logo.png');
        const buffer = await response.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i++) {
            binary += String.fromCharCode(bytes[i]);
        }
        logoBase64 = btoa(binary);
    } catch (e) {
        console.error('Failed to load logo for PDF:', e);
    }

    const churchName = (window.APP_CONFIG && APP_CONFIG.churchName) ? APP_CONFIG.churchName : 'BKPN Botohilitano';
    const semesterLabel = semester === 1 ? 'Januari - Juni' : 'Juli - Desember';
    const title = 'JADWAL PELAYANAN ' + churchName;
    const period = 'Bulan: ' + semesterLabel + ' ' + year;

    const headers = [['NO', 'Hari / Tanggal', 'Liturgos', 'Kolektan', 'Singer']];
    const rows = scheduleData.map((row, index) => [
        index + 1,
        formatDateForPDF(row.service_date),
        row.liturgos || '-',
        Array.isArray(row.kolektan) ? row.kolektan.join('\n') : (row.kolektan || '-'),
        Array.isArray(row.singer) ? row.singer.join('\n') : (row.singer || '-')
    ]);

    function buildDoc(cfg) {
        const d = new jsPDF('p', 'mm', 'a4');
        const pw = d.internal.pageSize.getWidth();
        const ph = d.internal.pageSize.getHeight();
        const titleY = margin + 6;

        if (logoBase64) {
            d.addImage('data:image/png;base64,' + logoBase64, 'PNG', margin, titleY - 5, logoSize, logoSize);
        }

        d.setFontSize(14);
        d.setFont(undefined, 'bold');
        d.setTextColor(26, 54, 93);
        d.text(title, pw / 2, titleY, { align: 'center' });

        d.setFontSize(10);
        d.setFont(undefined, 'normal');
        d.setTextColor(113, 128, 150);
        d.text(period, pw / 2, titleY + 6, { align: 'center' });

        const sepY = titleY + 10;
        d.setDrawColor(226, 232, 240);
        d.setLineWidth(0.5);
        d.line(margin, sepY, pw - margin, sepY);

        // Column widths sum to 190mm (12 + 37 + 36 + 45 + 60)
        d.autoTable({
            head: headers,
            body: rows,
            startY: sepY + 2,
            theme: 'grid',
            rowPageBreak: 'avoid',
            headStyles: {
                fillColor: [26, 54, 93],
                textColor: 255,
                fontStyle: 'bold',
                halign: 'center',
                fontSize: cfg.head,
                cellPadding: cfg.headPad
            },
            bodyStyles: {
                fontSize: cfg.body,
                cellPadding: cfg.pad,
                textColor: [45, 55, 72],
                lineColor: [226, 232, 240],
                lineWidth: 0.3,
                valign: 'middle'
            },
            columnStyles: {
                0: { halign: 'center', cellWidth: 12 },
                1: { cellWidth: 37 },
                2: { cellWidth: 36 },
                3: { cellWidth: 45 },
                4: { cellWidth: 60 }
            },
            alternateRowStyles: { fillColor: [247, 250, 252] },
            styles: {
                overflow: 'linebreak',
                lineColor: [226, 232, 240],
                lineWidth: 0.3
            },
            margin: { top: margin, right: margin, bottom: margin + 5, left: margin },
            tableWidth: contentWidth
        });

        // Draw footer after autoTable so total page count is accurate on every page
        const totalPages = d.internal.getNumberOfPages();
        for (let p = 1; p <= totalPages; p++) {
            d.setPage(p);
            d.setFontSize(7.5);
            d.setFont(undefined, 'normal');
            d.setTextColor(160);
            d.text('Halaman ' + p + ' dari ' + totalPages, pw / 2, ph - margin + 2, { align: 'center' });
            d.text('Dibuat oleh ChurchSched', margin, ph - margin + 2);
        }

        return d;
    }

    // Try largest readable font first (12pt -> 8pt), keep strictly max 2 pages
    const candidates = [
        { body: 12,   head: 11,   pad: 1.4, headPad: 2.0 },
        { body: 11.5, head: 11,   pad: 1.4, headPad: 2.0 },
        { body: 11,   head: 10.5, pad: 1.5, headPad: 2.2 },
        { body: 10.5, head: 10,   pad: 1.5, headPad: 2.2 },
        { body: 10,   head: 9.5,  pad: 1.6, headPad: 2.4 },
        { body: 9.5,  head: 9,    pad: 1.6, headPad: 2.4 },
        { body: 9,    head: 8.5,  pad: 1.5, headPad: 2.2 },
        { body: 8.5,  head: 8,    pad: 1.4, headPad: 2.0 },
        { body: 8,    head: 8,    pad: 1.2, headPad: 1.8 }
    ];

    let doc = null;
    for (let i = 0; i < candidates.length; i++) {
        doc = buildDoc(candidates[i]);
        if (doc.internal.getNumberOfPages() <= 2) {
            break;
        }
    }

    const filename = 'Jadwal_Pelayanan_' + semesterLabel.replace(/ /g, '_') + '_' + year + '.pdf';
    doc.save(filename);
}

// Helper to format dates for PDF
function formatDateForPDF(dateStr) {
    if (!dateStr) return '-';
    var year, month, day;
    if (typeof dateStr === 'string') {
        var parts = dateStr.split('T')[0].split('-');
        if (parts.length === 3) {
            year = parseInt(parts[0], 10);
            month = parseInt(parts[1], 10) - 1;
            day = parseInt(parts[2], 10);
        }
    }
    if (year === undefined) {
        var d = new Date(dateStr);
        year = d.getFullYear();
        month = d.getMonth();
        day = d.getDate();
    }
    var months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    var days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    var dayName = days[new Date(year, month, day).getDay()];
    return dayName + ', ' + day + ' ' + months[month] + ' ' + year;
}
