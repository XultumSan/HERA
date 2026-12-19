import { calcularHera, esfuerzoAutomatico, CRITERIOS, PERFILES, VERSION_ALGORITMO } from './hera.js';
import { APPS_SCRIPT_URL } from './config.js';

const $ = id => document.getElementById(id);
const form = $('hera-form');
const status = $('status');
const rstatus = $('result-status');
let ultimo = null;
let backend = null;
let bridgeReady = false;
const PENDIENTES = new Map();
const CANAL = 'HERA_BRIDGE_V1';

function escribir(id, value) { $(id).textContent = String(value ?? ''); }
function nfmt(value, digits = 2) { return Number(value).toLocaleString('es-ES', { maximumFractionDigits: digits }); }
function mensaje(texto, tipo = '', destino = status) { destino.textContent = texto; destino.className = `status ${tipo}`; }

Object.entries(CRITERIOS).forEach(([id, c]) => {
  const item = document.createElement('div'); item.className = 'criteria-item';
  const label = document.createElement('label'); label.setAttribute('for', id);
  label.textContent = c.etiqueta;
  const sub = document.createElement('small'); sub.textContent = 'Elige el valor de 1 a 5 según el criterio'; label.append(sub);
  const select = document.createElement('select'); select.id = id; select.name = id; select.required = true;
  const initial = new Option('Selecciona el criterio', '', true, true); initial.disabled = true; select.add(initial);
  c.opciones.forEach((opcion, i) => select.add(new Option(`${i + 1} — ${opcion}`, String(i + 1))));
  item.append(label, select);
  $(id.startsWith('b') ? 'tecnicos' : 'riesgos').append(item);
});
// El perfil destinatario no es obligatorio: siempre se calculan los tres.
Object.keys(PERFILES).forEach(perfil => {
  $('perfil-destinatario').add(new Option(perfil, perfil));
});

const ESCALA_PERCEPCION = ['Muy baja', 'Baja', 'Moderada', 'Alta', 'Muy alta'];
Object.keys(PERFILES).forEach((perfil, i) => {
  const contenedor = document.createElement('div');
  contenedor.className = 'feedback-item';
  const label = document.createElement('label');
  label.htmlFor = 'feedback-perfil-' + i;
  label.textContent = perfil;
  const select = document.createElement('select');
  select.id = 'feedback-perfil-' + i;
  select.name = 'feedbackPerfil' + i;
  select.add(new Option('Sin valoración', ''));
  ESCALA_PERCEPCION.forEach((v, j) => select.add(new Option((j + 1) + ' · ' + v, String(j + 1))));
  contenedor.append(label, select);
  $('feedback-evaluaciones').append(contenedor);
});

['distancia', 'desnivel', 'duracion'].forEach(id => $(id).addEventListener('input', previsualizarEsfuerzo));
function previsualizarEsfuerzo() {
  const ids = ['distancia', 'desnivel', 'duracion'];
  if (ids.some(id => !$(id).value)) {
    ['a1','a2','a3'].forEach(id => escribir(`prev-${id}`, '—'));
    return;
  }
  try {
    const v = esfuerzoAutomatico($('distancia').value, $('desnivel').value, $('duracion').value);
    Object.entries(v).forEach(([id, value]) => escribir(`prev-${id}`, value));
  } catch { ['a1','a2','a3'].forEach(id => escribir(`prev-${id}`, '—')); }
}

function obtenerDatos() {
  const data = Object.fromEntries(new FormData(form).entries());
  ['distancia','desnivel','duracion'].forEach(id => data[id] = Number(data[id]));
  return data;
}

