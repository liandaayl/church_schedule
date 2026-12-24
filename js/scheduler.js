function getEasterSunday(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month - 1, day);
}

function formatDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
}

function toDateString(d) {
    if (typeof d === 'string') return d.split('T')[0];
    return formatDate(d);
}

function getAllAnnualServiceDates(year) {
    const datesMap = new Map();

    function addDate(d, label) {
        const key = formatDate(d);
        if (!datesMap.has(key)) {
            datesMap.set(key, { date: new Date(d), dateStr: key, label });
        } else {
            datesMap.get(key).label += ' & ' + label;
        }
    }

    const curr = new Date(year, 0, 1);
    while (curr.getFullYear() === year) {
        if (curr.getDay() === 0) {
            addDate(curr, 'Ibadah Minggu');
        }
        curr.setDate(curr.getDate() + 1);
    }

    addDate(new Date(year, 0, 1), 'Ibadah Tahun Baru');

    const easter = getEasterSunday(year);
    const goodFriday = new Date(easter);
    goodFriday.setDate(easter.getDate() - 2);
    addDate(goodFriday, 'Jumat Agung');

    const easterMonday = new Date(easter);
    easterMonday.setDate(easter.getDate() + 1);
    addDate(easterMonday, 'Senin Paskah');

    const ascension = new Date(easter);
    ascension.setDate(easter.getDate() + 39);
    addDate(ascension, 'Kenaikan Tuhan Yesus');

    const pentecost = new Date(easter);
    pentecost.setDate(easter.getDate() + 49);
    addDate(pentecost, 'Hari Pentakosta');

    const whitMonday = new Date(easter);
    whitMonday.setDate(easter.getDate() + 50);
    addDate(whitMonday, 'Ibadah Setelah Pentakosta');

    addDate(new Date(year, 11, 24), 'Ibadah Menjelang Natal');
    addDate(new Date(year, 11, 25), 'Hari Natal');
    addDate(new Date(year, 11, 26), 'Ibadah Setelah Natal');
    addDate(new Date(year, 11, 31), 'Ibadah Akhir Tahun');

    const allDates = Array.from(datesMap.values()).sort((a, b) => a.date - b.date);
    allDates.forEach((item, idx) => {
        item.annualIndex = idx;
        item.liturgosGender = (idx % 3 === 0) ? 'L' : 'P';
    });

    return allDates;
}

function getServiceDatesInPeriod(year, semester) {
    const all = getAllAnnualServiceDates(year);
    return all.filter(d => semester === 1 ? d.date.getMonth() < 6 : d.date.getMonth() >= 6);
}

