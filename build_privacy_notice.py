from docx import Document
from docx.shared import Pt, Cm, RGBColor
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
def quote(t):
    p=doc.add_paragraph(); r=p.add_run(t); r.font.italic=True; r.font.size=Pt(10)
    p.paragraph_format.left_indent=Cm(0.6); p.paragraph_format.space_after=Pt(8)
def note(t):
    p=doc.add_paragraph(); r=p.add_run(t); r.font.size=Pt(9); r.font.color.rgb=GREY
    p.paragraph_format.space_after=Pt(9)

eyebrow('Spark Lab — CHG Well Construction')
h1('Privacy Notice')
p=doc.add_paragraph()
for txt,b in (('Application ',False),('Spark Lab',True),('   ·   DPM ',False),('EAR-AA-30907',False)):
    r=p.add_run(txt); r.font.size=Pt(9.5); r.font.bold=b
    if not b: r.font.color.rgb=GREY if '·' in txt or txt.endswith(' ') else DARK
p.paragraph_format.space_after=Pt(2)
note('The text below is displayed in the application. It appears on the sign-in page and again in '
     'the form where an idea is written, so it is visible at the moment personal information is '
     'collected.')

h2('The notice as displayed')
quote('"Spark Lab is operated by SLB. Your name, your submission and any photographs you attach are '
      'used to review and govern ideas within SLB, and are not shared outside it. Attach only what '
      'is needed to show the process."')

h2('What it tells the person')
body('Who operates the application — SLB, so responsibility for the processing sits with the '
     'organisation rather than with the person who happens to submit a photograph.')
body('What is collected — the person\'s name, their submission, and any photographs they choose to '
     'attach. Nothing else is requested at the point of submission.')
body('What it is used for — reviewing and governing ideas within SLB.')
body('That it is not shared outside SLB.')
body('What is expected of them — attach only what is needed to show the process, which is the '
     'practical form of the instruction not to include people in photographs.')

h2('Where it is displayed')
body('On the sign-in page, before a person enters the application.')
body('In the form where an idea is written, directly beneath the text field — the point at which '
     'personal information is actually collected.')
body('Both placements are checked automatically, so the notice cannot be removed without a test '
     'failing.')

h2('What the notice does not claim')
body('It is not a consent mechanism. Access is granted by the organisation and the lawful basis is '
     'legitimate interest, which is a different thing from asking a person to agree. The notice '
     'informs; it does not seek consent it could not meaningfully obtain.')

doc.save('DPQP-Privacy-Notice.docx')
print('written')