// Puente de comunicación vía MessageChannel (evita peticiones cross-origin bloqueadas por CORS).
// El token aleatorio de cada carga impide aceptar respuestas de otras ventanas.
function iniciarPuente() {
  const urlTexto = APPS_SCRIPT_URL.trim();
  if (!urlTexto) return;
  let url;
  try {
    url = new URL(urlTexto);
    if (url.protocol !== 'https:' || url.hostname !== 'script.google.com' || !url.pathname.endsWith('/exec')) throw new Error('URL inválida');
  } catch {
    mensaje('La URL de Apps Script en config.js no es válida.', 'error');
    return;
  }
  const nonce = (crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`).replace(/[^a-zA-Z0-9-]/g, '');
  url.searchParams.set('bridge', '1'); url.searchParams.set('nonce', nonce);
  const iframe = document.createElement('iframe');
  iframe.src = url.toString(); iframe.title = 'Conexión con registro HERA';
  iframe.style.cssText = 'height:1px;width:1px;position:absolute;left:-10000px;top:-10000px;border:0';
  iframe.setAttribute('aria-hidden', 'true'); document.body.append(iframe);

  window.addEventListener('message', evt => {
    const d = evt.data;
    const googleOrigin = evt.origin === 'https://script.google.com' || evt.origin.endsWith('.googleusercontent.com');
    if (!googleOrigin || !d || d.type !== 'HERA_BRIDGE_READY' || d.nonce !== nonce || !evt.ports?.[0]) return;
    backend = evt.ports[0]; bridgeReady = true;
    backend.onmessage = event => {
      const msg = event.data;
      if (msg?.canal !== CANAL || !PENDIENTES.has(msg.id)) return;
      const { resolve, reject, timer } = PENDIENTES.get(msg.id);
      clearTimeout(timer); PENDIENTES.delete(msg.id);
      if (msg.ok) resolve(msg.resultado); else reject(new Error(msg.error || 'Error del servidor'));
    };
    // La versión 1.1 exige un backend compatible para evitar registros parciales.
    llamarBackend('version', {}).then(info => {
      if (!info || info.schema !== 11 || info.versionAlgoritmo !== VERSION_ALGORITMO) {
        throw new Error('Backend antiguo');
      }
      $('email-zone').hidden = false;
      $('modo').textContent = 'Conectado a Google Sheets · HERA v1.1 Beta: registro, feedback y correo disponibles.';
    }).catch(() => {
      backend = null;
      bridgeReady = false;
      $('email-zone').hidden = true;
      $('guardar-feedback').disabled = true;
      $('modo').textContent = 'Modo autónomo · HERA v1.1 Beta. Pendiente actualizar Google Apps Script para registrar y enviar datos.';
    });
  });
  $('modo').textContent = 'Conectando con el registro de Google Sheets… Si falla, los cálculos seguirán disponibles en este dispositivo.';
  setTimeout(() => { if (!bridgeReady) $('modo').textContent = 'Modo autónomo: cálculo y descarga disponibles; no hay conexión confirmada con Google Sheets.'; }, 9000);
}

function llamarBackend(accion, payload) {
  if (!bridgeReady || !backend) return Promise.reject(new Error('No hay conexión con el servidor'));
  return new Promise((resolve, reject) => {
    const id = (crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`);
    const timer = setTimeout(() => { PENDIENTES.delete(id); reject(new Error('Tiempo de conexión agotado')); }, 25000);
    PENDIENTES.set(id, { resolve, reject, timer });
    backend.postMessage({ canal: CANAL, id, accion, payload });
  });
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  mensaje('Procesando la evaluación…');
  $('submit').disabled = true;
  try {
    const datos = obtenerDatos();
    // Validación local antes del registro, incluso con servicio disponible.
    const local = calcularHera(datos);
    let r = local, guardado = false;
    if (bridgeReady) {
      try {
        r = await llamarBackend('procesar', datos);
        guardado = true;
      } catch (error) {
        mensaje(`Se calculó la ruta, pero no se pudo registrar: ${error.message}.`, 'warn');
      }
    }
    ultimo = { ...r, guardado };
    mostrarResultado(ultimo);
    $('feedback-form').reset();
    $('guardar-feedback').disabled = !(guardado && r.feedbackToken);
    $('feedback-ayuda').textContent = guardado
      ? 'El contraste se añadirá a esta misma evaluación en Google Sheets.'
      : 'El contraste se guardará cuando esté disponible el registro en Google Sheets.';
    mensaje('', '', $('feedback-status'));
    if (guardado) mensaje('Evaluación registrada correctamente.');
    else if (!bridgeReady) mensaje('Evaluación calculada en modo autónomo; no se ha enviado ni guardado en Google Sheets.', 'warn');
    $('resultado').hidden = false;
    $('resultado').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (guardado && datos.email && $('enviar-correo').checked) {
      try {
        mensaje('Preparando el envío de la tarjeta…', '', rstatus);
        const canvas = dibujarTarjeta(ultimo);
        await llamarBackend('correo', { token: r.token, pngBase64: canvas.toDataURL('image/png') });
        mensaje('Tarjeta enviada al correo indicado.', '', rstatus);
      } catch (error) { mensaje(`No se pudo enviar la tarjeta: ${error.message}`, 'error', rstatus); }
    }
  } catch (err) {
    mensaje(err.message || 'No se pudo calcular la evaluación.', 'error');
  } finally { $('submit').disabled = false; }
});

