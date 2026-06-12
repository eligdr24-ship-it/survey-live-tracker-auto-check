const $ = id => document.getElementById(id);
const todayISO = () => new Date().toISOString().slice(0, 10);
let records = JSON.parse(localStorage.getItem('surveyRecords') || '[]');
let surveyLinks = JSON.parse(localStorage.getItem('surveyLinks') || '[]');
$('submittedAt').value = todayISO();

function save() {
  localStorage.setItem('surveyRecords', JSON.stringify(records));
  localStorage.setItem('surveyLinks', JSON.stringify(surveyLinks));
}
function daysBetween(date) {
  const start = new Date(date + 'T00:00:00');
  const now = new Date();
  return Math.floor((now - start) / (1000 * 60 * 60 * 24));
}
function computedStatus(r) {
  if (r.status === 'Deleted') return 'Deleted';
  const hold = Number($('holdDays').value || 7);
  return daysBetween(r.submittedAt) >= hold ? 'Approved' : 'Pending';
}
function money(n) { return '$' + Number(n).toFixed(2); }
function escapeHTML(str='') { return String(str).replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c])); }
function escapeAttr(str='') { return escapeHTML(str); }
function isLikelyUrl(str='') { return /^https?:\/\//i.test(String(str).trim()); }
function formatDateTime(value='') {
  if (!value) return 'Never';
  const d = new Date(value);
  return isNaN(d) ? value : d.toLocaleString();
}
function linkStatusBadge(status='Not Checked') {
  const safe = escapeHTML(status);
  const cls = status === 'Live' ? 'Approved' : status === 'Broken' ? 'Deleted' : status === 'Checking' ? 'Pending' : 'Unknown';
  return `<span class="badge ${cls}">${safe}</span>`;
}

function render() {
  const hold = Number($('holdDays').value || 7);
  const rate = Number($('payRate').value || 0);
  const filter = $('statusFilter').value;
  const q = $('searchBox').value.toLowerCase();
  const tbody = $('rows');
  tbody.innerHTML = '';

  let total = records.length, pending = 0, live = 0, deleted = 0, payable = 0;

  records.forEach(r => {
    const status = computedStatus(r);
    if (status === 'Pending') pending++;
    if (status === 'Approved') { live++; payable += rate; }
    if (status === 'Deleted') deleted++;
  });

  $('totalCount').textContent = total;
  $('pendingCount').textContent = pending;
  $('liveCount').textContent = live;
  $('deletedCount').textContent = deleted;
  $('payableAmount').textContent = money(payable);
  $('linkCount').textContent = surveyLinks.length;
  $('linkLiveCount').textContent = surveyLinks.filter(l => l.checkStatus === 'Live').length;
  $('linkBrokenCount').textContent = surveyLinks.filter(l => l.checkStatus === 'Broken').length;

  const filteredRecords = records
    .filter(r => filter === 'all' || computedStatus(r) === filter)
    .filter(r => [r.worker, r.participant, r.surveyLink].join(' ').toLowerCase().includes(q))
    .sort((a,b) => new Date(b.submittedAt) - new Date(a.submittedAt));

  if (!filteredRecords.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="empty">No submissions yet.</td></tr>';
  }

  filteredRecords.forEach(r => {
    const status = computedStatus(r);
    const age = daysBetween(r.submittedAt);
    const payment = status === 'Approved' ? money(rate) : '$0.00';
    const linkHTML = r.surveyLink
      ? (isLikelyUrl(r.surveyLink) ? `<a href="${escapeAttr(r.surveyLink)}" target="_blank">${escapeHTML(r.surveyLink)}</a>` : escapeHTML(r.surveyLink))
      : '<small>No link</small>';
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHTML(r.worker)}</strong></td>
      <td>${escapeHTML(r.participant)}</td>
      <td>${linkHTML}</td>
      <td>${r.submittedAt}</td>
      <td>${age} day${age === 1 ? '' : 's'}<br><small>${Math.max(hold - age, 0)} days until payable</small></td>
      <td><span class="badge ${status}">${status}</span></td>
      <td>${payment}</td>
      <td class="actions">
        <button class="good" onclick="markLive('${r.id}')">Mark Live</button>
        <button class="bad" onclick="markDeleted('${r.id}')">Deleted</button>
        <button class="secondary" onclick="removeRecord('${r.id}')">Remove</button>
      </td>`;
    tbody.appendChild(tr);
  });

  renderLinks();
}

function renderLinks() {
  const q = $('linkSearchBox').value.toLowerCase();
  const tbody = $('linkRows');
  tbody.innerHTML = '';
  const rows = surveyLinks.filter(l => [l.surveyLink, l.worker, l.participant, l.submittedAt, l.notes].join(' ').toLowerCase().includes(q));

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="9" class="empty">No uploaded links yet. Upload an Excel or CSV sheet above.</td></tr>';
    return;
  }

  rows.forEach((l, idx) => {
    const linkHTML = isLikelyUrl(l.surveyLink)
      ? `<a href="${escapeAttr(l.surveyLink)}" target="_blank">${escapeHTML(l.surveyLink)}</a>`
      : escapeHTML(l.surveyLink || '');
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${idx + 1}</td>
      <td>${linkHTML}</td>
      <td>${escapeHTML(l.worker || '')}</td>
      <td>${escapeHTML(l.participant || '')}</td>
      <td>${escapeHTML(l.submittedAt || '')}</td>
      <td>${escapeHTML(l.notes || '')}</td>
      <td>${linkStatusBadge(l.checkStatus || 'Not Checked')}<br><small>${escapeHTML(l.checkMessage || '')}</small></td>
      <td><small>${formatDateTime(l.lastCheckedAt)}</small></td>
      <td class="actions">
        <button class="good" onclick="addLinkToSubmissions('${l.id}')">Add to Tracker</button>
        <button class="secondary" onclick="checkOneLink('${l.id}')">Check</button>
        <button class="secondary" onclick="copyLink('${l.id}')">Copy</button>
        <button class="bad" onclick="removeLink('${l.id}')">Remove</button>
      </td>`;
    tbody.appendChild(tr);
  });
}

