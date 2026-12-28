/* jobs/upload.js - "Ready to upload" job.
   Makes images small enough for a portal (exact KB target), converts format,
   strips EXIF by re-encoding in Canvas, and prints a 4x6 passport photo sheet.
   All drawing happens on your device; no image ever leaves the browser. */
(function (root) {
  'use strict';

  var ns = root.CleanRoom || {};
  var Bytes = ns.Bytes, Hash = ns.Hash;

  function loadImage(bytes) {
    var mime = '';
    if (bytes[0] === 0xff && bytes[1] === 0xd8) mime = 'image/jpeg';
    else if (bytes[0] === 137 && bytes[1] === 80) mime = 'image/png';
    else if (Bytes.text(bytes.slice(0, 4)) === 'RIFF' && Bytes.text(bytes.slice(8, 12)) === 'WEBP') mime = 'image/webp';
    else return Promise.reject(new Error('Only JPG, PNG and WebP images are supported here.'));

    var blob = new Blob([bytes], { type: mime });
    if (typeof createImageBitmap === 'function') {
      return createImageBitmap(blob);
    }
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('Your browser could not open this image.'));
      };
      img.src = url;
    });
  }

  function canvasToBytes(canvas, mime, quality) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (!blob) return reject(new Error('Could not export this image (browser memory limit?).'));
        blob.arrayBuffer().then(function (ab) { resolve(new Uint8Array(ab)); }, reject);
      }, mime, quality);
    });
  }

  function drawImage(canvas, img, maxEdge, aspect) {
    var sw = img.width || img.naturalWidth;
    var sh = img.height || img.naturalHeight;
    var scale = maxEdge > 0 ? Math.min(1, maxEdge / Math.max(sw, sh)) : 1;
    var dw = Math.max(1, Math.round(sw * scale));
    var dh = Math.max(1, Math.round(sh * scale));

    canvas.width = dw;
    canvas.height = dh;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (aspect && Math.abs(sw / sh - aspect) > 0.01) {
      // Centre-crop to the exact passport aspect ratio
      var cropW = sw / sh > aspect ? Math.round(sh * aspect) : sw;
      var cropH = sw / sh > aspect ? sh : Math.round(sw / aspect);
      var sx = Math.round((sw - cropW) / 2);
      var sy = Math.round((sh - cropH) / 2);
      ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, dw, dh);
    } else {
      ctx.drawImage(img, 0, 0, dw, dh);
    }
    return ctx;
  }

  function renderPassportSheet(img, spec, format, quality) {
    var dpi = 300;
    var W = Math.round(4 * dpi);   // 4 inch wide  = 1200 px
    var H = Math.round(6 * dpi);   // 6 inch tall  = 1800 px
    var pw = Math.round(spec.widthMm / 25.4 * dpi);
    var ph = Math.round(spec.heightMm / 25.4 * dpi);
    var cols = 2, rows = 3;
    var gapX = Math.floor((W - cols * pw) / (cols + 1));
    var gapY = Math.floor((H - rows * ph) / (rows + 1));
    var aspect = spec.widthMm / spec.heightMm;

    var canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingQuality = 'high';

    var tmp = document.createElement('canvas');
    drawImage(tmp, img, Math.max(pw, ph) * 2, aspect);

    var count = 0;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var x = gapX + c * (pw + gapX);
        var y = gapY + r * (ph + gapY);
        ctx.drawImage(tmp, x, y, pw, ph);
        // Light cut marks between photos
        ctx.strokeStyle = '#bbbbbb';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, pw, ph);
        count++;
      }
    }
    var mime = format === 'png' ? 'image/png' : 'image/jpeg';
    return canvasToBytes(canvas, mime, quality).then(function (out) {
      return { bytes: out, count: count, size: [pw, ph] };
    });
  }

  function run(file, bytes, options) {
    options = options || {};
    var format = options.format || 'jpeg';
    var mime = format === 'png' ? 'image/png' : (format === 'webp' ? 'image/webp' : 'image/jpeg');
    var ext = format === 'png' ? 'png' : (format === 'webp' ? 'webp' : 'jpg');
    var targetKB = Number(options.targetKB) || 0;
    var maxEdge = Number(options.maxEdge) || 0;
    var sheet = options.sheet || '';

    var found = [];
    return loadImage(bytes).then(function (img) {
      var canvas = document.createElement('canvas');
      var scale = 1;

      function attempt() {
        if (sheet) {
          var spec = sheet === 'uscis'
            ? { widthMm: 50.8, heightMm: 50.8 }
            : { widthMm: 35, heightMm: 45 };
          return renderPassportSheet(img, spec, format, 0.92).then(function (res) {
            found.push('Print sheet: ' + res.count + ' photos at ' + res.size[0] + 'x' + res.size[1] + ' px (300 DPI, 4x6 in)');
            found.push('EXIF / GPS stripped by canvas re-encode');
            var outName = Bytes.baseName(file.name) + '-' + sheet + '-4x6.' + ext;
            return {
              inputName: file.name, outputName: outName,
              inputBytes: bytes, outputBytes: res.bytes,
              shaBefore: Hash.sha256(bytes), shaAfter: Hash.sha256(res.bytes),
              found: found, note: 'Passport print sheet', status: 'done',
              changed: true
            };
          });
        }

        drawImage(canvas, img, maxEdge > 0 ? Math.round(maxEdge * scale) : 0, 0);
        var targetBytes = targetKB * 1024;

        function search(low, high, step) {
          var mid = (low + high) / 2;
          return canvasToBytes(canvas, mime, mid).then(function (out) {
            if (format === 'png' || targetBytes <= 0) {
              // PNG ignores quality; shrink dimensions instead if needed
              if (targetBytes > 0 && out.length > targetBytes && step < 5) {
                scale *= 0.8;
                return search(low, high, step + 1);
              }
              return out;
            }
            if (step >= 10) return out;
            if (out.length > targetBytes) return search(low, mid, step + 1);
            found.push('Quality tuned to ' + Math.round(mid * 100) + '% to hit ' + targetKB + ' KB target');
            return canvasToBytes(canvas, mime, Math.max(low, mid - 0.04));
          });
        }

        return search(0.05, 0.95, 0).then(function (out) {
          if (targetBytes > 0 && out.length > targetBytes) {
            found.push('Target ' + targetKB + ' KB could not be reached; smallest achieved: ' + Bytes.formatBytes(out.length));
          } else if (targetBytes > 0) {
            found.push('Under target limit (' + targetKB + ' KB)');
          }
          if (maxEdge > 0) found.push('Max edge: ' + maxEdge + ' px');
          found.push('EXIF / GPS stripped by canvas re-encode');
          var outName = Bytes.baseName(file.name) + '-ready.' + ext;
          return {
            inputName: file.name, outputName: outName,
            inputBytes: bytes, outputBytes: out,
            shaBefore: Hash.sha256(bytes), shaAfter: Hash.sha256(out),
            found: found, note: 'Upload-ready image', status: 'done',
            changed: !Bytes.equals(bytes, out)
          };
        });
      }
      return attempt();
    }).catch(function (err) {
      return {
        inputName: file.name, outputName: file.name,
        inputBytes: bytes, outputBytes: null,
        shaBefore: Hash.sha256(bytes), shaAfter: null,
        found: [], note: 'Could not process this image: ' + err.message,
        status: 'error', changed: false
      };
    });
  }

  var api = { run: run, loadImage: loadImage, canvasToBytes: canvasToBytes };
  ns.Jobs = ns.Jobs || {};
  ns.Jobs.Upload = api;
  root.CleanRoom = ns;
})(typeof globalThis !== 'undefined' ? globalThis : this);
