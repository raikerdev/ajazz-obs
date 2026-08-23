# OBS Control — plugin de Stream Dock (AJAZZ)

Plugin para controlar **OBS Studio** desde el **Stream Dock de AJAZZ**, sobre el
template oficial `SDNodeJsSDKV2` del
[SDK de Mirabox](https://github.com/MiraboxSpace/StreamDock-Plugin-SDK).

## Estado actual

Primera funcionalidad real: **cambiar de escena**. Al apretar una tecla
configurada con una escena, OBS pasa a esa escena; la tecla se pinta distinto
cuando esa escena es la que está al aire — gris en reposo, verde con recuadro
cuando está al aire.

La tecla dibuja su propia cara (`plugin/render/keyFace.js`, vía `setImage`).
No hay forma de asignarle un ícono propio desde el Stream Dock — se evaluó
durante el desarrollo y se descartó a propósito, para mantener esto simple.
Ver "Por qué `sceneSwitch` dibuja su propia cara" en [dev_doc.md](dev_doc.md)
si hace falta retomarlo alguna vez.

Si le ponés un **título** a la tecla desde el campo nativo del Stream Dock, se
muestra ese título en vez del nombre de la escena — útil cuando el nombre real
es largo o poco claro. Sin título, se muestra el nombre de la escena, en hasta
3 líneas en vez de cortado en una sola. Ver "Título nativo, si lo hay" en
[dev_doc.md](dev_doc.md) para una limitación real de esto: el plugin no puede
leer un título que ya estaba puesto antes de instalar esta versión, hasta que
lo vuelvas a escribir una vez.

Segunda y tercera funcionalidad: **silenciar una fuente de audio** (tecla) y
**controlar su volumen** (dial/perilla física). La tecla de silenciar cambia a
rojo cuando la fuente está muteada. El dial gira para subir/bajar el volumen
de a 2dB por click y se aprieta para silenciar — mismo patrón que un
mezclador físico. Ambas comparten selector de fuente en su pantalla de
configuración, y ninguna pide el estado de todas las fuentes de OBS por
adelantado: solo consulta el mute/volumen de una fuente la primera vez que
una tecla o un dial realmente la referencia.

Cuarta funcionalidad: **empezar/parar la grabación**. Una sola tecla, sin
pantalla de configuración — grabar es un estado global de OBS, no algo por
escena o por fuente. Se pinta roja mientras graba.

Quinta funcionalidad: **empezar/parar la transmisión**. Mismo patrón que
grabar — una tecla, sin configuración, estado global. ⚠️ A diferencia de
grabar, esto sale al aire de verdad si tenés un destino configurado en OBS
(Twitch, YouTube...); no es un ensayo.

Sexta funcionalidad: **escena anterior / escena siguiente**. Dos teclas, sin
configuración — mueven la escena al aire un lugar hacia atrás o adelante en
la lista de OBS, dando la vuelta al llegar a una punta. Muestran chevron y,
abajo, el nombre de la escena que quedó al aire.

Séptima funcionalidad: **mostrar/ocultar una fuente**. Elegís primero la
escena y después la fuente dentro de esa escena — a diferencia de mutear o el
volumen, una fuente no es global: la misma fuente puede estar mostrada en una
escena y oculta en otra, así que hace falta el par completo. Se pinta verde
cuando está mostrada, igual que una escena al aire.

La conexión con OBS es automática: no hay pantalla para poner IP, puerto ni
contraseña. `plugin/obs.js` los lee solos de la configuración local de
`obs-websocket` (ver "OBS: conexión automática" en [dev_doc.md](dev_doc.md)),
igual que hace el plugin nativo de Elgato. Solo funciona con OBS en la misma PC
que el Stream Dock, que es el uso normal.

La acción de ejemplo del template (`counter`) ya se sacó — este plugin trae
selector de escena, escena anterior/siguiente, silenciar fuente, control de
volumen, grabar, transmitir y mostrar/ocultar fuente.

## Requisitos

- Windows 10 o superior
- Stream Dock AJAZZ **3.10.188.226** o superior — trae el Node embebido con el
  que corre el plugin, y por eso no hace falta compilar ningún `.exe`
- Node.js 20+ para construirlo

## Arrancar

```bash
npm run deps
```

```bash
npm run plugin
```

Eso último **no toca el aparato ni el software de AJAZZ**: simula al host, lanza
el proceso del plugin y le manda una secuencia de eventos. Si ves los números
subir, tu entorno está bien.

Para verlo de verdad en el dispositivo:

```bash
npm run install-plugin
```

Ojo: eso **mata y reinicia el proceso "Stream Dock AJAZZ"**, porque el host solo
lee la carpeta de plugins al arrancar y mantiene los archivos abiertos mientras
corre. No hay forma de evitarlo.

## Los comandos

| Comando | Qué hace |
|---|---|
| `npm run deps` | Instala las dependencias del proceso del plugin |
| `npm run install-plugin` | Compila, instala y reinicia el Stream Dock |
| `npm run plugin` | Corre el plugin contra un host simulado, sin aparato |
| `npm run pi` | Abre la pantalla de configuración en el navegador |
| `npm run faces` | Muestra todas las caras de las teclas, sin aparato |
| `npm run dev:on` | Editás el dibujo y se actualiza en el aparato al guardar |
| `npm run dev:calibrate` | Igual, con el patrón para medir la proporción del panel |
| `npm run dev:off` | Apaga lo anterior |
| `npm run icons` | Regenera los iconos y el avatar de la tienda |
| `npm run store` | Dibuja las imágenes de la ficha de la tienda |
| `npm run package` | Arma el zip distribuible en `dist/` |

Los cuatro del medio (`plugin`, `pi`, `faces`, `dev:on`) son la diferencia entre
desarrollar esto cómodo o a ciegas. Casi todo se puede probar con el Stream Dock
cerrado.

## Qué hay adentro

```
com.raikerdev.obs.sdPlugin/
  manifest.json                    Las acciones, los iconos, la versión mínima del host
  en.json / es.json / zh_CN.json   Nombres, tooltips y textos de la pantalla
  plugin/
    index.js                       Entry point: las acciones y su cableado
    obs.js                         Conexión a OBS (auto-descubierta, sin pantalla de config)
    i18n.js                        El texto que se dibuja en las teclas
    render/keyFace.js              El dibujo de las teclas
    dev/devMode.js                 Recarga en caliente del dibujo
    autofile.js                    Instalador (post-build)
    utils/plugin.js                Framework oficial del SDK — NO EDITAR
  propertyInspector/
    sceneSwitch/                   Elegir la escena
    muteToggle/                    Elegir la fuente de audio a silenciar
    volumeControl/                 Elegir la fuente de audio a controlar
    sourceVisibility/              Elegir escena y fuente a mostrar/ocultar (dos selects encadenados)
    (recordToggle, streamToggle, scenePrevious y sceneNext no tienen:
     no hay nada que configurar en ninguna de las cuatro)
    utils/                         Framework y Bootstrap oficiales — NO EDITAR
  static/                          Iconos PNG (generados con npm run icons)
scripts/                           Las herramientas de desarrollo
store/                             Material para la ficha de la tienda
```

Los archivos marcados **NO EDITAR** vienen tal cual del template oficial.
Mantenerlos intactos hace trivial actualizarlos cuando Mirabox publique una
versión nueva.

## Iconos

Dibujados desde cero en `scripts/gen-icons.mjs`, sin ningún archivo de imagen
externo. La marca del plugin es una apertura de cámara de tres aspas —
inspirada en el logo de OBS, pero redibujada con la paleta y el trazo propios
del plugin en vez de reusar el ícono real de OBS. Los de las acciones son solo
el glifo de la lista de acciones — las teclas y el dial dibujan su propia cara
en vivo (ver "Estado actual" arriba): "Scene" es una pantalla con un botón de
play, "Mute" un micrófono tachado, "Volume" una perilla con un puntero,
"Record" un punto rojo en un aro — el glifo universal de grabar, sin inventar
uno nuevo — "Stream" un punto con dos ondas de señal, para no repetir el
mismo glifo que grabar, "Previous"/"Next Scene" un chevron, el mismo que
dibuja la tecla en vivo, mirado al espejo entre las dos, y "Source
Visibility" un ojo — el mismo glifo que el propio panel de Fuentes de OBS
usa para mostrar/ocultar.

## Roadmap

**Hecho**: selector de escena, conexión automática, título nativo, silenciar
fuente, control de volumen por dial, empezar/parar grabación, empezar/parar
transmisión, escena anterior/siguiente, mostrar/ocultar fuente.

**Recomendadas / próximas** (de a una, no todas juntas — ver
[claude_context.md](claude_context.md) si existe en tu copia): modo estudio
on/off. Más adelante: filtro on/off, cámara virtual, cambiar de perfil o
colección de escenas.

## La documentación

- **[dev_doc.md](dev_doc.md)** — cómo funciona todo esto. Empieza con un glosario
  de los términos del SDK, que es lo primero que hace falta. Después: el
  protocolo con el host, el contrato de la pantalla de configuración, los
  idiomas, el dibujo de las teclas, el empaquetado y cómo debuggear.
- **[RELEASE.md](RELEASE.md)** — publicar en la tienda de AJAZZ.
- **[claude_context.template.md](claude_context.template.md)** — si trabajás con
  Claude Code: copialo a `claude_context.md` y completalo. Trae los datos del
  entorno ya verificados y las trampas conocidas, para no re-derivarlas.

## Licencia

[MIT](LICENSE).
