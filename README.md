# HERA · Aplicación web para GitHub Pages

Web autónoma y PWA instalable para evaluar rutas mediante el Método HERA.

## Qué funciona al subir estos archivos

- Formulario responsive con criterios explicativos B1–B3 y C1–C3.
- Selección de A1 y A2 por tramos, sin solicitar valores numéricos de distancia y desnivel; A3 automático a partir de duración.
- Cálculos IE, IT, IR e IGH y nivel según los **valores verificados en la hoja HERA utilizada para el prototipo**.
- Avisos, riesgo global, tarjeta visible y descarga PNG, sin mostrar distancia ni desnivel.
- Funcionamiento sin infraestructura adicional; la interfaz se puede instalar como aplicación en dispositivos compatibles y parte del contenido funciona sin conexión.

**La versión 1.1 requiere actualizar los archivos Code.gs y Bridge.html del proyecto Google Apps Script y crear una nueva versión de la implementación. Hasta hacerlo, la web desactiva el registro y correo para impedir guardar datos numéricos inventados.**

**No registra datos en Google Sheets ni envía correos en modo autónomo.** Esas acciones solo se activan al configurar y comprobar el backend opcional descrito abajo. Los parámetros locales son una instantánea: si cambian los de Google Sheets, hay que actualizar `hera.js`.

## 1. Publicar en GitHub Pages

1. Crea un repositorio nuevo, por ejemplo `hera`, en GitHub.
2. **Descomprime el ZIP** y sube el contenido de esta carpeta **a la raíz** del repositorio (no subas solamente el ZIP).
3. En **Settings → Pages → Build and deployment**, elige **Deploy from a branch**.
4. Selecciona la rama `main`, directorio `/(root)` y guarda.
5. Tu URL tendrá la forma `https://TUUSUARIO.github.io/hera/` (si el repositorio se llama `hera`).

No necesita servidor, npm ni compilación.

## 2. Activar registro en Google Sheets y envío por correo (OPCIONAL, BETA)

**Haz primero una prueba privada.** El conector utiliza HTML Service + `google.script.run` dentro de un iframe y se comunica con la web mediante un canal `postMessage`/`MessageChannel`. Evita depender de respuestas de `fetch` hacia Google Apps Script, que pueden ser bloqueadas por CORS.

1. En [script.google.com](https://script.google.com/) crea un **proyecto nuevo** (no borres ni modifiques los scripts que ya utiliza el sistema actual).
2. Crea un archivo `Code.gs` con el contenido de `backend/Code.gs` y un archivo HTML llamado **`Bridge`** con el contenido de `backend/Bridge.html`.
3. Ve a **Configuración del proyecto → Propiedades de secuencia de comandos**, y añade estas dos propiedades:
   - `SPREADSHEET_ID`: ID de la hoja «Método HERA (respuestas)», obtenido de su URL de Google Sheets.
   - `PARENT_ORIGIN`: origen exacto de GitHub Pages, por ejemplo `https://TUUSUARIO.github.io` **sin `/hera` ni barra final**.
4. Despliega como **Aplicación web**, ejecutada como **tú**. Para una prueba privada puedes limitar el acceso; para usuarios anónimos necesitarías habilitar el acceso correspondiente después de revisar seguridad, privacidad y cuotas.
5. Copia la URL de implementación acabada en `/exec` y pégala entre comillas en la variable `APPS_SCRIPT_URL` de `config.js` del repositorio.
6. Guarda los cambios en GitHub y actualiza la web. Cuando el conector haya establecido el canal aparecerá el mensaje **Conectado a Google Sheets** y el campo de correo opcional.
7. Introduce una ruta de prueba y revisa que aparezca **registrada** en la hoja. Si marcas el envío, comprueba el correo y la columna «Enviado tarjeta».

**Importante:** La integración opcional requiere una prueba real de extremo a extremo desde tu cuenta de Google; no ha sido posible probar aquí permisos, comportamiento de terceros en el navegador ni las cuotas de Apps Script. Nunca publiques claves API, contraseñas ni tokens. Para uso público, añade protección frente a abuso, política de privacidad y controles de datos personales. Un repositorio público hace visibles los códigos fuente y `config.js`.

## 3. Cálculo

- A1: selección de tramo de distancia `≤5`→1; `(5,10]`→2; `(10,15]`→3; `(15,20]`→4; `>20`→5 km, sin guardar km exactos.
- A2: selección de tramo de desnivel `≤200`→1; `(200,500]`→2; `(500,1000]`→3; `(1000,1500]`→4; `>1500`→5 m, sin guardar desnivel exacto.
- A3: movimiento `<2`→1; `[2,4)`→2; `[4,6)`→3; `[6,8]`→4; `>8`→5 h.
- Normalización: sumas `≤5, ≤8, ≤11, ≤13, ≥14` generan niveles `1,2,3,4,5`.
- IT e IR: si cualquier componente vale 4, el índice final es al menos 4; si vale 5, al menos 5.
- Pesos por perfil: Ocasional/Familiar (30/20/50%), Habitual (35/30/35%), Deportivo/Avanzado (40/40/20%).
- Nivel global: IGH `<2`→1, `<3`→2, `<3.5`→3, `<4.3`→4; resto→5.

Los criterios descriptivos B1–B3 y C1–C3 se han copiado de las capturas aportadas por el usuario. En la tabla original de A3, exactamente 8 h corresponde a valor 4.

## 4. Pruebas

Si tienes Node.js: `npm test`. No hay dependencias externas.

En modo autónomo no se guardan ni se transmiten los datos del formulario.
