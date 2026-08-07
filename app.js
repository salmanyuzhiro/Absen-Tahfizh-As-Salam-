/* =========================================================================
   ABSEN TAHFIZH AS-SALAM — app.js
   Struktur file:
   1. Penyimpanan (localStorage)
   2. Utilitas tanggal & jam
   3. Data awal (seed) & migrasi
   4. Navigasi antar halaman
   5. Toast notifikasi
   6. Pengaturan jam kerja
   7. Absen Masuk / Pulang
   8. Absen Rapat
   9. Dashboard Admin
   10. Data Guru (CRUD)
   11. Laporan & Rekap
   12. Export Excel / PDF
   13. Inisialisasi
   ========================================================================= */

/* =========================================================================
   1. PENYIMPANAN (localStorage)
   ========================================================================= */
const DB_EMP   = 'assalam_absensi_employees';
const DB_ATT   = 'assalam_absensi_records';
const DB_SET   = 'assalam_absensi_settings';
const DB_RAPAT = 'assalam_absensi_rapat';

function getEmployees(){ return JSON.parse(localStorage.getItem(DB_EMP) || '[]'); }
function saveEmployees(list){ localStorage.setItem(DB_EMP, JSON.stringify(list)); }
function getRecords(){ return JSON.parse(localStorage.getItem(DB_ATT) || '[]'); }
function saveRecords(list){ localStorage.setItem(DB_ATT, JSON.stringify(list)); }
function getRapatRecords(){ return JSON.parse(localStorage.getItem(DB_RAPAT) || '[]'); }
function saveRapatRecords(list){ localStorage.setItem(DB_RAPAT, JSON.stringify(list)); }

function getSettings(){
  const s = JSON.parse(localStorage.getItem(DB_SET) || '{}');
  return {
    jamMasuk1: s.jamMasuk1 || '14:20',
    jamMasuk2: s.jamMasuk2 || '16:20',
    jamMasukSabtu: s.jamMasukSabtu || '07:20',
    jamRapat: s.jamRapat || '19:00'
  };
}
function saveSettings(s){ localStorage.setItem(DB_SET, JSON.stringify(s)); }

/* =========================================================================
   2. UTILITAS TANGGAL & JAM
   ========================================================================= */
function todayStr(){
  const d = new Date();
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function dateToStr(d){
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function timeStr(){
  const d = new Date();
  return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
}
function toMinutes(hhmm){
  const [h,m] = (hhmm||'0:0').split(':').map(Number);
  return h*60+m;
}
function fmtDateID(dstr){
  const d = new Date(dstr+'T00:00:00');
  return d.toLocaleDateString('id-ID', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
}
function fmtDateShortID(dstr){
  const d = new Date(dstr+'T00:00:00');
  return d.toLocaleDateString('id-ID', {weekday:'short', day:'numeric', month:'short', year:'numeric'});
}
function initials(name){
  return (name||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase();
}
function uid(){ return 'id' + Date.now() + Math.floor(Math.random()*1000); }

// Jadwal masuk terdekat (fallback untuk data lama tanpa jadwal tetap)
function getJadwalTerdekat(nowMenit, settings){
  const shifts = [
    {label: settings.jamMasuk1, menit: toMinutes(settings.jamMasuk1)},
    {label: settings.jamMasuk2, menit: toMinutes(settings.jamMasuk2)}
  ];
  shifts.sort((a,b)=> Math.abs(nowMenit - a.menit) - Math.abs(nowMenit - b.menit));
  return shifts[0];
}
// Jadwal masuk tetap milik seorang Guru. Guru dengan jadwal khusus Sabtu
// memakai Jam Masuk Sabtu setiap hari Sabtu, hari lain memakai Jam Masuk 1/2.
function getJadwalGuru(emp, nowMenit, settings, dateStr){
  if(emp && emp.sabtuKhusus && dateStr){
    const isSabtu = new Date(dateStr+'T00:00:00').getDay() === 6;
    if(isSabtu) return {label: settings.jamMasukSabtu, menit: toMinutes(settings.jamMasukSabtu)};
  }
  if(emp && (emp.shift === '1' || emp.shift === '2')){
    const label = emp.shift === '2' ? settings.jamMasuk2 : settings.jamMasuk1;
    return {label, menit: toMinutes(label)};
  }
  return getJadwalTerdekat(nowMenit, settings);
}
// Sabtu pekan ke-2 atau Jumat pekan ke-4 dalam bulan (pekan dihitung per blok 7 hari: 1-7=pekan1, 8-14=pekan2, dst)
function getRapatInfo(dateStr){
  const d = new Date(dateStr+'T00:00:00');
  const dow = d.getDay();
  const occurrence = Math.ceil(d.getDate()/7);
  if(dow===6 && occurrence===2) return {isRapat:true, label:'Sabtu pekan ke-2'};
  if(dow===5 && occurrence===4) return {isRapat:true, label:'Jumat pekan ke-4'};
  return {isRapat:false, label:null};
}

/* =========================================================================
   3. DATA AWAL (SEED) & MIGRASI
   ========================================================================= */
if(getEmployees().length === 0){
  saveEmployees([
    {id:'e1', name:'Ahmad Fauzi', pos:'Ustadz Tahfizh', shift:'1', sabtuKhusus:false},
    {id:'e2', name:'Siti Aisyah', pos:'Staf Administrasi', shift:'1', sabtuKhusus:false},
    {id:'e3', name:'Muhammad Rizki', pos:'Ustadz Tahfizh', shift:'2', sabtuKhusus:false}
  ]);
}
if(!localStorage.getItem(DB_SET)) saveSettings({jamMasuk1:'14:20', jamMasuk2:'16:20', jamMasukSabtu:'07:20', jamRapat:'19:00'});

/* =========================================================================
   4. NAVIGASI ANTAR HALAMAN
   ========================================================================= */
document.querySelectorAll('.nav-item').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    document.querySelectorAll('.nav-item').forEach(b=>b.classList.remove('active'));
    document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.page).classList.add('active');
    if(btn.dataset.page==='page-absen') { updateStatusHint(); renderTodayList(); updateRapatCard(); }
    if(btn.dataset.page==='page-dashboard') renderDashboard();
    if(btn.dataset.page==='page-karyawan') renderEmployeeList();
    if(btn.dataset.page==='page-laporan') renderReport();
  });
});

