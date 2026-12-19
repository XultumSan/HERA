/* HERA: reproducción de los parámetros verificados en la hoja «Parámetros HERA».
   Estos valores son una copia local: si cambian los parámetros de Sheets,
   actualizar este archivo. Con el backend activado, manda el cálculo del servidor. */

export const CRITERIOS = Object.freeze({
  b1: { etiqueta: 'B1 · Terreno / firme', opciones: [
    'Pista cómoda', 'Sendero estable', 'Terreno irregular',
    'Trepadas fáciles / terreno roto', 'Pasos aéreos / uso continuo de manos'
  ] },
  b2: { etiqueta: 'B2 · Orientación', opciones: [
    'Señalización completa', 'Señalización suficiente',
    'Requiere mapa/track', 'Navegación activa', 'Navegación compleja'
  ] },
  b3: { etiqueta: 'B3 · Continuidad del trazado', opciones: [
    'Evidente', 'Pocos cruces', 'Cruces frecuentes',
    'Cruces confusos', 'Pérdida recurrente'
  ] },
  c1: { etiqueta: 'C1 · Exposición del terreno', opciones: [
    'Sin caída relevante', 'Caída controlable', 'Caída moderada',
    'Caída seria', 'Exposición severa'
  ] },
  c2: { etiqueta: 'C2 · Accesibilidad / evacuación', opciones: [
    'Accesos constantes', 'Accesos frecuentes', 'Accesibilidad limitada',
    'Sin accesos', 'Aislamiento elevado'
  ] },
  c3: { etiqueta: 'C3 · Condicionantes ambientales', opciones: [
    'Entorno benigno', 'Moderados', 'Persistentes', 'Severos', 'Extremos habituales'
  ] }
});

export const PERFILES = Object.freeze({
  'Ocasional / familiar': [0.30, 0.20, 0.50],
  'Habitual': [0.35, 0.30, 0.35],
  'Deportivo / avanzado': [0.40, 0.40, 0.20]
});

const NIVELES = [
  { texto: 'Muy baja', colorPrincipal: '#0B6B3A', colorSuave: '#E7F4EC' },
  { texto: 'Baja', colorPrincipal: '#7FBF3F', colorSuave: '#EEF7E4' },
  { texto: 'Moderada', colorPrincipal: '#E5B300', colorSuave: '#FFF7DA' },
  { texto: 'Alta', colorPrincipal: '#F28C00', colorSuave: '#FFF0DD' },
  { texto: 'Muy alta', colorPrincipal: '#C62828', colorSuave: '#FBEAEA' }
];

const TEXTO_LEGAL = 'Evaluación orientativa según el Método HERA. No sustituye la planificación técnica ni la valoración de las condiciones reales del día.';

function normalizar(suma) {
  return suma <= 5 ? 1 : suma <= 8 ? 2 : suma <= 11 ? 3 : suma <= 13 ? 4 : 5;
}
function factorCritico(mayor) { return mayor >= 5 ? 5 : mayor >= 4 ? 4 : 0; }
function numero(v) { return Number(typeof v === 'string' ? v.replace(',', '.') : v); }

export function esfuerzoAutomatico(distancia, desnivel, duracion) {
  const km = numero(distancia), m = numero(desnivel), h = numero(duracion);
  if (![km, m, h].every(v => Number.isFinite(v) && v >= 0)) {
    throw new Error('Distancia, desnivel y duración deben ser valores no negativos.');
  }
  return {
    a1: km > 20 ? 5 : km > 15 ? 4 : km > 10 ? 3 : km > 5 ? 2 : 1,
    a2: m > 1500 ? 5 : m > 1000 ? 4 : m > 500 ? 3 : m > 200 ? 2 : 1,
    a3: h > 8 ? 5 : h >= 6 ? 4 : h >= 4 ? 3 : h >= 2 ? 2 : 1
  };
}

export const VERSION_ALGORITMO = 'HERA v1.1 Beta';
export const UMBRALES_IGH = Object.freeze([2, 3, 3.5, 4.3]);

// La escala está definida por intervalos contiguos:
// [1,2), [2,3), [3,3.5), [3.5,4.3), [4.3,5].
// No se modifican los límites del método HERA.
export function nivelDesdeIgh(igh) {
  if (!Number.isFinite(igh) || igh < 1 || igh > 5) throw new Error('IGH fuera de rango.');
  if (igh < UMBRALES_IGH[0]) return 1;
  if (igh < UMBRALES_IGH[1]) return 2;
  if (igh < UMBRALES_IGH[2]) return 3;
  if (igh < UMBRALES_IGH[3]) return 4;
  return 5;
}

