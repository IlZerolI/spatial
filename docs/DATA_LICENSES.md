# SPATIAL — Data Licenses & Attribution

This document details the licenses for all third-party data used in SPATIAL and the required attributions.

## License Summary

| Source | License | Commercial Use | Share-Alike | Attribution Required |
|--------|---------|----------------|-------------|---------------------|
| OpenStreetMap | ODbL 1.0 | ✓ | ✓ (derived DB) | ✓ |
| Copernicus DEM | CC BY 4.0 | ✓ | ✗ | ✓ |
| SRTM | Public Domain | ✓ | ✗ | ✓ (courtesy) |
| Overture Maps | CDLA-Permissive-2.0 | ✓ | ✗ | ✓ |
| Nominatim | ODbL 1.0 / AGPL | ✓ | ✓ | ✓ |
| GADM | Custom (Non-commercial) | ✗ | N/A | ✓ |
| Copernicus Land Cover | CC BY 4.0 | ✓ | ✗ | ✓ |
| Open-Meteo | CC BY 4.0 (NC) | ✗ | ✗ | ✓ |
| Natural Earth | Public Domain | ✓ | ✗ | ✗ |

## Detailed License Texts

### Open Database License (ODbL) 1.0 — OpenStreetMap

**Key Terms:**
- You are free to copy, distribute, transmit and adapt the data
- You must attribute the data to OpenStreetMap contributors
- If you adapt the data, you must distribute the result under the same license (share-alike)
- You must keep open any database derived from OSM data

**SPATIAL Compliance:**
- Visualization only (not redistributing derived database)
- Attribution displayed in-app and on exports
- No derived database distribution

**Required Attribution:**
```
© OpenStreetMap contributors
```

### Creative Commons Attribution 4.0 International (CC BY 4.0) — Copernicus

**Key Terms:**
- Share and adapt for any purpose, even commercially
- Must give appropriate credit
- Must indicate if changes were made
- No additional restrictions

**SPATIAL Compliance:**
- Attribution in terrain layer info and exports
- Changes indicated (exaggeration, visualization)

**Required Attribution:**
```
Contains modified Copernicus DEM data [YEAR]
```
Or for land cover:
```
© European Union, Copernicus Land Monitoring Service [YEAR]
```

### Public Domain — SRTM

**Key Terms:**
- No restrictions
- Courtesy attribution appreciated

**SPATIAL Compliance:**
- Used as fallback
- Courtesy attribution in documentation

**Attribution:**
```
SRTM data distributed by NASA/NGA
```

### Community Data License Agreement – Permissive 2.0 (CDLA-Permissive-2.0) — Overture Maps

**Key Terms:**
- Permissive license similar to BSD/MIT
- Attribution required
- No endorsement
- Patent grant

**SPATIAL Compliance:**
- Attribution in building layer info
- No endorsement implied

**Required Attribution:**
```
© Overture Maps Foundation
```

### AGPL 3.0 — Nominatim Software

**Key Terms:**
- Software license (not data)
- If you run modified version, must offer source
- Data served by Nominatim is ODbL

**SPATIAL Compliance:**
- Using public Nominatim instance (not self-hosted)
- No modification of Nominatim software
- Data attribution per ODbL

### GADM License (Custom)

**Key Terms:**
- Free for non-commercial use
- Commercial use requires permission
- Redistribution not permitted
- Attribution required

**SPATIAL Compliance:**
- Used for internal/educational purposes only
- Not redistributed
- Attribution in boundary layer info

**Required Attribution:**
```
GADM data version X.Y
```

## Attribution in SPATIAL

### In-Application Attribution

1. **Layer Info Panel:** Each layer shows source, license, attribution
2. **Status Bar:** Active data sources with license icons
3. **Export Dialog:** Full attribution included in exported files
4. **About Dialog:** Complete list of data sources and licenses

### Export Attribution

When exporting visualizations or data, SPATIAL includes:

