"""Data quality controls - the attachment DPQP question 7.2 asks for."""
from docx import Document
from docx.shared import Pt, Cm, RGBColor

BLUE = RGBColor(0x00, 0x14, 0xDC); GREY = RGBColor(0x5A, 0x62, 0x72); DARK = RGBColor(0x1A, 0x1F, 0x2A)
doc = Document()
for s in doc.sections:
    s.top_margin = Cm(2.0); s.bottom_margin = Cm(2.0); s.left_margin = Cm(2.2); s.right_margin = Cm(2.2)
n = doc.styles['Normal']; n.font.name = 'Calibri'; n.font.size = Pt(10.5)
n.font.color.rgb = DARK; n.paragraph_format.space_after = Pt(6); n.paragraph_format.line_spacing = 1.25

def h1(t):
    p = doc.add_paragraph(); r = p.add_run(t); r.font.size = Pt(17); r.font.bold = True
    r.font.color.rgb = BLUE; p.paragraph_format.space_after = Pt(4)
def h2(t):
    p = doc.add_paragraph(); r = p.add_run(t); r.font.size = Pt(11.5); r.font.bold = True
    r.font.color.rgb = BLUE; p.paragraph_format.space_before = Pt(11); p.paragraph_format.space_after = Pt(3)
def eyebrow(t):
    p = doc.add_paragraph(); r = p.add_run(t.upper()); r.font.size = Pt(8.5); r.font.bold = True
    r.font.color.rgb = GREY; p.paragraph_format.space_after = Pt(3)
def body(t): return doc.add_paragraph(t)
def note(t):
    p = doc.add_paragraph(); r = p.add_run(t); r.font.size = Pt(9); r.font.color.rgb = GREY
    p.paragraph_format.space_after = Pt(9)

eyebrow('Spark Lab — CHG Well Construction')
h1('Data Accuracy and Completeness Controls')
p = doc.add_paragraph()
for txt, b in (('Application ', False), ('Spark Lab', True), ('   ·   DPM ', False),
               ('EAR-AA-30907', False), ('   ·   Client ID ', False),
               ('4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2', False)):
    r = p.add_run(txt); r.font.size = Pt(9.5); r.font.bold = b
    if not b: r.font.color.rgb = GREY if '·' in txt or txt.endswith(' ') else DARK
p.paragraph_format.space_after = Pt(2)
note('Submitted as the supporting document for DPQP question 7. Each control below is '
     'implemented in the application and exercised by its automated test suite.')

h2('1. All personal information is entered directly by the person concerned')
body('Nothing is received from a third party and nothing is bought, scraped or imported. A name '
     'and an alias reach the record only through the signed-in identity; a score reaches it only '
     'when a panel member submits it against their own session.')
body('The application therefore has no accuracy problem of the kind that arises when a party '
     'supplies data about somebody else: the person who records a value is the person responsible '
     'for it.')

h2('2. Validation is enforced in the server, not in the interface')
body('Every field is validated when a record is created and again on every update. Required fields '
     'are refused when empty; permitted values are checked against a closed list; length limits are '
     'applied; a stage must be one of the defined stages; and a photograph cannot be stored '
     'without a caption. A request that fails validation is refused rather than partially saved.')
body('The interface carries the same rules for a better experience, but it is not where they are '
     'enforced. A request that bypasses the page is validated the same way.')

h2('3. Corrections are recorded, not silently applied')
body('An author can correct any derived field of their own submission. When they do, the record '
     'marks that field as corrected, so a value the person changed is distinguishable from one the '
     'system derived. A reader can see which parts of a record were authored by a human and which '
     'were generated and left as they were.')
body('This was not always true. An earlier version accepted corrections in the browser and never '
     'sent them, so a person could correct a field, submit, and have the record show the original. '
     'That defect is fixed, and the behaviour is covered by the test suite so it cannot return '
     'unnoticed.')

h2('4. Every change carries an author and a timeline')
body('Each update writes an audit entry with the actor and the timestamp, and each stage change '
     'writes a transition recording who decided, at which gate, and why. The deciding identity '
     'comes from the signed-in session rather than from a name typed into a form.')

h2('5. Completeness is visible rather than assumed')
body('A record states how many of its six factors are answered and names the ones that still need '
     'the author. An incomplete record is not hidden; it says what is missing, so a panel reading '
     'it knows which parts to treat as settled.')

doc.save('DPQP-Data-Accuracy-Controls.docx')
print('docx written')
