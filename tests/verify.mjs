import assert from 'node:assert/strict';
import {
  calcularHera, esfuerzoAutomatico, calcularComparativa,
  nivelDesdeIgh, UMBRALES_IGH, VERSION_ALGORITMO
} from '../hera.js';

// Los nueve factores y los límites de esfuerzo no cambian.
assert.deepEqual(esfuerzoAutomatico(5,200,1.99),{a1:1,a2:1,a3:1});
assert.deepEqual(esfuerzoAutomatico(10,500,2),{a1:2,a2:2,a3:2});
assert.deepEqual(esfuerzoAutomatico(15,1000,4),{a1:3,a2:3,a3:3});
assert.deepEqual(esfuerzoAutomatico(20,1500,6),{a1:4,a2:4,a3:4});
assert.deepEqual(esfuerzoAutomatico(20.1,1501,8.01),{a1:5,a2:5,a3:5});
assert.deepEqual(esfuerzoAutomatico(5,200,8),{a1:1,a2:1,a3:4});

// Umbrales de IGH intactos, sin huecos entre intervalos.
assert.deepEqual(UMBRALES_IGH,[2,3,3.5,4.3]);
assert.equal(nivelDesdeIgh(1.99),1);
assert.equal(nivelDesdeIgh(2),2);
assert.equal(nivelDesdeIgh(2.99),2);
assert.equal(nivelDesdeIgh(3),3);
assert.equal(nivelDesdeIgh(3.49),3);
assert.equal(nivelDesdeIgh(3.5),4);
assert.equal(nivelDesdeIgh(4.29),4);
assert.equal(nivelDesdeIgh(4.3),5);
assert.equal(nivelDesdeIgh(5),5);

const base = {
  ruta:'Prueba HERA',localizacion:'Gran Canaria',evaluador:'Técnico de prueba',
  distancia:7,desnivel:700,duracion:3,
  b1:4,b2:3,b3:4,c1:5,c2:4,c3:2
};
let r=calcularHera(base);
assert.equal(r.ieSuma,7);
assert.equal(r.itSuma,11);
assert.equal(r.irSuma,11);
assert.equal(r.ie,2);
assert.equal(r.it,4);
assert.equal(r.ir,5);
assert.equal(r.versionAlgoritmo,VERSION_ALGORITMO);
assert.equal(r.perfilDestinatario,'');
assert.equal(r.igh,null);
assert.equal(r.resultadosPerfiles.length,3);
assert.deepEqual(r.resultadosPerfiles.map(p=>p.igh),[3.9,3.65,3.4]);
assert.deepEqual(r.resultadosPerfiles.map(p=>p.nivel),[4,4,3]);
assert.deepEqual(r.resultadosPerfiles.map(p=>p.destacado),[false,false,false]);
assert.equal(r.riesgo,'Riesgo elevado');
assert.deepEqual(r.avisos,[
  'Terreno técnico','Continuidad del trazado','Exposición','Accesibilidad / evacuación'
]);

r=calcularHera({...base,perfilDestinatario:'Deportivo / avanzado'});
assert.deepEqual(r.resultadosPerfiles.map(p=>p.destacado),[false,false,true]);
assert.equal(r.igh,3.4);
assert.equal(r.nivel,3);

r=calcularHera({...base,duracion:4.5,b1:4,b2:3,b3:3,c1:2,c2:4,c3:2});
assert.equal(r.ie,2);
assert.equal(r.it,4);
assert.equal(r.ir,4);
assert.deepEqual(r.resultadosPerfiles.map(p=>p.igh),[3.4,3.3,3.2]);
assert.deepEqual(r.resultadosPerfiles.map(p=>p.nivel),[3,3,3]);
assert.equal(r.riesgo,'Riesgo moderado');

// Las 125 combinaciones posibles de IE, IT e IR producen 3 perfiles sin huecos.
for(let ie=1;ie<=5;ie++) {
  for(let it=1;it<=5;it++) {
    for(let ir=1;ir<=5;ir++) {
      const perfiles=calcularComparativa(ie,it,ir);
      assert.equal(perfiles.length,3);
      for(const p of perfiles) {
        assert.ok(p.igh>=1&&p.igh<=5);
        assert.equal(p.nivel,nivelDesdeIgh(p.igh));
      }
    }
  }
}

assert.throws(()=>calcularHera({...base,b3:0}), /Selecciona/);
assert.throws(()=>calcularHera({...base,perfilDestinatario:'Inexistente'}), /perfil destinatario/);
assert.throws(()=>calcularComparativa(0,3,3), /entre 1 y 5/);
console.log('OK: HERA v1.1 Beta — nueve factores, tres IGH, niveles y umbrales.');
