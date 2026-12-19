// Backend HERA: se instala en un proyecto independiente de Google Apps Script.
// Configura en Propiedades de secuencia de comandos: SPREADSHEET_ID y PARENT_ORIGIN.
const HERA_WEB_CONFIG = {
  RESPUESTAS: 'Respuestas de formulario 1',
  PARAMETROS: 'Parámetros HERA'
};

function heraWebSpreadsheet_() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('Falta configurar SPREADSHEET_ID.');
  return SpreadsheetApp.openById(id);
}

function doGet(e) {
  if (!e || !e.parameter || e.parameter.bridge !== '1') {
    return HtmlService.createHtmlOutput('Conector HERA. Accede a la aplicación publicada en GitHub.');
  }
  const origin = PropertiesService.getScriptProperties().getProperty('PARENT_ORIGIN');
  if (!origin || !/^https:\/\/[a-zA-Z0-9.-]+$/.test(origin)) {
    throw new Error('Falta configurar PARENT_ORIGIN (sin barra final).');
  }
  const nonce = String(e.parameter.nonce || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 100);
  if (!nonce) throw new Error('Identificador de sesión ausente.');
  const template = HtmlService.createTemplateFromFile('Bridge');
  template.allowedOrigin = origin;
  template.nonce = nonce;
  return template.evaluate()
    .setTitle('Conector HERA')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Guarda la evaluación, calcula el resultado y devuelve los datos de la tarjeta. */
function procesarFormularioHera(datos) {
  heraWebValidarDatos_(datos);

  const ss = heraWebSpreadsheet_();
  const hoja = ss.getSheetByName(HERA_WEB_CONFIG.RESPUESTAS);
  if (!hoja) throw new Error('No se encuentra la hoja de respuestas.');

  const parametros = heraWebLeerParametros_(ss);
  const resultado = heraWebCalcular_(datos, parametros);

  const fila = [
    new Date(),
    heraWebTextoSeguro_(datos.email),
    heraWebNumero_(datos.distancia),
    heraWebNumero_(datos.desnivel),
    heraWebNumero_(datos.duracion),
    heraWebTextoSeguro_(datos.ruta),
    heraWebTextoSeguro_(datos.localizacion),
    resultado.factoresEsfuerzo.a1,
    resultado.factoresEsfuerzo.a2,
    resultado.factoresEsfuerzo.a3,
    resultado.ieSuma,
    heraWebFactor_(datos.b1),
    heraWebFactor_(datos.b2),
    heraWebFactor_(datos.b3),
    resultado.itSuma,
    heraWebFactor_(datos.c1),
    heraWebFactor_(datos.c2),
    heraWebFactor_(datos.c3),
    resultado.irSuma,
    heraWebTexto_(datos.perfil),
    resultado.ie,
    resultado.it,
    resultado.ir,
    resultado.igh,
    resultado.nivel,
    resultado.nivelTexto,
    resultado.frase,
    resultado.avisos.join(', '),
    resultado.riesgo,
    heraWebNumero_(datos.distancia),
    heraWebNumero_(datos.desnivel),
    heraWebNumero_(datos.duracion),
    resultado.nivelTexto,
    resultado.colorPrincipal,
    resultado.colorSuave,
    ''
  ];

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    hoja.appendRow(fila);
    resultado.fila = hoja.getLastRow();
  } finally {
    lock.releaseLock();
  }
  // Permiso de envío de un solo uso, válido durante 10 minutos.
  const token = Utilities.getUuid();
  CacheService.getScriptCache().put('hera-send-' + token, String(resultado.fila), 600);
  resultado.token = token;
  resultado.ruta = heraWebTexto_(datos.ruta);
  resultado.localizacion = heraWebTexto_(datos.localizacion);
  resultado.perfil = heraWebTexto_(datos.perfil);
  resultado.email = heraWebTexto_(datos.email);
  resultado.distancia = heraWebNumero_(datos.distancia);
  resultado.desnivel = heraWebNumero_(datos.desnivel);
  resultado.duracion = heraWebNumero_(datos.duracion);

  return resultado;
}

