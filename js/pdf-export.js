// Export schedule to PDF with logo and custom header
async function exportSchedulePDF(scheduleData, year, semester) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'mm', 'a4');

    // 1cm margin on all sides
    const margin = 10;
    const pageWidth = doc.internal.pageSize.getWidth();   // 210mm
    const pageHeight = doc.internal.pageSize.getHeight();  // 297mm
    const contentWidth = pageWidth - (margin * 2);         // 190mm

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

    // Logo small, inline with title
    const logoSize = 12; // mm, small to match text height

    const churchName = (window.APP_CONFIG && APP_CONFIG.churchName) ? APP_CONFIG.churchName : 'BKPN Botohilitano';
    const semesterLabel = semester === 1 ? 'Januari - Juni' : 'Juli - Desember';
    const title = 'JADWAL PELAYANAN ' + churchName;
    const period = 'Bulan: ' + semesterLabel + ' ' + year;

    // Draw logo to the left of the title
    const titleY = margin + 6;
    if (logoBase64) {
        const logoX = margin;
        doc.addImage('data:image/png;base64,' + logoBase64, 'PNG', logoX, titleY - 5, logoSize, logoSize);
    }

    // Title text (centered, offset slightly right if logo present)
    doc.setFontSize(14);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(26, 54, 93);
    doc.text(title, pageWidth / 2, titleY, { align: 'center' });

    // Period line
    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');
    doc.setTextColor(113, 128, 150);
    doc.text(period, pageWidth / 2, titleY + 6, { align: 'center' });

    // Separator line
    const sepY = titleY + 10;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(margin, sepY, pageWidth - margin, sepY);

    // Table data
    const headers = [['No', 'Hari / Tanggal', 'Liturgos', 'Singer', 'Kolektan']];
    const rows = scheduleData.map((row, index) => [
        index + 1,
        formatDateForPDF(row.service_date),
        row.liturgos || '-',
        Array.isArray(row.singer) ? row.singer.join('\n') : (row.singer || '-'),
        Array.isArray(row.kolektan) ? row.kolektan.join('\n') : (row.kolektan || '-')
    ]);

    // Column widths that fit within 190mm content area
    // 10 + 40 + 35 + 60 + 45 = 190
    doc.autoTable({
        head: headers,
        body: rows,
        startY: sepY + 2,
        theme: 'grid',
        headStyles: {
            fillColor: [26, 54, 93],
            textColor: 255,
            fontStyle: 'bold',
            halign: 'center',
            fontSize: 8,
            cellPadding: 3
        },
        bodyStyles: {
            fontSize: 7,
            cellPadding: 2.5,
            textColor: [45, 55, 72],
            lineColor: [226, 232, 240],
            lineWidth: 0.3
        },
        columnStyles: {
            0: { halign: 'center', cellWidth: 10 },
            1: { cellWidth: 40 },
            2: { cellWidth: 35 },
            3: { cellWidth: 60 },
            4: { cellWidth: 45 }
        },
        alternateRowStyles: { fillColor: [247, 250, 252] },
        styles: {
            overflow: 'linebreak',
            lineColor: [226, 232, 240],
            lineWidth: 0.3
        },
        margin: { top: margin, right: margin, bottom: margin + 5, left: margin },
        tableWidth: contentWidth,
        didDrawPage: function (data) {
            // Footer on every page
            const pageCount = doc.internal.getNumberOfPages();
            const currentPage = doc.getCurrentPageInfo().pageNumber;
            doc.setFontSize(7);
            doc.setTextColor(160);
            doc.text('Halaman ' + currentPage + ' dari ' + pageCount, pageWidth / 2, pageHeight - margin, { align: 'center' });
            doc.text('Dibuat oleh ChurchSched', margin, pageHeight - margin);
        }
    });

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
