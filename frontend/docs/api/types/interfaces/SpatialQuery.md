[**SPATIAL API**](../../README.md)

***

[SPATIAL API](../../modules.md) / [types](../README.md) / SpatialQuery

# Interface: SpatialQuery

Defined in: src/types/index.ts:288

## Properties

### type

> **type**: `"point-in-polygon"` \| `"intersects"` \| `"within-distance"` \| `"bbox"` \| `"filter"`

Defined in: src/types/index.ts:289

***

### geometry?

> `optional` **geometry?**: [`Geometry`](../namespaces/GeoJSON/type-aliases/Geometry.md)

Defined in: src/types/index.ts:290

***

### coordinates?

> `optional` **coordinates?**: [`Coordinate`](Coordinate.md)

Defined in: src/types/index.ts:291

***

### distance?

> `optional` **distance?**: `number`

Defined in: src/types/index.ts:292

***

### filter?

> `optional` **filter?**: `Record`\<`string`, `unknown`\>

Defined in: src/types/index.ts:293

***

### layerIds

> **layerIds**: `string`[]

Defined in: src/types/index.ts:294