function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function createRolePool(members, seedCounts, avoidLastIds) {
    const pool = {
        all: members.slice(),
        remaining: [],
        round: 0
    };

    function refill(avoidIds) {
        pool.round++;
        const shuffled = shuffleArray(pool.all);
        if (avoidIds && avoidIds.size > 0 && shuffled.length > 1) {
            const safe = shuffled.filter(m => !avoidIds.has(m.id));
            const avoided = shuffled.filter(m => avoidIds.has(m.id));
            pool.remaining = safe.concat(avoided);
        } else {
            pool.remaining = shuffled;
        }
    }

    if (seedCounts && pool.all.length > 0) {
        const shuffled = shuffleArray(pool.all);
        shuffled.sort((a, b) => (seedCounts[a.id] || 0) - (seedCounts[b.id] || 0));
        if (avoidLastIds && avoidLastIds.size > 0 && shuffled.length > 1) {
            const safe = shuffled.filter(m => !avoidLastIds.has(m.id));
            const avoided = shuffled.filter(m => avoidLastIds.has(m.id));
            pool.remaining = safe.concat(avoided);
        } else {
            pool.remaining = shuffled;
        }
        pool.round = 1;
    } else {
        refill(avoidLastIds);
    }

    pool.pick = function (excludedToday, avoidPrevSameRole, avoidPrevAnyRole, currentDate, assignmentCounts, lastAssignmentDate) {
        if (pool.all.length === 0) return null;

        function selectBestIndex(candidates) {
            let bestIdx = -1;
            let bestScore = Infinity;

            for (let i = 0; i < candidates.length; i++) {
                const m = candidates[i];
                if (excludedToday.has(m.id)) continue;

                // Skor lebih kecil = lebih diprioritaskan
                let penalty = 0;
                if (avoidPrevSameRole && avoidPrevSameRole.has(m.id)) penalty += 100000;
                if (avoidPrevAnyRole && avoidPrevAnyRole.has(m.id)) penalty += 10000;

                // Utamakan anggota dengan total tugas paling sedikit di semua peran
                const totalCount = assignmentCounts[m.id] || 0;
                penalty += totalCount * 100;

                // Jika baru bertugas berdekatan (<= 7 hari), beri penalti tambahan
                const lastDate = lastAssignmentDate[m.id];
                if (lastDate && currentDate) {
                    const daysSince = (currentDate.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24);
                    if (daysSince <= 7) penalty += 500;
                    // Makin lama istirahat, makin kecil skornya
                    penalty -= Math.min(daysSince, 60) * 0.5;
                } else {
                    // Belum pernah bertugas sama sekali -> prioritas tertinggi
                    penalty -= 40;
                }

                // Tie-breaker: urutan acak dari pool.remaining (i lebih kecil sedikit lebih unggul)
                penalty += i * 0.01;

                if (penalty < bestScore) {
                    bestScore = penalty;
                    bestIdx = i;
                }
            }

            return bestIdx;
        }

        // 1. Cari kandidat terbaik dari sisa antrean putaran ini
        let idx = selectBestIndex(pool.remaining);

        // 2. Jika putaran ini habis atau semua sisanya bentrok hari ini -> remix putaran baru
        if (idx === -1) {
            const prevRemainingIds = new Set(pool.remaining.map(m => m.id));
            refill(avoidPrevSameRole);

            // Prioritaskan kandidat yang sempat ter-skip karena bentrok di tanggal sebelumnya
            if (prevRemainingIds.size > 0) {
                const carryOver = pool.remaining.filter(m => prevRemainingIds.has(m.id));
                const others = pool.remaining.filter(m => !prevRemainingIds.has(m.id));
                pool.remaining = carryOver.concat(others);
            }

            idx = selectBestIndex(pool.remaining);
        }

        if (idx === -1) return null;
        const [picked] = pool.remaining.splice(idx, 1);
        return picked;
    };

    return pool;
}

