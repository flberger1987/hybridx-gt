# Where the assets come from

| File | Source | Licence |
|---|---|---|
| `car/body-gt.glb` | [Race Car 01](https://sketchfab.com/3d-models/race-car-01-7243b4952d4341ff96d2c5a9ff431238) by [toddeppe](https://sketchfab.com/toddeppe) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `car/body-bmw.glb` | [BMW M4 GT3](https://sketchfab.com/3d-models/bmw-m4-gt3-cbf6fd3ea47f41b3aad3f385ee0ee853) by [toddeppe](https://sketchfab.com/toddeppe) | CC BY 4.0 |
| `car/body-porsche.glb`, `car/wheel-porsche.glb` | [Porsche Mission S GT3](https://sketchfab.com/3d-models/porsche-mission-s-gt3-b11abb0d492f4e1597398e8cbe6ea85c) by [toddeppe](https://sketchfab.com/toddeppe) | CC BY 4.0 |
| `car/wheel.glb` | Wheel and tyre from "Race Car 01" and "BMW M4 GT3" by toddeppe | CC BY 4.0 |
| `car/cabin-gt.glb`, `cabin-bmw.glb`, `cabin-porsche.glb`, `cabin-porsche.webp` | Interiors from the same three models by toddeppe: made smaller, new surfaces, brand marks removed | CC BY 4.0 |
| `car/small/*.webp` | Pictures of the cars above in our liveries, made with `tools/cars/gallery.mjs` | CC BY 4.0 (models by toddeppe) |
| `sky/day.hdr`, `sky/sunset.hdr` | Poly Haven: [Zwartkops Straight Afternoon](https://polyhaven.com/a/zwartkops_straight_afternoon), [Sunset](https://polyhaven.com/a/zwartkops_straight_sunset) | CC0 |
| `tex/asphalt_track_*`, `tex/gravel_floor_*` | Poly Haven | CC0 |
| `tex/grass_Diffuse.webp`, `tree/*` | [EZ-Tree](https://github.com/dgreenheck/ez-tree) 1.1.0 by Daniel Greenheck, trees made with it | MIT |
| `font/Saira*` | Google Fonts | OFL, the text is next to them |

**Changes to the cars:** fewer triangles, hidden parts left out, the interior much simplified, pictures made smaller. All lettering and logos are removed, also on tyres and windscreen banner, the crest and every relief in the surface pictures. The liveries are our own work after the product pictures, without sponsor logos. New are light strips in the headlights and our own banner and lettering.

`tools/cars/build.mjs` builds the files from the originals on Sketchfab, which are not part of this project. Another body needs an entry in `tools/cars/cars.mjs` and one in `js/bodies.js`. The tool `meshoptimizer` (npm, MIT) is needed only for that, see `tools/cars/meshopt.mjs`.

"Carrera" and "HYBRID" are trademarks of Stadlbauer Marketing + Vertrieb GmbH. Car brands, model names and team names belong to their owners and are used only so that people find their car. The licence of the models covers their use with credit to the author, not the trademark and design rights of the makers.
