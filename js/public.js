async function initPublicPage() {
    const churchNameEl = document.getElementById('publicChurchName');
    if (churchNameEl && window.APP_CONFIG) {
        churchNameEl.textContent = APP_CONFIG.churchName || 'Gereja';
    }

    const entriesSelect = document.getElementById('publicEntriesSelect');
    if (entriesSelect) {
        entriesSelect.value = window.innerWidth <= 768 ? '5' : '10';
        entriesSelect.addEventListener('change', () => {
            publicCurrentPage = 1;
            renderPublicCurrentPage();
        });
    }

    await populatePublicFilters();

    const loadBtn = document.getElementById('loadPublicBtn');
    if (loadBtn) {
        loadBtn.addEventListener('click', () => {
            const year = parseInt(document.getElementById('publicYear').value);
            const semester = parseInt(document.getElementById('publicSemester').value);
            if (year && semester) loadPublicSchedule(year, semester);
        });
    }
}

async function populatePublicFilters() {
    const yearSelect = document.getElementById('publicYear');
    const semSelect = document.getElementById('publicSemester');
    if (!yearSelect || !semSelect) return;

    try {
        const { data: schedules, error } = await supabaseClient
            .from('schedules')
            .select('year, semester')
            .eq('status', 'published')
            .order('year', { ascending: false });

        if (error) throw error;

        if (!schedules || schedules.length === 0) {
            yearSelect.innerHTML = '<option value="">Tidak ada jadwal</option>';
            semSelect.innerHTML = '<option value="">-</option>';
            showPublicEmpty();
            return;
        }

        const years = [...new Set(schedules.map(s => s.year))].sort((a, b) => b - a);

        yearSelect.innerHTML = years.map(y =>
            '<option value="' + y + '">' + y + '</option>'
        ).join('');

        semSelect.innerHTML =
            '<option value="1">Semester 1 (Jan - Jun)</option>' +
            '<option value="2">Semester 2 (Jul - Des)</option>';

        const latest = schedules[0];
        yearSelect.value = latest.year;
        semSelect.value = latest.semester;

        await loadPublicSchedule(latest.year, latest.semester);

    } catch (err) {
        console.error('Error loading filters:', err);
        const currentYear = new Date().getFullYear();
        yearSelect.innerHTML = '';
        for (let y = currentYear + 1; y >= currentYear - 2; y--) {
            yearSelect.innerHTML += '<option value="' + y + '">' + y + '</option>';
        }
        yearSelect.value = currentYear;
    }
}

async function loadPublicSchedule(year, semester) {
    const tableContainer = document.getElementById('publicTableContainer');
    const tbody = document.getElementById('publicTableBody');
    const emptyState = document.getElementById('publicEmptyState');
    const periodLabel = document.getElementById('publicPeriodLabel');

    if (tbody) tbody.innerHTML = '<tr><td colspan="5" class="text-center" style="padding:24px;"><div class="spinner" style="margin:0 auto;"></div></td></tr>';
    if (tableContainer) tableContainer.classList.remove('hidden');
    if (emptyState) emptyState.classList.add('hidden');

    try {
        let grouped = [];
        const { data: viewData, error: viewError } = await supabaseClient
            .from('public_schedule_view')
            .select('*')
            .eq('schedule_year', year)
            .eq('schedule_semester', semester)
            .order('service_date');

        if (!viewError && viewData && viewData.length > 0) {
            grouped = groupByDateFromView(viewData);
        } else {
            const { data: schedule, error: schedError } = await supabaseClient
                .from('schedules')
                .select('*')
                .eq('year', year)
                .eq('semester', semester)
                .eq('status', 'published')
                .maybeSingle();

            if (schedError || !schedule) {
                showPublicEmpty();
                if (tableContainer) tableContainer.classList.add('hidden');
                return;
            }

            const { data: assignments, error: assgnError } = await supabaseClient
                .from('schedule_assignments')
                .select('*, members(name)')
                .eq('schedule_id', schedule.id)
                .order('service_date');

            if (assgnError || !assignments || assignments.length === 0) {
                showPublicEmpty();
                if (tableContainer) tableContainer.classList.add('hidden');
                return;
            }

            grouped = groupByDate(assignments);
        }

        if (!grouped || grouped.length === 0) {
            showPublicEmpty();
            if (tableContainer) tableContainer.classList.add('hidden');
            return;
        }

        const semLabel = semester === 1 ? 'Januari - Juni' : 'Juli - Desember';
        const schedHeader = document.getElementById('publicScheduleHeader');
        if (periodLabel) {
            periodLabel.textContent = 'Jadwal Pelayanan Periode ' + semLabel + ' ' + year;
        }
        if (schedHeader) {
            schedHeader.classList.remove('hidden');
        }

        renderPublicTable(grouped);

    } catch (err) {
        console.error('Load public schedule error:', err);
        if (tbody) tbody.innerHTML = '<tr><td colspan="5" class="text-center text-danger" style="padding:24px;">Gagal memuat jadwal</td></tr>';
    }
}

