/* app.js - connects the buttons to the local processing jobs.
   Plain JavaScript, no frameworks, no build step, no network calls. */
(function () {
  'use strict';

  var C = window.CleanRoom;
  var B = C.Bytes;
  var $ = function (id) { return document.getElementById(id); };

  var state = { files: [], records: [], proof: null, jobLabel: '', cancel: false };

  var JOB_LABELS = {
    clean: 'Clean before sharing',
    readable: 'Make it easy to read',
    upload: 'Ready to upload',
    checkup: 'Privacy checkup (read-only)'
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
      sheet: $('passport-sheet').value
    };
  }

  function updateOptions() {
    var kind = job();
    ['clean', 'readable', 'upload', 'checkup'].forEach(function (name) {
      $('opt-' + name).hidden = (kind !== name);
    });
    $('redact-fields').hidden = !($('redact-pdf').checked && kind === 'clean');
    $('settings-block').hidden = (kind === 'checkup' && document.body.classList.contains('simple-mode'));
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
        renderFiles();
      };
      li.appendChild(info);
      li.appendChild(del);
      list.appendChild(li);
    });
    $('clear-files').hidden = state.files.length === 0;
    $('start-btn').disabled = state.files.length === 0;
    $('queue-count').textContent = 'QUEUE ' + state.files.length;
    var warn = ramWarning();
    if (warn && state.files.length) $('status').textContent = warn;
  }

  function addFiles(fileList) {
    var added = 0;
    Array.prototype.forEach.call(fileList, function (file) {
      if (!file || file.size === 0) return;
      state.files.push(file);
      added++;
    });
    if (added) renderFiles();
  }

  /* Recursively read dropped folders (Chrome/Edge/Safari), fall back to flat files */
  function collectEntry(entry, path, done) {
    if (entry.isFile) {
      entry.file(function (f) {
        if (path) {
          try {
            Object.defineProperty(f, 'name', { value: path + f.name, configurable: true });
          } catch (e) { /* read-only name; keep original */ }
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
    if (typeof dt.items !== 'undefined' &&
        dt.items.length &&
        typeof dt.items[0].webkitGetAsEntry === 'function') {
      var entries = [];
      Array.prototype.forEach.call(dt.items, function (item) {
        var entry = item.webkitGetAsEntry();
        if (entry) entries.push(entry);
      });
      if (entries.length) {
        var pending = entries.length;
        var all = [];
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
      return C.Jobs.Checkup.run(file, bytes, opts);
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
    $('clean-now').hidden = !diagnostic;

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
      sizes.textContent = r.diagnostic ? B.formatBytes(r.inputBytes.length)
        : (B.formatBytes(r.inputBytes.length) + ' → ' +
           (r.outputBytes ? B.formatBytes(r.outputBytes.length) : '—'));
      info.appendChild(title);
      info.appendChild(sizes);

      var proof = document.createElement('div');
      var status = document.createElement('span');
      status.className = 'r-state ' + (r.status === 'done' ? 'ok' : 'bad');
      status.textContent = r.status === 'done'
        ? (r.diagnostic ? 'Inspected locally' : 'Processed locally')
        : 'Needs attention';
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
    var used = {};
    var entries = [];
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

  function startRun() {
    if (!state.files.length) return;
    var warn = ramWarning();
    if (warn && !window.confirm(warn + '\n\nContinue anyway?')) return;
    var opts = options();
    if (job() === 'clean' && opts.redactPdf &&
        !opts.redactTargets.length && !opts.redactPii) {
      $('status').textContent = 'Enter at least one word, or turn on automatic private-number removal.';
      return;
    }
    state.jobLabel = JOB_LABELS[job()];
    state.records = [];
    state.cancel = false;
    $('results').hidden = true;
    $('start-btn').disabled = true;
    $('cancel-btn').hidden = false;
    var total = state.files.length;
    setProgress(4, 'running', 'Local engine active · still 0 bytes sent');

    var chain = Promise.resolve();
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

    chain.then(function () {
      state.proof = C.Proof.build(state.records, state.jobLabel);
      setProgress(100, 'done', 'Finished locally. 0 bytes sent.');
      $('status').textContent = state.cancel ? 'Stopped. Partial results shown below.'
        : 'Finished. Everything stayed on your device.';
      renderResults();
      $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }).catch(function (err) {
      setProgress(0, '', 'Processing stopped.');
      $('status').textContent = 'Something went wrong: ' + err.message;
    }).finally(function () {
      $('start-btn').disabled = false;
      $('cancel-btn').hidden = true;
    });
  }

  function bind() {
    C.I18n.init();
    $('language').value = C.I18n.current();
    $('language').onchange = function (e) { C.I18n.apply(e.target.value); };

    // Simple view preference
    try {
      if (localStorage.getItem('cr_simple') === '1') {
        document.body.classList.add('simple-mode');
        $('simple-toggle').setAttribute('aria-pressed', 'true');
      }
    } catch (e) { /* storage disabled */ }
    $('simple-toggle').onclick = function () {
      var on = document.body.classList.toggle('simple-mode');
      $('simple-toggle').setAttribute('aria-pressed', String(on));
      try { localStorage.setItem('cr_simple', on ? '1' : '0'); } catch (e) { /* ignore */ }
      updateOptions();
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
    $('clear-files').onclick = function () { state.files = []; renderFiles(); };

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

    $('app-form').addEventListener('submit', function (e) {
      e.preventDefault();
      startRun();
    });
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
    $('clean-now').onclick = function () {
      document.querySelector('input[name="job"][value="clean"]').checked = true;
      updateOptions();
      $('results').hidden = true;
      document.querySelector('.bench').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    updateOptions();
    renderFiles();

    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () { /* offline is optional */ });
      });
    }
  }

  bind();
})();
