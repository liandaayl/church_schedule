let currentSchedule = null;
let currentAssignments = [];
let currentGrouped = [];
let editingAssignment = null;

async function initScheduleViewPage() {
    populateViewFilters();
    setupViewEvents();

    const params = new URLSearchParams(window.location.search);
    const year = params.get('year');
    const semester = params.get('semester');
    if (year && semester) {
        document.getElementById('filterYear').value = year;
        document.getElementById('filterSemester').value = semester;
        await loadSchedule(parseInt(year), parseInt(semester));
    }
}

function populateViewFilters() {
    const yearSelect = document.getElementById('filterYear');
    const semSelect = document.getElementById('filterSemester');
    if (!yearSelect || !semSelect) return;

    const currentYear = new Date().getFullYear();
    yearSelect.innerHTML = '';
    for (let y = currentYear + 2; y >= currentYear - 2; y--) {
        const opt = document.createElement('option');
        opt.value = y;
        opt.textContent = y;
        if (y === currentYear) opt.selected = true;
        yearSelect.appendChild(opt);
    }

    const currentMonth = new Date().getMonth();
    semSelect.value = currentMonth < 6 ? '1' : '2';
}

function setupViewEvents() {
    const loadBtn = document.getElementById('loadScheduleBtn');
    if (loadBtn) {
        loadBtn.addEventListener('click', async () => {
            const year = parseInt(document.getElementById('filterYear').value);
            const semester = parseInt(document.getElementById('filterSemester').value);
            await loadSchedule(year, semester);
        });
    }

    const publishBtn = document.getElementById('publishBtn');
    if (publishBtn) {
        publishBtn.addEventListener('click', togglePublish);
    }

    const exportBtn = document.getElementById('exportPdfBtn');
    if (exportBtn) {
        exportBtn.addEventListener('click', handleExportPDF);
    }

    const deleteBtn = document.getElementById('deleteScheduleBtn');
    if (deleteBtn) {
        deleteBtn.addEventListener('click', handleDeleteSchedule);
    }

    const valBtn = document.getElementById('validationStatusBtn');
    const valDropdown = document.getElementById('validationDropdown');
    if (valBtn && valDropdown) {
        valBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            valDropdown.classList.toggle('show');
        });
        document.addEventListener('click', (e) => {
            if (!valBtn.contains(e.target) && !valDropdown.contains(e.target)) {
                valDropdown.classList.remove('show');
            }
        });
    }

    const saveEditBtn = document.getElementById('saveEditBtn');
    if (saveEditBtn) {
        saveEditBtn.addEventListener('click', saveAssignmentEdit);
    }

    document.querySelectorAll('#editModal .modal-close, #editModal .btn-cancel-edit').forEach(btn => {
        btn.addEventListener('click', () => {
            document.getElementById('editModal')?.classList.remove('active');
        });
    });

    const editModal = document.getElementById('editModal');
    if (editModal) {
        editModal.addEventListener('click', (e) => {
            if (e.target === editModal) editModal.classList.remove('active');
        });
    }
}

async function loadSchedule(year, semester) {
    const infoEl = document.getElementById('scheduleInfo');
    const tableContainer = document.getElementById('scheduleTableContainer');
    const tbody = document.getElementById('scheduleTableBody');
    const validationPanel = document.getElementById('validationPanel');

    if (tableContainer) tableContainer.classList.remove('hidden');
    if (tbody) tbody.innerHTML = '<tr><td colspan="6" class="text-center" style="padding:32px;"><div class="spinner" style="margin:0 auto;"></div></td></tr>';

    try {
        const { data: schedule, error: sErr } = await supabaseClient
            .from('schedules')
            .select('*')
            .eq('year', year)
            .eq('semester', semester)
            .maybeSingle();

        if (sErr || !schedule) {
            if (tbody) tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted" style="padding:32px;">Belum ada jadwal untuk periode ini. <a href="schedule.html">Buat jadwal baru →</a></td></tr>';
            if (infoEl) infoEl.classList.add('hidden');
            currentSchedule = null;
            return;
        }

        currentSchedule = schedule;

        const { data: assignments, error: aErr } = await supabaseClient
            .from('schedule_assignments')
            .select('*, members(id, name, gender, can_liturgos, can_kolektan, can_singer)')
            .eq('schedule_id', schedule.id)
            .order('service_date');

        if (aErr) throw aErr;
        currentAssignments = assignments || [];

        updateScheduleInfo(schedule);
        currentGrouped = groupAssignmentsByDate(currentAssignments);
        renderScheduleTable(currentGrouped);
        runValidation(currentGrouped);

    } catch (err) {
        console.error('Load schedule error:', err);
        if (tbody) tbody.innerHTML = '<tr><td colspan="6" class="text-center text-danger">Gagal memuat jadwal: ' + err.message + '</td></tr>';
    }
}

