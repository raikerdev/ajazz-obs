# Publicar en la tienda de AJAZZ

Cómo llevar un plugin a [space.key123.vip](https://space.key123.vip/).

**Aviso honesto**: la documentación del SDK **no explica el proceso de
publicación**. Solo enlaza a la tienda como sitio. Lo que sigue es lo que se pudo
confirmar publicando de verdad; los pasos exactos del formulario recién se ven
una vez dentro.

## Los pasos

1. **Crear una cuenta** en [space.key123.vip](https://space.key123.vip/).
2. **Preparar el paquete**: `npm run package`. El zip que genera ya tiene la
   forma correcta — la carpeta `.sdPlugin` adentro — que es como la tienda
   distribuye los plugins de terceros (se descargan sin extensión `.zip`, pero
   son zips).
3. **Preparar las imágenes**: `npm run icons` deja el avatar 480×480 y
   `npm run store -- --lang=all` las 16:9 de la ficha. Ver
   [store/README.md](store/README.md).
4. **Cargar la ficha**: los campos están listados en
   [store/listing.md](store/listing.md).
5. Si algo no queda claro, los canales del fabricante son el foro
   [bbs.key123.vip](https://bbs.key123.vip/) y `service@key123.vip`. Vale
   preguntar directamente por los requisitos de revisión: no están publicados.

## Antes de subir: repaso

Con `npm run dev:off` puesto, instalación limpia, y **probando en el aparato**.
Casi todo se puede verificar antes con los arneses, pero estas cosas no:

**Cada acción**
- [ ] En una tecla: hace lo que dice y la cara refleja el estado.
- [ ] En un dial, si la soportás: girar y presionar.
- [ ] El estado cambia cuando algo cambia **desde afuera** del plugin.

**Los casos feos** — son los que se olvidan y los que generan los comentarios
- [ ] Arrastrar una acción **sin configurarla**: dice qué le falta, no parpadea
      sola ni queda en negro.
- [ ] La aplicación con la que hablás, cerrada al arrancar el plugin.
- [ ] Esa aplicación abierta **después** del plugin: se reconecta y repinta.
- [ ] Esa aplicación cerrada con el plugin corriendo: las teclas avisan.
- [ ] Lo que la acción apunta, desaparecido: dice "no existe" en vez de mentir.

**La pantalla de configuración**
- [ ] Los campos se llenan solos y guardan sin botón.
- [ ] Cerrar y reabrir conserva lo elegido.
- [ ] En cada idioma que declares (`npm run pi` acepta `&lang=`).

**Instalación desde cero**
- [ ] Descomprimir el paquete en la carpeta de plugins de una máquina que
      **nunca** tuvo este plugin, y comprobar que arranca sin nada previo.

**Lo de afuera del código**
- [ ] El repositorio que declara `URL` en el manifest existe y es público. Si no,
      el enlace de "más información" de la tienda queda muerto.
- [ ] `npm run package` corrido **después** de `npm run dev:off`.
- [ ] Las imágenes de `store/` regeneradas si se tocó el dibujo de alguna tecla o
      la pantalla de configuración: salen del código, así que envejecen con él.

## Cosas que conviene decidir antes, no después

**Los iconos se apartan de la guía de estilo, a propósito.** La
[guía](https://sdk.key123.vip/en/guide/style-guide.html) pide 40×40 y de un solo
color sobre fondo transparente; los de este template son de 72px y con placa,
porque un glifo blanco sobre transparente desaparece en el listado de acciones de
la aplicación. Si la revisión lo objeta, el cambio es ajustar
`scripts/gen-icons.mjs` y regenerar. Decidilo de antemano.

**El nombre.** La guía pide no meter "Plugin" ni "Stream Dock" en el nombre del
producto.

**Los límites, dichos en la ficha.** Lo que tu plugin **no** hace conviene que
esté escrito en las notas de versión. Sale más barato decirlo una vez ahí que
contestarlo de a uno en los comentarios.

**No prometas dispositivos que no probaste.** Si tus acciones andan en una tecla,
andan en todos los modelos; el dial es un extra. Pero "debería andar" y "lo probé"
no son lo mismo, y la ficha es el peor lugar para confundirlos.

## Después de publicar

- **Versionado**: `Version` en el manifest es lo que ve la tienda, y lo que usa
  el host para decidir si hay actualización. Subirla en cada entrega y anotar los
  cambios en algún lado — un `CHANGELOG.md` alcanza.
- **Los que van a escribir** son gente con hardware distinto al tuyo. Vale la
  pena tener a mano un comando de diagnóstico que puedan correr y pegarte, para
  no depender de acceso a su máquina.