function normalizeHeader(h='') {
  return String(h).trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}
function pick(row, names) {
  const wanted = names.map(normalizeHeader);
  for (const key of Object.keys(row)) {
    if (wanted.includes(normalizeHeader(key))) return row[key];
  }
  return '';
}
function normalizeDate(value) {
  if (!value) return '';
  if (value instanceof Date && !isNaN(value)) return value.toISOString().slice(0,10);
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  return isNaN(d) ? s : d.toISOString().slice(0,10);
}
function csvToObjects(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(line => line.trim());
  if (!lines.length) return [];
  const parseLine = line => {
    const out = [];
    let cur = '', inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i+1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQuotes = !inQuotes;
      else if (ch === ',' && !inQuotes) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out.map(x => x.trim());
  };
  const headers = parseLine(lines[0]);
  return lines.slice(1).map(line => {
    const vals = parseLine(line);
    return Object.fromEntries(headers.map((h, i) => [h, vals[i] || '']));
  });
}
function rowsToLinks(rows) {
  return rows.map(row => ({
    id: crypto.randomUUID(),
    surveyLink: String(pick(row, ['Survey Link', 'SurveyLink', 'Link', 'URL', 'Survey URL', 'Record ID']) || '').trim(),
    worker: String(pick(row, ['Worker', 'Affiliate', 'Worker Name', 'Affiliate Name']) || '').trim(),
    participant: String(pick(row, ['Participant', 'Participant ID', 'Email', 'Phone', 'Customer']) || '').trim(),
    submittedAt: normalizeDate(pick(row, ['Submitted Date', 'Submitted At', 'Date', 'Created At'])),
    notes: String(pick(row, ['Notes', 'Note', 'Status']) || '').trim(),
    checkStatus: 'Not Checked',
    checkMessage: '',
    lastCheckedAt: ''
  })).filter(l => l.surveyLink);
}

$('addBtn').onclick = () => {
  const worker = $('worker').value.trim();
  const participant = $('participant').value.trim();
  const surveyLink = $('surveyLink').value.trim();
  const submittedAt = $('submittedAt').value || todayISO();
  if (!worker || !participant) return alert('Please add worker and participant fields.');
  records.push({ id: crypto.randomUUID(), worker, participant, surveyLink, submittedAt, status: 'Pending' });
  ['worker','participant','surveyLink'].forEach(id => $(id).value = '');
  $('submittedAt').value = todayISO();
  save(); render();
};

$('uploadLinksBtn').onclick = async () => {
  const file = $('linkFile').files[0];
  if (!file) return alert('Please choose an Excel or CSV file first.');
  const ext = file.name.split('.').pop().toLowerCase();
  let imported = [];

  try {
    if (ext === 'csv') {
      imported = rowsToLinks(csvToObjects(await file.text()));
    } else {
      if (!window.XLSX) return alert('Excel upload needs internet because the XLSX reader loads from CDN. Save the file as CSV if you want it to work offline.');
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array', cellDates: true });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      imported = rowsToLinks(rows);
    }
  } catch (err) {
    console.error(err);
    return alert('Could not read this file. Please check the column names or try CSV.');
  }

  if (!imported.length) return alert('No survey links found. Use a column named Survey Link, Link, URL, Survey URL, or Record ID.');

  const existing = new Set(surveyLinks.map(l => l.surveyLink));
  const newItems = imported.filter(l => !existing.has(l.surveyLink));
  surveyLinks = surveyLinks.concat(newItems);
  $('uploadStatus').textContent = `Imported ${newItems.length} new links. Skipped ${imported.length - newItems.length} duplicates.`;
  $('linkFile').value = '';
  save(); render();
};

