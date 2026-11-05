"""Access control statement - the attachment DPQP question 3.2 asks for."""
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.table import WD_TABLE_ALIGNMENT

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
h1('Access Control Statement')
p = doc.add_paragraph()
for txt, b in (('Application ', False), ('Spark Lab', True), ('   ·   DPM ', False),
               ('EAR-AA-30907', False), ('   ·   Client ID ', False),
               ('4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2', False)):
    r = p.add_run(txt); r.font.size = Pt(9.5); r.font.bold = b
    if not b: r.font.color.rgb = GREY if '·' in txt or txt.endswith(' ') else DARK
p.paragraph_format.space_after = Pt(2)
note('Submitted as the access control document for DPQP question 3. Every statement below was '
     'verified against the deployed application, not written from intention.')

h2('1. Access is granted by the organisation, not by the application')
body('There is no sign-up, no invitation and no account creation inside the application. A person '
     'reaches it only with an SLB Entra ID account issued by the organisation. Authentication is '
     'OpenID Connect single sign-on.')
body('Reading and writing both require a signed-in identity. An unauthenticated request for a page '
     'is redirected to the sign-in page; an unauthenticated request to the API is refused with 401. '
     'The sign-in page itself and its assets are the only public surfaces.')

h2('2. Who needs access')
body('Submitters — any SLB employee or contractor in CHG Well Construction with access to the portal.')
body('Assessors — panel members holding one of the review roles: TDM, BLM, Domain SME / TLM '
     'Manager, or Finance Controller.')
body('Deciders — the accountable role for each gate, drawn from the same panel.')
body('Administrator — the application owner, who maintains the service and the role list.')

h2('3. Who can do what')
rows = [
    ('Submitter', 'Yes', 'Yes', '—', '—', '—'),
    ('Panel: TDM', 'Yes', 'Yes', 'Yes', 'Yes', '—'),
    ('Panel: BLM', 'Yes', 'Yes', 'Yes', 'Yes', '—'),
    ('Panel: Domain SME / TLM Mgr', 'Yes', 'Yes', 'Yes', 'Yes', '—'),
    ('Panel: Finance Controller', 'Yes', 'Yes', 'Yes', 'Yes', '—'),
    ('Application owner', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes'),
]
t = doc.add_table(rows=1, cols=6); t.style = 'Light Grid Accent 1'; t.alignment = WD_TABLE_ALIGNMENT.CENTER
hdr = ('Role', 'Read records', 'Submit', 'Score', 'Move stage', 'Admin')
for i, x in enumerate(hdr):
    c = t.rows[0].cells[i]; c.text = ''
    r = c.paragraphs[0].add_run(x); r.font.bold = True; r.font.size = Pt(9)
for row in rows:
    cells = t.add_row().cells
    for i, x in enumerate(row):
        cells[i].text = ''
        r = cells[i].paragraphs[0].add_run(x); r.font.size = Pt(9)
for row in t.rows:
    for cell in row.cells:
        for par in cell.paragraphs: par.paragraph_format.space_after = Pt(2)
note('Enforced in the server, not in the interface. A request that writes without an identified '
     'actor is refused; a request that scores or moves a stage from an actor without a panel role is '
     'refused with 403, which names the roles that actor does hold.')

h2('4. How access is limited to those people')
body('Authorisation is held in the application: a role list maps an SLB alias to one of the panel '
     'roles. An alias that is not in that list can read and can submit, but cannot score or move a '
     'stage. There is no self-service assignment and no request form inside the application.')
body('The role list is a plain file on the host, edited only by the application owner. That is '
     'deliberate: a named list can be read, reviewed and diffed, and it cannot change underneath the '
     'application without someone editing it. A group membership can.')

h2('5. How changes to access are controlled')
body('Adding or removing a role is an edit to that file by a named administrator, so every change has '
     'an author and a timestamp. A change takes effect on the next request; there is no restart and '
     'therefore no period in which the old permissions still apply and nobody knows it.')
body('Removing an alias from the list removes the ability to score and to move stages immediately, '
     'while leaving the ability to read. When someone leaves, their SLB account is closed under the '
     'standard offboarding process, which removes their access to the application entirely; the role '
     'list is reviewed at the same time.')

h2('6. What is recorded about access')
body('Every change to a record is written to an audit trail with the actor and the timestamp. Every '
     'stage change is written as a transition carrying who decided, at which gate, and why. The '
     'deciding identity comes from the signed-in session, not from a name typed into a form.')

doc.save('DPQP-Access-Control-Statement.docx')
print('written')