function updateScheduleInfo(schedule) {
    const infoEl = document.getElementById('scheduleInfo');
    const periodLabel = document.getElementById('schedulePeriodLabel');
    const statusBadge = document.getElementById('scheduleStatusBadge');
    const publishBtn = document.getElementById('publishBtn');

    if (infoEl) infoEl.classList.remove('hidden');

    const semLabel = schedule.semester === 1 ? 'Januari - Juni' : 'Juli - Desember';
    if (periodLabel) periodLabel.textContent = 'Periode ' + semLabel + ' ' + schedule.year;

    if (statusBadge) {
        if (schedule.status === 'published') {
            statusBadge.className = 'badge badge-success';
            statusBadge.textContent = 'Published';
        } else {
            statusBadge.className = 'badge badge-warning';
            statusBadge.textContent = 'Draft';
        }
    }

    if (publishBtn) {
        if (schedule.status === 'published') {
            publishBtn.innerHTML = '<span class="material-icons-outlined">unpublished</span> Unpublish';
            publishBtn.className = 'btn btn-warning btn-sm';
        } else {
            publishBtn.innerHTML = '<span class="material-icons-outlined">publish</span> Publish';
            publishBtn.className = 'btn btn-success btn-sm';
        }
    }
}

function groupAssignmentsByDate(assignments) {
    const map = {};
    assignments.forEach(a => {
        const date = a.service_date;
        if (!map[date]) {
            map[date] = { service_date: date, Liturgos: [], Kolektan: [], Singer: [] };
        }
        map[date][a.role].push({
            assignmentId: a.id,
            memberId: a.members?.id || a.member_id,
            name: a.members?.name || 'Unknown',
            gender: a.members?.gender || '?'
        });
    });
    return Object.values(map).sort((a, b) => a.service_date.localeCompare(b.service_date));
}

function renderScheduleTable(grouped) {
    const tbody = document.getElementById('scheduleTableBody');
    if (!tbody) return;

    if (grouped.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted" style="padding:32px;">Tidak ada data penugasan</td></tr>';
        return;
    }

    tbody.innerHTML = grouped.map((row, i) => {
        const liturgosHtml = renderRoleCell(row.Liturgos);
        const singerHtml = renderRoleCell(row.Singer);
        const kolektanHtml = renderRoleCell(row.Kolektan);

        return '<tr>' +
            '<td class="text-center font-bold">' + (i + 1) + '</td>' +
            '<td style="white-space:nowrap;">' + formatDateIndonesian(row.service_date) + '</td>' +
            '<td class="schedule-cell">' + liturgosHtml + '</td>' +
            '<td class="schedule-cell">' + singerHtml + '</td>' +
            '<td class="schedule-cell">' + kolektanHtml + '</td>' +
            '<td class="text-center" style="white-space:nowrap;">' +
                '<button type="button" class="btn btn-secondary btn-sm" onclick="openDateEditModal(\'' + row.service_date + '\')" title="Edit seluruh penugasan pada tanggal ini" style="padding:5px 12px; font-size:12px; display:inline-flex; align-items:center; gap:4px;">' +
                    '<span class="material-icons-outlined" style="font-size:15px;">edit</span> Edit' +
                '</button>' +
            '</td>' +
            '</tr>';
    }).join('');
}

