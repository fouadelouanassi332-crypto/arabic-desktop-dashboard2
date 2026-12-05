'use strict';

const params = new URLSearchParams(window.location.search);
document.getElementById('sub-title').textContent = params.get('title') || 'تفاصيل السجل';
document.getElementById('sub-section').textContent = params.get('section') || '-';
document.getElementById('sub-status').textContent = params.get('status') || '-';
document.getElementById('sub-notes').textContent = params.get('notes') || 'لا توجد ملاحظات';
document.getElementById('print-page').addEventListener('click', () => window.print());
document.getElementById('close-window').addEventListener('click', () => window.close());
