---
name: hallazgo
description: Guarda en la bandeja de Cita Ágil uno o varios hallazgos (errores o cambios que el usuario encontró usando la app) tal cual los escribió, sin investigarlos. Úsalo solo cuando el usuario escriba /hallazgo.
argument-hint: <qué pasa hoy y qué quieres que cambie>
disable-model-invocation: true
---

# /hallazgo

Diseño: `docs/superpowers/specs/2026-11-12-flujo-hallazgos-design.md` §4.1.

Texto del usuario:

$ARGUMENTS

## Pasos

1. Si el texto está vacío, pide el párrafo y termina.
2. Separa el texto en hallazgos: uno por cada párrafo o elemento de lista que describa un problema distinto. Si dudas, es uno solo. No resumas, no corrijas, no reordenes.
3. Prepara:

   ```bash
   node scripts/agent/bandeja.mjs ruta
   mkdir -p <ruta impresa>/hallazgos
   git rev-parse --short main
   date +%F
   ```

   La ruta absoluta que imprime la primera línea es `<B>`: escríbela literal en las rutas de Write (las variables de shell no sobreviven entre llamadas a Bash).

4. Para cada hallazgo, en orden: pide el ID con `node scripts/agent/bandeja.mjs nuevo-id hallazgo` y crea `<B>/hallazgos/<ID>.md` con Write **antes** de pedir el siguiente ID:

   ```markdown
   ---
   id: H-0007
   fecha: 2026-11-12
   commit: dc0e4b4
   estado: nuevo
   lote: null
   ---

   <texto del hallazgo, idéntico al del usuario>
   ```

5. Corre `node scripts/agent/bandeja.mjs estado` y responde en dos líneas: los IDs que guardaste y cuántos hallazgos hay en `nuevo`, con «Corre /orquestar cuando quieras procesarlos.».

No audites, no busques en el código y no propongas soluciones: eso es de `/orquestar`.
