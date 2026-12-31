# Standalone figure lines without blank separators

A top-level paragraph may contain an image on its own source line beside prose
or other image lines. Recognize those lines as independent image paragraphs
without inserting or deleting source whitespace. Shared parser output must serve
preview, figure numbering/navigation, HTML and native Word exports consistently.

A leaf parser examines the completed paragraph's Lezer inline elements and splits
only root Image elements whose entire physical line contains that image plus
optional figure attributes and whitespace. This preserves multiline code/emphasis
ownership and avoids new Markdown scanners in export/UI consumers. Lists, quotes,
tables and verbatim blocks keep their existing ownership. The existing image
semantic readers still resolve destinations and labels; one suffix helper is
shared with figureCandidate. Segment creation is linear in inline elements.

Validate consecutive figures, surrounding prose, reference images, invalid
suffixes, inline images and literal regions, incremental edits, source reveal,
chapter numbering, native Word image/caption/REF output and an unchanged
source document. Existing unresolved/duplicate-target diagnostics remain errors.