async function generateSchedule(year, semester, onProgress) {
    const warnings = [];

    function progress(pct, msg, detail) {
        if (onProgress) onProgress(pct, msg, detail || '');
    }

    progress(5, 'Mengambil data anggota...', '');

    const { data: members, error } = await supabaseClient
        .from('members')
        .select('*')
        .order('name');

    if (error) throw new Error('Gagal mengambil data anggota: ' + error.message);
    if (!members || members.length === 0) throw new Error('Tidak ada data anggota. Tambahkan anggota terlebih dahulu.');

    progress(10, 'Mempersiapkan data...', members.length + ' anggota ditemukan');

    const liturgosCandidates = members.filter(m => m.can_liturgos);
    const kolektanCandidates = members.filter(m => m.can_kolektan);
    const singerCandidates = members.filter(m => m.can_singer);

    const liturgosMale = liturgosCandidates.filter(m => m.gender === 'L');
    const liturgosFemale = liturgosCandidates.filter(m => m.gender === 'P');
    const kolektanMale = kolektanCandidates.filter(m => m.gender === 'L');
    const kolektanFemale = kolektanCandidates.filter(m => m.gender === 'P');
    const singerMale = singerCandidates.filter(m => m.gender === 'L');
    const singerFemale = singerCandidates.filter(m => m.gender === 'P');

    if (liturgosMale.length === 0) warnings.push({ type: 'warning', date: null, role: 'Liturgos', message: 'Tidak ada Liturgos laki-laki. Pola gender L–P–P mungkin tidak terpenuhi.' });
    if (liturgosFemale.length === 0) warnings.push({ type: 'warning', date: null, role: 'Liturgos', message: 'Tidak ada Liturgos perempuan. Pola gender L–P–P mungkin tidak terpenuhi.' });
    if (kolektanMale.length === 0) warnings.push({ type: 'warning', date: null, role: 'Kolektan', message: 'Tidak ada Kolektan laki-laki. Aturan gender (1L + 1P) tidak terpenuhi.' });
    if (kolektanFemale.length === 0) warnings.push({ type: 'warning', date: null, role: 'Kolektan', message: 'Tidak ada Kolektan perempuan. Aturan gender (1L + 1P) tidak terpenuhi.' });
    if (singerMale.length === 0) warnings.push({ type: 'warning', date: null, role: 'Singer', message: 'Tidak ada Singer laki-laki. Aturan gender (2P + 1L) tidak terpenuhi.' });
    if (singerFemale.length < 2) warnings.push({ type: 'warning', date: null, role: 'Singer', message: 'Kandidat Singer perempuan kurang dari 2. Aturan gender (2P + 1L) tidak terpenuhi.' });

    const serviceDates = getServiceDatesInPeriod(year, semester);
    progress(15, 'Menyiapkan tanggal pelayanan...', serviceDates.length + ' tanggal pelayanan dalam periode ini');

    const assignments = [];
    const assignmentCounts = {};
    const lastAssignmentDate = {};
    const dateAssignments = {};
    let previousDateRoles = { Liturgos: new Set(), Kolektan: new Set(), Singer: new Set() };
    let previousDateAll = new Set();

    members.forEach(m => {
        assignmentCounts[m.id] = 0;
    });

    const sem1RoleCounts = {
        Liturgos: {},
        Kolektan: {},
        Singer: {}
    };
    let hasSem1 = false;

    if (semester === 2) {
        try {
            const { data: sem1 } = await supabaseClient
                .from('schedules')
                .select('id')
                .eq('year', year)
                .eq('semester', 1)
                .maybeSingle();

            if (sem1) {
                const { data: sem1Assignments } = await supabaseClient
                    .from('schedule_assignments')
                    .select('*, members(id, name, gender)')
                    .eq('schedule_id', sem1.id)
                    .order('service_date');

                if (sem1Assignments && sem1Assignments.length > 0) {
                    hasSem1 = true;
                    sem1Assignments.forEach(a => {
                        assignmentCounts[a.member_id] = (assignmentCounts[a.member_id] || 0) + 1;
                        lastAssignmentDate[a.member_id] = new Date(a.service_date);
                        if (sem1RoleCounts[a.role]) {
                            sem1RoleCounts[a.role][a.member_id] = (sem1RoleCounts[a.role][a.member_id] || 0) + 1;
                        }
                    });

                    const lastDate = sem1Assignments[sem1Assignments.length - 1].service_date;
                    const lastDateAssgns = sem1Assignments.filter(a => a.service_date === lastDate);
                    lastDateAssgns.forEach(a => {
                        if (previousDateRoles[a.role]) previousDateRoles[a.role].add(a.member_id);
                        previousDateAll.add(a.member_id);
                    });
                }
            }
        } catch (e) {
            console.warn('Gagal membaca riwayat semester 1:', e);
        }
    }

    // Pool round-robin per peran & gender; di-remix otomatis saat semua nama dalam pool sudah bertugas
    const pools = {
        Liturgos: {
            L: createRolePool(liturgosMale, hasSem1 ? sem1RoleCounts.Liturgos : null, previousDateRoles.Liturgos),
            P: createRolePool(liturgosFemale, hasSem1 ? sem1RoleCounts.Liturgos : null, previousDateRoles.Liturgos)
        },
        Singer: {
            P: createRolePool(singerFemale, hasSem1 ? sem1RoleCounts.Singer : null, previousDateRoles.Singer),
            L: createRolePool(singerMale, hasSem1 ? sem1RoleCounts.Singer : null, previousDateRoles.Singer)
        },
        Kolektan: {
            L: createRolePool(kolektanMale, hasSem1 ? sem1RoleCounts.Kolektan : null, previousDateRoles.Kolektan),
            P: createRolePool(kolektanFemale, hasSem1 ? sem1RoleCounts.Kolektan : null, previousDateRoles.Kolektan)
        }
    };

    for (let si = 0; si < serviceDates.length; si++) {
        const sDate = serviceDates[si];
        const dateStr = sDate.dateStr;
        dateAssignments[dateStr] = new Set();
        const currentDateRoles = { Liturgos: new Set(), Kolektan: new Set(), Singer: new Set() };

        const pct = 20 + Math.round((si / serviceDates.length) * 70);
        progress(pct, 'Menjadwalkan ' + (si + 1) + ' dari ' + serviceDates.length + '...', sDate.label + ' (' + dateStr + ')');

        if (si % 3 === 0) await new Promise(r => setTimeout(r, 20));

        function assignSlot(role, gender) {
            const picked = pools[role][gender].pick(
                dateAssignments[dateStr],
                previousDateRoles[role],
                previousDateAll,
                sDate.date,
                assignmentCounts,
                lastAssignmentDate
            );
            if (picked) {
                assignments.push({
                    service_date: sDate.date,
                    service_date_str: dateStr,
                    member_id: picked.id,
                    member_name: picked.name,
                    gender: picked.gender,
                    role: role
                });
                dateAssignments[dateStr].add(picked.id);
                assignmentCounts[picked.id] = (assignmentCounts[picked.id] || 0) + 1;
                lastAssignmentDate[picked.id] = sDate.date;
                currentDateRoles[role].add(picked.id);
                return true;
            }
            return false;
        }

        // 1. Liturgos: pola L - P - P
        const litGender = sDate.liturgosGender;
        if (!assignSlot('Liturgos', litGender)) {
            warnings.push({
                type: 'error',
                date: dateStr,
                role: 'Liturgos',
                message: 'Jadwal tanggal ' + dateStr + ' belum dapat dibuat karena tidak tersedia anggota ' + (litGender === 'L' ? 'laki-laki' : 'perempuan') + ' yang memenuhi syarat sebagai Liturgos.'
            });
        }

        // 2. Singer: pola P - L - P
        const singerPattern = ['P', 'L', 'P'];
        let singerFemaleMissing = 0;
        let singerMaleMissing = 0;
        for (const g of singerPattern) {
            if (!assignSlot('Singer', g)) {
                if (g === 'L') singerMaleMissing++;
                else singerFemaleMissing++;
            }
        }
        if (singerMaleMissing > 0) {
            warnings.push({
                type: 'error',
                date: dateStr,
                role: 'Singer',
                message: 'Jadwal tanggal ' + dateStr + ' belum dapat dibuat karena tidak tersedia anggota laki-laki yang memenuhi syarat sebagai Singer.'
            });
        }
        if (singerFemaleMissing === 1) {
            warnings.push({
                type: 'error',
                date: dateStr,
                role: 'Singer',
                message: 'Hanya 1 dari 2 Singer perempuan yang dapat diisi pada tanggal ' + dateStr + '.'
            });
        } else if (singerFemaleMissing >= 2) {
            warnings.push({
                type: 'error',
                date: dateStr,
                role: 'Singer',
                message: 'Jadwal tanggal ' + dateStr + ' belum dapat dibuat karena tidak tersedia anggota perempuan yang memenuhi syarat sebagai Singer.'
            });
        }

        // 3. Kolektan: pola L - P
        const kolektanPattern = ['L', 'P'];
        for (const g of kolektanPattern) {
            if (!assignSlot('Kolektan', g)) {
                warnings.push({
                    type: 'error',
                    date: dateStr,
                    role: 'Kolektan',
                    message: 'Jadwal tanggal ' + dateStr + ' belum dapat dibuat karena tidak tersedia anggota ' + (g === 'L' ? 'laki-laki' : 'perempuan') + ' yang memenuhi syarat sebagai Kolektan.'
                });
            }
        }

        previousDateRoles = currentDateRoles;
        previousDateAll = dateAssignments[dateStr];
    }

    progress(95, 'Memverifikasi jadwal...', '');
    const stats = computeStats(assignments, members, serviceDates);
    progress(100, 'Selesai!', assignments.length + ' penugasan dibuat');

    return { assignments, warnings, stats };
}