/** Envía por correo la misma tarjeta PNG que se muestra y descarga en la web. */
function enviarTarjetaHeraWeb(payload) {
  if (!payload || !payload.token || !payload.pngBase64) {
    throw new Error('Faltan datos para enviar la tarjeta.');
  }
  const cache = CacheService.getScriptCache();
  const clave = 'hera-send-' + String(payload.token);
  const fila = Number(cache.get(clave));
  if (!Number.isInteger(fila) || fila < 2) throw new Error('Solicitud de envío caducada o no válida.');

  const dataUrl = String(payload.pngBase64);
  if (!dataUrl.startsWith('data:image/png;base64,') || dataUrl.length > 5000000) {
    throw new Error('La imagen PNG no es válida o supera el tamaño permitido.');
  }
  const ss = heraWebSpreadsheet_();
  const hoja = ss.getSheetByName(HERA_WEB_CONFIG.RESPUESTAS);
  const valores = hoja.getRange(fila, 1, 1, 36).getDisplayValues()[0];
  const email = valores[1];
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('La evaluación no tiene un correo válido.');
  }
  const blob = Utilities.newBlob(
    Utilities.base64Decode(dataUrl.slice('data:image/png;base64,'.length)),
    'image/png', 'tarjeta-hera.png'
  );
  const ruta = valores[5] || 'Ruta evaluada';
  const frase = valores[26] || '';
  const avisoLegal = heraWebLeerParametros_(ss).textos.avisoLegal;
  MailApp.sendEmail({
    to: email,
    subject: 'Resultado HERA — ' + ruta,
    htmlBody: '<p>Se adjunta la tarjeta HERA de <b>' + heraWebEscapeHtml_(ruta) + '</b>.</p>' +
      '<p>' + heraWebEscapeHtml_(frase) + '</p>' +
      '<p style="font-size:12px;color:#666">' + heraWebEscapeHtml_(avisoLegal) + '</p>',
    attachments: [blob]
  });
  cache.remove(clave);
  hoja.getRange(fila, 36).setValue(new Date());
  return { ok: true };
}

function heraWebCalcular_(datos, p) {
  const esfuerzo = heraWebCalcularFactoresEsfuerzo_(
    heraWebNumero_(datos.distancia),
    heraWebNumero_(datos.desnivel),
    heraWebNumero_(datos.duracion)
  );
  const tecnico = [heraWebFactor_(datos.b1), heraWebFactor_(datos.b2), heraWebFactor_(datos.b3)];
  const riesgoFactores = [heraWebFactor_(datos.c1), heraWebFactor_(datos.c2), heraWebFactor_(datos.c3)];

  const ieSuma = heraWebSuma_(esfuerzo);
  const itSuma = heraWebSuma_(tecnico);
  const irSuma = heraWebSuma_(riesgoFactores);

  const ie = heraWebNormalizar_(ieSuma, p.normalizacion);
  const it = Math.max(
    heraWebNormalizar_(itSuma, p.normalizacion),
    heraWebArrastre_(Math.max.apply(null, tecnico), p)
  );
  const ir = Math.max(
    heraWebNormalizar_(irSuma, p.normalizacion),
    heraWebArrastre_(Math.max.apply(null, riesgoFactores), p)
  );

  const perfil = heraWebTexto_(datos.perfil);
  const pesos = p.pesos[perfil];
  if (!pesos) throw new Error('El perfil seleccionado no está configurado.');

  const igh = heraWebRedondear_(ie * pesos.ie + it * pesos.it + ir * pesos.ir, 2);
  const nivel = heraWebNivelIgh_(igh, p.umbralesIgh);
  const nivelInfo = p.niveles[nivel - 1];

  const valoresAvisos = tecnico.concat(riesgoFactores);
  const avisos = p.avisos
    .filter(function(aviso, indice) { return valoresAvisos[indice] >= aviso.umbral; })
    .map(function(aviso) { return aviso.texto; });

  const maxFactor = Math.max.apply(null, valoresAvisos);
  let riesgo = p.riesgo.bajo.texto;
  if (maxFactor >= p.riesgo.alto.umbral) riesgo = p.riesgo.alto.texto;
  else if (maxFactor >= p.riesgo.medio.umbral) riesgo = p.riesgo.medio.texto;

  return {
    ieSuma: ieSuma,
    itSuma: itSuma,
    irSuma: irSuma,
    ie: ie,
    it: it,
    ir: ir,
    igh: igh,
    nivel: nivel,
    nivelTexto: nivelInfo.texto,
    colorPrincipal: nivelInfo.colorPrincipal,
    colorSuave: nivelInfo.colorSuave,
    frase: 'Dificultad estimada: ' + nivelInfo.texto + ' (Nivel ' + nivel + ') para un perfil: ' + perfil,
    avisos: avisos,
    riesgo: riesgo,
    textos: p.textos,
    factoresEsfuerzo: {
      a1: esfuerzo[0],
      a2: esfuerzo[1],
      a3: esfuerzo[2]
    }
  };
}

function heraWebCalcularFactoresEsfuerzo_(distancia, desnivel, duracion) {
  let a1 = 1;
  if (distancia > 20) a1 = 5;
  else if (distancia > 15) a1 = 4;
  else if (distancia > 10) a1 = 3;
  else if (distancia > 5) a1 = 2;

  let a2 = 1;
  if (desnivel > 1500) a2 = 5;
  else if (desnivel > 1000) a2 = 4;
  else if (desnivel > 500) a2 = 3;
  else if (desnivel > 200) a2 = 2;

  let a3 = 1;
  if (duracion > 8) a3 = 5;
  else if (duracion >= 6) a3 = 4;
  else if (duracion >= 4) a3 = 3;
  else if (duracion >= 2) a3 = 2;

  return [a1, a2, a3];
}

