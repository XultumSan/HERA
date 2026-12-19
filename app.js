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

// Tarjeta PNG HERA v1.1: tres IGH en una sola evaluación.
function dibujarTarjeta(r) {
  const canvas = document.createElement('canvas');
  const W = 1280, H = 1160;
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('El navegador no ha podido generar la tarjeta.');
  const col = { ink:'#19352b', dark:'#215745', muted:'#6f8878', bg:'#f5f9f6', white:'#ffffff', soft:'#e7f2eb' };
  const rect=(x,y,w,h,fill)=>{c.fillStyle=fill;c.fillRect(x,y,w,h);};
  const round=(x,y,w,h,rad,fill)=>{c.beginPath();c.roundRect(x,y,w,h,rad);c.fillStyle=fill;c.fill();};
  const txt=(value,x,y,size,color=col.ink,weight='normal')=>{
    c.font=weight+' '+size+'px system-ui, Arial';c.fillStyle=color;c.fillText(String(value??''),x,y);
  };
  function wrap(value,x,y,width,size,color=col.ink,weight='normal',maxLines=2,lineHeight=1.3) {
    c.font=weight+' '+size+'px system-ui, Arial';c.fillStyle=color;
    const words=String(value??'').split(/\s+/),lines=[];let line='';
    for(const word of words){
      const candidate=line?line+' '+word:word;
      if(c.measureText(candidate).width>width&&line){lines.push(line);line=word;}else{line=candidate;}
    }
    if(line) lines.push(line);
    for(let i=0;i<Math.min(lines.length,maxLines);i++){
      let row=lines[i];if(i===maxLines-1&&lines.length>maxLines)row+='…';
      while(c.measureText(row).width>width&&row.length>1)row=row.slice(0,-2)+'…';
      c.fillText(row,x,y+i*size*lineHeight);
    }
  }
  rect(0,0,W,H,col.white);
  rect(0,0,W,104,col.dark);
  txt('HERA',54,72,48,col.white,'800');
  txt('HERRAMIENTA DE EVALUACIÓN DE RUTAS Y ACTIVIDADES',260,55,18,'#d7e9dd','650');
  txt('v1.1 BETA',1038,74,19,'#e1f4e4','750');

  txt('EVALUACIÓN DE RUTA',54,150,15,col.muted,'750');
  wrap(r.ruta,54,208,840,42,col.ink,'800',2,1.15);
  wrap(r.localizacion,54,294,840,20,col.muted,'450',1);
  txt('EVALUADOR: '+(r.evaluador||'No indicado'),54,322,13,col.muted,'500');

  [['DISTANCIA',nfmt(r.distancia)+' km'],['DESNIVEL POSITIVO ACUMULADO',nfmt(r.desnivel,0)+' m'],['DURACIÓN EN MOVIMIENTO',nfmt(r.duracion)+' h']]
    .forEach(([label,value],i)=>{const x=54+i*396;round(x,348,369,106,14,col.bg);txt(label,x+20,383,13,col.muted,'700');txt(value,x+20,428,32,col.ink,'800');});

  txt('ÍNDICES NORMALIZADOS',54,493,17,col.ink,'800');
  [['IE','Esfuerzo',r.ie],['IT','Técnica',r.it],['IR','Riesgo / exposición',r.ir]]
    .forEach(([sigla,label,value],i)=>{const x=54+i*396;round(x,512,369,88,13,'#ecf5ee');txt(sigla,x+21,551,20,'#53836a','800');txt(label,x+81,550,18,col.ink,'600');txt(String(value)+'/5',x+275,558,28,col.dark,'800');});

  txt('ÍNDICE GLOBAL HERA POR PERFIL',54,649,20,col.ink,'800');
  txt('Una única evaluación · Tres resultados independientes',54,672,14,col.muted,'500');
  (r.resultadosPerfiles||[]).forEach((p,i)=>{
    const x=54,y=698+i*91,width=1172,height=81,destacado=Boolean(p.destacado);
    round(x,y,width,height,13,destacado?'#ecf7ee':'#f6faf7');
    if(destacado)rect(x,y,7,height,'#40835e');
    txt(p.perfil,x+26,y+35,23,col.ink,'750');
    if(destacado)txt('PERFIL DESTINATARIO',x+26,y+60,11,'#417c5d','800');
    txt(nfmt(p.igh,2),x+582,y+51,36,col.dark,'800');
    txt('/5',x+680,y+51,20,col.muted,'600');
    round(x+833,y+19,312,44,10,p.colorSuave||col.soft);
    rect(x+833,y+19,7,44,p.colorPrincipal||col.dark);
    txt('Nivel '+p.nivel+' · '+p.nivelTexto,x+856,y+47,20,col.ink,'750');
  });

  round(54,994,556,91,13,col.bg);round(628,994,598,91,13,col.bg);
  txt('RIESGO DEL RECORRIDO',74,1023,12,col.muted,'800');
  wrap(r.riesgo,74,1056,510,22,col.ink,'750',1);
  txt('AVISOS TÉCNICOS Y DE EXPOSICIÓN',648,1023,12,col.muted,'800');
  wrap(r.avisos?.length?r.avisos.join(' · '):'Sin avisos activados',648,1053,553,16,col.ink,'600',2);
  txt('HERA v1.1 Beta · Método en fase de validación. Evaluación orientativa, no certifica la seguridad de la ruta.',54,1116,13,col.muted,'500');
  txt('Powered by Bull Timing',54,1142,14,col.dark,'750');
  txt('zenodo.org/records/18054228',978,1142,13,col.muted,'550');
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
