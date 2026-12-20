// HERA v1.1 Beta · Registro estadístico anónimo en Google Sheets.
// Solo POST de evaluaciones. No se envían correos ni se leen datos públicamente.
// Los cálculos y la tarjeta funcionan de forma autónoma en GitHub Pages.
const HERA_WEB_CONFIG = {
  RESPUESTAS: 'Respuestas de formulario 1',
  PARAMETROS: 'Parámetros HERA'
};


const HERA_V11_PERFILES = ['Ocasional / familiar', 'Habitual', 'Deportivo / avanzado'];
const HERA_V11_VERSION = 'HERA v1.1 Beta';
// Nuevas columnas AK:BE. Las antiguas A:AJ no se alteran y sus filas se conservan.
const HERA_V11_CABECERAS = [
  'Versión del algoritmo',
  'ID evaluación',
  'Evaluador (nombre o alias)',
  'Perfil destinatario opcional',
  'IGH ocasional/familiar', 'Nivel ocasional/familiar', 'Texto nivel ocasional/familiar',
  'IGH habitual', 'Nivel habitual', 'Texto nivel habitual',
  'IGH deportivo/avanzado', 'Nivel deportivo/avanzado', 'Texto nivel deportivo/avanzado',
  'Percepción ocasional/familiar', 'Percepción habitual', 'Percepción deportivo/avanzado',
  'Observaciones feedback', 'Fecha feedback',
  'Diferencia nivel ocasional/familiar', 'Diferencia nivel habitual', 'Diferencia nivel deportivo/avanzado'
];

function heraWebGarantizarCabecerasV11_(hoja) {
  const inicio = 37;
  const ultima = inicio + HERA_V11_CABECERAS.length - 1;
  const maxColumnas = hoja.getMaxColumns();
  if (maxColumnas < ultima) hoja.insertColumnsAfter(maxColumnas, ultima - maxColumnas);
  const celdas = hoja.getRange(1, inicio, 1, HERA_V11_CABECERAS.length).getValues()[0];
  HERA_V11_CABECERAS.forEach(function(texto, i) {
    if (celdas[i] && String(celdas[i]).trim() !== texto) {
      throw new Error('La columna ' + (inicio + i) + ' ya tiene un encabezado distinto. No se modificarán datos existentes.');
    }
  });
  hoja.getRange(1, inicio, 1, HERA_V11_CABECERAS.length).setValues([HERA_V11_CABECERAS]);
}

function heraWebSpreadsheet_() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('Falta configurar SPREADSHEET_ID.');
  return SpreadsheetApp.openById(id);
}

// No se publican datos, filas ni parámetros por HTTP GET.
function doGet() {
  return ContentService.createTextOutput('HERA v1.1 Beta · servicio de registro de evaluaciones.')
    .setMimeType(ContentService.MimeType.TEXT);
}

// La página envía JSON como text/plain para no requerir CORS/preflight.
function doPost(e) {
  try {
    const contenido = String(e && e.postData && e.postData.contents || '');
    if (contenido.length < 50 || contenido.length > 6000) {
      throw new Error('Tamaño de registro no permitido.');
    }
    const solicitud = JSON.parse(contenido);
    if (!solicitud || solicitud.tipo !== 'HERA_REGISTRO_V11' ||
        solicitud.trampa !== '' || !solicitud.datos || typeof solicitud.datos !== 'object' || Array.isArray(solicitud.datos)) {
      throw new Error('Formato de registro no permitido.');
    }
    const transcurrido = Number(solicitud.duracionFormularioMs);
    if (!Number.isFinite(transcurrido) || transcurrido < 1500 ||
        transcurrido > 86400000) {
      throw new Error('Tiempo de formulario inválido.');
    }
    const id = String(solicitud.idEvaluacion || '');
    if (!/^[a-zA-Z0-9-]{8,90}$/.test(id)) {
      throw new Error('Identificador de evaluación inválido.');
    }
    // Lista blanca: ni un campo de correo electrónico ni datos adicionales.
    const d = solicitud.datos;
    const datos = {
      ruta: d.ruta, localizacion: d.localizacion, evaluador: d.evaluador,
      distancia: d.distancia, desnivel: d.desnivel, duracion: d.duracion,
      b1: d.b1, b2: d.b2, b3: d.b3,
      c1: d.c1, c2: d.c2, c3: d.c3, perfilDestinatario: ''
    };
    const almacenado = procesarFormularioHera(datos, id);
    return heraWebJson_({ ok: true, guardado: almacenado });
  } catch (error) {
    // Solo se retorna el estado de la escritura, sin revelar datos internos.
    console.warn('HERA: registro rechazado', String(error && error.message || error));
    return heraWebJson_({ ok: false, error: 'Registro rechazado o temporalmente no disponible.' });
  }
}

