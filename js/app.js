/* app.js - connects the buttons to the local processing jobs.
   Plain JavaScript, no frameworks, no build step, no network calls. */
(function () {
  'use strict';

  var C = window.CleanRoom;
  var B = C.Bytes;
  var $ = function (id) { return document.getElementById(id); };

  var state = {
    files: [], order: [], records: [], proof: null,
    jobLabel: '', cancel: false, restored: false
  };

  var JOB_LABELS = {
    clean: 'Clean before sharing',
    readable: 'Make it easy to read',
    upload: 'Ready to upload',
    checkup: 'Privacy checkup (read-only)',
    packet: 'Build one PDF packet',
    audit: 'Readability check (read-only)'
  };

  function job() {
    var checked = document.querySelector('input[name="job"]:checked');
    return checked ? checked.value : 'clean';
  }

  function options() {
    var raw = $('redact-words').value.split(/\r?\n|,/);
    return {
      redactPii: $('redact-pii').checked,
      redactPdf: $('redact-pdf').checked,
      redactTargets: raw.map(function (s) { return s.trim(); }).filter(Boolean),
      fontSize: Number($('font-size').value),
      format: $('out-format').value,
      targetKB: Number($('target-kb').value),
      maxEdge: Number($('max-edge').value),
      sheet: $('passport-sheet').value,
      title: $('packet-title').value.trim(),
      recipient: $('packet-recipient').value.trim(),
      paper: $('packet-paper').value,
      maxKB: Number($('packet-maxkb').value),
      cover: $('packet-cover').checked,
      checklist: $('packet-cover').checked,
      order: state.order.slice()
    };
  }

  function applyOptions(kind, o) {
    document.querySelector('input[name="job"][value="' + kind + '"]').checked = true;
    $('redact-pii').checked = !!o.redactPii;
    $('redact-pdf').checked = !!o.redactPdf;
    $('redact-words').value = o.redactWords || '';
    if ([16, 20, 24].indexOf(Number(o.fontSize)) >= 0) $('font-size').value = String(o.fontSize);
    if (['jpeg', 'webp', 'png'].indexOf(o.format) >= 0) $('out-format').value = o.format;
    $('target-kb').value = o.targetKB || '';
    $('max-edge').value = o.maxEdge || '';
    $('passport-sheet').value = o.sheet || '';
    $('packet-title').value = o.title || '';
    $('packet-recipient').value = o.recipient || '';
    $('packet-paper').value = o.paper || 'a4';
    $('packet-maxkb').value = o.maxKB || '';
    $('packet-cover').checked = o.cover !== false;
    if (Array.isArray(o.order) && o.order.length === state.files.length) state.order = o.order.slice();
    updateOptions();
    $('status').textContent = 'Recipe loaded: ' + kind + '. Now drop your files and run it.';
  }

  function updateOptions() {
    var kind = job();
    ['clean', 'readable', 'upload', 'checkup', 'packet', 'audit'].forEach(function (name) {
      $('opt-' + name).hidden = (kind !== name);
    });
    $('redact-fields').hidden = !($('redact-pdf').checked && kind === 'clean');
    $('settings-block').hidden = (kind === 'checkup' || kind === 'audit') &&
      document.body.classList.contains('simple-mode');
    renderPacketOrder();
  }

  function updateAudit(w) {
    if (!w || !$('meter-audit')) return;
    $('meter-audit').textContent = 'Measured: ' + w.uploadRequests +
      ' upload request(s) · ' + w.externalRequests + ' external load(s)';
  }

  function setProgress(percent, mode, note) {
    document.documentElement.style.setProperty('--progress', percent + '%');
    var meter = $('meter');
    meter.classList.toggle('running', mode === 'running');
    meter.classList.toggle('done', mode === 'done');
    if (note) $('meter-note').textContent = note;
  }

  function totalBytes() {
    return state.files.reduce(function (sum, f) { return sum + f.size; }, 0);
  }

  function ramWarning() {
    var limit = /iPhone|Android|Mobile/i.test(navigator.userAgent) ? 35 * 1048576 : 250 * 1048576;
    return totalBytes() > limit
      ? 'This batch is large for one browser tab (' + B.formatBytes(totalBytes()) +
        '). Split it into smaller batches to avoid a tab crash.'
      : '';
  }

  function renderPacketOrder() {
    var list = $('packet-order');
    if (!list) return;
    list.innerHTML = '';
    state.order.forEach(function (fileIndex, pos) {
      var f = state.files[fileIndex];
      if (!f) return;
      var li = document.createElement('li');
      var idx = document.createElement('span');
      idx.className = 'idx';
      idx.textContent = String(pos + 1).padStart(2, '0');
      var name = document.createElement('span');
      name.className = 'name';
      name.textContent = f.name;
      var move = document.createElement('span');
      move.className = 'move';
      ['↑', '↓'].forEach(function (sym, dir) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = sym;
        b.setAttribute('aria-label', (dir === 0 ? 'Move up: ' : 'Move down: ') + f.name);
        b.disabled = dir === 0 ? pos === 0 : pos === state.order.length - 1;
        b.onclick = function () {
          var swap = pos + (dir === 0 ? -1 : 1);
          var tmp = state.order[pos];
          state.order[pos] = state.order[swap];
          state.order[swap] = tmp;
          renderPacketOrder();
        };
        move.appendChild(b);
      });
      li.appendChild(idx); li.appendChild(name); li.appendChild(move);
      list.appendChild(li);
    });
  }

  function renderFiles() {
    var list = $('file-list');
    list.innerHTML = '';
    state.files.forEach(function (file, index) {
      var li = document.createElement('li');
      var info = document.createElement('div');
      var name = document.createElement('strong');
      name.className = 'fname';
      name.textContent = file.name;
      var size = document.createElement('small');
      size.className = 'fsize';
      size.textContent = B.formatBytes(file.size);
      info.appendChild(name);
      info.appendChild(size);
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'remove-btn';
      del.setAttribute('aria-label', 'Remove ' + file.name);
      del.textContent = '×';
      del.onclick = function () {
        state.files.splice(index, 1);
        state.order = state.order.filter(function (i) { return i !== index; })
          .map(function (i) { return i > index ? i - 1 : i; });
        renderFiles();
      };
      li.appendChild(info);
      li.appendChild(del);
      list.appendChild(li);
    });
    $('clear-files').hidden = state.files.length === 0;
    $('start-btn').disabled = state.files.length === 0;
    $('queue-count').textContent = 'QUEUE ' + state.files.length;
    renderPacketOrder();
    var warn = ramWarning();
    if (warn && state.files.length) $('status').textContent = warn;
  }

  function addFiles(fileList) {
    var added = 0;
    Array.prototype.forEach.call(fileList, function (file) {
      if (!file || file.size === 0) return;
      state.files.push(file);
      state.order.push(state.files.length - 1);
      added++;
    });
    if (added) { state.restored = false; renderFiles(); }
  }

  function collectEntry(entry, path, done) {
    if (entry.isFile) {
      entry.file(function (f) {
        if (path) {
          try { Object.defineProperty(f, 'name', { value: path + f.name, configurable: true }); }
          catch (e) { /* keep original */ }
        }
        done([f]);
      }, function () { done([]); });
    } else if (entry.isDirectory) {
      var reader = entry.createReader();
      var all = [];
      function batch() {
        reader.readEntries(function (entries) {
          if (!entries.length) {
            var pending = all.length;
            if (!pending) return done([]);
            var out = [];
            all.forEach(function (e) {
              collectEntry(e, path + entry.name + '/', function (list) {
                out = out.concat(list);
                if (--pending === 0) done(out);
              });
            });
            return;
          }
          all = all.concat(Array.prototype.slice.call(entries));
          batch();
        }, function () { done([]); });
      }
      batch();
    } else done([]);
  }

  function handleDrop(e) {
    var dt = e.dataTransfer;
    if (!dt) return;
    if (typeof dt.items !== 'undefined' && dt.items.length &&
        typeof dt.items[0].webkitGetAsEntry === 'function') {
      var entries = [];
      Array.prototype.forEach.call(dt.items, function (item) {
        var entry = item.webkitGetAsEntry();
        if (entry) entries.push(entry);
      });
      if (entries.length) {
        var pending = entries.length, all = [];
        entries.forEach(function (entry) {
          collectEntry(entry, '', function (list) {
            all = all.concat(list);
            if (--pending === 0) addFiles(all);
          });
        });
        return;
      }
    }
    if (dt.files) addFiles(dt.files);
  }

  function runOne(file, opts) {
    var kind = job();
    return B.readFile(file).then(function (bytes) {
      if (kind === 'clean') return C.Jobs.Clean.run(file, bytes, opts);
      if (kind === 'readable') return C.Jobs.Readable.run(file, bytes, opts);
      if (kind === 'upload') return C.Jobs.Upload.run(file, bytes, opts);
      if (kind === 'checkup') return C.Jobs.Checkup.run(file, bytes, opts);
      if (kind === 'audit') return C.Jobs.Audit.run(file, bytes, opts);
      return null;
    });
  }

  function uniqueName(name, used) {
    if (!used[name]) { used[name] = 1; return name; }
    var dot = name.lastIndexOf('.');
    var base = dot > 0 ? name.slice(0, dot) : name;
    var ext = dot > 0 ? name.slice(dot) : '';
    var n = 2;
    while (used[base + '-' + n + ext]) n++;
    var out = base + '-' + n + ext;
    used[out] = 1;
    return out;
  }

  function renderResults() {
    var box = $('results');
    box.hidden = false;
    var diagnostic = state.records.length > 0 && state.records.every(function (r) { return r.diagnostic; });
    var okCount = state.records.filter(function (r) { return r.status === 'done'; }).length;
    var changes = state.records.reduce(function (sum, r) { return sum + (r.found || []).length; }, 0);
    $('result-banner').textContent = diagnostic
      ? (okCount + ' of ' + state.records.length + ' file(s) inspected · ' + changes +
         ' finding(s) · read-only, nothing changed · 0 bytes uploaded')
      : (okCount + ' of ' + state.records.length + ' file(s) done · ' + changes +
         ' item(s) found or changed · 0 bytes uploaded');
    $('result-stamp').innerHTML = diagnostic ? 'READ<br>ONLY' : '0 BYTES<br>SENT';
    $('download-zip').hidden = diagnostic;
    $('clean-now').hidden = !(diagnostic && job() === 'checkup');
    $('readable-now').hidden = !(diagnostic && job() === 'audit');

    var list = $('result-list');
    list.innerHTML = '';
    state.records.forEach(function (r) {
      var li = document.createElement('li');
      var info = document.createElement('div');
      var title = document.createElement('div');
      title.className = 'r-head';
      title.textContent = r.inputName;
      var sizes = document.createElement('span');
      sizes.className = 'r-sizes';
      var before = r.inputSize != null ? r.inputSize : r.inputBytes.length;
      sizes.textContent = r.diagnostic ? B.formatBytes(before)
        : (B.formatBytes(before) + ' → ' + (r.outputBytes ? B.formatBytes(r.outputBytes.length) : '—'));
      info.appendChild(title);
      info.appendChild(sizes);

      var proof = document.createElement('div');
      var status = document.createElement('span');
      status.className = 'r-state ' + (r.status === 'done' ? 'ok' : 'bad');
      status.textContent = r.status === 'done'
        ? (r.diagnostic ? 'Inspected locally' : 'Processed locally') : 'Needs attention';
      proof.appendChild(status);
      if (r.note) {
        var note = document.createElement('span');
        note.className = 'r-note';
        note.textContent = r.note;
        proof.appendChild(note);
      }
      if (r.found && r.found.length) {
        var ul = document.createElement('ul');
        ul.className = 'r-proof';
        r.found.forEach(function (f) {
          var item = document.createElement('li');
          item.textContent = '— ' + f;
          ul.appendChild(item);
        });
        proof.appendChild(ul);
      }
      if (r.shaBefore && !r.diagnostic) {
        var hash = document.createElement('span');
        hash.className = 'r-hash';
        hash.textContent = 'SHA-256  ' + r.shaBefore.slice(0, 16) + '… → ' +
          (r.shaAfter ? r.shaAfter.slice(0, 16) + '…' : '—');
        proof.appendChild(hash);
      }
      li.appendChild(info);
      li.appendChild(proof);

      var actions = document.createElement('div');
      actions.className = 'r-actions';
      if (r.status === 'done' && r.outputBytes) {
        var dl = document.createElement('button');
        dl.type = 'button';
        dl.className = 'btn';
        dl.textContent = '↓ ' + r.outputName;
        dl.onclick = function () { B.download(r.outputBytes, r.outputName); };
        actions.appendChild(dl);
        (r.extraFiles || []).forEach(function (extra) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn';
          b.textContent = '↓ ' + extra.name;
          b.onclick = function () { B.download(extra.data, extra.name); };
          actions.appendChild(b);
        });
      }
      li.appendChild(actions);
      list.appendChild(li);
    });
  }

  function allZipEntries() {
    var used = {}, entries = [];
    state.records.forEach(function (r) {
      if (r.status !== 'done' || !r.outputBytes) return;
      entries.push({ name: 'clean/' + uniqueName(r.outputName, used), data: r.outputBytes });
      (r.extraFiles || []).forEach(function (extra) {
        entries.push({ name: 'clean/' + uniqueName(extra.name, used), data: extra.data });
      });
    });
    entries.push({ name: 'PROOF-REPORT.html', data: B.utf8(state.proof.html) });
    entries.push({ name: 'proof.json', data: B.utf8(state.proof.json) });
    return entries;
  }

  function maybeSaveHistory() {
    if (!$('remember-results').checked || !C.History || !state.records.length) return;
    var files = [];
    state.records.forEach(function (r) {
      if (r.status !== 'done' || !r.outputBytes) return;
      files.push({ outputName: r.outputName, note: r.note, data: r.outputBytes, mime: 'application/octet-stream' });
      (r.extraFiles || []).forEach(function (e) {
        files.push({ outputName: e.name, note: r.note, data: e.data, mime: 'text/html' });
      });
    });
    if (!files.length) return;
    C.History.save({
      job: state.jobLabel, name: state.files.map(function (f) { return f.name; }).slice(0, 8).join(', '),
      files: files, proofHtml: state.proof.html
    }).then(function () {
      $('status').textContent = 'Saved on this device for 24 hours. Use "Erase all saved files" anytime.';
    }).catch(function (err) {
      $('status').textContent = 'Could not save local history: ' + err.message;
    });
  }

  function startRun() {
    if (!state.files.length) return;
    var warn = ramWarning();
    if (warn && !window.confirm(warn + '\n\nContinue anyway?')) return;
    var opts = options();
    var kind = job();
    if (kind === 'clean' && opts.redactPdf && !opts.redactTargets.length && !opts.redactPii) {
      $('status').textContent = 'Enter at least one word, or turn on automatic private-number removal.';
      return;
    }
    state.jobLabel = JOB_LABELS[kind];
    state.records = [];
    state.cancel = false;
    state.restored = false;
    $('results').hidden = true;
    $('start-btn').disabled = true;
    $('cancel-btn').hidden = false;
    setProgress(4, 'running', 'Local engine active · still 0 bytes sent');

    var chain;
    if (kind === 'packet') {
      $('status').textContent = 'Building packet in your chosen order…';
      chain = C.Jobs.Packet.run(state.files, opts).then(function (record) {
        if (!state.cancel) state.records.push(record);
      });
    } else {
      var total = state.files.length;
      chain = Promise.resolve();
      state.files.forEach(function (file, index) {
        chain = chain.then(function () {
          if (state.cancel) return;
          $('status').textContent = 'Processing ' + (index + 1) + ' / ' + total + ' — ' + file.name;
          setProgress(Math.round((index / total) * 90) + 4, 'running', 'Local engine active · still 0 bytes sent');
          return runOne(file, opts).then(function (record) {
            state.records.push(record);
          });
        });
      });
    }

    chain.then(function () {
      var measured = C.Watchdog ? C.Watchdog.scan() : null;
      state.proof = C.Proof.build(state.records, state.jobLabel, measured);
      updateAudit(measured);
      setProgress(100, 'done', 'Finished locally. 0 bytes sent.');
      $('status').textContent = state.cancel ? 'Stopped. Partial results shown below.'
        : 'Finished. Everything stayed on your device.';
      renderResults();
      maybeSaveHistory();
      $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }).catch(function (err) {
      setProgress(0, '', 'Processing stopped.');
      $('status').textContent = 'Something went wrong: ' + err.message;
    }).finally(function () {
      $('start-btn').disabled = false;
      $('cancel-btn').hidden = true;
    });
  }

  function saveRecipe() {
    var opts = options();
    var recipe = {
      app: 'CleanRoom', version: 1,
      name: 'CleanRoom ' + job() + ' recipe',
      job: job(),
      options: {
        redactPii: opts.redactPii, redactPdf: opts.redactPdf,
        redactWords: $('redact-words').value, fontSize: opts.fontSize,
        format: opts.format, targetKB: opts.targetKB, maxEdge: opts.maxEdge, sheet: opts.sheet,
        title: opts.title, recipient: opts.recipient, paper: opts.paper,
        maxKB: opts.maxKB, cover: opts.cover, checklist: opts.checklist
      }
    };
    var valid = C.Recipes.validate(recipe);
    if (!valid.ok) return;
    B.download(B.utf8(JSON.stringify(valid.recipe, null, 2)), 'CleanRoom-' + job() + '-recipe.json', 'application/json');
    var link = location.href.split('#')[0] + C.Recipes.encodeHash(valid.recipe);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(function () {
        $('status').textContent = 'Recipe saved as JSON; shareable link copied to clipboard.';
      }).catch(function () {
        $('status').textContent = 'Recipe saved as JSON. Share the file with friends.';
      });
    } else $('status').textContent = 'Recipe saved as JSON. Share the file with friends.';
  }

  function loadRecipeText(text) {
    var parsed;
    try { parsed = JSON.parse(text); } catch (e) {
      $('status').textContent = 'That recipe file is not valid JSON.';
      return;
    }
    var v = C.Recipes.validate(parsed);
    if (!v.ok) { $('status').textContent = 'Recipe rejected: ' + v.errors[0]; return; }
    applyOptions(v.recipe.job, v.recipe.options);
  }

  function bind() {
    C.I18n.init();
    $('language').value = C.I18n.current();
    $('language').onchange = function (e) { C.I18n.apply(e.target.value); };

    try {
      if (localStorage.getItem('cr_simple') === '1') {
        document.body.classList.add('simple-mode');
        $('simple-toggle').setAttribute('aria-pressed', 'true');
      }
      if (localStorage.getItem('cr_remember') === '1') $('remember-results').checked = true;
    } catch (e) { /* storage disabled */ }
    $('simple-toggle').onclick = function () {
      var on = document.body.classList.toggle('simple-mode');
      $('simple-toggle').setAttribute('aria-pressed', String(on));
      try { localStorage.setItem('cr_simple', on ? '1' : '0'); } catch (e) { /* ignore */ }
      updateOptions();
    };
    $('remember-results').onchange = function () {
      try { localStorage.setItem('cr_remember', $('remember-results').checked ? '1' : '0'); } catch (e) { /* ignore */ }
      if (!$('remember-results').checked) $('status').textContent = 'New results will not be saved on this device.';
    };

    document.querySelectorAll('input[name="job"]').forEach(function (el) {
      el.addEventListener('change', updateOptions);
    });
    $('redact-pdf').addEventListener('change', updateOptions);

    $('dropzone').addEventListener('click', function (e) {
      if (e.target.tagName !== 'INPUT') $('file-input').click();
    });
    $('dropzone').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('file-input').click(); }
    });
    $('choose-files').onclick = function () { $('file-input').click(); };
    $('choose-folder').onclick = function () { $('folder-input').click(); };
    $('clear-files').onclick = function () { state.files = []; state.order = []; renderFiles(); };

    ['file-input', 'folder-input'].forEach(function (id) {
      $(id).addEventListener('change', function (e) {
        addFiles(e.target.files);
        e.target.value = '';
      });
    });

    var dz = $('dropzone');
    ['dragenter', 'dragover'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove('over'); });
    });
    dz.addEventListener('drop', handleDrop);

    $('app-form').addEventListener('submit', function (e) { e.preventDefault(); startRun(); });
    $('cancel-btn').onclick = function () {
      state.cancel = true;
      $('cancel-btn').disabled = true;
      $('status').textContent = 'Stopping after the current file…';
    };

    $('download-zip').onclick = function () {
      if (!state.proof) return;
      B.download(C.Zip.createZip(allZipEntries()), 'CleanRoom-results.zip', 'application/zip');
    };
    $('download-proof').onclick = function () {
      if (state.proof) B.download(B.utf8(state.proof.html), 'PROOF-REPORT.html', 'text/html');
    };
    $('download-proof-json').onclick = function () {
      if (state.proof) B.download(B.utf8(state.proof.json), 'proof.json', 'application/json');
    };
    $('download-proof-pdf').onclick = function () {
      if (!state.proof) return;
      C.Proof.makePdf(state.proof.summary)
        .then(function (bytes) { B.download(bytes, 'CleanRoom-proof-slip.pdf', 'application/pdf'); })
        .catch(function (err) { $('status').textContent = 'Could not build proof slip: ' + err.message; });
    };
    $('clean-now').onclick = function () { switchTo('clean'); };
    $('readable-now').onclick = function () { switchTo('readable'); };

    // Community recipes (embedded, validated, no fetch)
    var select = $('community-recipe');
    (C.CommunityRecipes || []).forEach(function (r, i) {
      var opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = r.name + '  (' + r.job + ')';
      select.appendChild(opt);
    });
    select.onchange = function () {
      if (select.value === '') return;
      var r = (C.CommunityRecipes || [])[Number(select.value)];
      if (!r) return;
      var v = C.Recipes.validate(r);
      if (v.ok) applyOptions(v.recipe.job, v.recipe.options);
      else $('status').textContent = 'Community recipe rejected: ' + v.errors[0];
      select.value = '';
    };

    $('save-recipe').onclick = saveRecipe;
    $('load-recipe').onclick = function () { $('recipe-input').click(); };
    $('recipe-input').onchange = function (e) {
      var f = e.target.files && e.target.files[0];
      if (f) B.readFile(f).then(function (bytes) { loadRecipeText(B.text(bytes)); });
      e.target.value = '';
    };

    $('restore-history').onclick = function () {
      if (!C.History) return;
      C.History.list().then(function (sessions) {
        if (!sessions.length) { $('status').textContent = 'No saved results on this device.'; return; }
        var s = sessions[0];
        var records = s.files.map(function (f) {
          return f.blob.arrayBuffer().then(function (ab) {
            return { inputName: f.outputName, outputName: f.outputName,
              inputBytes: new Uint8Array(0), outputBytes: new Uint8Array(ab),
              found: [], note: f.note, status: 'done', changed: true };
          });
        });
        return Promise.all(records).then(function (recs) {
          state.records = recs;
          state.jobLabel = s.job + ' (restored from this device)';
          var measured = C.Watchdog ? C.Watchdog.scan() : null;
          state.proof = C.Proof.build(recs, state.jobLabel, measured);
          updateAudit(measured);
          setProgress(100, 'done', 'Restored locally. 0 bytes sent.');
          $('status').textContent = 'Restored ' + recs.length + ' file(s) from local history — ready to download again.';
          renderResults();
        });
      }).catch(function (err) { $('status').textContent = 'Could not restore: ' + err.message; });
    };
    $('erase-history').onclick = function () {
      if (!C.History) return;
      C.History.eraseAll().then(function () {
        $('status').textContent = 'All saved files erased from this device.';
      }).catch(function (err) { $('status').textContent = 'Could not erase: ' + err.message; });
    };

    updateOptions();
    renderFiles();
    if (C.Watchdog) updateAudit(C.Watchdog.start());

    // Apply a shared #recipe= link on page load
    if (location.hash.indexOf('#recipe=') === 0) {
      var v = C.Recipes.readHash(location.hash);
      if (v.ok) applyOptions(v.recipe.job, v.recipe.options);
      else $('status').textContent = 'Shared recipe could not be used: ' + v.errors[0];
    }

    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () { /* offline is optional */ });
      });
    }
  }

  function switchTo(kind) {
    document.querySelector('input[name="job"][value="' + kind + '"]').checked = true;
    updateOptions();
    $('results').hidden = true;
    document.querySelector('.bench').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  bind();
})();
