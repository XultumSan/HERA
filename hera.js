/* HERA: reproducción de los parámetros verificados en la hoja «Parámetros HERA».
   Estos valores son una copia local: si cambian los parámetros de Sheets,
   actualizar este archivo. Con el backend activado, manda el cálculo del servidor. */

export const CRITERIOS_ESFUERZO = Object.freeze({
  a1: { etiqueta: 'A1 · Tramo de distancia', opciones: [
    'Hasta 5 km', 'Más de 5 y hasta 10 km', 'Más de 10 y hasta 15 km',
    'Más de 15 y hasta 20 km', 'Más de 20 km'
  ] },
  a2: { etiqueta: 'A2 · Tramo de desnivel positivo', opciones: [
    'Hasta 200 m', 'Más de 200 y hasta 500 m', 'Más de 500 y hasta 1.000 m',
    'Más de 1.000 y hasta 1.500 m', 'Más de 1.500 m'
  ] }
});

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

export function valorDuracion(horas) {
  const h = numero(horas);
  if (!Number.isFinite(h) || h < 0) throw new Error('La duración no es válida.');
  return h > 8 ? 5 : h >= 6 ? 4 : h >= 4 ? 3 : h >= 2 ? 2 : 1;
}

export function calcularHera(datos) {
  const ruta = String(datos.ruta ?? '').trim();
  const localizacion = String(datos.localizacion ?? '').trim();
  const perfil = String(datos.perfil ?? '').trim();
  if (!ruta || !localizacion || !(perfil in PERFILES)) {
    throw new Error('Indica el nombre, la localización y un perfil válido.');
  }

  const a1 = numero(datos.a1), a2 = numero(datos.a2);
  if (![a1, a2].every(v => Number.isInteger(v) && v >= 1 && v <= 5)) {
    throw new Error('Selecciona los tramos de distancia y desnivel.');
  }
  const duracion = numero(datos.duracion);
  const esfuerzo = { a1, a2, a3: valorDuracion(duracion) };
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
  const pesos = PERFILES[perfil];
  // Sin redondear para asignar el nivel, igual que hace la hoja de cálculo.
  const ighBruto = ie * pesos[0] + it * pesos[1] + ir * pesos[2];
  const nivel = ighBruto < 2 ? 1 : ighBruto < 3 ? 2 : ighBruto < 3.5 ? 3 : ighBruto < 4.3 ? 4 : 5;
  const meta = NIVELES[nivel - 1];
  const avisosTexto = [
    'Terreno técnico', 'Orientación compleja', 'Continuidad del trazado',
    'Exposición', 'Accesibilidad / evacuación', 'Condicionantes ambientales'
  ];
  const maxFactor = Math.max(...b, ...c);
  const riesgo = maxFactor >= 5 ? 'Riesgo elevado' : maxFactor >= 4 ? 'Riesgo moderado' : 'Sin riesgo reseñable';

  return {
    ruta, localizacion, perfil,
    email: String(datos.email ?? '').trim(),
    duracion,
    factoresEsfuerzo: esfuerzo, ieSuma, itSuma, irSuma,
    ie, it, ir, igh: ighBruto, nivel,
    ...meta, nivelTexto: meta.texto, riesgo,
    avisos: [...b, ...c].flatMap((v, i) => v >= 4 ? [avisosTexto[i]] : []),
    frase: `Dificultad estimada: ${meta.texto} (Nivel ${nivel}) para un perfil: ${perfil}`,
    textos: {
      lineaSuperior: 'Tu ruta evaluada de un vistazo',
      etiquetaIE: 'Demanda física',
      etiquetaIT: 'Exigencia técnica',
      etiquetaIR: 'Entorno y exposición',
      avisoLegal: TEXTO_LEGAL
    }
  };
}
