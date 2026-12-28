/* app.js - connects the buttons to the local processing jobs.
   Read from top to bottom; no frameworks, no build step, no network calls. */
(function () {
  'use strict';

  var C = window.CleanRoom;
  var B = C.Bytes;
  var $ = function (id) { return document.getElementById(id); };

  var state = { files: [], records: [], proof: null, jobLabel: '' };

  var JOB_LABELS = {
    clean: 'Clean before sharing',
    readable: 'Make it easy to read',
    upload: 'Ready to upload'
  };

  function job() {
    var checked = document.querySelector('input[name="job"]:checked');
    return checked ? checked.value : 'clean';
  }

  function options() {
    return {
      redactPii: $('redact-pii').checked,
      fontSize: Number($('font-size').value),
      format: $('out-format').value,
      targetKB: Number($('target-kb').value),
      maxEdge: Number($('max-edge').value),
      sheet: $('passport-sheet').value
    };
  }

  function updateOptions() {
    ['clean', 'readable', 'upload'].forEach(function (name) {
      $('opt-' + name).hidden = (job() !== name);
    });
  }

  function renderFiles() {
    var list = $('file-list');
    list.innerHTML = '';
    state.files.forEach(function (file, index) {
      var li = document.createElement('li');
      var info = document.createElement('div');
      var name = document.createElement('strong');
      name.textContent = file.name;
      var size = document.createElement('small');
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

  function runOne(file, opts) {
    var kind = job();
    return B.readFile(file).then(function (bytes) {
      if (kind === 'clean') return C.Jobs.Clean.run(file, bytes, opts);
      if (kind === 'readable') return C.Jobs.Readable.run(file, bytes, opts);
      return C.Jobs.Upload.run(file, bytes, opts);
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
    var okCount = state.records.filter(function (r) { return r.status === 'done'; }).length;
    var changes = state.records.reduce(function (sum, r) { return sum + (r.found || []).length; }, 0);
    $('result-banner').textContent =
      (okCount + ' of ' + state.records.length + ' file(s) done · ' + changes +
       ' item(s) found or changed · 0 bytes uploaded');

    var list = $('result-list');
    list.innerHTML = '';
    state.records.forEach(function (r) {
      var li = document.createElement('li');
      var info = document.createElement('div');
      info.className = 'result-info';
      var title = document.createElement('strong');
      title.textContent = r.inputName;
      info.appendChild(title);

      var status = document.createElement('small');
      status.className = r.status === 'done' ? 'ok' : 'bad';
      status.textContent = r.status === 'done' ? 'Done' : 'Needs attention';
      info.appendChild(status);

      if (r.note) {
        var note = document.createElement('small');
        note.textContent = r.note;
        info.appendChild(note);
      }
      if (r.found && r.found.length) {
        var ul = document.createElement('ul');
        r.found.forEach(function (f) {
          var item = document.createElement('small');
          item.textContent = '• ' + f;
          ul.appendChild(item);
        });
        info.appendChild(ul);
      }
      li.appendChild(info);

      if (r.status === 'done' && r.outputBytes) {
        var wrap = document.createElement('div');
        wrap.className = 'btn-row';
        var dl = document.createElement('button');
        dl.type = 'button';
        dl.className = 'btn secondary';
        dl.textContent = 'Download ' + r.outputName;
        dl.onclick = function () { B.download(r.outputBytes, r.outputName); };
        wrap.appendChild(dl);

        (r.extraFiles || []).forEach(function (extra) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn secondary';
          b.textContent = 'Download ' + extra.name;
          b.onclick = function () { B.download(extra.data, extra.name); };
          wrap.appendChild(b);
        });
        li.appendChild(wrap);
      }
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

  function bind() {
    document.querySelectorAll('input[name="job"]').forEach(function (el) {
      el.addEventListener('change', updateOptions);
    });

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
    dz.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files);
    });

    $('app-form').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!state.files.length) return;
      var opts = options();
      state.jobLabel = JOB_LABELS[job()];
      state.records = [];
      $('results').hidden = true;
      $('start-btn').disabled = true;
      var total = state.files.length;

      var chain = Promise.resolve();
      state.files.forEach(function (file, index) {
        chain = chain.then(function () {
          $('status').textContent = 'Working on ' + (index + 1) + ' of ' + total + ' — ' + file.name;
          return runOne(file, opts).then(function (record) {
            state.records.push(record);
          });
        });
      });

      chain.then(function () {
        state.proof = C.Proof.build(state.records, state.jobLabel);
        $('status').textContent = 'Finished. Everything stayed on your device.';
        renderResults();
        $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }).catch(function (err) {
        $('status').textContent = 'Something went wrong: ' + err.message;
      }).finally(function () {
        $('start-btn').disabled = false;
      });
    });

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

    updateOptions();
    renderFiles();

    // Offline support (only on http/https; ignore when opened from a USB stick)
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () { /* offline is optional */ });
      });
    }
  }

  bind();
})();