```json
{
  "attribution": [
    "© OpenStreetMap contributors",
    "Contains modified Copernicus DEM data 2024",
    "© Overture Maps Foundation",
    "Weather data by Open-Meteo.com"
  ],
  "licenses": {
    "osm": "ODbL 1.0",
    "copernicus": "CC BY 4.0",
    "overture": "CDLA-Permissive-2.0",
    "open-meteo": "CC BY 4.0"
  },
  "sources": {
    "terrain": "Copernicus DEM 30m",
    "buildings": "OpenStreetMap / Overture Maps",
    "geocoding": "Nominatim (OSM)",
    "weather": "Open-Meteo"
  }
}
```

### Image/Map Export Attribution

For rendered images, SPATIAL adds attribution watermark:

```
© OpenStreetMap contributors | Copernicus DEM | Overture Maps | SPATIAL
```

## License Compliance Checklist

### For Each Data Source

- [ ] License identified and documented
- [ ] Commercial use permitted (or non-commercial only noted)
- [ ] Attribution requirements met
- [ ] Share-alike requirements understood
- [ ] Redistribution restrictions noted
- [ ] Attribution implemented in UI
- [ ] Attribution included in exports
- [ ] License text available in docs

### For SPATIAL Distribution

- [ ] All third-party licenses included in distribution
- [ ] No license conflicts in combined work
- [ ] Attribution not removed or obscured
- [ ] Derived database share-alike respected (ODbL)
- [ ] Non-commercial restrictions honored (GADM)

## Adding New Data Sources

### License Review Process

1. **Identify License:** Find exact license name and version
2. **Classify:** Determine category (permissive, copyleft, custom, proprietary)
3. **Assess Compatibility:** Check against SPATIAL's use cases
4. **Document:** Add to this file and `DATA_SOURCES.md`
5. **Implement:** Add attribution in UI and exports
6. **Review:** Legal review for commercial distribution

### License Compatibility Matrix

| SPATIAL Use Case | CC BY 4.0 | ODbL 1.0 | CDLA-Permissive | Public Domain | Custom NC |
|------------------|-----------|----------|-----------------|---------------|-----------|
| Visualization | ✓ | ✓ | ✓ | ✓ | ✓* |
| Analysis/Derived Data | ✓ | ✓** | ✓ | ✓ | ✓* |
| Export (User Data) | ✓ | ✓ | ✓ | ✓ | ✗ |
| Redistribution | ✓ | ✓*** | ✓ | ✓ | ✗ |
| Commercial Product | ✓ | ✓ | ✓ | ✓ | ✗ |

* Non-commercial only
** Share-alike applies to derived database
*** With share-alike compliance

## Frequently Asked Questions

### Can I use SPATIAL commercially?

Yes, SPATIAL itself is MIT licensed. However, some data sources (GADM, Open-Meteo free tier) have non-commercial restrictions. For commercial use:
- Replace GADM with OSM boundaries or commercial boundary data
- Use Open-Meteo commercial plan or alternative weather API
- Ensure OSM-derived databases comply with ODbL share-alike

### Do I need to attribute SPATIAL?

SPATIAL is MIT licensed — attribution appreciated but not required. However, you **must** attribute the underlying data sources per their licenses.

### Can I cache data locally?

Yes, for personal/educational use. Check each source's terms:
- OSM: Caching allowed, respect rate limits
- Copernicus: Caching allowed
- Nominatim: Cache results, don't bulk query
- GADM: Download once, don't redistribute

### What if a license changes?

SPATIAL monitors upstream license changes. If a license becomes incompatible:
1. Notify users via release notes
2. Provide migration path (alternative source)
3. Remove or replace in next version

## Contact

For license questions: legal@spatial.example.com

## References

- [ODbL 1.0 Full Text](https://opendatacommons.org/licenses/odbl/1.0/)
- [CC BY 4.0 Full Text](https://creativecommons.org/licenses/by/4.0/legalcode)
- [CDLA-Permissive-2.0 Full Text](https://cdla.io/permissive-2-0/)
- [AGPL 3.0 Full Text](https://www.gnu.org/licenses/agpl-3.0.html)
- [OpenStreetMap License](https://www.openstreetmap.org/copyright)
- [Copernicus Data Policy](https://www.copernicus.eu/en/access-data/data-policy)
- [Overture Maps License](https://overturemaps.org/license/)