window.addLinkToSubmissions = id => {
  const l = surveyLinks.find(x => x.id === id);
  if (!l) return;
  const worker = l.worker || prompt('Worker / Affiliate name?') || '';
  const participant = l.participant || prompt('Participant ID / phone / email?') || '';
  if (!worker || !participant) return alert('Worker and participant are required to add this to the payment tracker.');
  records.push({
    id: crypto.randomUUID(),
    worker,
    participant,
    surveyLink: l.surveyLink,
    submittedAt: l.submittedAt || todayISO(),
    status: 'Pending'
  });
  save(); render();
};
window.copyLink = async id => {
  const l = surveyLinks.find(x => x.id === id);
  if (!l) return;
  await navigator.clipboard.writeText(l.surveyLink);
  alert('Link copied.');
};
window.removeLink = id => { if(confirm('Remove this uploaded link?')) { surveyLinks = surveyLinks.filter(l => l.id !== id); save(); render(); } };
window.markDeleted = id => { records = records.map(r => r.id === id ? {...r, status: 'Deleted'} : r); save(); render(); };
window.markLive = id => { records = records.map(r => r.id === id ? {...r, status: 'Approved'} : r); save(); render(); };
window.removeRecord = id => { if(confirm('Remove this record?')) { records = records.filter(r => r.id !== id); save(); render(); } };

async function checkOneLink(id) {
  const item = surveyLinks.find(l => l.id === id);
  if (!item || !isLikelyUrl(item.surveyLink)) {
    if (item) {
      item.checkStatus = 'Unknown';
      item.checkMessage = 'Not a valid http/https URL';
      item.lastCheckedAt = new Date().toISOString();
      save(); render();
    }
    return;
  }

  item.checkStatus = 'Checking';
  item.checkMessage = 'Checking backstage...';
  save(); render();

  try {
    const res = await fetch('/api/check-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: item.surveyLink })
    });
    if (!res.ok) throw new Error('Server check failed');
    const data = await res.json();
    item.checkStatus = data.status || 'Unknown';
    item.checkMessage = data.message || '';
    item.httpStatus = data.httpStatus || '';
  } catch (err) {
    item.checkStatus = 'Unknown';
    item.checkMessage = 'Run with Node server to check links automatically';
  }
  item.lastCheckedAt = new Date().toISOString();
  save(); render();
}

window.checkOneLink = checkOneLink;

async function autoCheckLinks() {
  const validLinks = surveyLinks.filter(l => isLikelyUrl(l.surveyLink));
  if (!validLinks.length) return alert('No valid http/https links to check.');
  $('uploadStatus').textContent = `Checking 0 of ${validLinks.length} links...`;
  $('autoCheckBtn').disabled = true;
  for (let i = 0; i < validLinks.length; i++) {
    $('uploadStatus').textContent = `Checking ${i + 1} of ${validLinks.length} links...`;
    await checkOneLink(validLinks[i].id);
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  $('autoCheckBtn').disabled = false;
  const live = surveyLinks.filter(l => l.checkStatus === 'Live').length;
  const broken = surveyLinks.filter(l => l.checkStatus === 'Broken').length;
  const unknown = surveyLinks.filter(l => l.checkStatus === 'Unknown').length;
  $('uploadStatus').textContent = `Finished. Live: ${live}. Broken: ${broken}. Unknown/blocked: ${unknown}.`;
}

function downloadCSV(filename, headers, rows) {
  const csv = [headers.join(',')].concat(rows.map(row => row.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(','))).join('\n');
  const blob = new Blob([csv], {type: 'text/csv'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

$('downloadTemplateBtn').onclick = () => {
  downloadCSV('survey-links-template.csv', ['Survey Link','Worker','Participant','Submitted Date','Notes'], [
    ['https://example.com/survey/123','John Affiliate','participant-001',todayISO(),'Example row']
  ]);
};
$('exportLinksBtn').onclick = () => {
  downloadCSV('uploaded-survey-links.csv', ['Survey Link','Worker','Participant','Submitted Date','Notes','Check Status','Check Message','Last Checked'], surveyLinks.map(l => [l.surveyLink,l.worker,l.participant,l.submittedAt,l.notes,l.checkStatus,l.checkMessage,l.lastCheckedAt]));
};
$('exportBtn').onclick = () => {
  const rate = Number($('payRate').value || 0);
  const headers = ['worker','participant','surveyLink','submittedAt','ageDays','status','payment'];
  const rows = records.map(r => {
    const status = computedStatus(r);
    return [r.worker, r.participant, r.surveyLink, r.submittedAt, daysBetween(r.submittedAt), status, status === 'Approved' ? rate.toFixed(2) : '0.00'];
  });
  downloadCSV('survey-live-tracker-export.csv', headers, rows);
};
$('autoCheckBtn').onclick = autoCheckLinks;
$('clearLinksBtn').onclick = () => { if(confirm('Delete all uploaded links from this browser?')) { surveyLinks = []; save(); render(); } };
$('clearBtn').onclick = () => { if(confirm('Delete all records from this browser?')) { records = []; save(); render(); } };
['holdDays','payRate','statusFilter','searchBox','linkSearchBox'].forEach(id => $(id).addEventListener('input', render));
render();