function groupByDate(assignments) {
    const map = {};
    assignments.forEach(a => {
        const date = a.service_date;
        if (!map[date]) {
            map[date] = { service_date: date, Liturgos: [], Kolektan: [], Singer: [] };
        }
        const memberName = a.members ? a.members.name : 'Unknown';
        if (map[date][a.role]) {
            map[date][a.role].push(memberName);
        }
    });
    return Object.values(map).sort((a, b) => a.service_date.localeCompare(b.service_date));
}

function groupByDateFromView(viewRows) {
    const map = {};
    viewRows.forEach(row => {
        const date = row.service_date;
        if (!map[date]) {
            map[date] = { service_date: date, Liturgos: [], Kolektan: [], Singer: [] };
        }
        if (map[date][row.role]) {
            map[date][row.role].push(row.member_name);
        }
    });
    return Object.values(map).sort((a, b) => a.service_date.localeCompare(b.service_date));
}

let currentPublicGrouped = [];
let publicCurrentPage = 1;
let currentPublicViewMode = window.innerWidth <= 768 ? 'cards' : 'table';

function setPublicViewMode(mode) {
    currentPublicViewMode = mode;
    const cardsView = document.getElementById('publicCardsView');
    const tableView = document.getElementById('publicTableView');
    const btnCards = document.getElementById('btnViewCards');
    const btnTable = document.getElementById('btnViewTable');

    if (mode === 'cards') {
        if (cardsView) cardsView.style.display = 'flex';
        if (tableView) tableView.style.display = 'none';
        if (btnCards) btnCards.classList.add('active');
        if (btnTable) btnTable.classList.remove('active');
    } else {
        if (cardsView) cardsView.style.display = 'none';
        if (tableView) tableView.style.display = 'block';
        if (btnTable) btnTable.classList.add('active');
        if (btnCards) btnCards.classList.remove('active');
    }
}
window.setPublicViewMode = setPublicViewMode;

function getPublicPageSize() {
    const entriesSelect = document.getElementById('publicEntriesSelect');
    if (entriesSelect) {
        if (entriesSelect.value === 'all') return 9999;
        const val = parseInt(entriesSelect.value, 10);
        if (!isNaN(val) && val > 0) return val;
    }
    return window.innerWidth <= 768 ? 5 : 10;
}

function renderNumberedCell(items) {
    if (!items || items.length === 0) return '-';
    if (items.length === 1) return escapePublicHtml(items[0]);
    return '<div class="cell-numbered-list">' +
        items.map((name, idx) =>
            '<div class="cell-numbered-item"><span class="cell-num">' + (idx + 1) + '</span><span>' + escapePublicHtml(name) + '</span></div>'
        ).join('') +
        '</div>';
}

function renderPublicTable(grouped) {
    currentPublicGrouped = grouped || [];
    publicCurrentPage = 1;
    renderPublicCurrentPage();
}

