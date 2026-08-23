# La ficha, campo por campo

Los campos del formulario de [space.key123.vip](https://space.key123.vip/), con
qué poner en cada uno. Completá lo que está entre `<>` y borrá las notas.

---

## Product Name

```
<Nombre del plugin>
```

La [guía de estilo](https://sdk.key123.vip/en/guide/style-guide.html) pide **no**
meter "Plugin" ni "Stream Dock" en el nombre. Tiene que coincidir con el campo
`Name` del manifest.

## Product type

**Plugin**, si es código que corre como proceso. Las otras opciones del
formulario son para packs de iconos, fondos y perfiles.

## Support devices

Antes de tildar casillas, tené presente:

- **Si tus acciones andan en una tecla, andan en todos los modelos.** Ningún
  Stream Dock se queda sin teclas.
- **El dial es un extra.** Solo lo tienen algunos modelos, y solo importa si
  declaraste `"Knob"` en `Controllers`.
- **Probado ≠ debería andar.** Si solo lo probaste en un modelo, decidí si querés
  prometer el resto. Se pueden agregar después.

## Overview

El texto de la ficha, en inglés. La estructura que funciona:

```
<Una frase que diga qué hace, en términos de lo que el usuario gana.>

<Un párrafo corto sobre el momento concreto en que sirve.>

WHAT IT DOES

- <Acción> — <qué hace al presionarla o girarla>
- <Acción> — <…>

SETUP

<Cuántos pasos son. Si es poco, decilo: es lo que más diferencia a un plugin
bueno de uno molesto.>

WHAT THE KEY SHOWS

<Qué se ve en la tecla mientras corre, y qué se ve cuando algo falla.>

REQUIREMENTS

- Windows 10 or later
- <La aplicación con la que habla, si hay alguna>
- Stream Dock <versión mínima del manifest> or later

<Licencia. Idiomas soportados.>
```

La tienda es china: si el formulario acepta una descripción por idioma, escribí
también la versión en chino simplificado. Es el único lugar donde caer al inglés
le cuesta algo a un lector, no solo prolijidad.

## New information

El "qué hay de nuevo". En la primera versión, notas de lanzamiento:

```
1.0.0 — First release

- <Lo que trae>

Known limits: <lo que NO hace, y por qué>. <Plataformas>.
```

Decir los límites acá sale más barato que contestarlos de a uno en los
comentarios.

## Related links

```
<La URL del repositorio, la misma que declara `URL` en el manifest>
```

⚠️ **Ese repositorio tiene que existir y ser público antes de mandar la ficha**,
o el enlace de "más información" de la tienda queda muerto — y queda muerto en
los dos lados, porque es el mismo que el del manifest.

## Version

```
<X.Y.Z>
```

Tiene que coincidir con `Version` en el manifest. La tienda muestra este número y
el host lo usa para decidir si hay actualización: si subís un paquete sin
tocarlo, nadie lo recibe.

## Price / VIP price

Si el plugin es gratis, `0` en los dos campos. Si el formulario no acepta el
número, buscá la opción "Free" o "免费".

## Support system

Lo que diga el bloque `OS` del manifest, y nada más. Si no hay `CodePathMac`, es
solo Windows aunque tengas ganas de que no.

Si el formulario tiene además un campo de versión mínima del software, va la de
`Software.MinimumVersion`.

## Support language

Los idiomas que tengan archivo propio. Cualquier otro ve el inglés, que es el
texto fuente — no queda roto, queda en inglés.
