# Revisión de accesibilidad (axe)

Objetivo: contraste AA, navegación con teclado y "reducir movimiento" (funcional 12.7).

1. `npm run a11y:prepare` copia `axe.min.js` a `public/` (ignorado por git).
2. `npm run dev` y abrir cada pantalla principal: `/`, `/comercial` (las tres solapas, con la ficha abierta
   y con "Nuevo lead"), `/comercial/importar`, `/finanzas` (las tres solapas y "Nuevo movimiento"), `/operaciones` y `/marketing` (las tres
   solapas de cada uno, con las fichas y el calendario semanal y mensual), `/config`
   y `/exportar`.
3. En la consola del navegador:

```js
await new Promise((res) => { const s = document.createElement("script"); s.src = "/axe.min.js"; s.onload = res; document.head.appendChild(s); });
(await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } })).violations;
```

4. Repetir con el sistema en modo oscuro.

Última revisión: 2026-11-30 (con Finanzas, Operaciones y Marketing), sin violaciones en modo claro y oscuro, después de ajustar el verde de estado,
el texto turquesa sobre fondo turquesa claro y el texto sobre el violeta en modo oscuro.
