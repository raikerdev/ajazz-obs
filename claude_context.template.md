# Contexto del proyecto — <NOMBRE DEL PLUGIN>

> Copiá este archivo a `claude_context.md` y completá lo que está entre `<>`.
> El `.gitignore` ya ignora `claude_context.md`, porque suele terminar con rutas
> y datos de tu máquina.
>
> Este archivo es la fuente de verdad para retomar el proyecto. Está escrito para
> Claude, no para una persona: la idea es que una sesión nueva no vuelva a
> derivar lo que ya se derivó.

## Reglas de trabajo

> Estas son las que quedaron después de un proyecto entero. Borrá las que no te
> sirvan — pero borralas a propósito, no por inercia.

> - No hacer commits, solo aplicar los cambios en el proyecto.
> - Actualizar este archivo al finalizar cada sesión, para que siga siendo cierto.
> - Actualizar el `README.md` cuando cambie algo del uso, y `dev_doc.md` cuando se
>   toquen listeners, clases, la pantalla de configuración o la estructura.
> - **Correr `npm run install-plugin` al terminar cualquier cambio**, sin pedir
>   permiso cada vez. Ojo: eso mata y reinicia el proceso "Stream Dock AJAZZ" real
>   del usuario. Está autorizado **para este proyecto**; no asumir que aplica a
>   otros repos ni a otros contextos.
> - **Al terminar de aplicar cambios, cerrar con un resumen tipo commit message**:
>   una línea de asunto en imperativo (máx ~70 caracteres) y debajo bullets cortos
>   de qué cambió y por qué. Va en la respuesta del chat, no en un archivo.
>   <Decidí en qué idioma: acá el commit message iba en inglés y el resto de la
>   respuesta en español.>
> - **Las mejoras del roadmap se implementan de a UNA**, no varias juntas: el
>   usuario revisa y ajusta cada una antes de pasar a la siguiente.
> - **Regla de desarrollo**: para cualquier duda sobre el protocolo o el SDK
>   (eventos del host, manifest, Property Inspector), consultar el repositorio
>   oficial [MiraboxSpace/StreamDock-Plugin-SDK](https://github.com/MiraboxSpace/StreamDock-Plugin-SDK)
>   antes de asumir o adivinar. Es la referencia del fabricante (Mirabox/HotSpot,
>   el vendor detrás de AJAZZ), más confiable que inferir del SDK de Elgato aunque
>   el protocolo sea muy parecido.

## Objetivo

<Qué hace el plugin, en dos o tres renglones. Qué problema resuelve y para quién.>

Máquina de desarrollo: <Windows 11, ruta del repo>.

## Estado actual (<fecha>)

<Qué anda y qué no, con lo que esté verificado sobre el aparato real marcado como
tal. Distinguir "probado en el dispositivo" de "probado con los arneses" importa
más de lo que parece.>

## Datos del entorno (verificados sobre una instalación real)

Esto sirve para cualquier plugin de Stream Dock; no hace falta re-verificarlo.

- **Software**: "Stream Dock AJAZZ Global", publicado por **HotSpot** (el vendor
  real detrás de la marca AJAZZ/Mirabox).
  `C:\Program Files (x86)\Stream Dock AJAZZ Global\Stream Dock AJAZZ.exe`.
  La carpeta puede decir una versión (`3.10.191.0421`) y el host reportarse a sí
  mismo como otra (`3.10.188.226`) en el `-info` que le pasa al plugin: **usar la
  que reporta** para `Software.MinimumVersion`.
- **Node embebido del host**:
  `C:\Program Files (x86)\Stream Dock AJAZZ Global\node\node20.exe` (69MB).
  **Esto es lo que hace innecesario compilar un `.exe`**: con
  `"Nodejs": {"Version": "20"}` en el manifest y `CodePathWin: plugin/index.js`,
  el host ejecuta el `.js` directamente.
- **Carpeta de datos**: los plugins van en
  `%appdata%\HotSpot\StreamDock\plugins\<uuid>.sdPlugin\` — "plugins" en
  minúscula.
- **Dispositivo de referencia**: `AKP05EV25`, grid `columns:5 rows:3` — 4
  encoders (controller `"Knob"`) y 10 botones (`"Keypad"`).
  <Cambialo por el tuyo si es otro.>
- **Puerto de debug CEF del host**: se lo ha visto en `127.0.0.1:23519`. Varía
  entre reinicios; confirmarlo con `Get-NetTCPConnection` y
  `curl http://127.0.0.1:<puerto>/json/version`.

## Arquitectura

Proceso Node externo, lanzado por el host, que se comunica por WebSocket:

```
Stream Dock AJAZZ (host)  <--ws-->  plugin/index.js  <--?-->  <tu aplicación>
        ^
        |
   PI (webview CEF) — propertyInspector/<accion>/index.html
```

Argumentos con los que el host lanza el plugin (posicionales, tal como los lee
`utils/plugin.js`): `argv[3]`=port, `argv[5]`=pluginUUID, `argv[7]`=registerEvent,
`argv[9]`=info JSON.

**Dispatch del framework oficial**:
`this[data.action.split('.').pop()]?.[data.event]?.(data)`. Es decir, **el último
segmento del UUID tiene que ser el nombre de la propiedad** en el objeto
`plugin`.

## Trampas conocidas (no re-derivar)

Todas verificadas; están explicadas con más detalle en `dev_doc.md`.

- **La PI se conecta con dos nombres.** `utils/action.js` declara
  `connectElgatoStreamDeckSocket`, pero se capturó vía CDP el error exacto
  `ReferenceError: connectMiraBoxSDSocket is not defined`. **Definir los dos.**
- **El Bootstrap vendorizado es 5.1.3**, anterior a `data-bs-theme` (5.3). Poner
  ese atributo **no hace nada**. El tema oscuro va como override propio.
- **JS de la PI en archivo aparte, no inline.** Hubo un falso positivo histórico
  que lo atribuía a CSP (los errores salían como `"Script error." @0:0`); el
  problema real era el nombre de la función de conexión.
- **`$local = true` exige que todo nodo de texto tenga clave** en el archivo de
  idioma, o el recorrido del SDK lo reemplaza literalmente por `undefined`.
- **`$back = true`** y pedirle los datos al plugin por `sendToPlugin` en vez de
  esperar `didReceiveSettings`: ese evento puede no llegar.
- **`<image href>` solo no se ve** en las teclas; hay que emitir también
  `xlink:href` (SVG 1.1).
- **La superficie (tecla o dial) solo llega en `willAppear`**, en
  `payload.controller`. Hay que anotarla por `context`.
- **`npm --prefix <dir> install`** agrega una autodependencia espuria al
  `package.json` del subpaquete. Usar `cd <dir> && npm install`, que es lo que
  hace `scripts/plugin-npm.mjs`.
- **La proporción real del panel del dial no está documentada.** El 200×100 es
  una medición aproximada; `npm run dev:calibrate` existe para cerrarlo con una
  foto.

## Historial de decisiones (no repetir)

<Anotá acá lo que se probó y se descartó, con el motivo. Es la sección que más
tiempo ahorra en la sesión número cinco. Del proyecto original, por ejemplo:>

- **Resolver la configuración por texto libre en el campo "Título"**: funcionaba,
  pero el usuario quiere el título libre para poner lo que sea.
- **Servidor HTTP propio + selector manual de "qué control físico soy"**:
  innecesario, la PI ya sabe su propio `context`/`action` por `inActionInfo`.

## Cómo debuggear esto

- `npm run plugin` — el proceso contra un host simulado, sin tocar el aparato.
- `npm run pi` — la pantalla de configuración en un navegador.
- `npm run faces` — todas las caras de las teclas.
- **Log del plugin**:
  `%appdata%\HotSpot\StreamDock\plugins\<uuid>.sdPlugin\log\<año>.<mes>.<día>.log`.
- **PI en vivo dentro del host**: CDP, ver `dev_doc.md`. Es la técnica que
  destrabó el bug más difícil del proyecto original — usarla en vez de adivinar.

## Documentación oficial (URLs verificadas)

`https://sdk.key123.vip/en/guide/` + `overview` / `get-started` / `terminology` /
`architecture` / `manifest` / `i18n` / `events-received` / `events-sent` /
`registration` / `property-inspector` / `style-guide`. Ejemplos en `/en/example/`.
**Ojo**: la raíz `/en/guide/` sola devuelve 403, hay que pedir una página
concreta.
