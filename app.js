import { calcularHera, esfuerzoAutomatico, CRITERIOS } from './hera.js?v=1.1.6';
import { APPS_SCRIPT_URL } from './config.js?v=1.1.6';

const $ = id => document.getElementById(id);
const form = $('hera-form');
const status = $('status');
const rstatus = $('result-status');
let ultimo = null;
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

// HERA calcula y genera la tarjeta exclusivamente en el navegador.
// El registro estadístico es independiente y no solicita correo electrónico.
const formularioIniciado = Date.now();
function idEvaluacion() {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : 'eval-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 14);
}
async function registrarConsulta(datos) {
  let url;
  try {
    url = new URL(String(APPS_SCRIPT_URL || '').trim());
    if (url.protocol !== 'https:' || url.hostname !== 'script.google.com' ||
        !url.pathname.endsWith('/exec')) throw new Error('URL inválida');
  } catch {
    return false;
  }
  const consulta = {
    tipo: 'HERA_REGISTRO_V11',
    idEvaluacion: idEvaluacion(),
    duracionFormularioMs: Date.now() - formularioIniciado,
    trampa: '',
    datos: Object.fromEntries(
      ['ruta','localizacion','evaluador','distancia','desnivel','duracion',
        'b1','b2','b3','c1','c2','c3'].map(k => [k, datos[k] ?? ''])
    )
  };
  try {
    // POST simple: Apps Script requiere evitar preflight y el navegador no puede
    // leer la respuesta CORS. El guardado solo puede comprobarse en Sheets.
    await fetch(url.href, {
      method:'POST', mode:'no-cors',
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify(consulta), keepalive:true
    });
    return true;
  } catch {
    return false;
  }
}
form.addEventListener('submit', event => {
  event.preventDefault();
  $('submit').disabled = true;
  try {
    const datos = obtenerDatos();
    ultimo = calcularHera(datos);
    mostrarResultado(ultimo);
    $('resultado').hidden = false;
    mensaje('Evaluación calculada. La tarjeta PNG puede descargarse sin conexión.');
    $('resultado').scrollIntoView({ behavior:'smooth', block:'start' });
    // El registro no bloquea la visualización y nunca invoca un servicio de correo.
    registrarConsulta(datos).then(enviado => {
      $('modo').textContent = enviado
        ? 'Cálculo autónomo. Petición de registro enviada; el guardado debe comprobarse en Google Sheets.'
        : 'Cálculo autónomo. No se pudo enviar el registro a Google Sheets.';
    });
  } catch(error) {
    mensaje(error?.message || 'No se pudo calcular la evaluación.', 'error');
  } finally {
    $('submit').disabled = false;
  }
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
    fila.className = 'profile-result';
    fila.style.setProperty('--result-color', p.colorPrincipal);
    fila.style.setProperty('--result-bg', p.colorSuave);

    const nombre = document.createElement('div');
    nombre.className = 'profile-result-name';
    nombre.textContent = p.perfil;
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
    const x=54,y=698+i*91,width=1172,height=81;
    round(x,y,width,height,13,'#f6faf7');
    txt(p.perfil,x+26,y+35,23,col.ink,'750');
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
  form.reset();ultimo=null;$('resultado').hidden=true;
  ['a1','a2','a3'].forEach(id => escribir(`prev-${id}`,'—'));
  mensaje('');mensaje('', '', rstatus);
  window.scrollTo({top:0,behavior:'smooth'});
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
window.HERA_INTERFAZ_INICIADA = true;
