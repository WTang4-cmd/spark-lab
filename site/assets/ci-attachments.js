/* ============================================================================
   CI attachments — upload a project folder's files onto the imported CI record.

   The CI list and the folder names are not identical, so the folders that clearly match a CI item
   are named here. Anything else is reported and left alone rather than guessed at. Files that the
   portal cannot store (18 MB is the practical ceiling under the proxy) or cannot preview are
   skipped and said so out loud.
   ============================================================================ */
(function () {
  'use strict';

  var MAP = {
    'Remote Semi-Automatic Nuclear Calibration': 'SLB-WEC-CHG-2026-001',
    'CHG WEC Used Parts Management': 'SLB-WEC-CHG-2026-002',
    'Semi-auto Robot Arm for PD Orbit': 'SLB-WEC-CHG-2026-003',
    'PD Maintenance Process Optimization for PCOC': 'SLB-WEC-CHG-2026-009',
    'Multifunctional Ultrasonic Cleaning Machine': 'SLB-WEC-CHG-2026-010',
    '3D Printing initiatives': 'SLB-WEC-CHG-2026-011',
    'VSAT L&R Saving': 'SLB-WEC-CHG-2026-013',
    'Motor L&R Saving': 'SLB-WEC-CHG-2026-014',
    'Asset Collar Localization': 'SLB-WEC-CHG-2026-015',
    'Xover localization with WellTech': 'SLB-WEC-CHG-2026-016',
    'CHG WCM Surface Cable In-House Repair Project': 'SLB-WEC-CHG-2026-019'
  };

  var TYPE = {
    '.pdf': 'application/pdf',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png'
  };

  var MAX_FILE = 18 * 1024 * 1024;
  var MAX_TOTAL = 60 * 1024 * 1024;
  var MAX_COUNT = 5;

  var input = document.getElementById('ci-files');
  var go = document.getElementById('ci-go');
  var state = document.getElementById('ci-state');
  var log = document.getElementById('ci-log');

  function line(text, cls) {
    var li = document.createElement('li');
    if (cls) li.className = cls;
    li.textContent = text;
    log.appendChild(li);
  }

  function ext(name) {
    var i = String(name).lastIndexOf('.');
    return i < 0 ? '' : String(name).slice(i).toLowerCase();
  }

  input.addEventListener('change', function () {
    go.disabled = !(input.files && input.files.length);
    log.innerHTML = '';
    state.textContent = input.files ? input.files.length + ' files chosen.' : 'Pick the folder to begin.';
  });

  function readAsDataURL(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result)); };
      r.onerror = function () { reject(new Error('could not read ' + file.name)); };
      r.readAsDataURL(file);
    });
  }

  function upload(code, file, dataUrl) {
    return fetch('./api/v1/records/' + encodeURIComponent(code) + '/files', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: file.name, data: dataUrl })
    }).then(function (r) {
      return r.json().then(function (b) { return { ok: r.ok, body: b }; });
    }).then(function (out) {
      if (!out.ok) throw new Error((out.body && (out.body.detail || out.body.error)) || 'refused');
      return true;
    });
  }

  go.addEventListener('click', function () {
    go.disabled = true;
    var files = Array.prototype.slice.call(input.files || []);
    var groups = {};
    files.forEach(function (f) {
      var rel = (f.webkitRelativePath || f.name || '').split('/');
      var folder = rel.length > 1 ? rel[0] : '';
      if (!folder) return;
      (groups[folder] = groups[folder] || []).push(f);
    });

    var folders = Object.keys(groups).sort();
    var queue = [];
    folders.forEach(function (folder) {
      var code = MAP[folder];
      if (!code) { line(folder + ' — no matching CI record, skipped', 'skip'); return; }
      var chosen = 0, total = 0;
      groups[folder].sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (f) {
        var e = ext(f.name);
        if (!TYPE[e]) { line(folder + ' / ' + f.name + ' — type not accepted here, skipped', 'skip'); return; }
        if (f.size > MAX_FILE) { line(folder + ' / ' + f.name + ' — ' + Math.round(f.size / 1048576) + ' MB is over the 18 MB limit, skipped', 'skip'); return; }
        if (chosen >= MAX_COUNT) { line(folder + ' / ' + f.name + ' — more than ' + MAX_COUNT + ' files on that record, skipped', 'skip'); return; }
        if (total + f.size > MAX_TOTAL) { line(folder + ' / ' + f.name + ' — record would exceed 60 MB, skipped', 'skip'); return; }
        chosen += 1; total += f.size;
        queue.push({ code: code, folder: folder, file: f });
      });
    });

    state.textContent = 'Uploading ' + queue.length + ' files…';
    var done = 0, failed = 0;
    queue.reduce(function (chain, item) {
      return chain.then(function () {
        return readAsDataURL(item.file)
          .then(function (d) { return upload(item.code, item.file, d); })
          .then(function () { done += 1; line(item.code + ' · ' + item.file.name, 'ok'); })
          .catch(function (e) { failed += 1; line(item.code + ' / ' + item.file.name + ' — ' + e.message, 'err'); })
          .then(function () { state.textContent = done + ' uploaded, ' + failed + ' failed, of ' + queue.length + '…'; });
      });
    }, Promise.resolve()).then(function () {
      state.textContent = 'Done. ' + done + ' uploaded, ' + failed + ' failed.';
      go.disabled = false;
    });
  });
})();