function renderPublicCurrentPage() {
    const tbody = document.getElementById('publicTableBody');
    const cardsContainer = document.getElementById('publicCardsView');
    const pagContainer = document.getElementById('publicPaginationContainer');
    const pagInfo = document.getElementById('publicPaginationInfo');
    const pagButtons = document.getElementById('publicPaginationButtons');

    if (!tbody) return;

    if (currentPublicGrouped.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted" style="padding:24px;">Tidak ada data jadwal</td></tr>';
        if (cardsContainer) cardsContainer.innerHTML = '<div class="text-center text-muted" style="padding:24px;">Tidak ada data jadwal</div>';
        if (pagContainer) pagContainer.classList.add('hidden');
        return;
    }

    const pageSize = getPublicPageSize();
    const totalItems = currentPublicGrouped.length;
    const totalPages = Math.ceil(totalItems / pageSize) || 1;

    if (publicCurrentPage > totalPages) publicCurrentPage = totalPages;
    if (publicCurrentPage < 1) publicCurrentPage = 1;

    const startIdx = (publicCurrentPage - 1) * pageSize;
    const endIdx = Math.min(startIdx + pageSize, totalItems);
    const pageItems = currentPublicGrouped.slice(startIdx, endIdx);

    // Render Table View (desktop & tablet)
    tbody.innerHTML = pageItems.map((row, i) => {
        const globalIndex = startIdx + i + 1;
        return '<tr>' +
            '<td class="text-center font-bold">' + globalIndex + '</td>' +
            '<td style="white-space:nowrap; font-size:inherit;">' + formatPublicDate(row.service_date) + '</td>' +
            '<td>' + (row.Liturgos.map(escapePublicHtml).join(', ') || '-') + '</td>' +
            '<td>' + renderNumberedCell(row.Singer) + '</td>' +
            '<td>' + renderNumberedCell(row.Kolektan) + '</td>' +
            '</tr>';
    }).join('');

    // Render Cards View (mobile)
    if (cardsContainer) {
        cardsContainer.innerHTML = pageItems.map((row, i) => {
            const globalIndex = startIdx + i + 1;
            const liturgosStr = row.Liturgos.length > 0 ? row.Liturgos.map(escapePublicHtml).join(', ') : '-';
            return '<div class="public-card">' +
                '<div class="public-card-header">' +
                    '<div class="public-card-date">' +
                        '<span class="material-icons-outlined" style="font-size:16px; color:var(--primary);">event</span>' +
                        '<span>' + formatPublicDate(row.service_date) + '</span>' +
                    '</div>' +
                    '<span class="public-card-badge">#' + globalIndex + '</span>' +
                '</div>' +
                '<div class="public-card-body">' +
                    '<div class="public-role-group">' +
                        '<div class="role-badge role-liturgos">Liturgos</div>' +
                        '<div class="role-person">' + liturgosStr + '</div>' +
                    '</div>' +
                    '<div class="public-role-group">' +
                        '<div class="role-badge role-singer">Singer (' + row.Singer.length + ')</div>' +
                        '<div class="role-person-list">' + renderNumberedCell(row.Singer) + '</div>' +
                    '</div>' +
                    '<div class="public-role-group">' +
                        '<div class="role-badge role-kolektan">Kolektan (' + row.Kolektan.length + ')</div>' +
                        '<div class="role-person-list">' + renderNumberedCell(row.Kolektan) + '</div>' +
                    '</div>' +
                '</div>' +
            '</div>';
        }).join('');
    }

    setPublicViewMode(currentPublicViewMode);

    if (pagContainer) {
        pagContainer.classList.remove('hidden');
        if (pagInfo) {
            pagInfo.textContent = 'Menampilkan ' + (startIdx + 1) + '–' + endIdx + ' dari ' + totalItems + ' tanggal';
        }
        if (pagButtons) {
            let btnsHtml = '';
            btnsHtml += '<button type="button" class="btn-page" ' + (publicCurrentPage === 1 ? 'disabled' : '') + ' onclick="changePublicPage(' + (publicCurrentPage - 1) + ')"><span class="material-icons-outlined" style="font-size:16px;">chevron_left</span></button>';

            for (let p = 1; p <= totalPages; p++) {
                if (totalPages > 6 && Math.abs(p - publicCurrentPage) > 2 && p !== 1 && p !== totalPages) {
                    if (p === 2 || p === totalPages - 1) {
                        btnsHtml += '<span style="padding:0 4px;color:var(--text-light);align-self:center;">...</span>';
                    }
                    continue;
                }
                const active = p === publicCurrentPage ? 'active' : '';
                btnsHtml += '<button type="button" class="btn-page ' + active + '" onclick="changePublicPage(' + p + ')">' + p + '</button>';
            }

            btnsHtml += '<button type="button" class="btn-page" ' + (publicCurrentPage === totalPages ? 'disabled' : '') + ' onclick="changePublicPage(' + (publicCurrentPage + 1) + ')"><span class="material-icons-outlined" style="font-size:16px;">chevron_right</span></button>';
            pagButtons.innerHTML = btnsHtml;
        }
    }
}

function changePublicPage(newPage) {
    publicCurrentPage = newPage;
    renderPublicCurrentPage();
}

window.changePublicPage = changePublicPage;

function showPublicEmpty() {
    const tableContainer = document.getElementById('publicTableContainer');
    const emptyState = document.getElementById('publicEmptyState');
    const schedHeader = document.getElementById('publicScheduleHeader');
    if (tableContainer) tableContainer.classList.add('hidden');
    if (emptyState) emptyState.classList.remove('hidden');
    if (schedHeader) schedHeader.classList.add('hidden');
}

function formatPublicDate(dateStr) {
    if (!dateStr) return '-';
    let year, month, day;
    if (typeof dateStr === 'string') {
        const parts = dateStr.split('T')[0].split('-');
        if (parts.length === 3) {
            year = parseInt(parts[0], 10);
            month = parseInt(parts[1], 10) - 1;
            day = parseInt(parts[2], 10);
        }
    }
    if (year === undefined) {
        const d = new Date(dateStr);
        year = d.getFullYear();
        month = d.getMonth();
        day = d.getDate();
    }
    const months = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const dayName = days[new Date(year, month, day).getDay()];
    return dayName + ', ' + day + ' ' + months[month] + ' ' + year;
}

function escapePublicHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

document.addEventListener('DOMContentLoaded', () => {
    initPublicPage();
});
