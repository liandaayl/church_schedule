let allMembers = [];
let currentFiltered = [];
let currentPage = 1;
let pageSize = 10;
let currentDeleteId = null;

async function loadMembers() {
    try {
        const { data, error } = await supabaseClient
            .from('members')
            .select('*')
            .order('name');
        if (error) throw error;
        allMembers = data || [];
        currentFiltered = [...allMembers];
        return allMembers;
    } catch (err) {
        console.error('Load members error:', err);
        showToast('Gagal memuat data anggota', 'error');
        return [];
    }
}

async function initMembersPage() {
    await loadMembers();
    currentPage = 1;
    renderMembersTable();
    setupMemberEvents();
}

function renderMembersTable() {
    const tbody = document.getElementById('membersTableBody');
    const countEl = document.getElementById('memberCount');
    const paginationInfo = document.getElementById('paginationInfo');
    const paginationButtons = document.getElementById('paginationButtons');

    if (!tbody) return;

    if (countEl) countEl.textContent = allMembers.length + ' anggota';

    if (currentFiltered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted" style="padding:32px;">Tidak ada data anggota yang sesuai.</td></tr>';
        if (paginationInfo) paginationInfo.textContent = 'Menampilkan 0 dari 0 anggota';
        if (paginationButtons) paginationButtons.innerHTML = '';
        return;
    }

    const total = currentFiltered.length;
    const limit = pageSize === 'all' ? total : parseInt(pageSize, 10);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    const startIndex = (currentPage - 1) * limit;
    const endIndex = Math.min(startIndex + limit, total);
    const pageItems = currentFiltered.slice(startIndex, endIndex);

    tbody.innerHTML = pageItems.map((m, i) => {
        const genderClass = m.gender === 'L' ? 'male' : 'female';
        const genderLabel = m.gender === 'L' ? 'Laki-laki' : 'Perempuan';

        let capabilities = '';
        if (m.can_liturgos) capabilities += '<span class="tag tag-liturgos">Liturgos</span>';
        if (m.can_kolektan) capabilities += '<span class="tag tag-kolektan">Kolektan</span>';
        if (m.can_singer) capabilities += '<span class="tag tag-singer">Singer</span>';
        if (!capabilities) capabilities = '<span class="text-muted">-</span>';

        return '<tr>' +
            '<td>' + (startIndex + i + 1) + '</td>' +
            '<td><strong>' + escapeHtml(m.name) + '</strong></td>' +
            '<td><span class="gender-tag ' + genderClass + '">' + genderLabel + '</span></td>' +
            '<td>' + (m.can_liturgos ? '<span class="text-success">✓</span>' : '<span class="text-muted">-</span>') + '</td>' +
            '<td>' + (m.can_kolektan ? '<span class="text-success">✓</span>' : '<span class="text-muted">-</span>') + '</td>' +
            '<td>' + (m.can_singer ? '<span class="text-success">✓</span>' : '<span class="text-muted">-</span>') + '</td>' +
            '<td><div class="table-actions">' +
                '<button class="btn btn-sm btn-icon btn-secondary" onclick="editMember(\'' + m.id + '\')" title="Edit">' +
                    '<span class="material-icons-outlined" style="font-size:16px;">edit</span></button>' +
                '<button class="btn btn-sm btn-icon btn-secondary" onclick="deleteMember(\'' + m.id + '\')" title="Hapus">' +
                    '<span class="material-icons-outlined" style="font-size:16px;color:var(--danger);">delete</span></button>' +
            '</div></td>' +
            '</tr>';
    }).join('');

    if (paginationInfo) {
        paginationInfo.textContent = 'Menampilkan ' + (startIndex + 1) + ' - ' + endIndex + ' dari ' + total + ' anggota';
    }

    if (paginationButtons) {
        if (pageSize === 'all' || totalPages <= 1) {
            paginationButtons.innerHTML = '';
        } else {
            let btnsHtml = '';
            btnsHtml += '<button class="btn-page" onclick="goToPage(' + (currentPage - 1) + ')"' + (currentPage === 1 ? ' disabled' : '') + ' title="Sebelumnya"><span class="material-icons-outlined" style="font-size:16px;">chevron_left</span></button>';

            for (let p = 1; p <= totalPages; p++) {
                if (p === 1 || p === totalPages || (p >= currentPage - 1 && p <= currentPage + 1)) {
                    btnsHtml += '<button class="btn-page ' + (p === currentPage ? 'active' : '') + '" onclick="goToPage(' + p + ')">' + p + '</button>';
                } else if (p === currentPage - 2 || p === currentPage + 2) {
                    btnsHtml += '<span style="padding:0 4px;color:var(--text-light);">...</span>';
                }
            }

            btnsHtml += '<button class="btn-page" onclick="goToPage(' + (currentPage + 1) + ')"' + (currentPage === totalPages ? ' disabled' : '') + ' title="Selanjutnya"><span class="material-icons-outlined" style="font-size:16px;">chevron_right</span></button>';
            paginationButtons.innerHTML = btnsHtml;
        }
    }
}

function goToPage(page) {
    currentPage = page;
    renderMembersTable();
}

