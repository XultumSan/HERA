import assert from 'node:assert/strict';
import { calcularHera, esfuerzoAutomatico, valorDuracion } from '../hera.js';

// Límites de los tres componentes de esfuerzo.
assert.deepEqual(esfuerzoAutomatico(5, 200, 1.99),{a1:1,a2:1,a3:1});
assert.deepEqual(esfuerzoAutomatico(10, 500, 2),{a1:2,a2:2,a3:2});
assert.deepEqual(esfuerzoAutomatico(15, 1000, 4),{a1:3,a2:3,a3:3});
assert.deepEqual(esfuerzoAutomatico(20, 1500, 6),{a1:4,a2:4,a3:4});
assert.deepEqual(esfuerzoAutomatico(20.1, 1501, 8.01),{a1:5,a2:5,a3:5});
assert.deepEqual(esfuerzoAutomatico(5, 200, 8),{a1:1,a2:1,a3:4});

assert.equal(valorDuracion(8),4);
const base = {ruta:'Prueba HERA',localizacion:'Gran Canaria',a1:2,a2:3,duracion:3,perfil:'Deportivo / avanzado',b1:4,b2:3,b3:4,c1:5,c2:4,c3:2};
let r = calcularHera(base);
assert.equal(r.ieSuma,7);assert.equal(r.itSuma,11);assert.equal(r.irSuma,11);
assert.equal(r.ie,2);assert.equal(r.it,4);assert.equal(r.ir,5);
assert.ok(Math.abs(r.igh - 3.4) < 1e-8);assert.equal(r.nivel,3);assert.equal(r.nivelTexto,'Moderada');assert.equal(r.riesgo,'Riesgo elevado');
assert.deepEqual(r.avisos,['Terreno técnico','Continuidad del trazado','Exposición','Accesibilidad / evacuación']);

r = calcularHera({...base,duracion:4.5,b1:4,b2:3,b3:3,c1:2,c2:4,c3:2});
assert.equal(r.ie,2);assert.equal(r.it,4);assert.equal(r.ir,4);assert.ok(Math.abs(r.igh-3.2)<1e-8);
assert.equal(r.nivel,3);assert.equal(r.riesgo,'Riesgo moderado');
assert.throws(()=>calcularHera({...base,b3:0}), /Selecciona/);
assert.throws(()=>calcularHera({...base,a1:''}), /Selecciona/);
assert.equal('distancia' in calcularHera(base), false);
assert.equal('desnivel' in calcularHera(base), false);
console.log('OK: límites IE y cálculos HERA contrastados con casos de la hoja actual.');
