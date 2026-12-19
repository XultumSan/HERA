# HERA · v1.1 Beta

Herramienta de Evaluación de Rutas y Actividades — aplicación web gratuita, sin necesidad de crear una cuenta. El método está **en fase de validación** y sus resultados son orientativos: **no constituyen una certificación de seguridad**.

Aplicación: https://xultumsan.github.io/HERA/

Publicación del método: https://zenodo.org/records/18054228

**Powered by Bull Timing**

## Novedades metodológicas en v1.1 Beta

Una sola evaluación de los **nueve factores** produce **tres resultados** según el perfil de usuario. No hay selección de perfil destinatario: los tres resultados se calculan y muestran siempre en igualdad de condiciones.

El cálculo de IE, IT e IR, su normalización y el arrastre de factores críticos se realizan una sola vez. Las ponderaciones existentes se conservan:

| Perfil | IE | IT | IR |
| --- | ---: | ---: | ---: |
| Ocasional / familiar | 30 % | 20 % | 50 % |
| Habitual | 35 % | 30 % | 35 % |
| Deportivo / avanzado | 40 % | 40 % | 20 % |

Se mantiene el nivel por IGH: < 2 (nivel 1), de 2 a < 3 (nivel 2), de 3 a < 3,5 (nivel 3), de 3,5 a < 4,3 (nivel 4) y desde 4,3 (nivel 5). **No se han cambiado los umbrales**: son contiguos, sin huecos. Se opera en centésimas enteras para evitar diferencias por redondeo entre los tres perfiles.

A1, A2 y A3 siguen determinados por distancia, desnivel positivo y duración. B1–B3 y C1–C3 mantienen los criterios originales.

## Pantalla y descarga

- Muestra siempre los tres IGH y sus niveles, sin elegir ni destacar un perfil.
- Conserva IE, IT, IR, avisos técnicos y de exposición, riesgo y datos básicos de la ruta.
- La tarjeta descargable en PNG refleja los tres perfiles.
- No se solicita ninguna valoración adicional de los perfiles tras generar los resultados.

## Registro en Google Sheets: compatibilidad

La hoja histórica **Respuestas de formulario 1** conserva intactas las columnas **A:AJ** de versiones anteriores. El nuevo backend, al guardar la primera evaluación v1.1, añade únicamente las columnas **AK:BE**. **No modifica las filas históricas.**

- AK:AN: versión del algoritmo, ID de evaluación, evaluador/alias y columna de compatibilidad para el perfil destinatario (vacía en la interfaz actual).
- AO:AW: IGH, nivel numérico y texto del nivel para **cada uno de los tres perfiles**.
- AX:BE: columnas reservadas por compatibilidad para una posible validación posterior; el frontend actual no solicita ni envía feedback.

Los factores originales A1–C3 y los índices IE/IT/IR siguen en las posiciones históricas. Solo se inserta **una fila por envío de evaluación**, no tres.

En las columnas históricas que antes mostraban un IGH único, este valor se deja vacío para no atribuir arbitrariamente un perfil. Los tres resultados figuran en las nuevas columnas AO:AW.

El evaluador puede usar un nombre o alias opcional. Se genera un ID único para cada evaluación. No se requiere registro de usuario.

## Actualización del conector de Google Apps Script (OBLIGATORIA)

**Importante: publicar el frontend de v1.1 no actualiza automáticamente el Apps Script desplegado en Google.** Hasta actualizar el servidor, la web se mantiene en modo autónomo para evitar enviar datos incompatibles.

1. Abre tu proyecto de Apps Script **HERA API**.
2. Sustituye todo el contenido de **Code.gs** por el de [backend/Code.gs](backend/Code.gs).
3. Sustituye todo el contenido de **Bridge.html** por el de [backend/Bridge.html](backend/Bridge.html).
4. Conserva las propiedades de secuencia de comandos:
   - **SPREADSHEET_ID**: ID de la hoja de HERA.
   - **PARENT_ORIGIN**: https://xultumsan.github.io
5. Guarda. Ve a **Implementar → Gestionar implementaciones → Editar → Versión: Nueva versión → Implementar**. Esto mantiene la URL de /exec actual.
6. Comprueba en la web que aparece «Conectado a Google Sheets · HERA v1.1 Beta».
7. Haz una evaluación de prueba, comprueba los nueve factores, tres IGH y tres niveles en **la misma fila**. Comprueba también el correo, si se habilita.

La web comprueba la versión del puente antes de permitir registro y envío; si detecta una versión antigua, funciona únicamente en modo autónomo.

## Uso público, privacidad y límites

No hay pago ni alta de usuario para realizar cálculos o descargar la tarjeta. El modo autónomo no transmite los datos del formulario al servidor.

El registro de evaluaciones y el correo dependen del servicio Apps Script. Antes de abrirlo a visitas anónimas deben verificarse la protección frente a automatizaciones abusivas, las cuotas de Google, la base jurídica y la información de privacidad para datos personales (alias y correo, si se facilitan). **No pases la configuración de «Solo yo» a acceso público sin esta revisión.**

Los valores guardados permiten contrastar los resultados con la dificultad percibida durante la validación del método, no certificar la seguridad de actividades.

## Comprobaciones

Ejecutar **npm test** desde una copia local con Node.js; los casos incluyen los extremos de esfuerzo, el cálculo de los tres perfiles y 125 combinaciones posibles de IE, IT e IR.

Para cambios metodológicos futuros, no modificar los límites de niveles ni las ponderaciones sin una revisión y aprobación explícitas.

## Ajuste de la interfaz tras la revisión de v1.1 Beta

Se ha suprimido por completo el selector de perfil destinatario del formulario y del panel de resultados. La aplicación calcula siempre los tres perfiles y no establece ningún resultado prioritario. Se ha añadido una barrera para evitar que un error de carga de JavaScript provoque una recarga del formulario sin calcular y un identificador de versión en los recursos estáticos para evitar scripts antiguos en caché.

La versión de interfaz actual no muestra los apartados de selección de perfil destinatario ni contraste con la percepción del evaluador. Se conservan los tres cálculos automáticos y el resto de datos de la ruta.
