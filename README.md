# HERA · v1.1 Beta

Herramienta de Evaluación de Rutas y Actividades: https://xultumsan.github.io/HERA/

Publicación en Zenodo: https://zenodo.org/records/18054228

**Powered by Bull Timing**

La aplicación es gratuita, no exige crear una cuenta y se encuentra en fase de validación. Los resultados son orientativos y **no certifican la seguridad de una actividad**.

## Cálculo y descarga independientes

La evaluación y la tarjeta PNG se generan **en el dispositivo del usuario**. No necesitan Google, conexión a una cuenta ni servicio de correo. No se piden direcciones de correo electrónico y **no existe ninguna función de envío de mensajes**.

Una única evaluación de los nueve factores genera IE, IT e IR normalizados y los tres IGH:

| Perfil | IE | IT | IR |
| --- | ---: | ---: | ---: |
| Ocasional / familiar | 30 % | 20 % | 50 % |
| Habitual | 35 % | 30 % | 35 % |
| Deportivo / avanzado | 40 % | 40 % | 20 % |

Se mantienen sin cambios la normalización, el arrastre de factores críticos y los intervalos de clasificación IGH: [1,2), [2,3), [3,3,5), [3,5,4,3) y [4,3,5]. El perfil destinatario no se selecciona: se muestran los tres.

## Registro complementario en Google Sheets

Después de un cálculo válido, el navegador **intenta** enviar una copia de los datos de la ruta a Google Apps Script mediante POST. No se detiene ni modifica el cálculo si falla. Los campos enviados son: nombre y localización de la ruta, evaluador/alias opcional, distancia, desnivel positivo acumulado, duración, B1–B3 y C1–C3. A1–A3 e IE/IT/IR y los tres IGH se recalculan en el servidor con los parámetros de la hoja.

**No se envía correo, IP, cookie ni identificador de sesión** desde el código de HERA. Se genera un identificador aleatorio distinto por evaluación solo para evitar duplicados. El evaluador/alias es opcional; si se facilita, se registra como tal. Debe mantenerse información de privacidad visible para el uso público.

El navegador no puede leer la respuesta de Apps Script por CORS: puede comunicar que ha enviado una *petición* de registro, pero **no puede asegurar que Google haya guardado la fila**. La prueba definitiva es observarla en la hoja. Si se alcanza una cuota o hay un bloqueo, algunas evaluaciones no se registrarán, aunque la tarjeta seguirá funcionando.

### Compatibilidad histórica

Se conserva la hoja **Respuestas de formulario 1** y no se cambian las filas existentes. Las 36 columnas históricas A:AJ se mantienen (correo B en blanco para registros nuevos). La primera evaluación v1.1 añadirá, cuando sea necesario, las columnas AK:BE:

- AK:AN: versión, ID de evaluación, evaluador/alias y perfil destinatario (vacío).
- AO:AW: IGH, nivel numérico y texto del nivel para los tres perfiles.
- AX:BE: columnas históricamente previstas para validación; quedan vacías porque la interfaz ya no muestra el formulario de contraste.

Se escribe una sola fila por evaluación válida. Los valores antiguos de IGH único quedan vacíos en nuevas filas porque no existe perfil prioritario.

## Configuración de Google Apps Script — paso manual imprescindible

**El código de GitHub no se instala automáticamente en Google Apps Script.** La página y el cálculo ya funcionan, pero no se podrán registrar consultas públicas hasta que la implementación Google tenga esta versión.

1. Abre tu proyecto de Apps Script de HERA desde https://script.google.com/home/projects.
2. En **Code.gs** sustituye **todo** su contenido por el código actualizado de [backend/Code.gs](backend/Code.gs). Este archivo **no tiene** funciones de envío de correo.
3. El archivo antiguo **Bridge.html** ya no se usa y se puede eliminar del proyecto de Apps Script.
4. En **Configuración del proyecto → Propiedades de secuencia de comandos**, conserva **SPREADSHEET_ID** con el ID de la hoja *Método HERA (respuestas)*. **PARENT_ORIGIN** ya no es necesario.
5. Guarda. Ve a **Implementar → Gestionar implementaciones → Editar**, elige **Nueva versión** y selecciona Web App **Ejecutar como: yo**, **Quién tiene acceso: cualquiera (Anyone)**, y pulsa Implementar. El acceso público es imprescindible para registrar las evaluaciones de visitantes sin iniciar sesión; el enlace /exec debe mantenerse.
6. Comprueba en la página HERA que el cálculo/descarga son correctos. Realiza una evaluación de prueba normal (cumplimentando el formulario durante más de 1,5 segundos) y verifica que aparece **una fila nueva en Respuestas de formulario 1** con los nueve factores y los tres IGH. Revisa las ejecuciones en Apps Script si no aparece.

### Medidas de control frente al uso abusivo

La API acepta exclusivamente registros con campos predefinidos y validados. Incorpora un campo trampa, duración mínima del formulario, identificación de solicitudes duplicadas, bloqueo de concurrencia y **cuotas de 120 evaluaciones por hora y 500 por día**. Estas cuotas son límites configurados para el piloto, no límites oficiales de Google; no impiden que una persona maliciosa agote los cupos o los recursos de Apps Script. Para una publicación pública con mucho tráfico conviene añadir verificación antibots del lado del servidor (por ejemplo, Turnstile).

Google Apps Script también aplica cuotas propias que varían según la cuenta. Ningún código público de registro anónimo garantiza que **todas** las peticiones sean registradas.

## Comprobaciones

Las pruebas del método se encuentran en tests/verify.mjs, se ejecutan con npm test y verifican 125 combinaciones de índices, extremos de las escalas y los tres perfiles. No se cambian ponderaciones ni umbrales sin revisión metodológica.
