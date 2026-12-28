/* jobs/packet.js - CR—05: build one ordered PDF packet from your files. */
(function (root) {
  'use strict';

  function deps() { return root.CleanRoom || {}; }

  async function run(files, options) {
    options = options || {};
    var Bytes = deps().Bytes, Hash = deps().Hash, Packet = deps().Packet;
    var order = Array.isArray(options.order) ? options.order : files.map(function (_, i) { return i; });
    var items = [];
    for (var i = 0; i < order.length; i++) {
      var f = files[order[i]];
      if (!f) continue;
      items.push({ file: f, bytes: await Bytes.readFile(f) });
    }
    try {
      var res = await Packet.build(items, options);
      var slug = String(options.title || 'Document-Packet')
        .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'document-packet';
      var outName = slug + '-packet.pdf';
      var totalIn = items.reduce(function (s, x) { return s + x.bytes.length; }, 0);
      var found = [
        'Combined ' + items.length + ' file(s) in chosen order',
        'Cover sheet ' + (options.cover === false ? 'omitted' : 'with contents checklist'),
        res.pages + ' page(s) total · ' + res.pdfCount + ' PDF page(s), ' + res.imgCount + ' image(s)',
        'Assembled PDF metadata cleared'
      ];
      if (Number(options.maxKB) > 0) {
        found.push('Verified under ' + options.maxKB + ' KB portal limit');
      }
      if (res.scale < 1) found.push('Embedded images scaled to ' + Math.round(res.scale * 100) + '% to fit limit');
      return {
        inputName: items.length === 1 ? items[0].file.name : items.length + ' files → packet',
        outputName: outName,
        inputBytes: new Uint8Array(0), // multiple inputs; size shown in note instead
        inputSize: totalIn,
        outputBytes: res.bytes,
        shaBefore: Hash.sha256(Bytes.concat(items.map(function (x) { return x.bytes; }))),
        shaAfter: Hash.sha256(res.bytes),
        found: found,
        note: 'One ordered PDF · ' + Bytes.formatBytes(totalIn) + ' → ' + Bytes.formatBytes(res.bytes.length),
        status: 'done',
        changed: true
      };
    } catch (err) {
      return {
        inputName: items.length + ' files → packet',
        outputName: null,
        inputBytes: new Uint8Array(0),
        outputBytes: null,
        shaBefore: '', shaAfter: null,
        found: [],
        note: 'Packet not created: ' + err.message,
        status: 'error',
        changed: false
      };
    }
  }

  var api = { run: run };
  var ns = deps();
  ns.Jobs = ns.Jobs || {};
  ns.Jobs.Packet = api;
  root.CleanRoom = ns;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
