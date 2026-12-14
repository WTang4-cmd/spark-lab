/* ============================================================================
   Spark Lab — Administration: removing a record

   Every sample and test submission looks exactly like a real one once it is in the store, so the
   only defence is that removing one is a deliberate act: an administrator, a reason, an audit line.
   Deletion is whole - scores, readings, experiments, attachments - because half a record is worse
   than either.
   ============================================================================ */
(function () {
  'use strict';

  var state = { canAdminister: false, records: [], actor: null };

  function $(sel) { return document.querySelector(sel); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function toast(title, body) {
    var host = document.getElementById('ad-toast');
    if (!host) {
      host = document.createElement('div');
      host.id = 'ad-toast';
      host.className = 'ad-toast';
      document.body.appendChild(host);
    }
    host.innerHTML = '<b>' + esc(title) + '</b><span>' + esc(body || '') + '</span>';
    host.classList.add('is-on');
    clearTimeout(host._t);
    host._t = setTimeout(function () { host.classList.remove('is-on'); }, 4200);
  }

  function render() {
    var host = $('#ad-records');
    if (!host) return;
    if (!state.canAdminister) {
      host.innerHTML = '<p class="ad-note">You can see the records but not remove them. ' +
        'Removing is an administrator action (DGM or coordinator). You are signed in as ' +
        esc(state.actor || 'nobody') + '.</p>';
    }
    var rows = state.records.map(function (r) {
      return '<tr data-record="' + esc(r.code) + '">' +
        '<td class="ad-alias">' + esc(r.code) + '</td>' +
        '<td>' + esc(r.title || '—') + '</td>' +
        '<td>' + esc(r.stage || '—') + '</td>' +
        '<td>' + esc(r.created_by || '—') + '</td>' +
        '<td class="ad-record-act">' + (state.canAdminister
          ? '<button class="btn btn-ghost btn-sm ad-remove" type="button" data-remove="' + esc(r.code) + '">Remove</button>'
          : '') + '</td>' +
      '</tr>';
    }).join('');
    if (!state.canAdminister) {
      /* Read-only: the list is still useful, the button is not. */
      host.innerHTML = host.innerHTML + '<table class="ad-table"><thead><tr>' +
        '<th>Code</th><th>Title</th><th>Stage</th><th>Submitted by</th><th></th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table>';
      return;
    }
    host.innerHTML = '<table class="ad-table"><thead><tr>' +
      '<th>Code</th><th>Title</th><th>Stage</th><th>Submitted by</th><th></th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table>';
  }

  function load() {
    return fetch('./api/v1/roles', { headers: { accept: 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (payload) {
        state.canAdminister = !!(payload && payload.can_administer);
        state.actor = (payload && payload.actor) || null;
      })
      .catch(function () { })
      .then(function () {
        return fetch('./api/v1/records', { headers: { accept: 'application/json' } });
      })
      .then(function (r) { return r.json(); })
      .then(function (payload) {
        state.records = (payload && payload.records) || [];
        render();
      })
      .catch(function () { render(); });
  }

  function remove(code) {
    var reason = window.prompt('Why is ' + code + ' being removed? This is written to the audit trail.', '');
    if (reason === null) return;
    if (!reason.trim()) { toast('Not removed', 'A reason is required.'); return; }
    fetch('./api/v1/records/' + encodeURIComponent(code), {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reason: reason.trim() })
    }).then(function (r) { return r.json().then(function (b) { return { ok: r.ok, body: b }; }); })
      .then(function (out) {
        if (!out.ok) { toast('Not removed', out.body.detail || out.body.error || 'refused'); return; }
        state.records = state.records.filter(function (r) { return r.code !== code; });
        render();
        toast('Removed', code + ' was deleted and the reason is in the audit trail.');
      })
      .catch(function (e) { toast('Not removed', e.message); });
  }

  document.addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('[data-remove]') : null;
    if (!b) return;
    remove(b.getAttribute('data-remove'));
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load);
  else load();
})();