function mostrarResultado(r) {
  escribir('r-ruta', r.ruta);
  escribir('r-localizacion', r.localizacion);
  escribir('r-distancia', nfmt(r.distancia) + ' km');
  escribir('r-desnivel', nfmt(r.desnivel, 0) + ' m');
  escribir('r-duracion', nfmt(r.duracion) + ' h');
  escribir('r-ie', r.ie);
  escribir('r-it', r.it);
  escribir('r-ir', r.ir);
  escribir('r-perfil', r.perfilDestinatario || 'Sin perfil prioritario');
  escribir('r-riesgo', r.riesgo);
  escribir('r-avisos', r.avisos?.length ? r.avisos.join(' · ') : 'Sin avisos activados');
  escribir('r-legal', r.textos?.avisoLegal || 'Evaluación orientativa según el Método HERA.');

  if (!Array.isArray(r.resultadosPerfiles) || r.resultadosPerfiles.length !== 3) {
    throw new Error('El resultado no contiene los tres perfiles HERA.');
  }
  const contenedor = $('r-perfiles');
  contenedor.replaceChildren();
  r.resultadosPerfiles.forEach(p => {
    const fila = document.createElement('div');
    fila.className = 'profile-result' + (p.destacado ? ' selected' : '');
    fila.style.setProperty('--result-color', p.colorPrincipal);
    fila.style.setProperty('--result-bg', p.colorSuave);

    const nombre = document.createElement('div');
    nombre.className = 'profile-result-name';
    nombre.textContent = p.perfil;
    if (p.destacado) {
      const subtitulo = document.createElement('small');
      subtitulo.textContent = 'PERFIL DESTINATARIO';
      nombre.append(subtitulo);
    }
    const numero = document.createElement('div');
    numero.className = 'profile-result-igh';
    numero.textContent = nfmt(p.igh, 2);
    const sobreCinco = document.createElement('span');
    sobreCinco.textContent = ' / 5';
    numero.append(sobreCinco);

    const nivel = document.createElement('div');
    nivel.className = 'profile-result-level';
    nivel.textContent = p.nivelTexto + ' · Nivel ' + p.nivel;

    fila.append(nombre, numero, nivel);
    contenedor.append(fila);
  });
}

$('feedback-form').addEventListener('submit', async e => {
  e.preventDefault();
  const destino = $('feedback-status');
  if (!ultimo?.guardado || !ultimo?.feedbackToken || !ultimo?.idEvaluacion) {
    mensaje('Para registrar el contraste es necesaria la conexión con Google Sheets.', 'warn', destino);
    return;
  }
  const percepciones = [0, 1, 2].map(i => {
    const v = $('feedback-perfil-' + i).value;
    return v === '' ? null : Number(v);
  });
  if (percepciones.every(v => v === null)) {
    mensaje('Selecciona al menos un nivel de dificultad percibida.', 'warn', destino);
    return;
  }
  $('guardar-feedback').disabled = true;
  mensaje('Guardando el contraste...', '', destino);
  try {
    await llamarBackend('feedback', {
      token: ultimo.feedbackToken,
      idEvaluacion: ultimo.idEvaluacion,
      percepciones,
      observaciones: $('feedback-notas').value.trim()
    });
    mensaje('Contraste guardado en la misma evaluación.', '', destino);
  } catch (error) {
    mensaje('No se pudo registrar el contraste: ' + error.message, 'error', destino);
  } finally {
    $('guardar-feedback').disabled = false;
  }
});

