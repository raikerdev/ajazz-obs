# Material para la ficha de la tienda

Todo lo que hay acá se genera; no se edita a mano. Si algo no te gusta, se toca
el script y se vuelve a correr.

```bash
npm run icons
```

```bash
npm run store -- --lang=all
```

## Qué sube a cada campo

| Campo del formulario | Archivo | Formato que pide |
|---|---|---|
| **Product Avatar** | `product-avatar.png` | 480×480, `.png` |
| **Product Imgs** | `en/1-hero.png` … | 16:9, `.png` |

Las imágenes van numeradas por el orden en que conviene mostrarlas: la portada
primero, y la pantalla de configuración al final.

En `zh/` está el mismo set en chino. La tienda de AJAZZ es china; si el
formulario permite subir material por idioma, ese es el que corresponde ahí. Si
solo acepta un set, subí el de `en/`.

## De dónde sale cada cosa

- **El avatar** es la misma marca que el icono del plugin, sin el margen. Sale de
  `scripts/gen-icons.mjs`, que la dibuja a 48, 128 y 480 px desde la misma
  definición. No hay dos dibujos que mantener sincronizados.
- **Las teclas de las imágenes son las de verdad**: las dibuja
  `plugin/render/keyFace.js`, el mismo módulo que pinta el aparato. Si cambia el
  diseño de una tecla, estas imágenes cambian con él.
- **La pantalla de configuración también**: se lee el `index.html` real con su
  CSS, y solo se le inyectan los valores que en vivo pone el plugin.

Los nombres y los valores que se ven son de ejemplo, escritos en
`scripts/gen-store-images.mjs`. Cambialos junto con los textos.

## Lo que la ficha necesita además de las imágenes

Los campos del formulario están en [listing.md](listing.md), y los pasos de la
publicación en [RELEASE.md](../RELEASE.md).
