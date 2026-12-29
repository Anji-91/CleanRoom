/* i18n.js - plain-language translations for the interface.
   Only static UI labels are translated; proof logs stay in English so anyone
   can audit them. Add a language by adding one object below. */
(function (root) {
  'use strict';

  var DICT = {
    en: {
      'nav.guide': 'Guide', 'nav.guides': 'Real-life guides', 'nav.privacy': 'Privacy', 'nav.source': 'Source',
      'thesis.h1a': 'Nothing leaves', 'thesis.h1b': 'this room.',
      'thesis.p': 'Pick a procedure. Drop your files. Get clean copies and a signed proof slip — all inside this browser tab.',
      'meta.noserver': 'NO SERVER · NO ACCOUNT · NO ADS',
      'meta.offline': 'OFFLINE AFTER FIRST LOAD',
      'meta.opensource': 'OPEN SOURCE · MIT',
      'head.index': 'PROCEDURE INDEX', 'head.select': 'SELECT ONE',
      'head.surface': 'WORK SURFACE', 'head.verify': 'VERIFY THE CLAIM',
      'head.thirty': '30 SECONDS',
      'proc.clean': 'Clean before sharing',
      'proc.clean.d': 'Strip camera, GPS, author and comment data from photos, PDFs and Office files.',
      'proc.readable': 'Make it easy to read',
      'proc.readable.d': 'Large-print PDF and accessible page for low vision, family or screen readers.',
      'proc.upload': 'Ready to upload',
      'proc.upload.d': 'Hit an exact KB limit, convert a photo, or print a 4×6 passport sheet.',
      'proc.checkup': 'Privacy checkup',
      'proc.checkup.d': 'See what your files reveal before sharing them. Read-only — nothing is changed.',
      'proc.packet': 'Build one PDF packet',
      'proc.packet.d': 'Put PDFs and photos in your order, add a cover sheet + checklist, export one PDF.',
      'proc.audit': 'Readability check',
      'proc.audit.d': 'Find tiny text, low contrast and missing headings. Read-only — nothing is changed.',
      'extra.head': 'RECIPES & LOCAL HISTORY', 'extra.noserver': 'NO ACCOUNT · NO SERVER',
      'extra.recipes': 'SHARE A SETUP', 'extra.history': 'REMEMBER RESULTS (OPTIONAL, OFF BY DEFAULT)',
      'meter.label': 'OUTBOUND DATA', 'meter.value': '0 B SENT',
      'meter.note': 'Processing happens on your device.',
      'drop.title': 'Drop files or a folder here',
      'drop.sub': 'Nothing is uploaded — files are read locally',
      'btn.files': 'Choose files', 'btn.folder': 'Choose folder', 'btn.clear': 'Clear queue',
      'settings': 'PROCEDURE SETTINGS',
      'opt.pii': 'Also hide email addresses and phone numbers in text files (.txt, .csv, .html, .json)',
      'opt.redact': 'Remove specific words or numbers from PDF text (verified)',
      'opt.redact.help': 'One word or phrase per line. We also remove emails, phone numbers and 12-digit IDs. If we cannot verify removal, no file is produced.',
      'opt.redact.ph': 'e.g. Jane Doe\nAadhaar number',
      'opt.fontsize': 'Text size',
      'run': 'Run procedure',
      'cancel': 'Cancel',
      'simple': 'Simple view',
      'footer.tag': '· A PRIVATE WORK BENCH FOR EVERYDAY FILES'
    },
    hi: {
      'nav.guide': 'गाइड', 'nav.guides': 'रोज़मर्रा के उपाय', 'nav.privacy': 'गोपनीयता', 'nav.source': 'स्रोत',
      'thesis.h1a': 'आपकी फ़ाइलें', 'thesis.h1b': 'यहीं रहती हैं।',
      'thesis.p': 'एक काम चुनें, फ़ाइलें डालें, साफ़ कॉपी और प्रमाण-पर्ची पाएँ — सब आपके ब्राउज़र में।',
      'meta.noserver': 'कोई सर्वर नहीं · कोई खाता नहीं · कोई विज्ञापन नहीं',
      'meta.offline': 'पहली बार खोलने के बाद ऑफ़लाइन',
      'meta.opensource': 'ओपन सोर्स · MIT',
      'head.index': 'काम की सूची', 'head.select': 'एक चुनें',
      'head.surface': 'काम की जगह', 'head.verify': 'खुद जाँचें',
      'head.thirty': '30 सेकंड',
      'proc.clean': 'साझा करने से पहले साफ़ करें',
      'proc.clean.d': 'फ़ोटो, PDF और Office फ़ाइलों से कैमरा, GPS, लेखक और टिप्पणी हटाएँ।',
      'proc.readable': 'पढ़ने में आसान बनाएँ',
      'proc.readable.d': 'बड़े अक्षरों की PDF और सुलभ पेज — कम दृष्टि या स्क्रीन रीडर के लिए।',
      'proc.upload': 'अपलोड के लिए तैयार करें',
      'proc.upload.d': 'फ़ोटो को सही KB आकार में करें, बदलें या 4×6 पासपोर्ट शीट बनाएँ।',
      'proc.checkup': 'गोपनीयता जाँच',
      'proc.checkup.d': 'साझा करने से पहले देखें कि फ़ाइल क्या बताती है। केवल जाँच — कुछ बदला नहीं।',
      'proc.packet': 'एक PDF पैकेट बनाएँ',
      'proc.packet.d': 'PDF और फ़ोटो को अपने क्रम में रखें, कवर पेज जोड़ें और एक PDF निकालें।',
      'proc.audit': 'पढ़ने की जाँच',
      'proc.audit.d': 'छोटे अक्षर, कम कंट्रास्ट और ग़ायब शीर्षक खोजें। केवल जाँच — कुछ बदला नहीं।',
      'extra.head': 'रिसिपी और स्थानीय इतिहास', 'extra.noserver': 'कोई खाता नहीं · कोई सर्वर नहीं',
      'extra.recipes': 'सेटिंग साझा करें', 'extra.history': 'परिणाम याद रखें (वैकल्पिक, डिफ़ॉल्ट बंद)',
      'meter.label': 'बाहर भेजा गया डेटा', 'meter.value': '0 B भेजा',
      'meter.note': 'सारा काम आपके डिवाइस पर होता है।',
      'drop.title': 'फ़ाइलें या फ़ोल्डर यहाँ डालें',
      'drop.sub': 'कुछ अपलोड नहीं होता — सब आपके डिवाइस पर पढ़ा जाता है',
      'btn.files': 'फ़ाइलें चुनें', 'btn.folder': 'फ़ोल्डर चुनें', 'btn.clear': 'सूची हटाएँ',
      'settings': 'काम की सेटिंग',
      'opt.pii': 'टेक्स्ट फ़ाइलों से ईमेल और फ़ोन नंबर भी छिपाएँ',
      'opt.redact': 'PDF के टेक्स्ट से चुने शब्द या नंबर हटाएँ (सत्यापित)',
      'opt.redact.help': 'एक पंक्ति में एक शब्द। ईमेल, फ़ोन और 12 अंकों की पहचान भी हटेंगी। अगर सत्यापित न हो, कोई फ़ाइल नहीं बनेगी।',
      'opt.redact.ph': 'उदाहरण: राम कुमार',
      'opt.fontsize': 'अक्षरों का आकार',
      'run': 'काम शुरू करें',
      'cancel': 'रोकें',
      'simple': 'सरल दृश्य',
      'footer.tag': '· रोज़मर्रा की फ़ाइलों के लिए निजी कार्यक्षेत्र'
    },
    es: {
      'nav.guide': 'Guía', 'nav.guides': 'Casos reales', 'nav.privacy': 'Privacidad', 'nav.source': 'Código',
      'thesis.h1a': 'Nada sale', 'thesis.h1b': 'de esta sala.',
      'thesis.p': 'Elige un proceso, suelta tus archivos y obtén copias limpias con un comprobante — todo en esta pestaña.',
      'meta.noserver': 'SIN SERVIDOR · SIN CUENTA · SIN ANUNCIOS',
      'meta.offline': 'SIN CONEXIÓN TRAS LA CARGA',
      'meta.opensource': 'CÓDIGO ABIERTO · MIT',
      'head.index': 'ÍNDICE DE PROCESOS', 'head.select': 'ELIGE UNO',
      'head.surface': 'MESA DE TRABAJO', 'head.verify': 'COMPRUEBALO',
      'head.thirty': '30 SEGUNDOS',
      'proc.clean': 'Limpiar antes de compartir',
      'proc.clean.d': 'Quita cámara, GPS, autor y comentarios de fotos, PDF y archivos de Office.',
      'proc.readable': 'Hacerlo fácil de leer',
      'proc.readable.d': 'PDF con letra grande y página accesible para baja visión o lectores de pantalla.',
      'proc.upload': 'Listo para subir',
      'proc.upload.d': 'Ajusta una foto a un límite exacto de KB, convierte o imprime una hoja de pasaporte 4×6.',
      'proc.checkup': 'Revisión de privacidad',
      'proc.checkup.d': 'Mira qué revelan tus archivos antes de compartirlos. Solo lectura: no cambia nada.',
      'proc.packet': 'Crear un paquete PDF',
      'proc.packet.d': 'Ordena PDFs y fotos, añade portada y lista, y exporta un solo PDF.',
      'proc.audit': 'Revisión de legibilidad',
      'proc.audit.d': 'Detecta texto pequeño, poco contraste y títulos faltantes. Solo lectura.',
      'extra.head': 'RECETAS Y HISTORIAL LOCAL', 'extra.noserver': 'SIN CUENTA · SIN SERVIDOR',
      'extra.recipes': 'COMPARTIR AJUSTES', 'extra.history': 'RECORDAR RESULTADOS (OPCIONAL, DESACTIVADO)',
      'meter.label': 'DATOS ENVIADOS', 'meter.value': '0 B ENVIADOS',
      'meter.note': 'Todo se procesa en tu dispositivo.',
      'drop.title': 'Suelta archivos o una carpeta aquí',
      'drop.sub': 'Nada se sube — los archivos se leen localmente',
      'btn.files': 'Elegir archivos', 'btn.folder': 'Elegir carpeta', 'btn.clear': 'Vaciar lista',
      'settings': 'AJUSTES DEL PROCESO',
      'opt.pii': 'Ocultar también correos y teléfonos en archivos de texto',
      'opt.redact': 'Quitar palabras o números del texto PDF (verificado)',
      'opt.redact.help': 'Una palabra o frase por línea. También se quitan correos, teléfonos e IDs de 12 dígitos. Si no se puede verificar, no se genera ningún archivo.',
      'opt.redact.ph': 'p. ej. Ana García',
      'opt.fontsize': 'Tamaño de letra',
      'run': 'Ejecutar proceso',
      'cancel': 'Cancelar',
      'simple': 'Vista sencilla',
      'footer.tag': '· UN BANCO PRIVADO PARA ARCHIVOS COTIDIANOS'
    }
  };

  var current = 'en';

  function apply(lang) {
    if (!DICT[lang]) lang = 'en';
    current = lang;
    document.documentElement.lang = lang;
    var dict = DICT[lang];
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var key = el.getAttribute('data-i18n');
      if (dict[key] != null) el.textContent = dict[key];
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) {
      var key = el.getAttribute('data-i18n-ph');
      if (dict[key] != null) el.setAttribute('placeholder', dict[key]);
    });
    try { localStorage.setItem('cr_lang', lang); } catch (e) { /* storage disabled */ }
  }

  function init() {
    var saved = 'en';
    try { saved = localStorage.getItem('cr_lang') || 'en'; } catch (e) { /* storage disabled */ }
    apply(saved);
  }

  var api = { DICT: DICT, apply: apply, init: init, current: function () { return current; } };
  root.CleanRoom = root.CleanRoom || {};
  root.CleanRoom.I18n = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