/* =========================================================================
   5. TOAST NOTIFIKASI
   ========================================================================= */
function showToast(msg, type){
  const wrap = document.getElementById('toastWrap');
  const el = document.createElement('div');
  el.className = 'toast ' + (type||'');
  el.textContent = msg;
  wrap.appendChild(el);
  requestAnimationFrame(()=> el.classList.add('show'));
  setTimeout(()=>{
    el.classList.remove('show');
    setTimeout(()=> el.remove(), 300);
  }, 2800);
}

/* Jam berjalan di header */
function tickClock(){
  const now = new Date();
  const t = String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0')+':'+String(now.getSeconds()).padStart(2,'0');
  document.getElementById('liveClock').textContent = t;
  document.getElementById('liveDate').textContent = now.toLocaleDateString('id-ID', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
}
setInterval(tickClock, 1000);

/* =========================================================================
   6. PENGATURAN JAM KERJA
   ========================================================================= */
function openSettings(){
  const s = getSettings();
  document.getElementById('inpJamMasuk1').value = s.jamMasuk1;
  document.getElementById('inpJamMasuk2').value = s.jamMasuk2;
  document.getElementById('inpJamMasukSabtu').value = s.jamMasukSabtu;
  document.getElementById('inpJamRapat').value = s.jamRapat;
  document.getElementById('settingsModalBg').classList.add('show');
}
document.getElementById('btnSettings').addEventListener('click', openSettings);
document.getElementById('settingsModalClose').addEventListener('click', ()=> document.getElementById('settingsModalBg').classList.remove('show'));
document.getElementById('settingsModalBg').addEventListener('click', (e)=>{ if(e.target.id==='settingsModalBg') e.currentTarget.classList.remove('show'); });

document.getElementById('btnSaveSettings').addEventListener('click', ()=>{
  const jamMasuk1 = document.getElementById('inpJamMasuk1').value;
  const jamMasuk2 = document.getElementById('inpJamMasuk2').value;
  const jamMasukSabtu = document.getElementById('inpJamMasukSabtu').value;
  const jamRapat = document.getElementById('inpJamRapat').value;
  if(!jamMasuk1 || !jamMasuk2) return showToast('Kedua jam masuk kerja wajib diisi.', 'warn');
  if(!jamMasukSabtu) return showToast('Jam masuk Sabtu wajib diisi.', 'warn');
  if(!jamRapat) return showToast('Jam Absen Rapat wajib diisi.', 'warn');
  saveSettings({jamMasuk1, jamMasuk2, jamMasukSabtu, jamRapat});
  document.getElementById('settingsModalBg').classList.remove('show');
  showToast('Pengaturan jam kerja berhasil disimpan.', 'success');
  updateStatusHint();
  updateRapatCard();
});

/* =========================================================================
   7. ABSEN MASUK / PULANG
   ========================================================================= */
function populateEmployeeSelects(){
  const employees = getEmployees();
  const sel = document.getElementById('selEmployee');
  const selRapat = document.getElementById('selEmployeeRapat');
  const repSel = document.getElementById('repEmployee');
  const prevSel = sel.value, prevSelRapat = selRapat.value, prevRep = repSel.value;

  const optionsHtml = employees.map(e=>`<option value="${e.id}">${e.name}</option>`).join('') || '';
  sel.innerHTML = optionsHtml || '<option value="">Belum ada Guru Tahfizh As Salam</option>';
  selRapat.innerHTML = optionsHtml || '<option value="">Belum ada Guru Tahfizh As Salam</option>';
  repSel.innerHTML = '<option value="">Semua Guru Tahfizh As Salam</option>' + optionsHtml;

  if(employees.some(e=>e.id===prevSel)) sel.value = prevSel;
  if(employees.some(e=>e.id===prevSelRapat)) selRapat.value = prevSelRapat;
  if(employees.some(e=>e.id===prevRep)) repSel.value = prevRep;

  updateStatusHint();
  updateRapatCard();
}

function findTodayRecord(empId){
  return getRecords().find(r=>r.employeeId===empId && r.date===todayStr());
}

function updateStatusHint(){
  const empId = document.getElementById('selEmployee').value;
  const hint = document.getElementById('statusHint');
  if(!empId){ hint.textContent = 'Tambahkan Guru Tahfizh As Salam terlebih dahulu di menu Guru.'; return; }
  const s = getSettings();
  const emp = getEmployees().find(e=>e.id===empId);
  const rec = findTodayRecord(empId);
  const jadwalEmp = getJadwalGuru(emp, toMinutes(timeStr()), s, todayStr());
  const batas = `Jam masuk kerja ${emp ? emp.name : ''}: ${jadwalEmp.label}.`;

  if(!rec){
    hint.textContent = `Belum ada absensi hari ini untuk Guru ini. ${batas}`;
  } else if(rec.timeIn && !rec.timeOut){
    const statusTxt = rec.telat ? `Telat ${rec.menitTelat} menit` : 'Tepat waktu';
    const jadwalTxt = rec.jadwal ? ` — Jadwal ${rec.jadwal}` : '';
    hint.textContent = `Sudah Absen Masuk pukul ${rec.timeIn} (${statusTxt}${jadwalTxt}). Menunggu Absen Pulang.`;
  } else if(rec.timeIn && rec.timeOut){
    const statusTxt = rec.telat ? `Telat ${rec.menitTelat} menit` : 'Tepat waktu';
    const jadwalTxt = rec.jadwal ? ` — Jadwal ${rec.jadwal}` : '';
    hint.textContent = `Absensi hari ini lengkap — Masuk ${rec.timeIn} (${statusTxt}${jadwalTxt}), Pulang ${rec.timeOut}.`;
  }
}
document.getElementById('selEmployee').addEventListener('change', updateStatusHint);

document.getElementById('btnMasuk').addEventListener('click', ()=>{
  const empId = document.getElementById('selEmployee').value;
  if(!empId) return showToast('Pilih nama Guru Tahfizh As Salam terlebih dahulu.', 'warn');
  const emp = getEmployees().find(e=>e.id===empId);
  if(!emp) return showToast('Data Guru tidak ditemukan, silakan pilih ulang.', 'warn');

  let records = getRecords();
  const existing = records.find(r=>r.employeeId===empId && r.date===todayStr());
  if(existing && existing.timeIn){
    showToast(`${emp.name} sudah melakukan Absen Masuk hari ini (${existing.timeIn}).`, 'warn');
    return;
  }
  const s = getSettings();
  const nowT = timeStr();
  const nowMenit = toMinutes(nowT);
  const jadwal = getJadwalGuru(emp, nowMenit, s, todayStr());
  const telat = nowMenit > jadwal.menit;
  const menitTelat = telat ? nowMenit - jadwal.menit : 0;

  if(existing){
    existing.timeIn = nowT; existing.telat = telat; existing.menitTelat = menitTelat; existing.jadwal = jadwal.label;
  } else {
    records.push({id:uid(), employeeId:empId, name:emp.name, date:todayStr(), timeIn:nowT, timeOut:null, telat, menitTelat, jadwal: jadwal.label});
  }
  saveRecords(records);

  if(telat) showToast(`${emp.name} Absen Masuk pukul ${nowT} — Jadwal ${jadwal.label}, Telat ${menitTelat} menit.`, 'warn');
  else showToast(`Absen Masuk berhasil disimpan untuk ${emp.name} (Jadwal ${jadwal.label}, tepat waktu).`, 'success');

  updateStatusHint();
  renderTodayList();
});

document.getElementById('btnPulang').addEventListener('click', ()=>{
  const empId = document.getElementById('selEmployee').value;
  if(!empId) return showToast('Pilih nama Guru Tahfizh As Salam terlebih dahulu.', 'warn');
  const emp = getEmployees().find(e=>e.id===empId);
  if(!emp) return showToast('Data Guru tidak ditemukan, silakan pilih ulang.', 'warn');

  let records = getRecords();
  const existing = records.find(r=>r.employeeId===empId && r.date===todayStr());
  if(!existing || !existing.timeIn){
    showToast(`${emp.name} belum melakukan Absen Masuk hari ini.`, 'warn');
    return;
  }
  if(existing.timeOut){
    showToast(`${emp.name} sudah melakukan Absen Pulang hari ini (${existing.timeOut}).`, 'warn');
    return;
  }
  existing.timeOut = timeStr();
  saveRecords(records);
  showToast(`Absen Pulang berhasil disimpan untuk ${emp.name} pukul ${existing.timeOut}.`, 'success');
  updateStatusHint();
  renderTodayList();
});

function statusPill(r){
  if(r.timeIn && r.timeOut) return '<span class="pill pill-out">Sudah Pulang</span>';
  if(r.timeIn && r.telat) return '<span class="pill pill-late">Telat</span>';
  if(r.timeIn) return '<span class="pill pill-in">Hadir</span>';
  return '<span class="pill pill-none">-</span>';
}

function renderTodayList(){
  const wrap = document.getElementById('todayList');
  const records = getRecords().filter(r=>r.date===todayStr())
    .sort((a,b)=> (b.timeOut||b.timeIn||'').localeCompare(a.timeOut||a.timeIn||''));
  if(records.length===0){ wrap.innerHTML = '<div class="empty">Belum ada aktivitas absensi hari ini.</div>'; return; }
  wrap.innerHTML = records.map(r=>`
    <div class="att-row">
      <div style="display:flex;align-items:center;gap:10px;">
        <div class="avatar">${initials(r.name)}</div>
        <div>
          <div class="row-name">${r.name}</div>
          <div class="row-sub">${r.timeIn? 'Masuk '+r.timeIn+(r.jadwal? ' (Jadwal '+r.jadwal+')':'')+(r.telat? ' — Telat '+r.menitTelat+' mnt':' — Tepat waktu') : ''}${r.timeOut? ' • Pulang '+r.timeOut : ''}</div>
        </div>
      </div>
      ${statusPill(r)}
    </div>`).join('');
}

/* =========================================================================
   8. ABSEN RAPAT (Sabtu pekan ke-2 & Jumat pekan ke-4, jam bisa diatur)
   Catatan: tombol selalu aktif, TIDAK dikunci berdasarkan hari/jam.
   ========================================================================= */
function findTodayRapatRecord(empId){
  return getRapatRecords().find(r=>r.employeeId===empId && r.date===todayStr());
}

function updateRapatCard(){
  const hint = document.getElementById('rapatHint');
  if(!hint) return;
  const s = getSettings();
  const info = getRapatInfo(todayStr());
  const empId = document.getElementById('selEmployeeRapat').value;
  const rec = empId ? findTodayRapatRecord(empId) : null;

  if(rec){
    const statusTxt = rec.telat ? `Telat ${rec.menitTelat} menit` : 'Tepat waktu';
    hint.textContent = `Sudah Absen Rapat pukul ${rec.timeIn} (${statusTxt}). ${info.isRapat ? 'Jadwal Rapat hari ini: '+info.label+', jam '+s.jamRapat+'.' : 'Dicatat di luar jadwal tetap Rapat.'}`;
  } else if(info.isRapat){
    hint.textContent = `Hari ini jadwal Rapat (${info.label}), jam ${s.jamRapat}. Bisa Absen Rapat kapan saja hari ini.`;
  } else {
    hint.textContent = `Hari ini bukan jadwal Rapat tetap (Sabtu pekan ke-2 / Jumat pekan ke-4), tapi Absen Rapat tetap bisa dicatat kapan saja bila diperlukan.`;
  }
  renderRapatTodayList();
}
document.getElementById('selEmployeeRapat').addEventListener('change', updateRapatCard);

document.getElementById('btnAbsenRapat').addEventListener('click', ()=>{
  const empId = document.getElementById('selEmployeeRapat').value;
  if(!empId) return showToast('Pilih nama Guru Tahfizh As Salam terlebih dahulu.', 'warn');
  const emp = getEmployees().find(e=>e.id===empId);
  if(!emp) return showToast('Data Guru tidak ditemukan, silakan pilih ulang.', 'warn');

  let rapatRecords = getRapatRecords();
  const existing = rapatRecords.find(r=>r.employeeId===empId && r.date===todayStr());
  if(existing){
    showToast(`${emp.name} sudah Absen Rapat hari ini (${existing.timeIn}).`, 'warn');
    return;
  }
  const s = getSettings();
  const info = getRapatInfo(todayStr());
  const nowT = timeStr();
  const nowMenit = toMinutes(nowT);
  const batasMenit = toMinutes(s.jamRapat);
  const telat = nowMenit > batasMenit;
  const menitTelat = telat ? nowMenit - batasMenit : 0;

  rapatRecords.push({id:uid(), employeeId:empId, name:emp.name, date:todayStr(), timeIn:nowT, telat, menitTelat, label: info.label || 'Di luar jadwal tetap'});
  saveRapatRecords(rapatRecords);

  if(telat) showToast(`${emp.name} Absen Rapat pukul ${nowT} — Telat ${menitTelat} menit.`, 'warn');
  else showToast(`Absen Rapat berhasil disimpan untuk ${emp.name} (tepat waktu).`, 'success');

  updateRapatCard();
});

function renderRapatTodayList(){
  const wrap = document.getElementById('rapatTodayList');
  if(!wrap) return;
  const records = getRapatRecords().filter(r=>r.date===todayStr());
  if(records.length===0){ wrap.innerHTML = '<div class="empty">Belum ada Guru yang Absen Rapat hari ini.</div>'; return; }
  wrap.innerHTML = records.map(r=>`
    <div class="att-row">
      <div style="display:flex;align-items:center;gap:10px;">
        <div class="avatar">${initials(r.name)}</div>
        <div>
          <div class="row-name">${r.name}</div>
          <div class="row-sub">Hadir Rapat ${r.timeIn}${r.telat? ' — Telat '+r.menitTelat+' mnt':' — Tepat waktu'}</div>
        </div>
      </div>
      ${r.telat? '<span class="pill pill-late">Telat</span>' : '<span class="pill pill-in">Hadir</span>'}
    </div>`).join('');
}

/* =========================================================================
   9. DASHBOARD ADMIN
   ========================================================================= */
function renderDashboard(){
  const employees = getEmployees();
  const records = getRecords().filter(r=>r.date===todayStr());
  document.getElementById('statTotalGuru').textContent = employees.length;
  document.getElementById('statHadir').textContent = records.filter(r=>r.timeIn).length;
  document.getElementById('statPulang').textContent = records.filter(r=>r.timeOut).length;
  document.getElementById('statTelat').textContent = records.filter(r=>r.telat).length;

  const wrap = document.getElementById('dashboardList');
  if(records.length===0){ wrap.innerHTML = '<div class="empty">Belum ada aktivitas absensi hari ini.</div>'; return; }
  const sorted = [...records].sort((a,b)=> (b.timeOut||b.timeIn||'').localeCompare(a.timeOut||a.timeIn||''));
  wrap.innerHTML = sorted.map(r=>`
    <div class="att-row">
      <div style="display:flex;align-items:center;gap:10px;">
        <div class="avatar">${initials(r.name)}</div>
        <div>
          <div class="row-name">${r.name}</div>
          <div class="row-sub">${r.timeIn? 'Masuk '+r.timeIn+(r.jadwal? ' (Jadwal '+r.jadwal+')':'')+(r.telat? ' — Telat '+r.menitTelat+' mnt':' — Tepat waktu') : '—'}${r.timeOut? ' • Pulang '+r.timeOut : ''}</div>
        </div>
      </div>
      ${statusPill(r)}
    </div>`).join('');
}

/* =========================================================================
   10. DATA GURU (CRUD)
   ========================================================================= */
let editingEmpId = null;

function renderEmployeeList(){
  const q = (document.getElementById('searchEmp').value || '').toLowerCase();
  const employees = getEmployees().filter(e=>e.name.toLowerCase().includes(q));
  const s = getSettings();
  const wrap = document.getElementById('empList');
  if(employees.length===0){ wrap.innerHTML = '<div class="empty">Tidak ada Guru Tahfizh As Salam ditemukan.</div>'; return; }
  wrap.innerHTML = employees.map(e=>{
    const jadwalLabel = e.shift==='2' ? s.jamMasuk2 : s.jamMasuk1;
    const sabtuTxt = e.sabtuKhusus ? ` • Sabtu ${s.jamMasukSabtu}` : '';
    return `
    <div class="emp-row">
      <div style="display:flex;align-items:center;gap:10px;">
        <div class="avatar">${initials(e.name)}</div>
        <div>
          <div class="row-name">${e.name}</div>
          <div class="row-sub">${e.pos || 'Guru Tahfizh As Salam'} • Jadwal masuk ${jadwalLabel}${sabtuTxt}</div>
        </div>
      </div>
      <div style="display:flex;gap:6px;">
        <button class="btn-ghost btn-sm" onclick="openEditEmp('${e.id}')">Edit</button>
        <button class="btn-danger btn-sm" onclick="deleteEmp('${e.id}')">Hapus</button>
      </div>
    </div>`;
  }).join('');
}
document.getElementById('searchEmp').addEventListener('input', renderEmployeeList);

function openAddEmp(){
  editingEmpId = null;
  const s = getSettings();
  document.getElementById('empModalTitle').textContent = 'Tambah Guru Tahfizh As Salam';
  document.getElementById('inpEmpName').value = '';
  document.getElementById('inpEmpPos').value = '';
  document.getElementById('optShift1').textContent = `Jam Masuk 1 (${s.jamMasuk1})`;
  document.getElementById('optShift2').textContent = `Jam Masuk 2 (${s.jamMasuk2})`;
  document.getElementById('inpEmpShift').value = '1';
  document.getElementById('lblSabtuKhusus').textContent = `Masuk hari Sabtu jam khusus (${s.jamMasukSabtu})`;
  document.getElementById('inpEmpSabtu').checked = false;
  document.getElementById('empModalBg').classList.add('show');
}
function openEditEmp(id){
  const emp = getEmployees().find(e=>e.id===id);
  if(!emp) return;
  const s = getSettings();
  editingEmpId = id;
  document.getElementById('empModalTitle').textContent = 'Edit Guru Tahfizh As Salam';
  document.getElementById('inpEmpName').value = emp.name;
  document.getElementById('inpEmpPos').value = emp.pos || '';
  document.getElementById('optShift1').textContent = `Jam Masuk 1 (${s.jamMasuk1})`;
  document.getElementById('optShift2').textContent = `Jam Masuk 2 (${s.jamMasuk2})`;
  document.getElementById('inpEmpShift').value = emp.shift === '2' ? '2' : '1';
  document.getElementById('lblSabtuKhusus').textContent = `Masuk hari Sabtu jam khusus (${s.jamMasukSabtu})`;
  document.getElementById('inpEmpSabtu').checked = !!emp.sabtuKhusus;
  document.getElementById('empModalBg').classList.add('show');
}
function deleteEmp(id){
  const emp = getEmployees().find(e=>e.id===id);
  if(!emp) return;
  if(!confirm(`Hapus Guru Tahfizh As Salam "${emp.name}"? Riwayat absensinya tetap tersimpan.`)) return;
  saveEmployees(getEmployees().filter(e=>e.id!==id));
  renderEmployeeList();
  populateEmployeeSelects();
  showToast('Guru Tahfizh As Salam berhasil dihapus.', 'success');
}
document.getElementById('btnAddEmp').addEventListener('click', openAddEmp);
document.getElementById('empModalClose').addEventListener('click', ()=> document.getElementById('empModalBg').classList.remove('show'));
document.getElementById('empModalBg').addEventListener('click', (e)=>{ if(e.target.id==='empModalBg') e.currentTarget.classList.remove('show'); });

document.getElementById('btnSaveEmp').addEventListener('click', ()=>{
  const name = document.getElementById('inpEmpName').value.trim();
  const pos = document.getElementById('inpEmpPos').value.trim();
  const shift = document.getElementById('inpEmpShift').value === '2' ? '2' : '1';
  const sabtuKhusus = document.getElementById('inpEmpSabtu').checked;
  if(!name) return showToast('Nama Guru Tahfizh As Salam wajib diisi.', 'warn');

  let employees = getEmployees();
  if(editingEmpId){
    const emp = employees.find(e=>e.id===editingEmpId);
    emp.name = name; emp.pos = pos; emp.shift = shift; emp.sabtuKhusus = sabtuKhusus;
    let records = getRecords();
    records.forEach(r=>{ if(r.employeeId===editingEmpId) r.name = name; });
    saveRecords(records);
    let rapatRecords = getRapatRecords();
    rapatRecords.forEach(r=>{ if(r.employeeId===editingEmpId) r.name = name; });
    saveRapatRecords(rapatRecords);
  } else {
    employees.push({id:uid(), name, pos, shift, sabtuKhusus});
  }
  saveEmployees(employees);
  document.getElementById('empModalBg').classList.remove('show');
  renderEmployeeList();
  populateEmployeeSelects();
  showToast('Data Guru Tahfizh As Salam berhasil disimpan.', 'success');
});

/* =========================================================================
   11. LAPORAN & REKAP
   ========================================================================= */
let currentPeriod = 'harian';

document.querySelectorAll('#periodChips .chip').forEach(chip=>{
  chip.addEventListener('click', ()=>{
    document.querySelectorAll('#periodChips .chip').forEach(c=>c.classList.remove('active'));
    chip.classList.add('active');
    currentPeriod = chip.dataset.p;
    document.getElementById('repDateWrap').style.display = (currentPeriod==='semua') ? 'none' : '';
    if(!document.getElementById('repDate').value) document.getElementById('repDate').value = todayStr();
    renderReport();
  });
});
document.getElementById('repDate').addEventListener('change', renderReport);
document.getElementById('repEmployee').addEventListener('change', renderReport);
document.getElementById('btnFilterRep').addEventListener('click', renderReport);

function getWeekRange(dateVal){
  const d = new Date(dateVal+'T00:00:00');
  const day = d.getDay(); // 0=Minggu
  const diffToMonday = (day===0) ? -6 : 1-day;
  const monday = new Date(d); monday.setDate(d.getDate()+diffToMonday);
  const sunday = new Date(monday); sunday.setDate(monday.getDate()+6);
  return [monday, sunday];
}

function filterRecords(){
  const dateVal = document.getElementById('repDate').value || todayStr();
  const empId = document.getElementById('repEmployee').value;
  let records = getRecords();
  if(empId) records = records.filter(r=>r.employeeId===empId);

  if(currentPeriod==='harian'){
    records = records.filter(r=>r.date===dateVal);
  } else if(currentPeriod==='mingguan'){
    const [mon, sun] = getWeekRange(dateVal);
    const monStr = dateToStr(mon), sunStr = dateToStr(sun);
    records = records.filter(r=> r.date>=monStr && r.date<=sunStr);
  } else if(currentPeriod==='bulanan'){
    const ym = dateVal.slice(0,7);
    records = records.filter(r=> r.date.startsWith(ym));
  } else if(currentPeriod==='tahunan'){
    const y = dateVal.slice(0,4);
    records = records.filter(r=> r.date.startsWith(y));
  }
  return records.sort((a,b)=> b.date.localeCompare(a.date));
}

// Rentang tanggal untuk periode terpilih, dipakai untuk menghitung ketidakhadiran.
// Dibatasi maksimal sampai hari ini (tidak menghitung hari yang belum lewat).
function getPeriodDateRange(){
  const dateVal = document.getElementById('repDate').value || todayStr();
  const todayD = new Date(todayStr()+'T00:00:00');
  let start, end;
  if(currentPeriod==='harian'){
    start = new Date(dateVal+'T00:00:00'); end = new Date(dateVal+'T00:00:00');
  } else if(currentPeriod==='mingguan'){
    const [mon,sun] = getWeekRange(dateVal); start = mon; end = sun;
  } else if(currentPeriod==='bulanan'){
    const d = new Date(dateVal+'T00:00:00');
    start = new Date(d.getFullYear(), d.getMonth(), 1);
    end = new Date(d.getFullYear(), d.getMonth()+1, 0);
  } else if(currentPeriod==='tahunan'){
    const year = parseInt(dateVal, 10);
    start = new Date(year, 0, 1); end = new Date(year, 11, 31);
  } else {
    const allRecords = getRecords();
    if(allRecords.length===0) return null;
    const dates = allRecords.map(r=>r.date).sort();
    start = new Date(dates[0]+'T00:00:00'); end = new Date(todayD);
  }
  if(end > todayD) end = new Date(todayD);
  if(start > end) return null;
  return [start, end];
}

function renderReport(){
  const records = filterRecords();
  const body = document.getElementById('repBody');
  if(records.length===0){
    body.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:16px;">Tidak ada data untuk filter ini.</td></tr>';
  } else {
    body.innerHTML = records.map(r=>{
      const status = !r.timeIn ? '-' : (r.telat ? `<span class="text-late">Telat ${r.menitTelat} mnt</span>` : '<span class="text-ontime">Tepat waktu</span>');
      return `<tr><td>${r.name}</td><td>${r.date}</td><td>${r.jadwal||'-'}</td><td>${r.timeIn||'-'}</td><td>${r.timeOut||'-'}</td><td>${status}</td></tr>`;
    }).join('');
  }
  renderRekapRingkasan(records);
  renderRapatHistory();
}

// Satu tabel rekap ringkas: Hadir, Telat, Menit Telat, Tidak Hadir — per Guru,
// sesuai filter periode & Guru yang dipilih di atas.
function renderRekapRingkasan(periodRecords){
  const body = document.getElementById('rekapBody');
  const empIdFilter = document.getElementById('repEmployee').value;
  let employees = getEmployees();
  if(empIdFilter) employees = employees.filter(e=>e.id===empIdFilter);

  if(employees.length===0){
    body.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:16px;">Belum ada data Guru.</td></tr>';
    document.getElementById('rekapDetailCard').style.display = 'none';
    return;
  }

  const range = getPeriodDateRange();
  let dateList = [];
  if(range){
    for(let d = new Date(range[0]); d <= range[1]; d.setDate(d.getDate()+1)){
      if(d.getDay() !== 0) dateList.push(dateToStr(d)); // Minggu tidak dihitung
    }
  }
  const allRecords = getRecords();

  const rows = employees.map(emp=>{
    const empPeriodRecords = periodRecords.filter(r=>r.employeeId===emp.id);
    const hadir = empPeriodRecords.filter(r=>r.timeIn).length;
    const telatList = empPeriodRecords.filter(r=>r.telat);
    const totalMenitTelat = telatList.reduce((sum,r)=> sum + r.menitTelat, 0);

    const hadirDates = new Set(allRecords.filter(r=>r.employeeId===emp.id && r.timeIn).map(r=>r.date));
    const absenDates = dateList.filter(d=> !hadirDates.has(d));

    return {
      id: emp.id, name: emp.name, hadir,
      telat: telatList.length, totalMenitTelat,
      absen: absenDates.length, absenDates
    };
  });

  body.innerHTML = rows.map(r=>`
    <tr>
      <td>${r.name}</td>
      <td>${r.hadir}</td>
      <td>${r.telat>0 ? '<span class="text-late">'+r.telat+'</span>' : '0'}</td>
      <td>${r.totalMenitTelat>0 ? '<span class="text-late">'+r.totalMenitTelat+' mnt</span>' : '-'}</td>
      <td>${r.absen>0 ? '<span class="text-late">'+r.absen+' hari</span>' : '0'}</td>
    </tr>`).join('');

  // Detail tanggal tidak hadir hanya ditampilkan bila satu Guru spesifik dipilih,
  // supaya tampilan tetap simpel saat menampilkan semua Guru sekaligus.
  const detailCard = document.getElementById('rekapDetailCard');
  if(empIdFilter && rows.length===1 && rows[0].absen>0){
    detailCard.style.display = '';
    document.getElementById('rekapDetailName').textContent = rows[0].name;
    document.getElementById('rekapDetailBody').innerHTML =
      '<div class="row-sub" style="line-height:1.9;">' + rows[0].absenDates.map(fmtDateShortID).join(', ') + '</div>';
  } else {
    detailCard.style.display = 'none';
  }
}

function renderRapatHistory(){
  const body = document.getElementById('rapatHistoryBody');
  if(!body) return;
  const records = getRapatRecords().sort((a,b)=> b.date.localeCompare(a.date));
  if(records.length===0){
    body.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:16px;">Belum ada riwayat Absen Rapat.</td></tr>';
    return;
  }
  body.innerHTML = records.map(r=>{
    const status = r.telat ? `<span class="text-late">Telat ${r.menitTelat} mnt</span>` : '<span class="text-ontime">Tepat waktu</span>';
    return `<tr><td>${fmtDateShortID(r.date)}</td><td>${r.name}</td><td>${r.timeIn}</td><td>${status}</td></tr>`;
  }).join('');
}

/* =========================================================================
   12. EXPORT EXCEL / PDF
   ========================================================================= */
document.getElementById('btnExportXlsx').addEventListener('click', ()=>{
  const records = filterRecords();
  if(records.length===0) return showToast('Tidak ada data untuk diexport.', 'warn');
  const rows = records.map(r=>({
    Nama:r.name, Tanggal:r.date, Jadwal:r.jadwal||'-', 'Jam Masuk':r.timeIn||'-', 'Jam Pulang':r.timeOut||'-',
    Status: !r.timeIn ? '-' : (r.telat ? 'Telat' : 'Tepat Waktu'),
    'Menit Telat': r.telat ? r.menitTelat : 0
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan Absensi');
  XLSX.writeFile(wb, `Laporan_Absensi_${todayStr()}.xlsx`);
  showToast('Laporan Excel berhasil diunduh.', 'success');
});

document.getElementById('btnExportPdf').addEventListener('click', ()=>{
  const records = filterRecords();
  if(records.length===0) return showToast('Tidak ada data untuk diexport.', 'warn');
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  doc.setFontSize(14);
  doc.text('Laporan Absensi - Tahfizh As-Salam', 14, 16);
  doc.setFontSize(10);
  doc.text(`Diunduh: ${fmtDateID(todayStr())}`, 14, 22);
  doc.autoTable({
    startY: 28,
    head: [['Nama','Tanggal','Jadwal','Jam Masuk','Jam Pulang','Status','Menit Telat']],
    body: records.map(r=>[
      r.name, r.date, r.jadwal||'-', r.timeIn||'-', r.timeOut||'-',
      !r.timeIn ? '-' : (r.telat ? 'Telat' : 'Tepat Waktu'),
      r.telat ? r.menitTelat : 0
    ]),
    headStyles: {fillColor:[31,138,95]},
    styles:{fontSize:9}
  });
  doc.save(`Laporan_Absensi_${todayStr()}.pdf`);
  showToast('Laporan PDF berhasil diunduh.', 'success');
});

/* =========================================================================
   13. INISIALISASI
   ========================================================================= */
tickClock();
document.getElementById('repDate').value = todayStr();
populateEmployeeSelects();
renderTodayList();
renderDashboard();
updateRapatCard();