function setupMemberEvents() {
    const addBtn = document.getElementById('addMemberBtn');
    if (addBtn && !addBtn._bound) {
        addBtn._bound = true;
        addBtn.addEventListener('click', () => openMemberModal());
    }

    const form = document.getElementById('memberForm');
    if (form && !form._bound) {
        form._bound = true;
        form.addEventListener('submit', saveMember);
    }

    const entriesSelect = document.getElementById('entriesSelect');
    if (entriesSelect && !entriesSelect._bound) {
        entriesSelect._bound = true;
        entriesSelect.addEventListener('change', (e) => {
            pageSize = e.target.value;
            currentPage = 1;
            renderMembersTable();
        });
    }

    document.querySelectorAll('.modal-close, .btn-cancel-member').forEach(btn => {
        if (!btn._bound) {
            btn._bound = true;
            btn.addEventListener('click', () => {
                document.getElementById('memberModal')?.classList.remove('active');
            });
        }
    });

    const confirmDelete = document.getElementById('confirmDeleteBtn');
    if (confirmDelete && !confirmDelete._bound) {
        confirmDelete._bound = true;
        confirmDelete.addEventListener('click', confirmDeleteMember);
    }

    document.querySelectorAll('.btn-cancel-delete').forEach(btn => {
        if (!btn._bound) {
            btn._bound = true;
            btn.addEventListener('click', () => {
                document.getElementById('deleteModal')?.classList.remove('active');
            });
        }
    });

    const searchInput = document.getElementById('searchInput');
    if (searchInput && !searchInput._bound) {
        searchInput._bound = true;
        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase().trim();
            currentFiltered = allMembers.filter(m => m.name.toLowerCase().includes(query));
            currentPage = 1;
            renderMembersTable();
        });
    }

    document.querySelectorAll('.modal-overlay').forEach(overlay => {
        if (!overlay._bound) {
            overlay._bound = true;
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) overlay.classList.remove('active');
            });
        }
    });

    if (typeof initImportModal === 'function') {
        initImportModal();
    }
}

function openMemberModal(member = null) {
    const modal = document.getElementById('memberModal');
    const title = document.getElementById('memberModalTitle');
    const idField = document.getElementById('memberId');
    const nameField = document.getElementById('memberName');
    const genderField = document.getElementById('memberGender');
    const cbL = document.getElementById('cbLiturgos');
    const cbK = document.getElementById('cbKolektan');
    const cbS = document.getElementById('cbSinger');

    if (!modal) return;

    if (member) {
        title.textContent = 'Edit Anggota';
        idField.value = member.id;
        nameField.value = member.name;
        genderField.value = member.gender;
        cbL.checked = member.can_liturgos;
        cbK.checked = member.can_kolektan;
        cbS.checked = member.can_singer;
    } else {
        title.textContent = 'Tambah Anggota';
        idField.value = '';
        nameField.value = '';
        genderField.value = 'L';
        cbL.checked = false;
        cbK.checked = false;
        cbS.checked = false;
    }

    modal.classList.add('active');
    nameField.focus();
}

function editMember(id) {
    const member = allMembers.find(m => m.id === id);
    if (member) openMemberModal(member);
}

function deleteMember(id) {
    const member = allMembers.find(m => m.id === id);
    if (!member) return;
    currentDeleteId = id;
    const modal = document.getElementById('deleteModal');
    const nameEl = document.getElementById('deleteMemberName');
    if (nameEl) nameEl.textContent = member.name;
    if (modal) modal.classList.add('active');
}

async function saveMember(e) {
    e.preventDefault();

    const id = document.getElementById('memberId').value;
    const name = document.getElementById('memberName').value.trim();
    const gender = document.getElementById('memberGender').value;
    const can_liturgos = document.getElementById('cbLiturgos').checked;
    const can_kolektan = document.getElementById('cbKolektan').checked;
    const can_singer = document.getElementById('cbSinger').checked;

    if (!name) {
        showToast('Nama tidak boleh kosong', 'error');
        return;
    }
    if (!can_liturgos && !can_kolektan && !can_singer) {
        showToast('Pilih minimal satu kemampuan pelayanan', 'error');
        return;
    }

    const data = { name, gender, can_liturgos, can_kolektan, can_singer };

    try {
        if (id) {
            const { error } = await supabaseClient.from('members').update(data).eq('id', id);
            if (error) throw error;
            showToast('Anggota berhasil diperbarui', 'success');
        } else {
            const { error } = await supabaseClient.from('members').insert(data);
            if (error) throw error;
            showToast('Anggota berhasil ditambahkan', 'success');
        }

        document.getElementById('memberModal')?.classList.remove('active');
        await loadMembers();
        renderMembersTable();
    } catch (err) {
        console.error('Save member error:', err);
        showToast('Gagal menyimpan: ' + err.message, 'error');
    }
}

async function confirmDeleteMember() {
    if (!currentDeleteId) return;

    try {
        const { error } = await supabaseClient.from('members').delete().eq('id', currentDeleteId);
        if (error) {
            if (error.code === '23503' || error.message?.includes('violates foreign key constraint')) {
                throw new Error('Anggota ini tidak dapat dihapus karena sudah memiliki riwayat tugas dalam jadwal ibadah. Hapus atau sesuaikan penugasan terkait terlebih dahulu.');
            }
            throw error;
        }

        showToast('Anggota berhasil dihapus', 'success');
        document.getElementById('deleteModal')?.classList.remove('active');
        currentDeleteId = null;
        await loadMembers();
        renderMembersTable();
    } catch (err) {
        console.error('Delete error:', err);
        showToast('Gagal menghapus: ' + err.message, 'error');
    }
}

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

function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}
