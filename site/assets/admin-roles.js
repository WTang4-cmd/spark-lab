/* ============================================================================
   Spark Lab — Administration: roles and permissions
   ----------------------------------------------------------------------------
   The roster decides which panel role a person holds, and every gate reads it.
   Until now it could only be changed by editing data/roles.json on the server,
   which meant the interface could show the rule and never fix it.

   Three behaviours worth stating, because each one is a decision:

   1. Reading is open to anyone signed in. In an organisation that records who
      decided what, who may decide is not a secret - and hiding the roster is how
      a seat gets granted twice.

   2. Writing is the DGM's. The server enforces it (403), this page only says so;
      a client-side check is a hint, not a control.

   3. Nothing is optimistically updated. The table re-renders from the response,
      so what is on screen is what the server stored - not what the browser hoped
      it stored.
   ========================================================================== */
(function () {
  'use strict';

  var ui = window.SPARKLAB.ui || {};
  function esc(v) { return ui.esc ? ui.esc(v) : String(v === null || v === undefined ? '' : v); }
  function toast(title, body) { if (ui.toast) ui.toast(title, body); }
  var $ = function (s) { return document.querySelector(s); };

  var state = { vocabulary: [], people: [], canAdminister: false, actor: null, loaded: false };

  function api(method, body) {
    return fetch('./api/v1/roles', {
      method: method,
      headers: body ? { 'content-type': 'application/json' } : { accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (json) {
        if (!res.ok) {
          var err = new Error((json && (json.detail || json.error)) || ('HTTP ' + res.status));
          err.status = res.status;
          throw err;
        }
        return json;
      });
    });
  }

  function apply(payload) {
    state.vocabulary = payload.vocabulary || state.vocabulary;
    state.people = payload.people || state.people;
    if (payload.can_administer !== undefined) state.canAdminister = !!payload.can_administer;
    if (payload.actor !== undefined) state.actor = payload.actor;
    render();
  }

  /* ------------------------------------------------------------- rendering -- */
  function roleChip(role, alias, checked, disabled) {
    return '<label class="role-chip' + (checked ? ' is-on' : '') + (disabled ? ' is-locked' : '') + '">' +
      '<input type="checkbox" value="' + esc(role) + '"' +
      (checked ? ' checked' : '') + (disabled ? ' disabled' : '') +
      ' data-role-for="' + esc(alias) + '">' +
      '<span>' + esc(role) + '</span></label>';
  }

  function rolesCell(person) {
    return '<div class="role-chips">' + state.vocabulary.map(function (role) {
      return roleChip(role, person.alias, person.roles.indexOf(role) >= 0, !state.canAdminister);
    }).join('') + '</div>';
  }

  function personRow(person) {
    var mine = state.actor && person.alias.toLowerCase() === String(state.actor).toLowerCase();
    return '<tr data-person="' + esc(person.alias) + '">' +
      '<td class="ad-alias">' + esc(person.alias) + (mine ? '<span class="ad-you">you</span>' : '') + '</td>' +
      '<td>' + esc(person.name || '—') +
        (person.email ? '<span class="ad-alias-sub">' + esc(person.email) + '</span>' : '') + '</td>' +
      '<td class="ad-title">' + esc(person.title || '—') + '</td>' +
      '<td>' + rolesCell(person) + '</td>' +
      '<td class="ad-actions">' +
        (state.canAdminister
          ? '<button class="btn btn-ghost btn-sm" type="button" data-save-role="' + esc(person.alias) + '">Save</button>' +
            '<button class="btn btn-ghost btn-sm ad-remove" type="button" data-remove-role="' + esc(person.alias) + '">Remove</button>'
          : '<span class="ad-readonly">read only</span>') +
      '</td>' +
    '</tr>';
  }

  function render() {
    var host = $('#ad-roles');
    if (!host) return;

    var head = '';

    if (!state.canAdminister) {
      head = '<p class="ad-warn">' +
        'You can see the roster but not change it. Role changes are made by the DGM (Foundry Lead).' +
        (state.actor ? ' You are signed in as <b>' + esc(state.actor) + '</b>.' : '') +
        '</p>';
    }

    if (!state.people.length) {
      host.innerHTML = head + '<p class="impact-lede">The roster is empty or could not be read.</p>';
      renderAdd();
      return;
    }

    host.innerHTML = head +
      '<table class="ad-table">' +
        '<thead><tr><th>Alias</th><th>Name</th><th>Title</th><th>Roles</th><th></th></tr></thead>' +
        '<tbody>' + state.people.map(personRow).join('') + '</tbody>' +
      '</table>' +
      '<p class="ad-foot">A person may hold more than one role. ' +
      'At least one DGM must remain, or nobody can change the roster again.</p>';

    renderAdd();
  }

  function renderAdd() {
    var host = $('#ad-roles-add');
    if (!host) return;

    if (!state.canAdminister) { host.innerHTML = ''; return; }

    host.innerHTML =
      '<p class="ad-foot-title">Add someone</p>' +
      '<div class="ad-add-grid">' +
        '<label class="ad-field"><span>Alias</span><input id="ad-add-alias" type="text" placeholder="e.g. Jliu19" autocomplete="off"></label>' +
        '<label class="ad-field"><span>Name</span><input id="ad-add-name" type="text" placeholder="Full name" autocomplete="off"></label>' +
        '<label class="ad-field"><span>Email <em>optional</em></span><input id="ad-add-email" type="text" placeholder="Defaults to alias@slb.com" autocomplete="off"></label>' +
        '<label class="ad-field"><span>Title</span><input id="ad-add-title" type="text" placeholder="TDM, D&A Lead…" autocomplete="off"></label>' +
      '</div>' +
      '<div class="role-chips role-chips--add">' + state.vocabulary.map(function (role) {
        return '<label class="role-chip"><input type="checkbox" value="' + esc(role) + '" data-role-new><span>' + esc(role) + '</span></label>';
      }).join('') + '</div>' +
      '<div class="ad-add-actions"><button class="btn btn-primary btn-sm" type="button" id="ad-add-submit">Add to roster</button></div>';
  }

  /* --------------------------------------------------------------- events -- */
  function rolesFromRow(alias) {
    return Array.prototype.map.call(
      document.querySelectorAll('[data-role-for="' + alias.replace(/"/g, '\\"') + '"]'),
      function (box) { return box.checked ? box.value : null; }
    ).filter(Boolean);
  }

  function save(alias) {
    var roles = rolesFromRow(alias);
    api('POST', { action: 'set', alias: alias, roles: roles })
      .then(function (payload) {
        apply(payload);
        toast('Roles updated', alias + ' → ' + (roles.join(', ') || 'no roles'));
      })
      .catch(function (err) { toast('Not saved', err.message); });
  }

  function remove(alias) {
    var person = state.people.filter(function (p) { return p.alias === alias; })[0];
    var label = person && person.name ? person.name + ' (' + alias + ')' : alias;
    if (!window.confirm('Remove ' + label + ' from the roster? Their records stay; they lose the panel roles.')) return;
    api('POST', { action: 'remove', alias: alias })
      .then(function (payload) {
        apply(payload);
        toast('Removed', alias + ' is no longer in the roster');
      })
      .catch(function (err) { toast('Not removed', err.message); });
  }

  function addPerson() {
    var alias = ($('#ad-add-alias') || {}).value || '';
    var name = ($('#ad-add-name') || {}).value || '';
    var title = ($('#ad-add-title') || {}).value || '';
    var email = ($('#ad-add-email') || {}).value || '';
    var roles = Array.prototype.map.call(document.querySelectorAll('[data-role-new]'), function (box) {
      return box.checked ? box.value : null;
    }).filter(Boolean);

    api('POST', { action: 'add', alias: alias.trim(), name: name.trim(),
      title: title.trim(), email: email.trim(), roles: roles })
      .then(function (payload) {
        apply(payload);
        toast('Added', alias.trim() + ' → ' + (roles.join(', ') || 'no roles'));
      })
      .catch(function (err) { toast('Not added', err.message); });
  }

  function boot() {
    var host = $('#ad-roles');
    if (!host) return;

    host.addEventListener('change', function (ev) {
      var box = ev.target.closest ? ev.target.closest('input[type="checkbox"]') : null;
      if (!box) return;
      var chip = box.closest('.role-chip');
      if (chip) chip.classList.toggle('is-on', box.checked);
    });

    document.addEventListener('click', function (ev) {
      var saveBtn = ev.target.closest ? ev.target.closest('[data-save-role]') : null;
      if (saveBtn) { ev.preventDefault(); save(saveBtn.getAttribute('data-save-role')); return; }
      var removeBtn = ev.target.closest ? ev.target.closest('[data-remove-role]') : null;
      if (removeBtn) { ev.preventDefault(); remove(removeBtn.getAttribute('data-remove-role')); return; }
      if (ev.target.closest && ev.target.closest('#ad-add-submit')) { ev.preventDefault(); addPerson(); }
    });

    api('GET').then(apply).catch(function (err) {
      host.innerHTML = '<p class="ad-warn">The roster could not be read: ' + esc(err.message) + '</p>';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
