# Documentación técnica

Cómo funciona un plugin de Stream Dock, a nivel de código. Para arrancar un
proyecto desde acá, [README.md](README.md); para publicarlo,
[RELEASE.md](RELEASE.md).

Si es la primera vez que tocás esto, empezá por el [glosario](#glosario). Es el
paso que más tiempo ahorra: la mitad de la documentación oficial se vuelve legible
después de saber qué es un `context`.

## Glosario

Vocabulario del SDK de StreamDock, en castellano llano. No están los términos
generales de programación, solo los que significan algo particular acá.

### El aparato y la aplicación

**Stream Dock** — el aparato físico y también la aplicación de escritorio que lo
maneja. Cuando la documentación dice *el host*, se refiere a la aplicación: es la
que arranca los plugins, les manda los eventos de las teclas y les abre la
pantalla de configuración.

**Tecla / key** — cada uno de los botones cuadrados con pantallita.

**Dial / encoder** — cada una de las perillas que giran **y** se pueden apretar.
Girar y apretar son eventos distintos.

**Tick / detente** — un "click" del dial. Al girar, el host no te dice el ángulo,
te dice cuántos ticks se movió y para qué lado (`+3` = tres clicks a la derecha).
Si girás rápido te llegan varios ticks en un solo evento, así que hay que
multiplicar, no asumir uno.

**Canvas / lienzo** — la grilla de teclas que ves en la aplicación, donde
arrastrás las acciones. Su tamaño depende del dispositivo.

**Escena / perfil** — un juego guardado de qué acción está en cada tecla.

**Lista de plugins** — la barra lateral de la aplicación con todos los plugins
instalados y sus acciones. Ahí es donde se ve el icono de tu categoría, y por eso
importa que se lea a 48px.

### Las piezas de un plugin

**Plugin** — un paquete que agrega funciones a la aplicación. Es literalmente una
carpeta con un nombre que termina en `.sdPlugin`, copiada dentro de la carpeta de
plugins del Stream Dock.

**`.sdPlugin`** — el sufijo obligatorio de esa carpeta. Lo de adelante es el
identificador único del plugin, en formato de dominio al revés.

**`manifest.json`** — la ficha del plugin. Declara cómo se llama, qué acciones
trae, qué iconos usa, qué programa ejecutar y qué versión mínima de la aplicación
necesita. **Si algo no está acá, para la aplicación no existe.**

**Acción** — cada cosa que el usuario puede arrastrar a una tecla o a un dial.
Ojo con la ambigüedad: en el código, "acción" es tanto el tipo (la plantilla)
como el objeto `Actions` que la implementa.

**Categoría** — el grupo bajo el que aparecen tus acciones en la lista lateral.
Si no ponés ninguna, caen en "Custom".

**UUID de la acción** — el identificador de cada acción:
`com.tunombre.tuplugin.counter`. **Importante en este SDK**: el framework reparte
los eventos usando el **último pedacito** del UUID (`counter`), así que ese
pedacito tiene que ser igual al nombre de la propiedad en el código
(`plugin.counter`). Si no coinciden, no pasa nada y no hay error.

**Instancia** — una copia concreta de una acción puesta en una tecla concreta. Si
ponés la misma acción en tres teclas, hay una acción y tres instancias, cada una
con su propia configuración.

**`context`** — el código que identifica a una instancia. Es el "a quién" de
todo: cuando querés cambiarle el icono a una tecla, le mandás su `context`. Te
llega en cada evento; no lo inventás vos.

**Controller** — qué clase de control acepta una acción. Dos valores: `"Keypad"`
(teclas) y `"Knob"` (diales). Se declara en el manifest y define dónde te deja
soltarla el usuario. Ojo: en el SDK original de Elgato esto se llama `"Encoder"`;
acá es `"Knob"`.

**Estado / state** — las "caras" que puede mostrar una acción. Se declaran en el
manifest como una lista, se numeran desde 0, y el código elige cuál se ve con
`setState`. Si dibujás la tecla vos con `setImage`, probablemente te alcance con
un solo estado.

**`DisableAutomaticStates`** — puesto en `true`, le dice a la aplicación "no
cambies el estado vos sola cuando aprieten la tecla, yo lo manejo". Sin esto, la
aplicación alterna las caras por su cuenta y se desincroniza de la realidad.

**Título** — el texto que el usuario puede escribirle encima a una tecla. Lo
maneja la aplicación; el plugin puede pisarlo con `setTitle`. Conviene no hacerlo
sin motivo: es del usuario.

### La pantalla de configuración

**Property Inspector (PI)** — la pantalla de configuración que aparece cuando
seleccionás una tecla. Es una página web común (HTML + CSS + JavaScript) que la
aplicación abre en un navegador embebido.

**Chrome del host** — la parte de arriba de ese panel (el icono, el campo
"Título", el nombre de la acción, el tacho de basura) **no es tuya**: la dibuja
la aplicación igual para todos los plugins. Vos solo controlás lo que va debajo.

**`sdpi`** — abreviatura de *Stream Deck Property Inspector*. Aparece como
prefijo en clases de CSS (`sdpi-wrapper`) y en un `sdpi.css` que traen otros
templates del SDK. Este usa Bootstrap en lugar de `sdpi.css`, pero mantiene la
clase `sdpi-wrapper` como contenedor por convención.

**Settings** — la configuración guardada de **una instancia**. La guarda la
aplicación, sobrevive a reinicios y viene incluida en casi todos los eventos.

**Global Settings** — configuración de **todo el plugin**, compartida por todas
las instancias (por ejemplo, una clave de API).

### Cómo se hablan las partes

**Evento** — cada mensaje que se mandan la aplicación y el plugin. Van en JSON
por un WebSocket. Se dividen en *recibidos* (la aplicación te avisa algo) y
*enviados* (vos le pedís algo).

**`registerEvent` / registro** — el saludo inicial. La aplicación arranca tu
proceso pasándole un puerto y un código; vos te conectás y mandás ese código para
identificarte. Hasta que no lo hacés, no existís para la aplicación.

**`willAppear` / `willDisappear`** — "esta instancia se volvió visible / dejó de
verse". Pasa al abrir la aplicación, al cambiar de escena o al arrastrar la
acción. Es el momento de pintar el estado inicial correcto — y **el único evento
que te dice si la instancia está en una tecla o en un dial**.

**`keyDown` / `keyUp`** — apretaron y soltaron una tecla. Se suele actuar en
`keyUp` para que se pueda cancelar arrastrando el dedo.

**`dialRotate` / `dialDown` / `dialUp`** — giraron el dial, lo apretaron, lo
soltaron. `dialRotate` trae los ticks, y en algunos dispositivos también un
`pressed` que dice si estaba apretado mientras girabas.

**`didReceiveSettings`** — "la configuración de esta instancia cambió". Llega,
por ejemplo, cuando el usuario elige otra cosa en la pantalla de configuración.

**`sendToPlugin`** — mensaje de la pantalla de configuración **hacia** el proceso
del plugin. El contenido lo inventás vos.

**`sendToPropertyInspector`** — el camino de vuelta, del plugin hacia la
pantalla.

**`propertyInspectorDidAppear` / `DidDisappear`** — "el usuario abrió / cerró la
pantalla de configuración". Sirve para saber si hay alguien escuchando.

**`setState`, `setTitle`, `setImage`** — pintarle a una tecla la cara, el texto o
una imagen propia (un SVG o un PNG, como data URI).

**`showAlert` / `showOk`** — hacerle parpadear a la tecla una cruz o un tilde. Es
la forma estándar de decir "falló" o "listo" sin abrir ninguna ventana.

### Cosas del build

**`SDKVersion`** — la versión del formato de plugin que declarás en el manifest.
Acá `1`, probado y funcionando.

**`CodePathWin`** — qué archivo ejecuta la aplicación al arrancar tu plugin, en
Windows. Acá apunta a `plugin/index.js`.

**`Nodejs: {Version: "20"}`** — le dice a la aplicación "corré ese archivo con el
Node que traés incorporado". **Es lo que ahorra tener que compilar un `.exe`.**

**Bundle / `ncc`** — juntar tu código y todas sus dependencias en un solo archivo
`.js`. Sin esto habría que copiar `node_modules` entero dentro del plugin.

**CDP (Chrome DevTools Protocol)** — el mismo mecanismo con el que las DevTools
de Chrome inspeccionan una página. La aplicación Stream Dock lo deja abierto, así
que se puede espiar la pantalla de configuración en vivo (ver
[Diagnóstico](#diagnóstico)).

## Panorama

El plugin es un **proceso Node externo** que habla con el host por un WebSocket:

```
┌──────────────────────┐   ws (protocolo StreamDock)   ┌─────────────────┐
│ Stream Dock AJAZZ    │ ◄───────────────────────────► │ plugin/index.js │
│ (host, node20.exe)   │                               │                 │
└──────────┬───────────┘                               └─────────────────┘
           │ abre el webview
           ▼
┌────────────────────────────────┐
│ propertyInspector/<accion>/    │
│ index.html + index.js          │
└────────────────────────────────┘
```

El host trae su propio Node (`node20.exe`), así que el manifest declara
`"Nodejs": {"Version": "20"}` y `CodePathWin: plugin/index.js`: **no se compila
ningún ejecutable**, se publica un bundle de unos 170KB.

Si tu plugin habla con otra aplicación, el proceso se convierte en un puente
entre dos sockets. Que sea un proceso externo y no una página dentro del host es
lo que te deja leer archivos, abrir sockets y todo lo demás.

### Por qué este template del SDK

El [SDK oficial](https://github.com/MiraboxSpace/StreamDock-Plugin-SDK) trae
varios. `SDNodeJsSDKV2` es el elegido acá:

| Template | Modelo de ejecución | Cuándo conviene |
|---|---|---|
| `SDJavaScriptSDK` | Corre **dentro** del CEF del host | Nunca, si necesitás disco, sockets o procesos |
| `SDVueSDK` | Igual, con Vite/Tailwind arriba | Igual, y con más toolchain |
| `SDPythonSDK` | Proceso externo, vía PyInstaller | Si tu lógica ya es Python |
| `SDNodeJsSDKV2` | Proceso externo, sin `.exe` | **El caso general** |

Se descarta `SDNodeJsSDK` (V1): empaqueta su propio `plugin/app.exe` y no trae ni
la pantalla con Bootstrap ni i18n.

## El framework del host (`plugin/utils/plugin.js`)

Viene tal cual del SDK oficial. **No editarlo**: mantenerlo intacto hace trivial
actualizarlo cuando Mirabox publique una versión nueva.

Exporta `Plugins`, `Actions`, `EventEmitter` y `log` (log4js).

### `Plugins`

Singleton. Abre el WebSocket al host y se registra usando los argumentos con los
que lo lanzaron, que son **posicionales**:

| Argumento | Qué es |
|---|---|
| `argv[3]` | puerto |
| `argv[5]` | pluginUUID |
| `argv[7]` | registerEvent |
| `argv[9]` | JSON de `info` (idioma, dispositivos, versión del host) |

De ahí sale `Plugins.language`, que es lo que usa `i18n.js`.

Los métodos que vas a usar: `setImage(context, dataUri)`, `setTitle`,
`setState(context, n)`, `setSettings(context, payload)`, `showAlert(context)`,
`showOk(context)`, `sendToPropertyInspector(payload)`, `openUrl(url)`,
`getGlobalSettings()` / `setGlobalSettings(payload)`.

### `Actions` y el dispatch

Esta es **la parte que hay que entender antes de escribir nada**. El framework
reparte cada mensaje así:

```js
this[data.action.split('.').pop()]?.[data.event]?.(data)
```

O sea: toma el último segmento del UUID de la acción y busca una propiedad con
ese nombre en el objeto `Plugins`. `com.example.demo.counter` → `plugin.counter`.

```js
plugin.counter = new Actions({ /* … */ });
```

`Actions` intercepta cuatro eventos para llevar la contabilidad y después llama a
tu versión con guión bajo adelante:

| El framework maneja | Te llama a vos | Qué hace en el medio |
|---|---|---|
| `willAppear` | `_willAppear` | Guarda `this.data[context]` = default + settings |
| `didReceiveSettings` | `_didReceiveSettings` | Actualiza `this.data[context]` |
| `willDisappear` | `_willDisappear` | Borra `this.data[context]` **después** de llamarte |
| `propertyInspectorDidAppear` | `_propertyInspectorDidAppear` | Anota cuál es la PI abierta |

Todos los demás (`keyUp`, `dialRotate`, `sendToPlugin`…) los declarás con el
nombre pelado.

**`this.data[context]`** es la configuración vigente de esa instancia. El payload
del evento también la trae; el patrón seguro es
`payload?.settings || this.data[context]`.

## La pantalla de configuración

Es una página web que el host abre en un webview. `propertyInspector/utils/` trae
el framework oficial (`action.js`, `common.js`) y Bootstrap vendorizado. **No
editar esos tres.**

### El contrato

Tu `index.js` declara cuatro cosas que `action.js` lee por nombre global:

| Variable | Qué hace |
|---|---|
| `$local` | `true` enciende la traducción automática del markup estático. Exige que **todo** nodo de texto tenga clave |
| `$back` | `true` = vos decidís cuándo se ve el formulario. Con `false`, `action.js` lo muestra recién cuando llega `didReceiveSettings` |
| `$dom` | Tus elementos, buscados una vez |
| `$propEvent` | Los handlers de los eventos que llegan del host |

Y usás `$websocket.saveData(payload)` para guardar — es el helper oficial, hace
`setSettings` con debounce.

### Cinco cosas que ya costaron caro

**1. El host llama a la función de conexión con dos nombres distintos.**
`action.js` declara `connectElgatoStreamDeckSocket`, pero se capturó en vivo el
error `ReferenceError: connectMiraBoxSDSocket is not defined`. **Definí los dos.**
Cuesta una línea.

**2. No dependas de que llegue `didReceiveSettings`.** El patrón que funciona es
un solo round-trip por iniciativa propia: la pantalla manda
`sendToPlugin {type:'getConfig'}` apenas el socket está abierto, y el plugin
contesta con todo lo que hace falta para dibujarla. El handler de
`didReceiveSettings` igual existe, por si llega.

**3. Envolvé la función de conexión si el layout depende de qué acción es.**
`action.js` deja `$action` puesto **antes** de abrir el socket, así que dentro
del wrapper ya sabés qué acción sos. Si en cambio esperás la primera respuesta
del plugin, los campos quedan escondidos cuando el plugin tarda o no contesta.

**4. `change`, no `input`.** Con `input`, escribir "15" en un número guarda "1"
en el camino.

**5. Los settings del host pueden traer 0.** `settings.step ?? 1` y no
`settings.step || 1`: con `||`, un 0 legítimo se convierte en otra cosa.

### Estilos

El SDK vendoriza **Bootstrap 5.1.3**, anterior a `data-bs-theme` (5.3). Poner ese
atributo **no hace nada** — los selects quedan blancos sobre el panel oscuro.
Todo el tema oscuro va como override en el `<style>` del html.

El estilo de la casa está escrito como comentario dentro de
`propertyInspector/sceneSwitch/index.html`, y cualquier control que agregues
después debería respetarlo para no desentonar:

```
panel   #2d2d2d   field    #3d3d3d   (el campo va más claro que el panel)
border  #4a4a4a   focused  #7a7a7a
text    #dee2e6   labels   #ffffff a 12px
radius  4px       padding  5px 10px  font 12px
```

Dos detalles que ya se pagaron: la flecha del `<select>` es un SVG inline porque
la de Bootstrap es oscura sobre claro, y **hay que declarar el `:focus`** o el
campo salta al casi-negro de Bootstrap al hacerle click.

## Idiomas

**Todo el texto fuente está en inglés**, y cada archivo de idioma lo mapea. Se
traduce por **tres** caminos distintos, y hay que conocer los tres:

| qué | cómo |
|---|---|
| El markup estático de la pantalla | Lo hace el SDK: con `$local = true`, `utils/action.js` baja `../../<idioma>.json` y recorre los nodos de texto reemplazándolos |
| Lo que la pantalla arma en runtime | La función `t()` de la pantalla, porque el recorrido del SDK pasa una sola vez |
| **El texto dibujado en las teclas** | `plugin/i18n.js`, del lado del proceso. El idioma sale de `Plugins.language` |

El manifest va **en inglés a propósito**: es el texto que se usa cuando no hay
archivo de idioma que coincida, así que es lo que ve alguien con el sistema en
alemán.

`plugin/render/keyFace.js` **no contiene texto traducible**: quien lo llama le
pasa las cadenas ya resueltas. Así el renderer se puede recargar en caliente sin
arrastrar el módulo de idiomas.

**Dos trampas:**

1. **El recorrido del SDK escribe `undefined`** cuando no encuentra una clave.
   Por eso *cada* nodo de texto necesita entrada en `Localization`, y por eso no
   hay que agregar archivos de idioma con el bloque vacío: sería peor que no
   tenerlos. `t()`, en cambio, **cae al inglés**.
2. **`t` no puede sombrearse.** Un `.filter(t => …)` tapa la función dentro de
   ese callback. Nombrá `item` a las variables de iteración.

### Agregar un idioma

1. **`<idioma>.json`** en la raíz del plugin, con el nombre tal como lo escribe
   el host. Los plugins oficiales de Mirabox usan `de`, `en`, `es`, `fr`, `it`,
   `ja`, `ko`, `pl`, `pt`, `ru` y `zh_CN` — copiá esa forma. Copiá `en.json`
   entero y traducí los valores; el bloque `Localization` tiene que quedar con
   **exactamente** las mismas claves.
2. **`plugin/i18n.js`**: agregá la entrada a `STRINGS`. `resolve()` tolera las
   variantes que puede informar el host: `zh_CN`, `zh-CN` y `zh` pegan todas
   contra la misma tabla.
3. **`scripts/package.mjs`**: sumalo a `SHIPS`. Si no lo hacés, `npm run package`
   falla diciendo que el idioma existe pero no está en la lista de envío, y de
   paso compara las claves contra `en.json` — que es la verificación que atrapa
   el `undefined` **antes** de subir el paquete.

Para probarlo sin cambiar nada de la máquina: `npm run pi` acepta `&lang=`.

## El dibujo de las teclas

Una tecla puede mostrar mucho más que un icono fijo: `setImage` acepta un data
URI, así que se le manda un SVG generado en el momento con el estado real. Eso es
`plugin/render/keyFace.js`.

**Dos superficies, dos lienzos.** Una tecla es cuadrada (144×144 acá) y la franja
sobre un dial es más o menos 2:1 (200×100). Mandarle un cuadrado al dial lo
estira. La superficie **solo se sabe en `willAppear`**, en `payload.controller`,
así que hay que anotarla por `context`.

⚠️ **La proporción real del panel del dial no está documentada en ningún lado.**
El 2:1 es una medición aproximada. Si tu dibujo se ve estirado, `npm run
dev:calibrate` pone en cada tecla un círculo dentro de un cuadrado: sacale una
foto al aparato, medí el círculo, y la deformación te da la proporción.

Tres cosas que costaron encontrarse:

- **`<image href>` solo no se ve.** Los renderers SVG 1.1 necesitan
  `xlink:href`. Hay que emitir los dos.
- **El data URI hay que percent-encodearlo.** Un `#` crudo trunca la URI en el
  fragmento, y los nombres con acentos rompen.
- **`approxWidth()` miente con el chino.** Estima 0.52 em por carácter y un
  glifo chino ocupa cerca de 1 em.

## Iconos

`scripts/gen-icons.mjs` los dibuja sin dependencias: un escritor de PNG
(CRC32 + chunks + `deflateSync`) y un rasterizador que evalúa funciones de
cobertura sobre el cuadrado unitario con supersampling 4×4 (de ahí el
antialiasing). Cada icono es una lista ordenada de capas `[color, dentro?, alfa]`
compuestas source-over. Un color puede ser una **función de la posición**, que es
como se hacen los degradados.

Tamaños: `plugin` 128, `category` 48, iconos de acción 72, todos con su `@2x`.

La marca del plugin sale de `mark()`, y el script la dibuja tres veces: 48px para
la categoría, 128px para el plugin y 480px para el avatar de la tienda. Es la
misma definición las tres veces: no hay un archivo de arte suelto que se pueda
quedar viejo.

**El glifo de `mark()` es una apertura de cámara de tres aspas** — el mismo
lenguaje visual que usa el logo real de OBS (círculo con tres aspas curvas,
tipo iris) para decir "esto es una herramienta de cámara/grabación". No es una
copia: acá van tres triángulos barridos en sentido horario (`triangle()` +
`polar()`, nuevos en este script) sobre el degradado propio del plugin
(`INDIGO`→`DEEP`), con un punto central en el teal de la marca en vez del
círculo negro liso de OBS. La idea es que se lea como "funciona con OBS", no
como el ícono de OBS.

El ícono de cada acción va aparte y **tiene que representar lo que la acción
hace**, no ser un glifo abstracto — el de `sceneSwitch` es literalmente una
pantalla con un botón de play. Es un único ícono fijo (`static/sceneSwitch.png`):
la tecla en sí no lo usa para nada dinámico, porque la dibuja ella misma (ver
abajo) — es solo el glifo de la lista de acciones y el valor por defecto antes
del primer `setImage`.

### Por qué `sceneSwitch` dibuja su propia cara (y no usa íconos personalizados)

Se evaluaron otros dos diseños para esto en una sesión de trabajo, buscando
que el usuario pudiera asignarle un ícono propio a la tecla. Ninguno quedó:
`setImage` en cada repintado pisaba cualquier ícono que el usuario asignara a
mano desde el Stream Dock; la alternativa con dos `States` nativos (sin
`setImage`) sí dejaba asignar un ícono por estado, pero solo con un truco nada
obvio (forzar la tecla a cada estado antes de asignar) y el usuario decidió
que no valía la complejidad. **Se volvió a como estaba al principio a
propósito, para no complicar más esto** — si en algún momento se quiere
retomar la personalización de ícono, el diseño con dos `States` ya se probó y
funciona (ver el historial de git / `claude_context.md`), pero no es lo que
hay hoy.

Lo que hay:

- `plugin/index.js`, función `paintScene()`: llama `setImage(context, ...)` en
  cada `willAppear` y en cada cambio de estado de OBS, con
  `render.sceneKeyFace()` (o `render.unconfiguredFace()` si no hay escena
  elegida).
- `render.sceneKeyFace()` (`plugin/render/keyFace.js`) dibuja una tarjeta: el
  texto centrado (ver "Título nativo" abajo — el nombre de la escena o nada,
  según corresponda), envuelto en hasta 3 líneas (`wrapLines()`, primitiva
  genérica), gris cuando no está al aire, **verde con recuadro** cuando sí —
  más un punto de estado en la esquina (apagado si OBS no está conectado).
- El manifest declara un solo `State` (`DisableAutomaticStates: true`, aunque
  con un solo estado no cambia nada en la práctica — se dejó así por si en
  algún momento hace falta más de uno).

### Título nativo, si lo hay

El usuario puede escribirle un título a la tecla desde el campo nativo del
Stream Dock (el que dibuja el chrome del host, arriba de cada pantalla de
configuración — `UserTitleEnabled: true` en el manifest). Cuando hay uno, se
muestra **ese** título en vez del nombre de la escena; si está vacío, se
muestra el nombre de la escena.

⚠️ **El SDK no tiene forma de preguntarle al host cuál es el título actual.**
Se revisó a fondo antes de asumir nada: ni `willAppear`, ni `didReceiveSettings`,
ni `keyUp` traen un campo `title` en el payload (confirmado contra el JSON de
ejemplo de la documentación oficial), y entre los eventos que el plugin puede
mandar (`setSettings`, `getSettings`, `setTitle`, etc.) no hay ningún
`getTitle`. El único evento que menciona el título es `titleParametersDidChange`,
y **solo se dispara cuando el usuario lo edita** — nunca al aparecer la tecla.

La solución: cada vez que llega `titleParametersDidChange`, el plugin guarda
el título en la propia configuración de la acción (`settings.cachedTitle`, vía
`plugin.setSettings()`) y repinta. Como `willAppear` sí lee `settings`, el
título cacheado sobrevive un reinicio del plugin — a diferencia de depender
del evento solo, que se perdería cada vez que el proceso arranca de nuevo.

**Límite que queda, y no tiene arreglo**: si una tecla ya tenía un título
puesto *antes* de que el plugin empezara a cachearlo, no hay forma de
recuperarlo — el plugin no se entera hasta que el usuario lo vuelva a tocar
(reescribir el mismo texto alcanza, dispara el evento igual).

**Por qué la tarjeta queda en blanco cuando hay título**: `sceneKeyFace()`
recibe `text: ''` en ese caso (`plugin/index.js`, función `paintScene()`) y no
dibuja nada en el medio — el título en sí lo pinta el host, como overlay
nativo encima de la imagen, independientemente de lo que el plugin dibuje.
Dibujar el nombre de la escena ahí *también* mostraría las dos cosas
superpuestas.

⚠️ **No verificado en el aparato si esto evita el doble texto de verdad.**
La documentación de Elgato dice que un título puesto a mano por el usuario
tiene prioridad sobre cualquier cosa que el plugin dibuje — en teoría no
debería hacer falta ni dejar la tarjeta en blanco, el título del host ya
gana solo. Se dejó la tarjeta en blanco de todos modos, por las dudas y
porque no cuesta nada. Si en el aparato se ve texto duplicado o el título no
aparece, es el próximo lugar para mirar.

Hay **dos desvíos deliberados** respecto del
[Style Guide](https://sdk.key123.vip/en/guide/style-guide.html) oficial:

- Pide iconos de acción de **40×40**; acá son de 72. El archivo se reusa como
  cara de la tecla (`States[].Image`) y 40px se ve pixelado ahí.
- Pide **un solo color sobre fondo transparente**; acá llevan una placa oscura
  detrás. Un glifo blanco sobre transparente se ve bien en la tecla negra del
  aparato, pero **desaparece** en la lista de acciones de la aplicación.

Vale decidir de antemano si preferís cumplir la guía desde el arranque, por si la
revisión de la tienda lo objeta.

## OBS: conexión automática

`plugin/obs.js` es lo que habla con OBS. No hay pantalla para poner IP, puerto ni
contraseña del websocket — el módulo los lee solo, como hace el plugin nativo de
Elgato.

**Cómo funciona**: `obs-websocket` (el que trae OBS 28+ integrado, sin instalar
nada aparte) escribe su propio puerto y contraseña en un archivo local apenas
arranca:

```
%APPDATA%\obs-studio\plugin_config\obs-websocket\config.json
```

Claves relevantes: `server_port`, `auth_required`, `server_password` (texto
plano). `plugin/obs.js` relee este archivo en cada intento de conexión — así
agarra un puerto o contraseña que cambiaron sin que haga falta reiniciar el
plugin — y se conecta a `ws://127.0.0.1:<puerto>` con
[`obs-websocket-js`](https://github.com/obs-websocket-community-projects/obs-websocket-js).

⚠️ **Esta ruta no está documentada públicamente por OBS**, se verificó leyendo el
código fuente de `obs-websocket` (`Config.cpp`, que arma la ruta con
`obs_module_config_path("config.json")`) y la implementación de
`obs_module_get_config_path` en `libobs`. Si una versión futura de OBS la mueve,
`CONFIG_PATH` en `plugin/obs.js` es el único lugar que hay que tocar.

**Por qué funciona sin pedir nada**: el Stream Dock y OBS corren en la misma PC
en el uso normal (streaming), así que el plugin nunca necesita salir a la red a
buscar la IP — siempre es `127.0.0.1`. Si OBS estuviera en otra máquina esto no
alcanzaría, pero ese no es el caso de uso que este plugin cubre.

**Reconexión**: si OBS está cerrado, o se cierra durante la sesión, `Obs`
reintenta solo cada 5 segundos (`RETRY_MS`), sin tirar el proceso del plugin ni
llenar el log de una línea por intento — solo loguea una vez por racha de
fallos, y otra vez cuando conecta.

**Estado que expone** (leído directamente por `plugin/index.js`, no hay getters):
`obs.connected`, `obs.sceneNames` (nombres, no objetos — ver la nota del
reverse abajo) y `obs.currentScene`. Eventos: `connect`, `disconnect`, `scenes`,
`sceneChange`.

⚠️ **`GetSceneList` devuelve las escenas en el orden opuesto al panel de OBS**
(por diseño — índice 0 es la de más abajo — ver
[obsproject/obs-websocket#1034](https://github.com/obsproject/obs-websocket/issues/1034)).
`obs.js` hace `.reverse()` en las dos rutas donde llegan escenas
(`GetSceneList` y el evento `SceneListChanged`) para que la lista se vea en el
mismo orden que en OBS. Si algún día se agrega otra llamada que devuelva
escenas, necesita el mismo `.reverse()`.

**Probarlo sin el aparato**: `npm run pi` conecta contra la OBS real de la
máquina (no hay datos de mentira acá, ver el comentario en `reply()` de
`pi-harness.mjs`), así que abrir la pantalla de "Scene" ya muestra las escenas
reales. `npm run plugin -- --action=sceneSwitch` prueba la acción completa —
`willAppear`, `keyUp` contra OBS de verdad si está corriendo, `didReceiveSettings`.

## OBS: mutear y controlar volumen

Dos acciones más sobre la misma `Obs` de `plugin/obs.js`: `muteToggle` (tecla)
y `volumeControl` (dial/`"Knob"`). Las dos apuntan a una **fuente de audio**
(un `input` del protocolo de OBS — lo que OBS llama "Fuentes" en su panel, no
solo micrófonos: cualquier fuente con volumen sirve), elegida en su propia
pantalla de configuración igual que `sceneSwitch` elige una escena.

**No se pide el mute/volumen de todas las fuentes por adelantado.** A
diferencia de `sceneNames`/`currentScene`, que sí se traen enteros al conectar
porque son pocos y todos importan, `Obs` solo sabe el estado de una fuente
puntual cuando alguna tecla o dial realmente la referencia
(`obs.refreshInputState(inputName)`, llamado desde `ensureAudioKnown()` en
`plugin/index.js`). Hasta que esa consulta contesta, la tecla/dial se pinta
como si OBS no estuviera conectado — nunca como "no está muteado" a ciegas.

⚠️ **Un intento fallido de esto entró en un loop infinito de repintado**, y
vale la pena entender por qué para no repetirlo. El diseño original hacía que
la propia función de pintado (`paintMute`/`paintVolume`) disparara el fetch y
se re-llamara a sí misma cuando terminaba:

```js
// NO: esto entra en loop si el fetch nunca se resuelve en "known" —
// por ejemplo, una fuente que no existe falla siempre de la misma forma.
function paintMute(context, settings) {
    if (!known) obs.refreshInputState(inputName).then(() => paintMute(context, settings));
    /* ...dibuja... */
}
```

Con una fuente inexistente (o mientras OBS tarda), el fetch falla rápido, la
promesa se resuelve igual (falló, pero resolvió) y el `.then()` vuelve a
llamar a `paintMute`, que vuelve a ver `!known` y vuelve a pedir el fetch — un
loop de microtasks tan rápido que saturó el log en milisegundos, verificado
con `npm run plugin -- --action=muteToggle` contra una fuente que no existe.

La solución tiene dos partes:

1. **`paintMute`/`paintVolume` son puras** — solo leen el caché
   (`obs.isMuted()`, `obs.volumeState()`) y dibujan. Nunca disparan un fetch.
2. **`ensureAudioKnown()`** es el único lugar que llama
   `obs.refreshInputState()`, y solo desde `willAppear`/`didReceiveSettings` (la
   tecla apareció o cambió de fuente) y desde el evento `connect` (una tecla ya
   estaba visible antes de que OBS conectara) — nunca desde un repintado.
3. **`Obs` mismo dedupea por nombre** con un `Set` (`_attempted`): una vez que
   preguntó por una fuente —le haya contestado bien o mal— no vuelve a
   preguntar sola. Se limpia solo cuando la lista de fuentes cambia
   (`_refreshInputs()`, por si la fuente que faltaba recién se creó).

Sin las tres partes juntas no alcanza: solo el dedupe de `Obs` no frena un
`.then()` encadenado que se re-dispara a sí mismo apenas la promesa
resuelve (resuelta en no-op sigue siendo resuelta), y solo separar pintado de
fetch no frena un repintado que sí sigue disparando fetches en cada vuelta.

**El dial**: `Controllers: ["Knob"]` en el manifest, sin `UserTitleEnabled` — el
dial dibuja toda su franja (`render.volumeDialFace`, 200×100), no hay lugar
para un título nativo encima. `dialRotate` trae `ticks` (con signo, puede ser
más de uno por evento en un giro rápido — ver el glosario) y ajusta el volumen
de a `VOLUME_STEP_DB` (2dB) por tick, en `plugin/index.js`. `dialDown` alterna
el mute — mismo botón físico, sin necesidad de una segunda acción para eso.

`obs.adjustVolume()` trabaja en dB (`SetInputVolume` con `inputVolumeDb`), no
en el multiplicador lineal (`inputVolumeMul`): un paso fijo en dB se siente
parejo en todo el rango, mientras que el mismo paso en `mul` es enorme cerca
de 0 y casi imperceptible cerca de 1. El rango se clampea a `[-100, 26]`, los
límites que acepta `SetInputVolume` (documentados en su tipo, no en la guía
pública).

**`render.volumeDialFace()` muestra el dB tal cual, no un porcentaje.** La
primera versión mostraba `Math.round(volume.mul * 100)` — y en el aparato
real resultó ilegible: ese porcentaje es lineal sobre `mul`, así que casi
todo el rango audible (todo lo que está por debajo de unos -40dB) redondea a
"0%" por igual, aunque el dB real siga bajando 45dB más. El dB de OBS, en
cambio, es exacto y es lo mismo que ya se está mirando en el mezclador de
OBS al mismo tiempo — así que ahora `volumeDialFace()` recibe `db`
directamente y lo muestra con un decimal (`-12.0 dB`, `+4.0 dB`).

El barrido del gauge (`render.gauge()`) sigue necesitando una fracción 0..1
para la aguja, así que `volumeDialFace()` la deriva del dB con un piso propio
del dial (`VOLUME_GAUGE_FLOOR_DB = -60`, 0dB = barrido lleno) — una
convención del dibujo, no algo que refleje el widget interno de OBS.

⚠️ **Bug real encontrado en el aparato**: girar el dial hacia arriba, pasado
0dB, deformaba visualmente el gauge en vez de mostrarlo lleno. Causa: nada
clampeaba la fracción antes de pasarla a `gauge()`, así que un `mul` mayor a
1 (con +26dB, `mul` ≈ 20) empujaba `angle` muy por encima de una vuelta
completa; `arcPath()` sigue viendo dos puntos válidos (`Math.sin`/`cos` son
periódicos) pero calcula mal el `large-arc-flag` para ese ángulo, y dibuja el
arco "por el lado largo" en vez del que corresponde. **Arreglado clampeando
adentro de `gauge()` mismo** (`Math.max(0, Math.min(1, fraction))`, antes de
calcular `angle`), no en cada llamador — así ningún uso futuro del primitivo
puede repetir el mismo bug.

**Probarlo sin el aparato**: `npm run plugin -- --action=muteToggle` (o
`--action=volumeControl`) — igual que con `sceneSwitch`, cambiá el nombre de
ejemplo en `SCRIPTS` de `plugin-harness.mjs` por una fuente real de tu OBS
para ver el mute/volumen moverse de verdad. Sin eso, el log del plugin
muestra el error de OBS ("No source was found...") y listo, sin loops. El
harness solo imprime el texto que quedó dibujado, no el SVG entero — para
revisar el `<path>` del gauge en sí (como se hizo para encontrar el bug de
arriba), llamar `render.volumeDialFace()` directo desde `node -e`.

## OBS: grabar y transmitir

`recordToggle` y `streamToggle` (teclas) son las más simples de las cinco
acciones: grabar y transmitir son estados globales de OBS, no algo por
escena o por fuente, así que no hay nada que elegir — **ninguna tiene
`Settings` ni `PropertyInspectorPath`** en el manifest, ni `sendToPlugin`,
porque no hay ninguna pantalla que pueda pedirles configuración.

Las dos son, literalmente, el mismo código dos veces: mismo `_willAppear`,
mismo `keyUp` con try/catch + `showOk`/`showAlert`, mismo par de métodos en
`Obs` (`toggleRecording`/`toggleStreaming`, ninguno toca su propio booleano —
el evento del websocket es quien manda). `render.streamKeyFace` ni siquiera
es una función nueva, es `recordKeyFace` reexportado con otro nombre — ver el
comentario ahí. Si alguna vez se agrega una tercera acción con esta misma
forma (estado global, on/off, sin settings), vale la pena factorizar el
patrón en vez de copiarlo una vez más.

`obs.recording` se lee una vez al conectar (`GetRecordStatus`, junto a las
escenas y las fuentes en `_attempt()`) y después se mantiene solo con el
evento `RecordStateChanged`. `obs.toggleRecording()` llama `ToggleRecord` y no
toca `this.recording` — igual que `toggleMute()`, el evento es quien manda.

⚠️ **`RecordStateChanged` llega dos veces por cada apretón**: OBS pasa por un
estado transitorio (`STARTING`→`STARTED` al arrancar, `STOPPING`→`STOPPED` al
parar) y dispara el evento en cada paso, no solo al final. `repaintRecording()`
corre las dos veces — inofensivo (una pintada de más), pero si alguna vez este
patrón se usa para algo con costo real por repintado, vale la pena
recordarlo. Verificado togueleando grabación real contra el OBS de la
máquina, no asumido.

**Probarlo sin el aparato**: `npm run plugin -- --action=recordToggle` (o
`--action=streamToggle`) — pero a diferencia de las otras tres acciones, **el
`keyUp` de estas arranca algo de verdad**: `recordToggle` deja un archivo en
el disco (la carpeta que `GetRecordDirectory` te diga); `streamToggle` **sale
al aire en el destino que tengas configurado en OBS** si tenés uno — mucho
más que un archivo de prueba para borrar después. Por eso el harness trae el
`keyUp` de las dos comentado por defecto en `SCRIPTS` — descomentarlo solo
cuando la intención sea justamente probar eso.

## OBS: escena anterior / siguiente

`scenePrevious` y `sceneNext` (teclas) tampoco tienen `Settings` ni
`PropertyInspectorPath` — no apuntan a una escena fija, mueven la que está al
aire un lugar hacia atrás o adelante en `obs.sceneNames` (que ya está en el
mismo orden que el panel de OBS, por el `.reverse()` de más arriba) y dan la
vuelta al llegar a una punta. Toda la cuenta vive en `Obs.stepScene(delta)`,
que reusa `setScene()` — no hay un pedido "siguiente escena" en el protocolo
de OBS, así que esto **es** simplemente `SetCurrentProgramScene` con el
nombre calculado acá.

```js
const index = this.sceneNames.indexOf(this.currentScene);
const nextIndex = index === -1 ? 0 : (index + delta + this.sceneNames.length) % this.sceneNames.length;
```

El `+ this.sceneNames.length` antes del `%` es lo que hace que `delta: -1`
funcione en el primer índice sin dar un resultado negativo (JS no envuelve
los negativos en `%` como uno esperaría). Verificado en el aparato con la
escena en la primera y en la última posición de la lista, no asumido — las
dos dieron la vuelta al lado correcto.

`render.sceneStepFace()` dibuja un solo chevron, apuntando para el lado que
corresponda (`next: true/false`), con el nombre de la escena que quedó al
aire chico abajo — un "dónde estoy", no la identidad del botón: a diferencia
de `sceneKeyFace`, acá el texto no es configuración de la tecla, cambia solo
con cada apretón. `paintSceneStep()`/`repaintSceneStep()` en `plugin/index.js`
se repintan junto con `sceneSwitch` en los mismos eventos (`sceneChange`,
`scenes`, `connect`, `disconnect`) — ambas acciones dependen del mismo estado.

**Probarlo sin el aparato**: `npm run plugin -- --action=scenePrevious` (o
`--action=sceneNext`) — a diferencia de grabar/transmitir, esto sí cambia de
escena de verdad por defecto en el harness (como `sceneSwitch`), porque el
efecto es completamente reversible y de bajo riesgo.

## OBS: mostrar / ocultar una fuente

`sourceVisibility` (tecla) es la primera acción que necesita **dos** cosas
para identificar su objetivo: escena **y** fuente. Ninguna de las otras lo
necesita porque mutear/el volumen son por fuente sola (una fuente de audio es
la misma en todos lados) y grabar/transmitir son globales — pero la
visibilidad es del **ítem de escena**: la misma fuente puede estar mostrada en
una escena y oculta en otra a la vez, así que `sceneName` sola no alcanza y
`sourceName` sola tampoco.

El protocolo de OBS reconoce esto con un `sceneItemId` numérico, distinto por
cada combinación escena+fuente — no hay ningún pedido "visibilidad de esta
fuente" a secas. `Obs._resolveSceneItemId(sceneName, sourceName)` lo busca una
vez con `GetSceneItemId` y lo cachea bajo la clave compuesta
`` `${sceneName}::${sourceName}` ``, porque **es la clave la que tiene que ser
compuesta, no el ID**: cachear solo por `sourceName` pisaría el ID de una
escena con el de otra.

⚠️ **El caché de IDs no se invalida si se borra y recrea el ítem.** A
diferencia de `_attempted` (fuentes) que sí se limpia con
`InputCreated`/`InputRemoved`, acá no hay un `SceneItem*` equivalente
suscripto — se evaluó y se decidió que no vale la complejidad para un caso
tan raro (borrar y recrear, no simplemente ocultar/mostrar). Si pasa, el
único síntoma es que `toggleVisibility()` falla una vez con el error de OBS
("no scene item was found") — `showAlert`, no un estado incorrecto en
silencio — y ahí queda: hace falta abrir la pantalla de configuración de
nuevo para que se guarde una vez más y listo (`_resolveSceneItemId` igual
vuelve a resolverlo la próxima vez que haga falta, no requiere reinstalar el
plugin ni nada).

`SceneItemEnableStateChanged` **no trae `sourceName`**, solo `sceneName` +
`sceneItemId` — así que el handler busca en `_sceneItemIds` cuál clave tiene
ese ID dentro de esa escena. Es una búsqueda lineal sobre un Map chico (nada
más que las combinaciones que alguna tecla visible haya pedido), nunca sobre
todos los ítems de OBS.

**La pantalla de configuración tiene dos `<select>` encadenados**, a
diferencia de las demás (un solo dropdown): elegís escena primero, y recién
ahí la pantalla pide la lista de fuentes de esa escena en particular
(`sendToPlugin {type:'getItems', sceneName}` → el plugin contesta
`{type:'items', sceneName, items}`). Esto es distinto del patrón de
`scenes`/`inputs` de las demás pantallas, que llegan enteros en el
`getConfig` inicial porque no dependen de nada más. Dos cosas a tener en
cuenta si se toca esto:

- La pantalla descarta una respuesta de `getItems` si ya cambiaste de escena
  para cuando llega (`sceneName !== $dom.scene.value`) — sin esto, una
  respuesta lenta para la escena vieja podría pisar la lista de la escena
  nueva.
- Cambiar de escena **borra** la fuente elegida (`savedSource = ''`) sin
  guardar nada todavía — recién se guarda el par completo cuando se elige una
  fuente. Así nunca queda guardado un `sourceName` que pertenece a la escena
  vieja.

`paintSourceVisibility()` **reusa `render.sceneKeyFace()` directamente**, no
hay una `sourceVisibilityKeyFace` — "oculta vs mostrada" es exactamente
"apagada vs al aire" en otras palabras, mismo lenguaje visual (gris vs verde
con recuadro), así que no hay necesidad de una cara nueva. `active` en esa
llamada es `visible`.

**Probarlo sin el aparato**: `npm run plugin -- --action=sourceVisibility` —
cambiá los nombres de ejemplo en `SCRIPTS` por una escena y una fuente reales;
si no existen, falla una vez con el error de OBS y listo (mismo trato que las
demás). Para probar los dos `<select>` encadenados de la pantalla en sí,
`npm run pi` — sirve la real, no una versión de mentira: se verificó
cambiando de escena en el navegador y confirmando que la lista de fuentes se
actualizaba con las de esa escena en particular, no con datos fijos.

⚠️ **`scripts/pi-harness.mjs` estaba roto para toda acción sin pantalla de
configuración desde que se agregó `recordToggle`**, y nadie lo notó hasta
ahora porque no se había vuelto a correr `npm run pi` desde entonces:
`PAGES` armaba una entrada por cada acción del manifest sin chequear que
tuviera `PropertyInspectorPath`, así que `recordToggle`/`streamToggle` (sin
pantalla, a propósito) tiraban `TypeError` al armar la lista y **rompían el
arnés para todas las acciones, no solo para esas dos**. Aparte, `reply()`
nunca se había actualizado para `muteToggle`/`volumeControl`: caía al stub
genérico del template (`{label:'Demo', step:1}`), así que sus pantallas
nunca mostraron fuentes de audio reales en `npm run pi` — un gap que venía
de antes de este cambio, encontrado y arreglado de paso acá. Los dos arreglos
están en `scripts/pi-harness.mjs`: `PAGES` ahora filtra por
`PropertyInspectorPath`, y `reply()` tiene una rama por acción en vez de una
sola rama con un stub de respaldo.

## Diagnóstico

Casi nada de esto necesita el dispositivo.

### `npm run plugin` — correr el plugin sin el aparato

Simula al host: abre el WebSocket, lanza `plugin/index.js` con los cuatro
argumentos posicionales, le manda una secuencia de eventos y muestra lo que
contesta — resumiendo cada `setImage` a **el texto que quedó dibujado**, que es
lo único que se puede leer de un data URI.

Es la respuesta más rápida a "¿mi acción llegó a dispararse?". Corre las
**fuentes**, no el bundle, así que no hay que recompilar entre intentos.
`--action=<uuid-o-índice>` elige qué acción manda — por defecto la primera del
manifest — usando el último segmento del UUID (`--action=sceneSwitch`) o la
posición (`--action=1`). Cada acción tiene su propio guion en `SCRIPTS`, dentro
del script; con una sola acción en el manifest el flag es casi decorativo, pero
queda listo para cuando haya una segunda.

### `npm run pi` — trabajar la pantalla de configuración

Sirve `propertyInspector/` por HTTP y levanta un WebSocket que habla el protocolo
del host. La página **se conecta sola** —el arnés inyecta la llamada que haría el
host— y todo lo que la pantalla guarda se imprime en la consola. Los settings
quedan en memoria por acción, así que guardar y recargar se comporta como el host
de verdad.

⚠️ **`reply()` en el arnés tiene que contestar lo mismo que tu plugin.** Si se
desincronizan, la pantalla anda en el navegador y falla en el aparato, que es la
peor forma de fallar. Ya pasó.

Para la pantalla de "Scene" el arnés no inventa datos: importa `plugin/obs.js`
tal cual y se conecta a la OBS real de la máquina, así que lo que se ve en el
navegador son las escenas de verdad — ver "OBS: conexión automática" arriba.

### `npm run faces` — ver las caras

Renderiza todas las caras al tamaño en que las muestra el dispositivo. Relee
`render/keyFace.js` en cada request, así que editar y recargar alcanza. Si el
archivo no compila, la página muestra el stack en vez de romperse.

Para verlo **en el dispositivo** en vez de en el navegador, `npm run dev:on`:
escribe un `dev.json` en el plugin **instalado** que hace que el proceso cargue
el renderer desde el repo y lo recargue en cada guardado. No se escribe nada en
el árbol de fuentes, así que un `npm run install-plugin` siempre deja una
instalación limpia.

### `npm run store` — las imágenes de la ficha

Rasteriza con el Chrome o el Edge instalado, en headless. Las teclas que salen en
las imágenes son las de verdad, del renderer, y la pantalla de configuración es
el `index.html` real con su CSS. Cada inyección se verifica: si el markup cambió,
**el script falla** en vez de generar una imagen equivocada en silencio.

### Lo demás

- **Log**: `%appdata%\HotSpot\StreamDock\plugins\<tu>.sdPlugin\log\<año>.<mes>.<día>.log`.
  log4js escribe relativo al CWD del proceso, que es la raíz del plugin
  instalado.
- **PI en vivo dentro del host**: `Stream Dock AJAZZ.exe` expone Chrome DevTools
  Protocol (se lo ha visto en `127.0.0.1:23519`, puede variar entre reinicios).
  `curl http://127.0.0.1:<puerto>/json/list` muestra la página de la PI **solo
  mientras el panel de configuración está abierto**; conectarse a su
  `webSocketDebuggerUrl` y escuchar `Runtime.exceptionThrown`. **Esta técnica
  destrabó el bug más difícil del proyecto del que salió este template — usarla
  en vez de adivinar.**

## El build y el paquete

```
npm run deps     # instala deps dentro de plugin/
npm run icons    # regenera static/*.png y store/product-avatar.png
npm run build    # ncc bundle + autofile.js  (alias: npm run install-plugin)
npm run package  # arma el zip distribuible en dist/
```

`autofile.js` corre después del bundle: mata el host, copia la carpeta a
`%appdata%\HotSpot\StreamDock\plugins\`, reemplaza `plugin/` por el bundle y
vuelve a abrir el host. **Excluye la carpeta `plugin` entera** en vez de listar
sus subcarpetas: listarlas es cómo una carpeta nueva termina viajando como peso
muerto la primera vez que alguien la agrega.

Los scripts usan `scripts/plugin-npm.mjs` y no `npm --prefix <dir>`: con
`--prefix`, npm agrega al `package.json` del subpaquete una autodependencia
espuria `"<tu-repo>": "file:../.."`.

`npm run package` arma `dist/<nombre>-<version>.zip` con la carpeta `.sdPlugin`
adentro, que es la forma en que la tienda distribuye los plugins.

**Se arma desde una lista blanca**, no desde exclusiones: manifest, archivos de
idioma, `propertyInspector/`, `static/` y el bundle. Una lista de exclusiones es
una invitación permanente a que se filtre lo próximo que se agregue — la carpeta
instalada ya junta un `dev.json` de `npm run dev:on` y un `log/` de log4js.

Antes de comprimir revisa que no se haya colado nada de eso, que cada icono y
cada pantalla que declara el manifest exista de verdad, y que los archivos de
idioma estén completos. Son comprobaciones baratas y atrapan exactamente los
errores que ya ocurrieron una vez.

## Documentación oficial

`https://sdk.key123.vip/en/guide/` + `overview` / `get-started` / `terminology` /
`architecture` / `manifest` / `i18n` / `events-received` / `events-sent` /
`registration` / `property-inspector` / `style-guide`. Ejemplos en `/en/example/`.

**Ojo**: la raíz `/en/guide/` sola devuelve 403, hay que pedir una página
concreta (`.html` incluido).

El repositorio del SDK, con los templates y los ejemplos, es
[MiraboxSpace/StreamDock-Plugin-SDK](https://github.com/MiraboxSpace/StreamDock-Plugin-SDK).
Es la referencia del fabricante (Mirabox/HotSpot, el vendor detrás de AJAZZ) y es
más confiable que inferir del SDK clásico de Elgato, aunque el protocolo se
parezca mucho.