/**
 * Cuotas del servicio público. No impiden ataques de denegación de servicio,
 * pero sí limitan las filas que se pueden añadir y los recursos consumidos.
 * Una única evaluación ocupa una única fila, y se evita duplicar IDs recientes.
 */
function heraWebComprobarCuota_(props, fecha) {
  const zonahoraria = Session.getScriptTimeZone();
  const dia = Utilities.formatDate(fecha, zonahoraria, 'yyyy-MM-dd');
  const hora = Utilities.formatDate(fecha, zonahoraria, 'yyyy-MM-dd-HH');
  let estado = {};
  try { estado = JSON.parse(props.getProperty('HERA_RATE_STATE') || '{}'); } catch (_) {}
  const diaConteo = estado.dia === dia ? Number(estado.diaConteo || 0) : 0;
  const horaConteo = estado.hora === hora ? Number(estado.horaConteo || 0) : 0;
  if (diaConteo >= 500 || horaConteo >= 120) {
    throw new Error('Cuota temporal de registros agotada.');
  }
  return {
    dia: dia, hora: hora,
    diaConteo: diaConteo + 1,
    horaConteo: horaConteo + 1
  };
}

/** Guarda una única evaluación en la tabla histórica con los tres perfiles. */
function procesarFormularioHera(datos, idEvaluacion) {
  heraWebValidarDatos_(datos);
  const ss = heraWebSpreadsheet_();
  const hoja = ss.getSheetByName(HERA_WEB_CONFIG.RESPUESTAS);
  if (!hoja) throw new Error('No se encuentra la hoja de respuestas.');

  const parametros = heraWebLeerParametros_(ss);
  const resultado = heraWebCalcular_(datos, parametros);
  const fecha = new Date();
  const fila = [
    fecha, '', // La columna de correo histórico B se mantiene vacía.
    heraWebNumero_(datos.distancia),
    heraWebNumero_(datos.desnivel),
    heraWebNumero_(datos.duracion),
    heraWebTextoSeguro_(datos.ruta),
    heraWebTextoSeguro_(datos.localizacion),
    resultado.factoresEsfuerzo.a1,
    resultado.factoresEsfuerzo.a2,
    resultado.factoresEsfuerzo.a3,
    resultado.ieSuma,
    heraWebFactor_(datos.b1), heraWebFactor_(datos.b2), heraWebFactor_(datos.b3),
    resultado.itSuma,
    heraWebFactor_(datos.c1), heraWebFactor_(datos.c2), heraWebFactor_(datos.c3),
    resultado.irSuma,
    '', // Perfil destinatario antiguo, no se selecciona.
    resultado.ie, resultado.it, resultado.ir,
    '', '', '', // No existe un IGH único.
    resultado.frase,
    resultado.avisos.join(', '),
    resultado.riesgo,
    heraWebNumero_(datos.distancia),
    heraWebNumero_(datos.desnivel),
    heraWebNumero_(datos.duracion),
    '', '', '', '', // Sin perfil principal ni fecha de envío.
    HERA_V11_VERSION,
    idEvaluacion,
    heraWebTextoSeguro_(datos.evaluador),
    '' // Perfil destinatario (compatibilidad).
  ];
  resultado.resultadosPerfiles.forEach(function(perfil) {
    fila.push(perfil.igh, perfil.nivel, perfil.nivelTexto);
  });
  // Reservadas para nuevas evaluaciones metodológicas, no se usan aquí.
  for (let i = 0; i < 8; i++) fila.push('');
  if (fila.length !== 36 + HERA_V11_CABECERAS.length) {
    throw new Error('Estructura de registro HERA incoherente.');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const cache = CacheService.getScriptCache();
    if (cache.get('HERA_REG_' + idEvaluacion)) return false;
    const props = PropertiesService.getScriptProperties();
    const nuevaCuota = heraWebComprobarCuota_(props, fecha);
    heraWebGarantizarCabecerasV11_(hoja);
    hoja.appendRow(fila);
    props.setProperty('HERA_RATE_STATE', JSON.stringify(nuevaCuota));
    cache.put('HERA_REG_' + idEvaluacion, '1', 21600);
  } finally {
    lock.releaseLock();
  }
  return true;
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
  const it = Math.max(heraWebNormalizar_(itSuma, p.normalizacion),
    heraWebArrastre_(Math.max.apply(null, tecnico), p));
  const ir = Math.max(heraWebNormalizar_(irSuma, p.normalizacion),
    heraWebArrastre_(Math.max.apply(null, riesgoFactores), p));

  // Detiene el cálculo si alguien cambia los límites de la metodología
  // sin actualizar/validar formalmente esta versión.
  const umbrales = [2, 3, 3.5, 4.3];
  if (p.umbralesIgh.length !== 4 || p.umbralesIgh.some(function(v, i) {
    return Math.abs(v - umbrales[i]) > 0.0000001;
  })) throw new Error('Los umbrales IGH de la hoja han cambiado. Requieren revisión metodológica.');
  const perfilDestinatario = heraWebTexto_(datos.perfilDestinatario);
  const pesosEsperados = [
    [30, 20, 50], [35, 30, 35], [40, 40, 20]
  ];
  const resultadosPerfiles = HERA_V11_PERFILES.map(function(perfil, i) {
    const pesos = p.pesos[perfil];
    if (!pesos) throw new Error('No existe configuración de pesos para ' + perfil);
    const porcentajes = [
      Math.round(pesos.ie * 100), Math.round(pesos.it * 100), Math.round(pesos.ir * 100)
    ];
    const pesosOriginales = [pesos.ie, pesos.it, pesos.ir];
    if (porcentajes.some(function(v, j) {
      return v !== pesosEsperados[i][j] ||
        Math.abs(pesosOriginales[j] - pesosEsperados[i][j] / 100) > 0.0000001;
    })) {
      throw new Error('Las ponderaciones de ' + perfil + ' no coinciden con HERA v1.1.');
    }
    const centesimas = ie * porcentajes[0] + it * porcentajes[1] + ir * porcentajes[2];
    const igh = centesimas / 100;
    const nivel = heraWebNivelIgh_(igh, p.umbralesIgh);
    const info = p.niveles[nivel - 1];
    return {
      perfil: perfil,
      igh: igh,
      nivel: nivel,
      nivelTexto: info.texto,
      colorPrincipal: info.colorPrincipal,
      colorSuave: info.colorSuave,
      destacado: Boolean(perfilDestinatario && perfil === perfilDestinatario)
    };
  });

  const seleccionado = resultadosPerfiles.filter(function(resultado) {
    return resultado.destacado;
  })[0] || null;
  const valoresAvisos = tecnico.concat(riesgoFactores);
  const avisos = p.avisos
    .filter(function(aviso, indice) { return valoresAvisos[indice] >= aviso.umbral; })
    .map(function(aviso) { return aviso.texto; });
  const maxFactor = Math.max.apply(null, valoresAvisos);
  let riesgo = p.riesgo.bajo.texto;
  if (maxFactor >= p.riesgo.alto.umbral) riesgo = p.riesgo.alto.texto;
  else if (maxFactor >= p.riesgo.medio.umbral) riesgo = p.riesgo.medio.texto;
  return {
    ieSuma: ieSuma, itSuma: itSuma, irSuma: irSuma,
    ie: ie, it: it, ir: ir,
    // Referencia del perfil opcional para columnas antiguas.
    igh: seleccionado ? seleccionado.igh : null,
    nivel: seleccionado ? seleccionado.nivel : null,
    nivelTexto: seleccionado ? seleccionado.nivelTexto : '',
    colorPrincipal: seleccionado ? seleccionado.colorPrincipal : '',
    colorSuave: seleccionado ? seleccionado.colorSuave : '',
    perfilDestinatario: perfilDestinatario,
    resultadosPerfiles: resultadosPerfiles,
    versionAlgoritmo: HERA_V11_VERSION,
    frase: seleccionado
      ? 'Perfil destinatario: ' + seleccionado.perfil + ' · IGH ' + seleccionado.igh.toFixed(2) + ' · Nivel ' + seleccionado.nivel
      : 'Comparativa de los tres perfiles de usuario.',
    avisos: avisos, riesgo: riesgo, textos: p.textos,
    factoresEsfuerzo: { a1: esfuerzo[0], a2: esfuerzo[1], a3: esfuerzo[2] }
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
  ['ruta', 'localizacion'].forEach(function(campo) {
    if (!heraWebTexto_(datos[campo])) throw new Error('Falta el campo: ' + campo + '.');
    if (heraWebTexto_(datos[campo]).length > 160) throw new Error('Texto demasiado largo: ' + campo + '.');
  });
  if (heraWebTexto_(datos.evaluador).length > 100) throw new Error('El alias del evaluador es demasiado largo.');
  const perfil = heraWebTexto_(datos.perfilDestinatario);
  if (perfil && HERA_V11_PERFILES.indexOf(perfil) < 0) throw new Error('Perfil destinatario no válido.');
  const maximos = { distancia: 1000, desnivel: 20000, duracion: 200 };
  ['distancia', 'desnivel', 'duracion'].forEach(function(campo) {
    if (datos[campo] === '' || datos[campo] === null || datos[campo] === undefined) {
      throw new Error('Falta el campo: ' + campo + '.');
    }
    const valor = Number(datos[campo]);
    if (!Number.isFinite(valor) || valor < 0 || valor > maximos[campo]) {
      throw new Error('El campo ' + campo + ' no es válido.');
    }
  });
  ['b1','b2','b3','c1','c2','c3'].forEach(function(campo) { heraWebFactor_(datos[campo]); });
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
