from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.table import WD_TABLE_ALIGNMENT
BLUE=RGBColor(0,0x14,0xDC); GREY=RGBColor(0x5A,0x62,0x72); DARK=RGBColor(0x1A,0x1F,0x2A)
doc=Document()
for s in doc.sections:
    s.top_margin=Cm(2.0); s.bottom_margin=Cm(2.0); s.left_margin=Cm(2.2); s.right_margin=Cm(2.2)
n=doc.styles['Normal']; n.font.name='Calibri'; n.font.size=Pt(10.5)
n.font.color.rgb=DARK; n.paragraph_format.space_after=Pt(6); n.paragraph_format.line_spacing=1.25
def h1(t):
    p=doc.add_paragraph(); r=p.add_run(t); r.font.size=Pt(17); r.font.bold=True; r.font.color.rgb=BLUE
    p.paragraph_format.space_after=Pt(4)
def h2(t):
    p=doc.add_paragraph(); r=p.add_run(t); r.font.size=Pt(11.5); r.font.bold=True; r.font.color.rgb=BLUE
    p.paragraph_format.space_before=Pt(11); p.paragraph_format.space_after=Pt(3)
def eyebrow(t):
    p=doc.add_paragraph(); r=p.add_run(t.upper()); r.font.size=Pt(8.5); r.font.bold=True; r.font.color.rgb=GREY
    p.paragraph_format.space_after=Pt(3)
def body(t): return doc.add_paragraph(t)
def note(t):
    p=doc.add_paragraph(); r=p.add_run(t); r.font.size=Pt(9); r.font.color.rgb=GREY
    p.paragraph_format.space_after=Pt(9)

eyebrow('Spark Lab — CHG Well Construction')
h1('Cookies and Passive Collection')
p=doc.add_paragraph()
for txt,b in (('Application ',False),('Spark Lab',True),('   ·   DPM ',False),('EAR-AA-30907',False)):
    r=p.add_run(txt); r.font.size=Pt(9.5); r.font.bold=b
    if not b: r.font.color.rgb=GREY if '·' in txt or txt.endswith(' ') else DARK
p.paragraph_format.space_after=Pt(2)
note('Submitted as the documentation for DPQP question 1 on passive collection.')

h2('1. What is set')
t=doc.add_table(rows=1,cols=4); t.style='Light Grid Accent 1'; t.alignment=WD_TABLE_ALIGNMENT.CENTER
for i,x in enumerate(('Cookie','Purpose','Lifetime','Type')):
    c=t.rows[0].cells[i]; c.text=''
    r=c.paragraphs[0].add_run(x); r.font.bold=True; r.font.size=Pt(9)
for row in [('sparklab_session','Carries the signed-in session','8 hours','First party, strictly necessary'),
            ('sparklab_oidc','Holds sign-in state during the OpenID Connect round trip','10 minutes','First party, strictly necessary')]:
    cells=t.add_row().cells
    for i,x in enumerate(row):
        cells[i].text=''
        r=cells[i].paragraphs[0].add_run(x); r.font.size=Pt(9)
for row in t.rows:
    for cell in row.cells:
        for par in cell.paragraphs: par.paragraph_format.space_after=Pt(2)

h2('2. What is not set')
body('No analytics or measurement cookies. No advertising or tracking pixels. No web beacons. No '
     'third-party cookies of any kind. No social media pixels. No session recording.')
body('Nothing about a person is inferred, profiled or scored, and no data is shared with any '
     'external party.')

h2('3. Attribute settings')
body('Both cookies are set with HttpOnly, so they cannot be read by JavaScript; SameSite=Lax, so '
     'they are not sent on cross-site requests; and Secure when the application is served over '
     'HTTPS. Neither is readable by any other application: cookies are scoped to this host.')

h2('4. Browser-side storage that is not a cookie')
body('Draft text and the current state of a working screen are held in the browser\'s sessionStorage, '
     'so that a refresh does not lose what somebody has typed. That data never leaves the browser '
     'until the person submits, and it is discarded when the tab closes. It is not transmitted to '
     'any third party and is not accessible to the server until submission.')

h2('5. How a person can remove them')
body('Signing out removes the session cookie. Closing the browser tab discards the sessionStorage '
     'draft. Clearing cookies for the site removes both cookies, at the cost of having to sign in '
     'again.')
note('Neither cookie is used to identify a person beyond the session it belongs to, or to track '
     'them across sites or over time.')

doc.save('DPQP-Cookies-Statement.docx')
print('docx written')
