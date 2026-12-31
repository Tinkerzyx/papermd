# Heading typography implementation

1. Add independently sanitized nullable overrides and resolve legacy values.
2. Share typography fields between body and heading segments; preserve fonts
   enumeration ownership and existing heading paragraph-gap keys.
3. Apply six scoped font aliases, canonical point properties and cancellable
   natural-font measurements; preserve Source mode and request remeasurement.
4. Carry resolved values into Word native heading styles without changing
   outline levels, sequence counters or references.
5. Cover persistence, async metrics, UI grouping, real browser geometry and
   OOXML outcomes. Run full verification, build the app, quit normally and
   replace/register/launch the Applications copy while preserving user data.