function renderRoleCell(members) {
    if (!members || members.length === 0) {
        return '<span class="text-danger" style="font-size:12px;">⚠ Kosong</span>';
    }

    return '<div class="role-cell-members">' +
        members.map((m, idx) => {
            const genderIcon = m.gender === 'L' ? '♂' : '♀';
            const numLabel = members.length > 1 ? '<span class="cell-num" style="margin-right:5px;">' + (idx + 1) + '</span>' : '';
            return '<div class="schedule-name">' +
                '<span>' + numLabel + genderIcon + ' ' + escapeHtml(m.name) + '</span>' +
                '</div>';
        }).join('') +
        '</div>';
}

async function openRoleEditModal(date, role) {
    const modal = document.getElementById('editModal');
    const titleEl = document.getElementById('editModalTitle');
    const subtitleEl = document.getElementById('editModalSubtitle');
    const ruleHintEl = document.getElementById('editModalRuleHint');
    const alertEl = document.getElementById('editModalAlert');
    const slotsContainer = document.getElementById('editSlotsContainer');

    if (!modal || !slotsContainer) return;

    if (alertEl) {
        alertEl.classList.add('hidden');
        alertEl.textContent = '';
    }

    const dateAssignments = currentAssignments.filter(a => a.service_date === date);
    const roleAssignments = dateAssignments.filter(a => a.role === role);

    if (titleEl) titleEl.textContent = 'Edit Petugas ' + role + ' (' + roleAssignments.length + ' Anggota)';
    if (subtitleEl) subtitleEl.textContent = formatDateIndonesian(date);

    if (ruleHintEl) {
        ruleHintEl.classList.remove('hidden');
        if (role === 'Singer') {
            ruleHintEl.innerHTML = '💡 <strong>Aturan Singer:</strong> 2 Perempuan + 1 Laki-laki. Anda dapat mengganti semua atau salah satu dari 3 anggota di bawah:';
        } else if (role === 'Kolektan') {
            ruleHintEl.innerHTML = '💡 <strong>Aturan Kolektan:</strong> 1 Laki-laki + 1 Perempuan. Anda dapat mengganti kedua anggota di bawah:';
        } else {
            ruleHintEl.innerHTML = '💡 <strong>Aturan Liturgos:</strong> Mengikuti urutan pola gender L - P - P sepanjang tahun.';
        }
    }

    slotsContainer.innerHTML = '<div class="text-center text-muted" style="padding:24px;"><div class="spinner" style="margin:0 auto 8px;"></div>Memuat data anggota...</div>';
    modal.classList.add('active');

    try {
        const capField = 'can_' + role.toLowerCase();
        const { data: members, error } = await supabaseClient
            .from('members')
            .select('*')
            .eq(capField, true)
            .order('name');

        if (error) throw error;

        // Anggota yang sudah bertugas di peran LAIN pada tanggal yang sama tidak boleh dipilih
        const assignedOtherRoles = dateAssignments
            .filter(a => a.role !== role)
            .map(a => a.member_id);

        const eligible = (members || []).filter(m => !assignedOtherRoles.includes(m.id));

        let html = '';
        roleAssignments.forEach((a, idx) => {
            const curMember = a.members || {};
            const slotNum = roleAssignments.length > 1 ? ' ' + (idx + 1) : '';
            html += '<div class="edit-slot-group">' +
                '<label class="form-label">' +
                    '<span>' + role + slotNum + '</span>' +
                    '<span class="prev-info">Saat ini: ' + (curMember.gender === 'L' ? '♂ ' : '♀ ') + escapeHtml(curMember.name || '-') + '</span>' +
                '</label>' +
                '<select class="form-select edit-slot-select" data-assignment-id="' + a.id + '" data-original-member-id="' + a.member_id + '">' +
                    '<option value="">— Pilih Anggota —</option>' +
                    eligible.map(m => {
                        const g = m.gender === 'L' ? '♂' : '♀';
                        const selected = m.id === a.member_id ? ' selected' : '';
                        return '<option value="' + m.id + '"' + selected + '>' + g + ' ' + escapeHtml(m.name) + '</option>';
                    }).join('') +
                '</select>' +
            '</div>';
        });

        slotsContainer.innerHTML = html;
    } catch (err) {
        console.error('Load role edit members error:', err);
        slotsContainer.innerHTML = '<div class="text-danger" style="padding:16px;">Gagal memuat data anggota: ' + (err.message || err) + '</div>';
    }
}