function computeStats(assignments, members, serviceDates) {
    const memberStats = {};
    members.forEach(m => {
        memberStats[m.id] = { name: m.name, count: 0, roles: { Liturgos: 0, Kolektan: 0, Singer: 0 } };
    });

    assignments.forEach(a => {
        if (memberStats[a.member_id]) {
            memberStats[a.member_id].count++;
            memberStats[a.member_id].roles[a.role]++;
        }
    });

    const counts = Object.values(memberStats).map(s => s.count).filter(c => c > 0);
    const minCount = counts.length > 0 ? Math.min(...counts) : 0;
    const maxCount = counts.length > 0 ? Math.max(...counts) : 0;
    const avgCount = counts.length > 0 ? (counts.reduce((a, b) => a + b, 0) / counts.length).toFixed(1) : 0;
    const assignedMembers = counts.length;
    const unassignedMembers = members.length - assignedMembers;

    const expectedTotal = serviceDates.length * 6;
    const unfilledSlots = expectedTotal - assignments.length;

    return {
        totalDates: serviceDates.length,
        totalAssignments: assignments.length,
        expectedTotal,
        unfilledSlots,
        assignedMembers,
        unassignedMembers,
        minAssignments: minCount,
        maxAssignments: maxCount,
        avgAssignments: avgCount,
        memberStats
    };
}

