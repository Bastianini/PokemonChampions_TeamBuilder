# Champions TeamBuilder

Constructor de equipos para **Pokémon Champions** (VGC, combates dobles), en español.

**▶ Usar la app:** https://bastianini.github.io/PokemonChampions_TeamBuilder/

## Funciones

- **Constructor de equipos** con las reglas de Champions:
  - Puntos de stats (66 en total, máximo 32 por stat) con la fórmula exacta del juego (nivel 50, IVs a 31).
  - Naturaleza, habilidad, objeto y 4 movimientos (solo los que aprende en Champions).
  - Megaevoluciones: al llevar la megapiedra se ven las stats, el tipo y la habilidad de la mega.
  - Aviso de objetos repetidos (Item Clause).
- **Resumen del equipo personalizable**: por defecto comprueba Sorpresa, Intimidación, control de velocidad, respuesta a Espacio Raro, freno a prioridades, redirección, clima y megas. Puedes editar, añadir o quitar comprobaciones. Las categorías automáticas (prioridad, ataques en área, pivote, protección, control de velocidad, curación, clima, campo...) se detectan por el nombre y cuentan solas todos los movimientos de ese tipo.
- **Tabla de debilidades** del equipo, con o sin megas, teniendo en cuenta habilidades (Levitación, Absorbe Agua, Sebo, Filtro...). Marca las debilidades compartidas.
- **Roles del equipo**: clasifica cada Pokémon por su set (Sorpresa, Intimidación, control de velocidad, pivote, atacante físico/especial, daño en área, aguante...) y avisa de los roles que faltan según el estilo del equipo (detectado automáticamente o elegido: Balance, Espacio Raro, Viento Afín, Clima, Hiperofensivo o personalizado). Los roles de cada estilo salen de equipos reales de torneo: los que tiene al menos la mitad de los equipos top de ese estilo, y cuántos rápidos, lentos, atacantes y Pokémon que aguantan suelen llevar.
- **Sustituir**: cada Pokémon muestra qué aporta al equipo (roles que solo tiene él, tipos a los que solo él pega supereficaz, debilidades que tapa, combos) y propone sustitutos que hacen un trabajo parecido y además mejoran algo, sin obligar a cambiar a otro.
- **Equipos de torneo parecidos**: equipos top de torneos de Limitless que comparten Pokémon con el tuyo, con enlace y opción de cargarlos.
- **Amenazas del meta sin respuesta**: Pokémon muy usados a los que nadie de tu equipo pega supereficaz y que amenazan a varios de los tuyos.
- **Sinergias**: propone Pokémon por rol que falta, cobertura frente a esas amenazas, combos (clima, campo, Espacio Raro, Viento Afín, Sorpresa/redirección + subir stats, inmunidad a los ataques en área del compañero) y núcleos defensivos.
- **Meta** (tipo Pikalytics): los Pokémon más usados con sus movimientos, objetos, habilidades, naturalezas, repartos de puntos y compañeros habituales. Dos fuentes: **torneos de la regulación actual** (calculado a partir de los equipos top de Limitless, al día) o **ladder de Smogon** (mensual). Se puede añadir el set más usado al equipo con un clic.
- **Calculadora de daño** en dobles (ataques en área ×0,75), con clima, campo, crítico, Mano Amiga, pantallas, Compiescolta, cambios de stats, estado y PS actuales. Carga Pokémon de tu equipo o del meta.
- **Velocidades** de tu equipo intercaladas con las de los 50 más usados (con su reparto más común), por escenarios (normal, con Viento Afín propio o rival, tras Viento Hielo, Espacio Raro), +1 y Pañuelo.
- **Pokédex** de la regulación actual: buscar por nombre, habilidad o movimiento, filtrar por tipo, ordenar por stats, y ver movimientos, habilidades y megas de cada Pokémon.
- **Importar / exportar** en formato Pokémon Showdown. Los equipos con EVs de Escarlata/Púrpura se convierten automáticamente a puntos (252 EVs → 32 puntos).
- Varios equipos guardados en el navegador. Funciona en ordenador y en móvil.

## Tecnología

- React 19 + TypeScript + Vite
- Datos: [Pokémon Showdown](https://github.com/smogon/pokemon-showdown) vía [`@pkmn/dex`](https://github.com/pkmn/ps) y [`@pkmn/mods/champions`](https://github.com/pkmn/ps/tree/main/mods), y la lista de objetos de [`@smogon/calc`](https://github.com/smogon/damage-calc)
- Nombres y descripciones en español: [PokéAPI](https://github.com/PokeAPI/pokeapi)
- Equipos de torneo: [Limitless](https://play.limitlesstcg.com) (API pública; top 8 o mejor cuarto de cada torneo)
- Estadísticas de uso: [Smogon](https://www.smogon.com/stats/) (combates clasificados de Pokémon Showdown)
- Calculadora: [`@smogon/calc`](https://github.com/smogon/damage-calc) con el motor de Champions, completado con los Pokémon y objetos de la regulación actual que aún no tiene
- Sprites: [Pokémon Showdown](https://play.pokemonshowdown.com/sprites/) vía [`@pkmn/img`](https://github.com/pkmn/img)
- Tests con Vitest (las stats se comparan con `@smogon/calc`)
- Despliegue automático en GitHub Pages con GitHub Actions

## Desarrollo

Requiere Node.js 20 o superior.

```bash
npm install
npm run dev          # servidor local en http://localhost:5173
npm test             # tests
npm run build        # versión de producción en dist/
npm run build-data   # regenera src/data/champions.json (p. ej. al cambiar de regulación)
npm run fetch-usage  # descarga las estadísticas de uso de Smogon a src/data/usage.json
npm run fetch-teams  # descarga equipos de torneo de Limitless a src/data/teams.json
```

### Actualizar a una nueva regulación

1. Actualiza los paquetes de datos: `npm install -D @pkmn/dex@latest @pkmn/mods@latest @smogon/calc@latest`
2. Cambia el nombre de la regulación en `scripts/build-data.mjs`
3. `npm run build-data` y `npm test`

## Estructura

```
scripts/build-data.mjs     Genera los datos de Champions (Pokémon, movimientos, objetos...)
src/data/champions.json    Datos generados
src/lib/                   Lógica: stats, debilidades, resumen del equipo, formato Showdown
src/components/            Interfaz: editor, análisis, Pokédex
```

## Hoja de ruta

- [ ] Sincronizar equipos entre dispositivos
- [ ] Asistente con IA para sugerencias

## Aviso legal

Proyecto de fans sin ánimo de lucro, no afiliado a Nintendo, Game Freak, The Pokémon Company ni Smogon.
Pokémon y sus nombres son marcas registradas de sus respectivos propietarios.
El código está bajo licencia [MIT](LICENSE).
