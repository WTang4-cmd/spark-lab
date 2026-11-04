"""Build the PII flow attachment that DPQP Q8.1 asks for."""
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT

BLUE = RGBColor(0x00, 0x14, 0xDC)
GREY = RGBColor(0x5A, 0x62, 0x72)
DARK = RGBColor(0x1A, 0x1F, 0x2A)

doc = Document()

# page and base style
for section in doc.sections:
    section.top_margin = Cm(2.0)
    section.bottom_margin = Cm(2.0)
    section.left_margin = Cm(2.2)
    section.right_margin = Cm(2.2)

normal = doc.styles['Normal']
normal.font.name = 'Calibri'
normal.font.size = Pt(10.5)
normal.font.color.rgb = DARK
normal.paragraph_format.space_after = Pt(7)
normal.paragraph_format.line_spacing = 1.28


def eyebrow(text):
    p = doc.add_paragraph()
    r = p.add_run(text.upper())
    r.font.size = Pt(8.5)
    r.font.bold = True
    r.font.color.rgb = GREY
    p.paragraph_format.space_after = Pt(3)
    return p


def h1(text):
    p = doc.add_paragraph()
    r = p.add_run(text)
    r.font.size = Pt(17)
    r.font.bold = True
    r.font.color.rgb = BLUE
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(10)
    return p


def h2(text):
    p = doc.add_paragraph()
    r = p.add_run(text)
    r.font.size = Pt(12)
    r.font.bold = True
    r.font.color.rgb = BLUE
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(5)
    return p


def body(text):
    return doc.add_paragraph(text)


def bullet(text):
    p = doc.add_paragraph(text, style='List Bullet')
    p.paragraph_format.space_after = Pt(3)
    return p


def note(text):
    p = doc.add_paragraph()
    r = p.add_run(text)
    r.font.size = Pt(9.5)
    r.font.color.rgb = GREY
    p.paragraph_format.space_after = Pt(10)
    return p


# ---------------------------------------------------------------- title block
eyebrow('Spark Lab — CHG Well Construction')
h1('Personal Data Flow')
p = doc.add_paragraph()
r = p.add_run('Application '); r.font.size = Pt(9.5); r.font.color.rgb = GREY
r = p.add_run('Spark Lab'); r.font.size = Pt(9.5); r.font.bold = True
r = p.add_run('   ·   DPM '); r.font.size = Pt(9.5); r.font.color.rgb = GREY
r = p.add_run('EAR-AA-30907'); r.font.size = Pt(9.5)
r = p.add_run('   ·   Client ID '); r.font.size = Pt(9.5); r.font.color.rgb = GREY
r = p.add_run('4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2'); r.font.size = Pt(9.5)
p.paragraph_format.space_after = Pt(2)
note('This document answers DPQP question 8.1. Every statement in it was checked against the '
     'application as deployed; where the system does something inconvenient, it is stated rather '
     'than omitted.')

# ------------------------------------------------------------------ 1 exists
h2('1. What personal data exists')
rows = [
    ('Alias and email address', 'records.json, audit.json, session cookie',
     'The record must name who submitted and who decided'),
    ('Display name, typed by the panel member', 'records.json (scores)',
     'A score has to be attributable to a person'),
    ('Scores and decisions', 'records.json', 'This is the substance of the review'),
    ('Photographs', 'local upload directory', 'Evidence of a process or equipment'),
    ('Draft text', 'browser sessionStorage only', 'Survives a refresh; discarded when the tab closes'),
    ('Sign-in attempt state', 'cookie, 10 minutes', 'Prevents a forged callback'),
]
table = doc.add_table(rows=1, cols=3)
table.style = 'Light Grid Accent 1'
table.alignment = WD_TABLE_ALIGNMENT.CENTER
hdr = table.rows[0].cells
for i, text in enumerate(('Data', 'Where it lives', 'Why it is there')):
    hdr[i].text = ''
    run = hdr[i].paragraphs[0].add_run(text)
    run.font.bold = True
    run.font.size = Pt(9.5)
for data, where, why in rows:
    cells = table.add_row().cells
    for i, text in enumerate((data, where, why)):
        cells[i].text = ''
        run = cells[i].paragraphs[0].add_run(text)
        run.font.size = Pt(9)