function initSchedulePage() {
    populateScheduleFilters();
    setupScheduleEvents();
    checkPrerequisites();
}

async function checkPrerequisites() {
    const alertEl = document.getElementById('prerequisiteAlert');
    const generateBtn = document.getElementById('generateBtn');
    if (!alertEl) return;

    try {
        const { data: members, error } = await supabaseClient.from('members').select('*');
        if (error) throw error;

        const errors = [];
        if (!members || members.length < 6) {
            errors.push('Jumlah anggota terdaftar kurang dari 6 orang (saat ini: ' + (members ? members.length : 0) + '). Diperlukan minimal 6 anggota untuk mengisi penugasan per tanggal.');
        } else {
            const litM = members.filter(m => m.can_liturgos && m.gender === 'L');
            const litF = members.filter(m => m.can_liturgos && m.gender === 'P');
            const kolM = members.filter(m => m.can_kolektan && m.gender === 'L');
            const kolF = members.filter(m => m.can_kolektan && m.gender === 'P');
            const singM = members.filter(m => m.can_singer && m.gender === 'L');
            const singF = members.filter(m => m.can_singer && m.gender === 'P');

            if (litM.length === 0) errors.push('Tidak ada anggota laki-laki yang bisa Liturgos.');
            if (litF.length === 0) errors.push('Tidak ada anggota perempuan yang bisa Liturgos.');
            if (kolM.length === 0) errors.push('Tidak ada anggota laki-laki yang bisa Kolektan.');
            if (kolF.length === 0) errors.push('Tidak ada anggota perempuan yang bisa Kolektan.');
            if (singM.length === 0) errors.push('Tidak ada anggota laki-laki yang bisa Singer.');
            if (singF.length < 2) errors.push('Anggota perempuan yang bisa Singer kurang dari 2 (saat ini: ' + singF.length + '). Diperlukan minimal 2 orang.');
        }

        if (errors.length > 0) {
            alertEl.classList.remove('hidden');
            alertEl.innerHTML = '<span class="material-icons-outlined">error</span><div><strong>Pemeriksaan Prasyarat:</strong><ul style="margin:4px 0 0 16px;padding:0;">' +
                errors.map(e => '<li>' + e + '</li>').join('') + '</ul></div>';
            if (generateBtn) generateBtn.disabled = true;
        } else {
            alertEl.classList.add('hidden');
            if (generateBtn) generateBtn.disabled = false;
        }
    } catch (e) {
        console.error('Check prerequisites error:', e);
    }
}

function populateScheduleFilters() {
    const yearSelect = document.getElementById('scheduleYear');
    const semSelect = document.getElementById('scheduleSemester');
    if (!yearSelect) return;

    const currentYear = new Date().getFullYear();
    yearSelect.innerHTML = '';
    for (let y = currentYear - 1; y <= currentYear + 2; y++) {
        const opt = document.createElement('option');
        opt.value = y;
        opt.textContent = y;
        if (y === currentYear) opt.selected = true;
        yearSelect.appendChild(opt);
    }

    const updateCount = () => {
        const year = parseInt(yearSelect.value);
        const semester = parseInt(semSelect.value);
        const dates = getServiceDatesInPeriod(year, semester);
        const sundays = dates.filter(d => d.date.getDay() === 0);
        const special = dates.length - sundays.length;
        const countEl = document.getElementById('sundayCount');
        if (countEl) {
            countEl.textContent = dates.length + ' tanggal pelayanan dalam periode ini (' +
                sundays.length + ' Minggu' + (special > 0 ? ' + ' + special + ' Ibadah Khusus' : '') + ')';
        }
        checkExistingSchedule(year, semester);
    };

    yearSelect.addEventListener('change', updateCount);
    if (semSelect) semSelect.addEventListener('change', updateCount);
    updateCount();
}