async function openDateEditModal(date) {
    const modal = document.getElementById('editModal');
    const titleEl = document.getElementById('editModalTitle');
    const subtitleEl = document.getElementById('editModalSubtitle');
    const ruleHintEl = document.getElementById('editModalRuleHint');
    const alertEl = document.getElementById('editModalAlert');
    const slotsContainer = document.getElementById('editSlotsContainer');

    if (!modal || !slotsContainer) return;

    if (alertEl) {
        alertEl.classList.add('hidden');
        alertEl.textContent = '';
    }

    if (titleEl) titleEl.textContent = 'Edit Semua Petugas Pelayanan (6 Orang)';
    if (subtitleEl) subtitleEl.textContent = formatDateIndonesian(date);
    if (ruleHintEl) {
        ruleHintEl.classList.remove('hidden');
        ruleHintEl.innerHTML = '💡 Edit sekaligus seluruh petugas: <strong>1 Liturgos</strong>, <strong>3 Singer</strong>, dan <strong>2 Kolektan</strong>.';
    }

    slotsContainer.innerHTML = '<div class="text-center text-muted" style="padding:24px;"><div class="spinner" style="margin:0 auto 8px;"></div>Memuat data anggota...</div>';
    modal.classList.add('active');

    try {
        const { data: allMembers, error } = await supabaseClient
            .from('members')
            .select('*')
            .order('name');

        if (error) throw error;

        const dateAssignments = currentAssignments.filter(a => a.service_date === date);
        const roles = ['Liturgos', 'Singer', 'Kolektan'];

        let html = '';
        roles.forEach(role => {
            const roleAssignments = dateAssignments.filter(a => a.role === role);
            const capField = 'can_' + role.toLowerCase();
            const eligible = (allMembers || []).filter(m => m[capField] === true);

            html += '<div style="margin-top:14px; margin-bottom:6px; font-weight:700; color:var(--text); font-size:13px; display:flex; align-items:center; gap:6px;">' +
                '<span class="material-icons-outlined" style="font-size:16px; color:var(--primary);">' + (role === 'Liturgos' ? 'record_voice_over' : (role === 'Singer' ? 'music_note' : 'volunteer_activism')) + '</span> ' +
                role + ' (' + roleAssignments.length + ' Orang)' +
                '</div>';

            roleAssignments.forEach((a, idx) => {
                const curMember = a.members || {};
                const slotLabel = roleAssignments.length > 1 ? role + ' ' + (idx + 1) : role;
                html += '<div class="edit-slot-group">' +
                    '<label class="form-label">' +
                        '<span>' + slotLabel + '</span>' +
                        '<span class="prev-info">Saat ini: ' + (curMember.gender === 'L' ? '♂ ' : '♀ ') + escapeHtml(curMember.name || '-') + '</span>' +
                    '</label>' +
                    '<select class="form-select edit-slot-select" data-assignment-id="' + a.id + '" data-original-member-id="' + a.member_id + '">' +
                        '<option value="">— Pilih Anggota —</option>' +
                        eligible.map(m => {
                            const g = m.gender === 'L' ? '♂' : '♀';
                            const selected = m.id === a.member_id ? ' selected' : '';
                            return '<option value="' + m.id + '"' + selected + '>' + g + ' ' + escapeHtml(m.name) + '</option>';
                        }).join('') +
                    '</select>' +
                '</div>';
            });
        });

        slotsContainer.innerHTML = html;
    } catch (err) {
        console.error('Load date edit members error:', err);
        slotsContainer.innerHTML = '<div class="text-danger" style="padding:16px;">Gagal memuat data anggota: ' + (err.message || err) + '</div>';
    }
}