export function calcularComparativa(ie, it, ir, perfilDestinatario = '') {
  if (![ie, it, ir].every(v => Number.isInteger(v) && v >= 1 && v <= 5)) {
    throw new Error('Los índices IE, IT e IR deben estar entre 1 y 5.');
  }
  if (perfilDestinatario && !(perfilDestinatario in PERFILES)) {
    throw new Error('Perfil destinatario no válido.');
  }
  return Object.entries(PERFILES).map(([perfil, ponderaciones]) => {
    // Centésimas enteras: evita errores de precisión en los umbrales
    // sin cambiar las ponderaciones ni los límites de clasificación.
    const centesimas = ie * Math.round(ponderaciones[0] * 100)
      + it * Math.round(ponderaciones[1] * 100)
      + ir * Math.round(ponderaciones[2] * 100);
    const igh = centesimas / 100;
    const nivel = nivelDesdeIgh(igh);
    const meta = NIVELES[nivel - 1];
    return {
      perfil,
      igh,
      nivel,
      nivelTexto: meta.texto,
      colorPrincipal: meta.colorPrincipal,
      colorSuave: meta.colorSuave,
      destacado: Boolean(perfilDestinatario && perfil === perfilDestinatario)
    };
  });
}

export function calcularHera(datos) {
  const ruta = String(datos.ruta ?? '').trim();
  const localizacion = String(datos.localizacion ?? '').trim();
  const evaluador = String(datos.evaluador ?? '').trim();
  const perfilDestinatario = String(datos.perfilDestinatario ?? '').trim();
  if (!ruta || !localizacion) {
    throw new Error('Indica el nombre y la localización de la ruta.');
  }
  if (perfilDestinatario && !(perfilDestinatario in PERFILES)) {
    throw new Error('Selecciona un perfil destinatario válido.');
  }

  const esfuerzo = esfuerzoAutomatico(datos.distancia, datos.desnivel, datos.duracion);
  const b = ['b1', 'b2', 'b3'].map(k => numero(datos[k]));
  const c = ['c1', 'c2', 'c3'].map(k => numero(datos[k]));
  if (![...b, ...c].every(v => Number.isInteger(v) && v >= 1 && v <= 5)) {
    throw new Error('Selecciona los seis criterios técnicos y de riesgo.');
  }

  const ieSuma = esfuerzo.a1 + esfuerzo.a2 + esfuerzo.a3;
  const itSuma = b.reduce((a, v) => a + v, 0);
  const irSuma = c.reduce((a, v) => a + v, 0);
  const ie = normalizar(ieSuma);
  const it = Math.max(normalizar(itSuma), factorCritico(Math.max(...b)));
  const ir = Math.max(normalizar(irSuma), factorCritico(Math.max(...c)));

  const resultadosPerfiles = calcularComparativa(ie, it, ir, perfilDestinatario);
  const seleccionado = resultadosPerfiles.find(p => p.destacado) || null;
  const avisosTexto = [
    'Terreno técnico', 'Orientación compleja', 'Continuidad del trazado',
    'Exposición', 'Accesibilidad / evacuación', 'Condicionantes ambientales'
  ];
  const maxFactor = Math.max(...b, ...c);
  const riesgo = maxFactor >= 5 ? 'Riesgo elevado' : maxFactor >= 4 ? 'Riesgo moderado' : 'Sin riesgo reseñable';

  return {
    ruta, localizacion, evaluador, perfilDestinatario,
    // Conservados solo como valores opcionales para clientes antiguos;
    // no representan un perfil obligatorio ni un resultado global único.
    perfil: perfilDestinatario,
    igh: seleccionado ? seleccionado.igh : null,
    nivel: seleccionado ? seleccionado.nivel : null,
    nivelTexto: seleccionado ? seleccionado.nivelTexto : '',
    colorPrincipal: seleccionado ? seleccionado.colorPrincipal : '',
    colorSuave: seleccionado ? seleccionado.colorSuave : '',
    resultadosPerfiles,
    versionAlgoritmo: VERSION_ALGORITMO,
    email: String(datos.email ?? '').trim(),
    distancia: numero(datos.distancia),
    desnivel: numero(datos.desnivel),
    duracion: numero(datos.duracion),
    factoresEsfuerzo: esfuerzo,
    factoresTecnicos: Object.fromEntries(['b1', 'b2', 'b3'].map((k,i) => [k, b[i]])),
    factoresRiesgo: Object.fromEntries(['c1', 'c2', 'c3'].map((k,i) => [k, c[i]])),
    ieSuma, itSuma, irSuma, ie, it, ir,
    riesgo,
    avisos: [...b, ...c].flatMap((v, i) => v >= 4 ? [avisosTexto[i]] : []),
    frase: seleccionado
      ? 'Perfil destinatario: ' + seleccionado.perfil + ' · IGH ' + seleccionado.igh.toFixed(2) + ' · Nivel ' + seleccionado.nivel
      : 'Comparativa de los tres perfiles de usuario.',
    textos: {
      lineaSuperior: 'Tu ruta evaluada de un vistazo',
      etiquetaIE: 'Demanda física',
      etiquetaIT: 'Exigencia técnica',
      etiquetaIR: 'Entorno y exposición',
      avisoLegal: TEXTO_LEGAL
    }
  };
}