async function checkExistingSchedule(year, semester) {
    const alertEl = document.getElementById('existingScheduleAlert');
    if (!alertEl) return;

    try {
        const { data } = await supabaseClient
            .from('schedules')
            .select('id, status')
            .eq('year', year)
            .eq('semester', semester)
            .maybeSingle();

        if (data) {
            alertEl.classList.remove('hidden');
            alertEl.innerHTML = '<span class="material-icons-outlined">info</span> ' +
                'Sudah ada jadwal untuk periode ini (status: <strong>' + data.status + '</strong>). ' +
                'Generate ulang akan menggantikan jadwal yang ada.';
        } else {
            alertEl.classList.add('hidden');
        }
    } catch {
        alertEl.classList.add('hidden');
    }
}

function setupScheduleEvents() {
    const generateBtn = document.getElementById('generateBtn');
    if (generateBtn) {
        generateBtn.addEventListener('click', handleGenerate);
    }
}

async function handleGenerate() {
    const year = parseInt(document.getElementById('scheduleYear').value);
    const semester = parseInt(document.getElementById('scheduleSemester').value);
    const progressEl = document.getElementById('generateProgress');
    const resultsEl = document.getElementById('generateResults');
    const generateBtn = document.getElementById('generateBtn');

    try {
        const { data: existing } = await supabaseClient
            .from('schedules')
            .select('id')
            .eq('year', year)
            .eq('semester', semester)
            .maybeSingle();

        if (existing) {
            if (!confirm('Jadwal untuk periode ini sudah ada. Generate ulang akan menghapus jadwal lama. Lanjutkan?')) return;
        }
    } catch { }

    generateBtn.disabled = true;
    generateBtn.innerHTML = '<span class="spinner" style="width:18px;height:18px;border-width:2px;"></span> Generating...';
    if (progressEl) progressEl.classList.remove('hidden');
    if (resultsEl) resultsEl.classList.add('hidden');

    try {
        const result = await generateSchedule(year, semester, (pct, msg, detail) => {
            const bar = document.getElementById('progressBar');
            const text = document.getElementById('progressText');
            const detailEl = document.getElementById('progressDetail');
            if (bar) bar.style.width = pct + '%';
            if (text) text.textContent = msg;
            if (detailEl) detailEl.textContent = detail;
        });

        await saveScheduleToDatabase(year, semester, result.assignments);
        showGenerateResults(result, year, semester);

        if (result.warnings && result.warnings.length > 0) {
            showToast('Jadwal dibuat dengan ' + result.warnings.length + ' catatan pemeriksaan.', 'info');
        } else {
            showToast('Jadwal berhasil di-generate untuk Semester ' + semester + ' ' + year + '!', 'success');
        }

    } catch (err) {
        console.error('Generate error:', err);
        showToast('Gagal membuat jadwal: ' + err.message, 'error');
        if (resultsEl) {
            resultsEl.classList.remove('hidden');
            resultsEl.innerHTML = '<div class="alert alert-danger"><span class="material-icons-outlined">error</span> ' +
                'Gagal membuat jadwal: ' + err.message + '</div>';
        }
    } finally {
        generateBtn.disabled = false;
        generateBtn.innerHTML = '<span class="material-icons-outlined">auto_fix_high</span> Generate Jadwal Otomatis';
    }
}