async function saveAssignmentEdit() {
    const alertEl = document.getElementById('editModalAlert');
    if (alertEl) {
        alertEl.classList.add('hidden');
        alertEl.textContent = '';
    }

    const selectEls = Array.from(document.querySelectorAll('.edit-slot-select'));
    if (selectEls.length === 0) return;

    // Pastikan tidak ada dropdown yang kosong
    for (const sel of selectEls) {
        if (!sel.value) {
            if (alertEl) {
                alertEl.textContent = 'Harap pilih anggota untuk setiap posisi (tidak boleh kosong).';
                alertEl.classList.remove('hidden');
            } else {
                showToast('Semua posisi harus diisi', 'error');
            }
            return;
        }
    }

    // Pastikan tidak ada anggota yang dipilih ganda pada hari yang sama
    const chosenIds = selectEls.map(s => s.value);
    const uniqueChosen = new Set(chosenIds);
    if (uniqueChosen.size !== chosenIds.length) {
        if (alertEl) {
            alertEl.textContent = 'Perhatian: Ada anggota yang dipilih lebih dari satu kali pada tanggal yang sama!';
            alertEl.classList.remove('hidden');
        } else {
            showToast('Anggota tidak boleh bertugas ganda pada hari yang sama', 'error');
        }
        return;
    }

    // Cek apakah ada perubahan
    const changes = selectEls.filter(sel => sel.value !== sel.dataset.originalMemberId);
    if (changes.length === 0) {
        showToast('Tidak ada perubahan yang disimpan', 'info');
        document.getElementById('editModal')?.classList.remove('active');
        return;
    }

    const saveBtn = document.getElementById('saveEditBtn');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px;"></span> Menyimpan...';
    }

    try {
        const updatePromises = changes.map(sel =>
            supabaseClient
                .from('schedule_assignments')
                .update({ member_id: sel.value })
                .eq('id', sel.dataset.assignmentId)
        );

        const results = await Promise.all(updatePromises);
        for (const res of results) {
            if (res.error) throw res.error;
        }

        showToast(changes.length + ' penugasan berhasil diperbarui', 'success');
        document.getElementById('editModal')?.classList.remove('active');

        if (currentSchedule) {
            await loadSchedule(currentSchedule.year, currentSchedule.semester);
        }
    } catch (err) {
        console.error('Save assignment edit error:', err);
        if (alertEl) {
            alertEl.textContent = 'Gagal menyimpan: ' + (err.message || err);
            alertEl.classList.remove('hidden');
        } else {
            showToast('Gagal menyimpan: ' + err.message, 'error');
        }
    } finally {
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = '<span class="material-icons-outlined">save</span> Simpan Perubahan';
        }
    }
}

window.openRoleEditModal = openRoleEditModal;
window.openDateEditModal = openDateEditModal;
window.openEditModal = openRoleEditModal;

async function togglePublish() {
    if (!currentSchedule) return;

    const newStatus = currentSchedule.status === 'published' ? 'draft' : 'published';
    const action = newStatus === 'published' ? 'mempublikasikan' : 'membatalkan publikasi';

    if (!confirm('Apakah Anda yakin ingin ' + action + ' jadwal ini?')) return;

    try {
        const { error } = await supabaseClient
            .from('schedules')
            .update({ status: newStatus })
            .eq('id', currentSchedule.id);

        if (error) throw error;

        showToast('Jadwal berhasil di-' + (newStatus === 'published' ? 'publish' : 'unpublish'), 'success');
        await loadSchedule(currentSchedule.year, currentSchedule.semester);

    } catch (err) {
        console.error('Publish error:', err);
        showToast('Gagal: ' + err.message, 'error');
    }
}

