# OBS Control — plugin de Stream Dock (AJAZZ)

Plugin para controlar **OBS Studio** desde el **Stream Dock de AJAZZ**, sobre el
template oficial `SDNodeJsSDKV2` del
[SDK de Mirabox](https://github.com/MiraboxSpace/StreamDock-Plugin-SDK).

## Estado actual

Recién configurado, sin funcionalidad de OBS todavía. Lo que hay ahora es la
identidad del proyecto (nombre, UUID, autor, idiomas) sobre la base del template,
que trae de fábrica una acción de ejemplo —un contador— para comprobar que el
entorno funciona en una tecla y en un dial. Esa acción de ejemplo se va a
reemplazar por las acciones reales de OBS (cambiar de escena, mutear el micro,
etc.) a medida que se implementen, de a una.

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
    i18n.js                        El texto que se dibuja en las teclas
    render/keyFace.js              El dibujo de las teclas
    dev/devMode.js                 Recarga en caliente del dibujo
    autofile.js                    Instalador (post-build)
    utils/plugin.js                Framework oficial del SDK — NO EDITAR
  propertyInspector/
    counter/                       La pantalla de configuración del ejemplo
    utils/                         Framework y Bootstrap oficiales — NO EDITAR
  static/                          Iconos PNG (generados, todavía los del template)
scripts/                           Las herramientas de desarrollo
store/                             Material para la ficha de la tienda
```

Los archivos marcados **NO EDITAR** vienen tal cual del template oficial.
Mantenerlos intactos hace trivial actualizarlos cuando Mirabox publique una
versión nueva.

## Pendiente

- Reemplazar la acción de ejemplo (`counter`) por las acciones reales de OBS.
- Definir cómo se conecta el proceso del plugin con OBS (típicamente
  [obs-websocket](https://github.com/obsproject/obs-websocket)).
- Iconos propios (`npm run icons`) — hoy siguen siendo los del template.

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