function heraWebLeerParametros_(ss) {
  const hoja = ss.getSheetByName(HERA_WEB_CONFIG.PARAMETROS);
  if (!hoja) throw new Error('No se encuentra la hoja de parámetros HERA.');

  const normalizacion = hoja.getRange('D3:D6').getValues().flat().map(Number);
  const perfiles = hoja.getRange('B9:E11').getValues();
  const pesos = {};
  perfiles.forEach(function(fila) {
    pesos[String(fila[0]).trim()] = {
      ie: Number(fila[1]),
      it: Number(fila[2]),
      ir: Number(fila[3])
    };
  });

  const umbralesIgh = hoja.getRange('D13:D16').getValues().flat().map(Number);
  const niveles = hoja.getRange('F13:H17').getValues().map(function(fila) {
    return {
      texto: String(fila[0]),
      colorPrincipal: String(fila[1]),
      colorSuave: String(fila[2])
    };
  });

  const avisosUmbrales = hoja.getRange('C22:C27').getValues().flat();
  const avisosTextos = hoja.getRange('F22:F27').getValues().flat();
  const avisos = avisosTextos.map(function(texto, i) {
    return { umbral: Number(avisosUmbrales[i]), texto: String(texto) };
  });

  return {
    normalizacion: normalizacion,
    pesos: pesos,
    umbralesIgh: umbralesIgh,
    niveles: niveles,
    arrastre5: Number(hoja.getRange('C19').getValue()),
    arrastre4: Number(hoja.getRange('C20').getValue()),
    avisos: avisos,
    riesgo: {
      bajo: { texto: String(hoja.getRange('B29').getValue()), umbral: 0 },
      medio: { texto: String(hoja.getRange('B30').getValue()), umbral: Number(hoja.getRange('C30').getValue()) },
      alto: { texto: String(hoja.getRange('B31').getValue()), umbral: Number(hoja.getRange('C31').getValue()) }
    },
    textos: {
      lineaSuperior: String(hoja.getRange('C34').getValue()),
      avisoLegal: String(hoja.getRange('C35').getValue()),
      etiquetaIE: String(hoja.getRange('C36').getValue()),
      etiquetaIT: String(hoja.getRange('C37').getValue()),
      etiquetaIR: String(hoja.getRange('C38').getValue())
    }
  };
}

function heraWebNormalizar_(suma, umbrales) {
  if (suma <= umbrales[0]) return 1;
  if (suma <= umbrales[1]) return 2;
  if (suma <= umbrales[2]) return 3;
  if (suma <= umbrales[3]) return 4;
  return 5;
}

function heraWebNivelIgh_(igh, umbrales) {
  if (igh < umbrales[0]) return 1;
  if (igh < umbrales[1]) return 2;
  if (igh < umbrales[2]) return 3;
  if (igh < umbrales[3]) return 4;
  return 5;
}

function heraWebArrastre_(maximo, p) {
  if (maximo >= p.arrastre5) return 5;
  if (maximo >= p.arrastre4) return 4;
  return 0;
}

function heraWebValidarDatos_(datos) {
  if (!datos) throw new Error('No se han recibido datos.');
  ['ruta', 'localizacion', 'perfil'].forEach(function(campo) {
    if (!heraWebTexto_(datos[campo])) throw new Error('Falta el campo: ' + campo + '.');
    if (heraWebTexto_(datos[campo]).length > 160) throw new Error('Texto demasiado largo: ' + campo + '.');
  });
  ['distancia', 'desnivel', 'duracion'].forEach(function(campo) {
    const valor = Number(datos[campo]);
    if (!Number.isFinite(valor) || valor < 0) throw new Error('El campo ' + campo + ' no es válido.');
  });
  ['b1','b2','b3','c1','c2','c3'].forEach(function(campo) {
    heraWebFactor_(datos[campo]);
  });
  if (datos.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(datos.email))) {
    throw new Error('El correo electrónico no es válido.');
  }
}

function heraWebFactor_(valor) {
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero < 1 || numero > 5) {
    throw new Error('Todos los factores deben tener un valor entero entre 1 y 5.');
  }
  return numero;
}

function heraWebNumero_(valor) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : 0;
}

function heraWebTexto_(valor) {
  return String(valor == null ? '' : valor).trim();
}

function heraWebSuma_(valores) {
  return valores.reduce(function(total, valor) { return total + valor; }, 0);
}

function heraWebRedondear_(valor, decimales) {
  const potencia = Math.pow(10, decimales);
  return Math.round((valor + Number.EPSILON) * potencia) / potencia;
}

function heraWebJson_(objeto) {
  return ContentService
    .createTextOutput(JSON.stringify(objeto))
    .setMimeType(ContentService.MimeType.JSON);
}

function heraWebEscapeHtml_(texto) {
  return String(texto || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Evita que una cadena introducida por el usuario se ejecute como fórmula en Sheets.
function heraWebTextoSeguro_(valor) {
  const texto = heraWebTexto_(valor);
  return /^[=+\-@\t\r]/.test(texto) ? "'" + texto : texto;
}