// Dibuja la tarjeta PNG directamente en Canvas, sin librerías externas.
function dibujarTarjeta(r) {
  const canvas = document.createElement('canvas');
  const W = 1280, H = 880;
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d');
  const colors = {ink:'#192b22',muted:'#738078',dark:'#123a28',bg:'#f3f6f3',white:'#ffffff',line:'#dce4df'};
  const rect = (x,y,w,h,color) => { c.fillStyle=color;c.fillRect(x,y,w,h); };
  const txt = (text,x,y,size,color=colors.ink,weight='normal') => {
    c.font = `${weight} ${size}px system-ui, Arial`;c.fillStyle=color;c.fillText(String(text ?? ''),x,y);
  };
  const rounded = (x,y,w,h,rad,color) => {
    c.beginPath();c.roundRect(x,y,w,h,rad);c.fillStyle=color;c.fill();
  };
  function wrap(text,x,y,width,size,color=colors.ink,weight='normal',lineHeight=1.28,maxLines=3) {
    c.font=`${weight} ${size}px system-ui, Arial`;c.fillStyle=color;
    const words = String(text ?? '').split(/\s+/);let line='',count=0;
    for (const word of words) {
      const tryLine=line?`${line} ${word}`:word;
      if (c.measureText(tryLine).width>width && line) {
        c.fillText(line,x,y); y+=size*lineHeight; count++;
        if(count>=maxLines-1){line=word;break;} line=word;
      } else line=tryLine;
    }
    if (line) {while(c.measureText(line).width>width && line.length>1)line=line.slice(0,-2)+'…';c.fillText(line,x,y);}
  }

  rect(0,0,W,H,colors.white);
  rect(0,0,W,105,colors.dark);
  txt('HERA',58,73,43,colors.white,'800');
  txt('HERRAMIENTA DE EVALUACIÓN DE RUTAS Y ACTIVIDADES',245,60,17,'#d7e9dd','600');
  txt('MÉTODO HERA  ·  RESULTADO',918,78,17,'#d7e9dd','500');
  txt('RUTA EVALUADA',58,155,15,colors.muted,'700');
  wrap(r.ruta,58,212,740,42,colors.ink,'800',1.18,2);
  wrap(r.localizacion,58,300,740,21,colors.muted,'400',1.2,1);
  rounded(876,140,347,171,20,r.colorSuave||'#fff7da');
  rect(876,140,11,171,r.colorPrincipal||'#e5b300');
  txt('NIVEL DE DIFICULTAD',908,182,14,colors.muted,'700');
  txt(r.nivelTexto,908,240,39,colors.ink,'800');
  txt(`Nivel ${r.nivel}`,908,281,23,colors.ink,'600');

  const facts = [
    ['DISTANCIA',`${nfmt(r.distancia)} km`],
    ['DESNIVEL +',`${nfmt(r.desnivel,0)} m`],
    ['DURACIÓN',`${nfmt(r.duracion)} h`],
    ['ÍNDICE GLOBAL',nfmt(r.igh,2)]
  ];
  facts.forEach(([label,value],i)=>{const x=58+i*297;rounded(x,353,270,112,16,colors.bg);txt(label,x+20,389,14,colors.muted,'700');txt(value,x+20,435,31,colors.ink,'800');});
  [['IE','Esfuerzo',r.ie],['IT','Técnica',r.it],['IR','Exposición',r.ir]].forEach(([key,label,score],i)=>{
    const x=58+i*400;rounded(x,495,371,109,15,'#f8faf8');
    c.beginPath();c.arc(x+63,550,33,0,Math.PI*2);c.fillStyle=colors.dark;c.fill();
    txt(score,x+53,561,30,colors.white,'800');
    txt(`${key} · ${label}`,x+113,561,25,colors.ink,'700');
  });
  rounded(58,630,558,87,14,colors.bg);rounded(638,630,585,87,14,colors.bg);
  txt('PERFIL',77,663,14,colors.muted,'700');txt(r.perfil,77,696,23,colors.ink,'700');
  txt('RIESGO',659,663,14,colors.muted,'700');txt(r.riesgo,659,696,23,colors.ink,'700');
  rounded(58,738,1165,73,14,colors.bg);
  txt('AVISOS PRINCIPALES',76,764,13,colors.muted,'700');
  wrap(r.avisos?.length?r.avisos.join(' · '):'Sin avisos activados',76,793,1110,18,colors.ink,'600',1.1,1);
  wrap(r.textos?.avisoLegal||'',58,841,1160,13,colors.muted,'400',1.2,2);
  return canvas;
}

$('descargar').addEventListener('click', () => {
  if (!ultimo) return;
  try {
    const a = document.createElement('a');
    const slug = ultimo.ruta.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,70);
    a.href = dibujarTarjeta(ultimo).toDataURL('image/png');
    a.download = `HERA-${slug||'evaluacion'}.png`;
    document.body.append(a);a.click();a.remove();
    mensaje('Tarjeta PNG generada.', '', rstatus);
  } catch (error) { mensaje(`No se pudo descargar la tarjeta: ${error.message}`, 'error', rstatus); }
});
$('reiniciar').addEventListener('click', () => {
  form.reset();$('feedback-form').reset();$('guardar-feedback').disabled=true;ultimo=null;$('resultado').hidden=true;
  ['a1','a2','a3'].forEach(id => escribir(`prev-${id}`,'—'));
  mensaje('');mensaje('', '', rstatus);
  window.scrollTo({top:0,behavior:'smooth'});
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
iniciarPuente();
