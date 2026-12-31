export const SPACING_IMAGE = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="80"><rect width="160" height="80" fill="#e0e5ef"/></svg>').toString('base64')
export const SPACING_DOCUMENT = [
  'Body first', 'Body second', '# Heading one', '## Heading two', '### Heading three',
  '#### Heading four', '##### Heading five', '###### Heading six',
  '$$\nx+y=1\\tag{1}\\label{eq:space}\n$$', 'Table: Table caption {#tbl:space}',
  '| A | B |\n|---|---|\n| C | D |', 'After table',
  `![Figure caption](${SPACING_IMAGE}){#fig:space}`, 'Tail',
].join('\n\n')