function handleExportPDF() {
    if (!currentSchedule || currentGrouped.length === 0) {
        showToast('Tidak ada data untuk diekspor', 'error');
        return;
    }

    const pdfData = currentGrouped.map(row => ({
        service_date: row.service_date,
        liturgos: row.Liturgos.map(m => m.name).join(', '),
        kolektan: row.Kolektan.map(m => m.name),
        singer: row.Singer.map(m => m.name)
    }));

    if (typeof exportSchedulePDF === 'function') {
        exportSchedulePDF(pdfData, currentSchedule.year, currentSchedule.semester);
        showToast('PDF berhasil diunduh', 'success');
    } else {
        showToast('Modul PDF belum dimuat', 'error');
    }
}

async function handleDeleteSchedule() {
    if (!currentSchedule) return;

    if (!confirm('PERINGATAN: Jadwal ini akan dihapus beserta seluruh penugasannya. Lanjutkan?')) return;

    try {
        const { error } = await supabaseClient
            .from('schedules')
            .delete()
            .eq('id', currentSchedule.id);

        if (error) throw error;

        showToast('Jadwal berhasil dihapus', 'success');
        currentSchedule = null;
        currentAssignments = [];
        currentGrouped = [];

        const infoEl = document.getElementById('scheduleInfo');
        const tableContainer = document.getElementById('scheduleTableContainer');
        const validationPanel = document.getElementById('validationPanel');
        if (infoEl) infoEl.classList.add('hidden');
        if (tableContainer) tableContainer.classList.add('hidden');
        if (validationPanel) validationPanel.classList.add('hidden');

    } catch (err) {
        console.error('Delete schedule error:', err);
        showToast('Gagal menghapus: ' + err.message, 'error');
    }
}