for row in table.rows:
    for cell in row.cells:
        for par in cell.paragraphs:
            par.paragraph_format.space_after = Pt(2)

note('There is no payroll data, health data, performance rating, customer data, location data, '
     'biometric data, or special-category data of any kind.')

# ------------------------------------------------------------------- 2 from
h2('2. Where it is collected from')
bullet('The submitter, through a web form: free text describing the problem and the evidence, plus '
       'up to five photographs they choose to attach.')
bullet('The panel members, through the review screens: a score on five dimensions, a role, their '
       'name, and a decision with a reason.')
bullet('SLB Entra ID, at sign-in: alias, email address and display name, delivered over OpenID '
       'Connect. This is the only inbound automated source.')
note('No spreadsheets are uploaded. No inbound API exists. No data is scraped or imported.')

# -------------------------------------------------------------------- 3 to
h2('3. Where it is transferred to and stored')
body('Exactly one place: a single SLB-hosted application server, in local files on that host.')
bullet('records.json — the idea, its structured fields, every score and every decision, each '
       'attributed to an alias.')
bullet('audit.json — who did what, and when.')
bullet('A local upload directory — the photographs, as files.')
bullet('A signed session cookie in the browser — alias and email, eight hours, HttpOnly, '
       'SameSite=Lax, Secure over HTTPS.')
note('No database, no object store, no cloud service, no data warehouse, no backup service. '
     'Nothing is replicated anywhere else.')

# -------------------------------------------------------------- 4 processed
h2('4. In what systems it is processed')
body('One process, on one host: the application itself, written in Node.js and using only that '
     'runtime\'s standard library. There is no separate analytics system, no reporting platform, no '
     'scoring engine and no automated decision-making about any person.')

# ------------------------------------------------------------- 5 who access
h2('5. What else can access the data')
bullet('Anyone on the SLB network who can reach the application can read every record, score and '
       'photograph. Reading is open by design — an innovation portal whose ideas are hidden cannot '
       'do its job — and this is stated here because it is the broadest access in the picture.')
bullet('Writing requires a signed-in SLB identity. Scoring an idea and moving it between stages '
       'additionally require a panel role.')
bullet('No third party, no customer and no supplier has any access. Nothing is shared, sold or '
       'exported.')

# -------------------------------------------------------------- 6 leaves it
h2('6. What leaves the system')
body('Only what a person chooses to print: a six-page review document, produced through the '
     'browser, which then exists on paper or in a PDF wherever they put it.')
body('The single outbound network connection is HTTPS to login.microsoftonline.com, for the token '
     'exchange during sign-in. No record content, photograph or score is ever sent to it.')

# ------------------------------------------------------------- 7 safeguards
h2('7. Safeguards that are part of the flow')
bullet('Photographs are re-encoded in the browser before upload. That caps their size and discards '
       'the EXIF block, which on a phone photograph carries the GPS coordinates of where it was '
       'taken.')
bullet('The session cookie is signed rather than a bare identifier, so it cannot be edited to '
       'claim another identity.')
bullet('A request that writes without an identified person is refused, not recorded anonymously.')

# ---------------------------------------------------------------- 8 retention
h2('8. Retention and deletion — stated plainly')
body('There is no automatic deletion. No retention rule is implemented and no scheduled purge runs. '
     'Records are removed by an administrator editing the data store, on request. Individual '
     'photographs can be deleted through the interface; records cannot.')
body('Writing that data is deleted after a set period would be a promise the code does not keep.')

# ----------------------------------------------------------------- 9 notice
h2('9. What the submitter is told')
p = doc.add_paragraph()
p.paragraph_format.left_indent = Cm(0.6)
run = p.add_run('"Spark Lab is operated by SLB. Your name, your submissions and any photographs you '
                'attach are used to review and govern ideas within SLB, and are not shared outside '
                'it. Attach only what is needed to show the process."')
run.font.italic = True
run.font.size = Pt(10)
note('This notice is displayed on the application\'s sign-in page and is verified by an automated '
     'check, so it cannot be removed without a test failing.')

doc.save('DPQP-PII-Flow-Spark-Lab.docx')
print('written: DPQP-PII-Flow-Spark-Lab.docx')
