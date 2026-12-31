# Numeric ranges and three-line Word tables

Numeric range tildes must not pair across prose or chained numeric ranges.
This prevents two ranges such as 42.5~61.8% and 52~65% in the same sentence
from shrinking all intervening prose. Explicit closed numeric subscripts such
as 12~3~ remain supported. Keep the shared
Markdown parser contract for preview, cells, HTML and Word. Explicit H~2~O,
superscript and strike syntax remain supported; do not alter document source.

Word table output uses black 1 pt top/bottom borders and a black 0.5 pt bottom
border on the first physical row's cells. Explicitly suppress the left/right and
internal horizontal/vertical table borders and omit cell shading. Preserve
header repetition, spans, editable formulas, captions, references and independently
configured table text typography. Preview table styling is unchanged.

OOXML border size is expressed in eighths of a point (8 and 4). Keep these
conversion values named near the writer. Verify both native structures and the
complete export, including numeric ranges and all generated tables.
