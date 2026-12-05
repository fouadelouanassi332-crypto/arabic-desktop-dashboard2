'use strict';

const DEFAULT_RECORDS = [
  { id: 101, name: 'ملف رقم 101', status: 'مكتمل', notes: 'تمت المراجعة' },
  { id: 102, name: 'ملف رقم 102', status: 'قيد المتابعة', notes: 'بانتظار الاستكمال' },
  { id: 103, name: 'ملف رقم 103', status: 'مكتمل', notes: 'جاهز للأرشفة' }
];

let records = [];
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

async function persistData() {
  const indicator = $('#save-indicator');
  const timeEl = $('#save-time');
  indicator.textContent = '⏳ جاري الحفظ...';
  try {
    if (window.desktopAPI?.saveData) {
      const result = await window.desktopAPI.saveData(records);
      if (!result?.ok) throw new Error(result?.error || 'تعذر حفظ البيانات');
    } else {
      localStorage.setItem('dashboard_records', JSON.stringify(records));
    }
    indicator.textContent = '● محفوظ تلقائياً';
    timeEl.textContent = 'آخر حفظ: ' + new Date().toLocaleTimeString('ar-MA', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch (error) {
    indicator.textContent = '⚠ تعذر الحفظ';
    timeEl.textContent = error.message;
  }
}

async function initData() {
  const indicator = $('#save-indicator');
  const timeEl = $('#save-time');
  if (window.desktopAPI?.loadData) {
    const result = await window.desktopAPI.loadData();
    const decision = CsvIO.decideInitialData(result, DEFAULT_RECORDS);
    records = decision.records;
    if (decision.shouldPersist) await persistData();
    else if (decision.error) {
      indicator.textContent = '⚠ تعذر تحميل البيانات';
      timeEl.textContent = decision.error;
    }
  } else {
    try {
      const raw = localStorage.getItem('dashboard_records');
      const decision = CsvIO.decideInitialData({ ok: true, data: raw === null ? null : JSON.parse(raw) }, DEFAULT_RECORDS);
      records = decision.records;
      if (decision.shouldPersist) localStorage.setItem('dashboard_records', JSON.stringify(records));
      else if (decision.error) {
        indicator.textContent = '⚠ تعذر تحميل البيانات';
        timeEl.textContent = decision.error;
      }
    } catch (error) {
      records = DEFAULT_RECORDS.map((item) => ({ ...item }));
      indicator.textContent = '⚠ تعذر تحميل البيانات';
      timeEl.textContent = error.message;
    }
  }
  renderApp();
}

function renderApp() {
  const query = ($('#search-input')?.value || '').trim().toLocaleLowerCase();
  const filtered = records.filter((record) =>
    `${record.name} ${record.status} ${record.notes || ''}`.toLocaleLowerCase().includes(query)
  );
  const tbody = $('#records-body');
  tbody.replaceChildren();

  filtered.forEach((record, index) => {
    const tr = document.createElement('tr');
    const number = document.createElement('td');
    number.textContent = String(index + 1);
    const name = document.createElement('td');
    name.textContent = record.name;
    const statusCell = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = record.status;
    statusCell.append(badge);
    const notes = document.createElement('td');
    notes.textContent = record.notes || '-';
    const actions = document.createElement('td');
    const actionWrap = document.createElement('div');
    actionWrap.className = 'actions';
    const open = document.createElement('button');
    open.className = 'btn btn-outline';
    open.textContent = 'فتح';
    open.dataset.action = 'open';
    open.dataset.id = String(record.id);
    const remove = document.createElement('button');
    remove.className = 'btn btn-danger';
    remove.textContent = 'حذف';
    remove.dataset.action = 'delete';
    remove.dataset.id = String(record.id);
    actionWrap.append(open, remove);
    actions.append(actionWrap);
    tr.append(number, name, statusCell, notes, actions);
    tbody.append(tr);
  });

  const total = records.length;
  const pending = records.filter((record) => record.status === 'قيد المتابعة').length;
  const done = records.filter((record) => record.status === 'مكتمل').length;
  $('#kpi-total').textContent = String(total);
  $('#kpi-pending').textContent = String(pending);
  $('#kpi-done').textContent = String(done);
  $('#report-summary').textContent = `إجمالي السجلات المسجلة: ${total} | مكتمل: ${done} | قيد المتابعة: ${pending}`;
}

function switchView(viewId, button) {
  $$('.view').forEach((view) => view.classList.toggle('active', view.id === `view-${viewId}`));
  if (button) {
    $$('.nav-btn').forEach((item) => item.classList.toggle('active', item === button));
    $('#page-title').textContent = button.textContent;
  }
}

function openModal() {
  $('#modal-backdrop').classList.add('open');
  $('#new-record-name').focus();
}
function closeModal() { $('#modal-backdrop').classList.remove('open'); }

function openNewWindow(payload) {
  if (window.desktopAPI?.openSubpageWindow) {
    window.desktopAPI.openSubpageWindow(payload);
  } else {
    const query = new URLSearchParams(payload).toString();
    window.open(`subpage.html?${query}`, '_blank', 'width=800,height=600');
  }
}

async function addRecord() {
  const nameInput = $('#new-record-name');
  const name = nameInput.value.trim();
  if (!name) { nameInput.focus(); return; }
  records.push({
    id: Date.now(),
    name,
    status: $('#new-record-status').value,
    notes: $('#new-record-notes').value.trim()
  });
  nameInput.value = '';
  $('#new-record-notes').value = '';
  closeModal();
  renderApp();
  await persistData();
}

async function deleteRecord(id) {
  records = records.filter((record) => String(record.id) !== String(id));
  renderApp();
  await persistData();
}

async function exportCSV() {
  const csv = CsvIO.toCsv(['المعرف', 'الاسم', 'الحالة', 'ملاحظات'], records.map((r) => [r.id, r.name, r.status, r.notes]));
  if (window.desktopAPI?.exportCSV) {
    const result = await window.desktopAPI.exportCSV(csv);
    if (result?.ok) alert('تم تصدير الملف بنجاح إلى:\n' + result.filePath);
    else if (!result?.canceled) alert(result?.error || 'تعذر تصدير الملف.');
  } else {
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'dashboard-records.csv';
    link.click();
    URL.revokeObjectURL(url);
  }
}

async function importCSV() {
  if (!window.desktopAPI?.importCSV) {
    alert('استيراد CSV متاح في نسخة سطح المكتب فقط.');
    return;
  }
  const result = await window.desktopAPI.importCSV();
  if (!result || result.canceled) return;
  if (!result.ok) { alert('تعذر قراءة الملف: ' + (result.error || 'خطأ غير معروف')); return; }

  const parsed = CsvIO.parseCsv(result.content);
  if (parsed.errors.length) { alert('تعذر استيراد الملف:\n' + parsed.errors.join('\n')); return; }
  const imported = parsed.rows.filter((row) => row.length >= 2 && row[1].trim() !== '').map((row, index) => ({
    id: Number(row[0]) || Date.now() + index,
    name: row[1],
    status: row[2] || 'جديد',
    notes: row[3] || ''
  }));
  if (!imported.length || !CsvIO.validateRecords(imported)) {
    alert('لم يتم العثور على سجلات صالحة في ملف CSV.');
    return;
  }
  records = imported;
  renderApp();
  await persistData();
  alert(`تم استيراد ${imported.length} سجل وحفظها تلقائياً.`);
}

$$('.nav-btn').forEach((button) => button.addEventListener('click', () => switchView(button.dataset.view, button)));
$$('[data-go-view]').forEach((button) => button.addEventListener('click', () => {
  const target = button.dataset.goView;
  const nav = $(`.nav-btn[data-view="${target}"]`);
  switchView(target, nav);
}));
$('#add-open').addEventListener('click', openModal);
$('#modal-close').addEventListener('click', closeModal);
$('#modal-cancel').addEventListener('click', closeModal);
$('#record-save').addEventListener('click', addRecord);
$('#new-record-name').addEventListener('keydown', (event) => { if (event.key === 'Enter') addRecord(); });
$('#search-input').addEventListener('input', renderApp);
$('#export-csv').addEventListener('click', exportCSV);
$('#import-csv').addEventListener('click', importCSV);
$('#print-page').addEventListener('click', () => window.print());
$('#open-report-window').addEventListener('click', () => openNewWindow({ section: 'reports', title: 'نافذة التقرير المستقلة', status: 'ملخص عام', notes: 'معاينة من لوحة القيادة' }));
$('#open-followup-window').addEventListener('click', () => openNewWindow({ section: 'followup', title: 'صفحة المتابعة', status: 'قيد المتابعة', notes: 'متابعة السجلات المفتوحة' }));
$('#records-body').addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const record = records.find((item) => String(item.id) === button.dataset.id);
  if (!record) return;
  if (button.dataset.action === 'open') {
    openNewWindow({ section: `detail-${record.id}`, title: record.name, status: record.status, notes: record.notes || '' });
  } else if (button.dataset.action === 'delete' && confirm(`حذف السجل «${record.name}»؟`)) {
    await deleteRecord(record.id);
  }
});
$('#modal-backdrop').addEventListener('click', (event) => { if (event.target.id === 'modal-backdrop') closeModal(); });
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeModal(); });

initData();