async function saveScheduleToDatabase(year, semester, assignments) {
    const { data: existing } = await supabaseClient
        .from('schedules')
        .select('id')
        .eq('year', year)
        .eq('semester', semester)
        .maybeSingle();

    if (existing) {
        await supabaseClient.from('schedules').delete().eq('id', existing.id);
    }

    const { data: schedule, error: sErr } = await supabaseClient
        .from('schedules')
        .insert({ year, semester, status: 'draft' })
        .select()
        .single();

    if (sErr) throw new Error('Gagal menyimpan jadwal: ' + sErr.message);

    const rows = assignments.map(a => ({
        schedule_id: schedule.id,
        service_date: a.service_date_str || toDateString(a.service_date),
        member_id: a.member_id,
        role: a.role
    }));

    const BATCH_SIZE = 50;
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
        const batch = rows.slice(i, i + BATCH_SIZE);
        const { error } = await supabaseClient.from('schedule_assignments').insert(batch);
        if (error) throw new Error('Gagal menyimpan penugasan: ' + error.message);
    }
}

function showGenerateResults(result, year, semester) {
    const resultsEl = document.getElementById('generateResults');
    if (!resultsEl) return;

    const { assignments, warnings, stats } = result;
    const semLabel = semester === 1 ? 'Januari - Juni' : 'Juli - Desember';

    let html = '';

    if (stats.unfilledSlots === 0) {
        html += '<div class="alert alert-success"><span class="material-icons-outlined">check_circle</span> ' +
            'Jadwal berhasil dibuat untuk periode ' + semLabel + ' ' + year + '!</div>';
    } else {
        html += '<div class="alert alert-warning"><span class="material-icons-outlined">warning</span> ' +
            'Jadwal dibuat dengan ' + stats.unfilledSlots + ' slot yang tidak terisi.</div>';
    }

    html += '<div class="stats-grid" style="margin-bottom:20px;">';
    html += '<div class="stat-card"><div class="stat-icon blue"><span class="material-icons-outlined">calendar_today</span></div><div class="stat-info"><div class="stat-value">' + stats.totalDates + '</div><div class="stat-label">Tanggal Pelayanan</div></div></div>';
    html += '<div class="stat-card"><div class="stat-icon green"><span class="material-icons-outlined">assignment_turned_in</span></div><div class="stat-info"><div class="stat-value">' + stats.totalAssignments + '</div><div class="stat-label">Total Penugasan</div></div></div>';
    html += '<div class="stat-card"><div class="stat-icon gold"><span class="material-icons-outlined">group</span></div><div class="stat-info"><div class="stat-value">' + stats.assignedMembers + '</div><div class="stat-label">Anggota Terjadwal</div></div></div>';
    html += '<div class="stat-card"><div class="stat-icon purple"><span class="material-icons-outlined">balance</span></div><div class="stat-info"><div class="stat-value">' + stats.minAssignments + '-' + stats.maxAssignments + '</div><div class="stat-label">Min-Max Tugas (rata-rata: ' + stats.avgAssignments + ')</div></div></div>';
    html += '</div>';

    if (warnings.length > 0) {
        html += '<div class="card"><div class="card-header"><h3 class="card-title">⚠️ Laporan Pemeriksaan (' + warnings.length + ')</h3></div>';
        html += '<ul id="warningsList" style="list-style:none;padding:0;">';
        warnings.forEach(w => {
            const cls = w.type === 'error' ? 'alert-danger' : (w.type === 'warning' ? 'alert-warning' : 'alert-info');
            html += '<li class="alert ' + cls + '" style="margin-bottom:8px;">';
            if (w.date) html += '<strong>' + w.date + '</strong> — ';
            if (w.role) html += '[' + w.role + '] ';
            html += w.message + '</li>';
        });
        html += '</ul></div>';
    }

    html += '<div class="btn-group mt-2">';
    html += '<a href="schedule-view.html?year=' + year + '&semester=' + semester + '" class="btn btn-primary"><span class="material-icons-outlined">visibility</span> Lihat & Edit Jadwal</a>';
    html += '<button class="btn btn-secondary" onclick="handleGenerate()"><span class="material-icons-outlined">refresh</span> Generate Ulang</button>';
    html += '</div>';

    resultsEl.innerHTML = html;
    resultsEl.classList.remove('hidden');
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
            (iconMap[type] || 'info') + '</span>' +
            '<span>' + message + '</span>';
        container.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(100%)';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }
}