function runValidation(grouped) {
    const list = document.getElementById('validationList');
    const statusBtn = document.getElementById('validationStatusBtn');
    const statusIcon = document.getElementById('valStatusIcon');
    const statusText = document.getElementById('valStatusText');
    const summaryBadge = document.getElementById('valSummaryBadge');

    if (!statusBtn && !list) return;

    const checks = [];

    let allFilled = true;
    let emptySlots = 0;
    grouped.forEach(row => {
        if (row.Liturgos.length < 1) { allFilled = false; emptySlots++; }
        if (row.Kolektan.length < 2) { allFilled = false; emptySlots += (2 - row.Kolektan.length); }
        if (row.Singer.length < 3) { allFilled = false; emptySlots += (3 - row.Singer.length); }
    });
    checks.push({
        status: allFilled ? 'pass' : 'fail',
        text: allFilled ? 'Semua posisi terisi (tepat 6 petugas per tanggal)' : emptySlots + ' slot kosong ditemukan'
    });

    let noDuplicates = true;
    grouped.forEach(row => {
        const ids = [...row.Liturgos, ...row.Kolektan, ...row.Singer].map(m => m.memberId);
        const unique = new Set(ids);
        if (unique.size !== ids.length) noDuplicates = false;
    });
    checks.push({
        status: noDuplicates ? 'pass' : 'fail',
        text: noDuplicates ? 'Tidak ada penugasan ganda pada tanggal yang sama' : 'Ditemukan anggota dengan tugas ganda pada hari yang sama'
    });

    let liturgosPatternOk = true;
    if (currentSchedule && typeof getAllAnnualServiceDates === 'function') {
        const allYear = getAllAnnualServiceDates(currentSchedule.year);
        const dateIdxMap = {};
        allYear.forEach((d, idx) => { dateIdxMap[d.dateStr] = idx; });

        grouped.forEach(row => {
            if (row.Liturgos.length === 1) {
                const idx = dateIdxMap[row.service_date];
                if (idx !== undefined) {
                    const expected = (idx % 3 === 0) ? 'L' : 'P';
                    if (row.Liturgos[0].gender !== expected) liturgosPatternOk = false;
                }
            }
        });
    }
    checks.push({
        status: liturgosPatternOk ? 'pass' : 'warn',
        text: liturgosPatternOk ? 'Pola gender Liturgos sesuai (L–P–P)' : 'Ada Liturgos yang tidak sesuai urutan pola gender L–P–P'
    });

    let kolektanGenderOk = true;
    grouped.forEach(row => {
        if (row.Kolektan.length === 2) {
            const genders = row.Kolektan.map(m => m.gender);
            if (!genders.includes('L') || !genders.includes('P')) kolektanGenderOk = false;
        }
    });
    checks.push({
        status: kolektanGenderOk ? 'pass' : 'warn',
        text: kolektanGenderOk ? 'Gender Kolektan sesuai (1L + 1P)' : 'Ada Kolektan yang tidak memenuhi aturan gender'
    });

    let singerGenderOk = true;
    grouped.forEach(row => {
        if (row.Singer.length === 3) {
            const males = row.Singer.filter(m => m.gender === 'L').length;
            const females = row.Singer.filter(m => m.gender === 'P').length;
            if (males !== 1 || females !== 2) {
                singerGenderOk = false;
            }
        }
    });
    checks.push({
        status: singerGenderOk ? 'pass' : 'warn',
        text: singerGenderOk ? 'Gender Singer sesuai (2P + 1L)' : 'Ada Singer yang tidak memenuhi aturan gender (harus 2 Perempuan + 1 Laki-laki)'
    });

    let consecutiveRepeats = 0;
    for (let i = 1; i < grouped.length; i++) {
        const prev = grouped[i - 1];
        const curr = grouped[i];
        ['Liturgos', 'Kolektan', 'Singer'].forEach(role => {
            const prevIds = new Set(prev[role].map(m => m.memberId));
            curr[role].forEach(m => {
                if (prevIds.has(m.memberId)) consecutiveRepeats++;
            });
        });
    }
    checks.push({
        status: consecutiveRepeats === 0 ? 'pass' : 'warn',
        text: consecutiveRepeats === 0 ? 'Tidak ada penugasan posisi sama berturut-turut' : consecutiveRepeats + ' pengulangan posisi berturut-turut ditemukan'
    });

    const hasFail = checks.some(c => c.status === 'fail');
    const warnCount = checks.filter(c => c.status === 'warn').length;

    let overall = 'pass';
    if (hasFail) {
        overall = 'fail';
    } else if (warnCount > 0) {
        overall = 'warn';
    }

    if (statusBtn) {
        statusBtn.classList.remove('status-pass', 'status-warn', 'status-fail');
        statusBtn.classList.add('status-' + overall);
    }
    if (statusIcon) {
        statusIcon.textContent = overall === 'pass' ? 'check_circle' : (overall === 'warn' ? 'warning' : 'cancel');
    }
    if (statusText) {
        statusText.textContent = overall === 'pass' ? 'Valid' : (overall === 'warn' ? 'Catatan (' + warnCount + ')' : 'Tidak Sesuai');
    }
    if (summaryBadge) {
        summaryBadge.className = 'badge ' + (overall === 'pass' ? 'badge-success' : (overall === 'warn' ? 'badge-warning' : 'badge-danger'));
        summaryBadge.textContent = overall === 'pass' ? 'Semua Sesuai' : (overall === 'warn' ? warnCount + ' Catatan' : 'Ada Ketidaksesuaian');
    }

    if (list) {
        const iconMap = { pass: 'check_circle', fail: 'cancel', warn: 'warning' };
        list.innerHTML = checks.map(c => {
            return '<div class="validation-item validation-' + c.status + '">' +
                '<span class="material-icons-outlined">' + iconMap[c.status] + '</span>' +
                '<span>' + c.text + '</span>' +
                '</div>';
        }).join('');
    }
}

function formatDateIndonesian(dateStr) {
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

function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

if (typeof showToast === 'undefined') {
    function showToast(message, type) {
        type = type || 'success';
        let container = document.getElementById('toastContainer');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toastContainer';
            container.className = 'toast-container';
            document.body.appendChild(container);
        }
        const iconMap = { success: 'check_circle', error: 'error', info: 'info' };
        const toast = document.createElement('div');
        toast.className = 'toast toast-' + type;
        toast.innerHTML =
            '<span class="material-icons-outlined" style="color:var(--' + (type === 'error' ? 'danger' : type) + ');">' +
            (iconMap[type] || 'info') + '</span><span>' + message + '</span>';
        container.appendChild(toast);
        setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 300); }, 3000);
    }
}
