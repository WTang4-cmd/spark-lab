"""Three pages for the DGM. Short sentences, plain words: the point is progress and the date."""
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN

BLUE = RGBColor(0x00, 0x14, 0xDC)
INK = RGBColor(0x0A, 0x10, 0x20)
GREY = RGBColor(0x5A, 0x62, 0x72)
GREEN = RGBColor(0x0B, 0x7A, 0x3B)
AMBER = RGBColor(0x9A, 0x6A, 0x00)
PALE = RGBColor(0xF4, 0xF6, 0xFB)

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
BLANK = prs.slide_layouts[6]

def slide(): return prs.slides.add_slide(BLANK)

def text(s, x, y, w, h, t, size=18, bold=False, color=INK, align=PP_ALIGN.LEFT, space=1.2):
    box = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame; tf.word_wrap = True
    for i, line in enumerate(t.split("\n")):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align; p.line_spacing = space
        r = p.add_run(); r.text = line
        r.font.size = Pt(size); r.font.bold = bold; r.font.color.rgb = color
        r.font.name = 'Calibri'
    return box

def eyebrow(s, t): text(s, 0.75, 0.45, 11.8, 0.3, t.upper(), size=10, bold=True, color=GREY)
def title(s, t, y=0.78, size=30): text(s, 0.75, y, 11.8, 0.9, t, size=size, bold=True, color=BLUE)
def rule(s, y, color=BLUE):
    b = s.shapes.add_shape(1, Inches(0.75), Inches(y), Inches(11.83), Inches(0.02))
    b.fill.solid(); b.fill.fore_color.rgb = color; b.line.fill.background()

# ---------------------------------------------------------------- 1 ----------
s = slide()
eyebrow(s, 'Spark Lab · progress brief')
title(s, 'Four weeks, and the application is finished', y=1.35, size=36)
text(s, 0.75, 2.55, 11.0, 0.5,
     'We started on 14 October. Today is day 28.', size=17, color=GREY)
rule(s, 3.25)
text(s, 0.75, 3.5, 3.4, 0.4, '28 days', size=26, bold=True, color=BLUE)
text(s, 0.75, 3.95, 3.4, 0.4, 'since the first line of the application', size=12, color=GREY)

text(s, 4.6, 3.5, 3.4, 0.4, '19 days', size=26, bold=True, color=BLUE)
text(s, 4.6, 3.95, 3.4, 0.4, 'of work on it', size=12, color=GREY)

text(s, 8.4, 3.5, 4.2, 0.4, '212 changes', size=26, bold=True, color=BLUE)
text(s, 8.4, 3.95, 4.2, 0.4, 'each one recorded and reversible', size=12, color=GREY)

text(s, 0.75, 4.85, 11.6, 0.8,
     'The tool you will open tomorrow is finished. What is not finished is the server it has to run on.',
     size=17, color=INK)
text(s, 0.75, 5.65, 11.6, 0.4,
     'Forecast go-live: 20 November, and the date is set by a certificate, not by us.',
     size=15, bold=True, color=AMBER)

# ---------------------------------------------------------------- 2 ----------
s = slide()
eyebrow(s, 'What is done')
title(s, 'Five things are finished', size=30)
rule(s, 1.62)
items = [
    ('1', 'The application', 'Ideas come in, a panel scores them, decisions are recorded. Every step is stored, not just shown.'),
    ('2', 'Sign-in', 'SLB single sign-on, working against our own tenant today. Only signed-in people can read it.'),
    ('3', 'Who may decide', 'Scoring needs a panel seat. Each gate has a named decider, and nobody decides their own idea.'),
    ('4', 'Compliance', 'Export classification done: EAR99, no third-party components. Privacy paperwork written and submitted.'),
    ('5', 'Proof it works', '671 automatic checks. The package is built and tested by starting it, not by hoping.'),
]
y = 1.95
for n, head, body in items:
    text(s, 0.75, y, 0.45, 0.4, n, size=16, bold=True, color=BLUE)
    text(s, 1.35, y - 0.03, 4.3, 0.4, head, size=15, bold=True, color=INK)
    text(s, 1.35, y + 0.32, 10.6, 0.6, body, size=11.5, color=GREY)
    y += 1.02
text(s, 0.75, 7.05, 11.6, 0.4,
     'What this means: any decision can be traced back to the person who made it, with the date and the reason.',
     size=11, color=GREY)

# ---------------------------------------------------------------- evidence ---
s = slide()
eyebrow(s, 'The work behind it · compliance')
title(s, 'Two questions answered, in writing', size=30)
rule(s, 1.62)
text(s, 0.75, 1.85, 11.8, 0.4,
     'Not a claim that we follow the process: the paperwork the process produced.', size=12, color=GREY)

s.shapes.add_picture('.shots/tcc/page-0001.png', Inches(0.9), Inches(2.35), height=Inches(3.55))
s.shapes.add_picture('.shots/dpqp/page-0001.png', Inches(6.6), Inches(2.35), height=Inches(3.55))

text(s, 0.9, 6.05, 5.3, 0.35, 'Export classification', size=12, bold=True, color=INK)
text(s, 0.9, 6.4, 5.3, 0.8,
     'EAR99. No third-party components, no cryptography beyond sign-in. Approved in one working day.',
     size=10.5, color=GREY)
text(s, 6.6, 6.05, 5.3, 0.35, 'Privacy: who can see what', size=12, bold=True, color=INK)
text(s, 6.6, 6.4, 5.3, 0.8,
     'Four roles, a permission matrix, and how access changes. Written for the reviewer, not for us.',
     size=10.5, color=GREY)

# ---------------------------------------------------------------- system -----
s = slide()
eyebrow(s, 'The work behind it · the system')
title(s, 'Every decision names a person', size=30)
rule(s, 1.62)

s.shapes.add_picture('.shots/detail-stage.png', Inches(0.75), Inches(1.85), width=Inches(11.8))
text(s, 0.75, 2.95, 11.8, 0.3,
     'Where the idea is, who holds it, what moves it, and how long it has been sitting.',
     size=10.5, color=GREY)

# left: four assessments, each with the seat the person holds
s.shapes.add_picture('.shots/detail-scores.png', Inches(0.75), Inches(3.45), height=Inches(3.15))
text(s, 0.75, 6.75, 3.2, 0.3, 'Four assessments, four seats', size=10, bold=True, color=INK)

# middle: the decision itself
s.shapes.add_picture('.shots/detail-decision.png', Inches(3.95), Inches(3.45), width=Inches(5.0))
text(s, 3.95, 5.75, 5.0, 0.3, 'One decision, with a name and a reason', size=10, bold=True, color=INK)

# right: what it means
text(s, 9.35, 3.45, 3.3, 3.2,
     'The panel scores, and the scores are never changed by the decision.\n\n'
     'If somebody overrules the panel, the record says that too - it is marked as an override, '
     'not passed off as agreement.\n\n'
     'This is what makes the record worth reading six months later.',
     size=10.5, color=INK, space=1.3)

# ---------------------------------------------------------------- 3 ----------
s = slide()
eyebrow(s, 'What is left')
title(s, 'One server, then three steps', size=30)
rule(s, 1.62)

text(s, 0.75, 1.9, 5.6, 0.35, 'Waiting now', size=13, bold=True, color=INK)
text(s, 0.75, 2.3, 5.6, 1.6,
     'The virtual machine. The request is in, and it has been waiting more than two days. Nothing on our '
     'side is missing: the subscription exists, the access is granted, and the request has everything '
     'the form asks for.',
     size=11.5, color=INK)
steps = [
    ('Server', 'Instant once it arrives'),
    ('Internal name', '2–3 days'),
    ('Certificate', '5–10 business days'),
    ('Go live', '1–2 days'),
]
y = 3.85
for head, when in steps:
    text(s, 0.75, y, 2.2, 0.35, head, size=12, bold=True, color=BLUE)
    text(s, 3.0, y, 3.4, 0.35, when, size=12, color=INK)
    y += 0.45

# The cost is one number and a list of zeroes, because the zeroes are the interesting part:
# no licence, no database, no third-party component.
text(s, 0.75, 5.75, 5.9, 0.35, 'What it costs', size=13, bold=True, color=INK)
text(s, 0.75, 6.12, 5.9, 0.95,
     'About $1,130 a year at list price: the server and its disk.\n'
     'Everything else is zero - no licence, no database, no third-party component.\n'
     'Certificate, internal name, backup and monitoring are internal services.',
     size=10.5, color=INK, space=1.3)

text(s, 7.1, 1.9, 5.4, 0.35, 'What made it slower than planned', size=13, bold=True, color=INK)
text(s, 7.1, 2.3, 5.4, 3.3,
     '1. The company AI tool has no connection to us. We read the idea with it, then paste the result in. '
     'It works, but it is a manual step.\n\n'
     '2. The server request form would not accept our subscription for four days. The list it reads had '
     'not refreshed. It was not a mistake on our side, and it was not visible until it cleared.\n\n'
     '3. The certificate takes five to ten working days and can only be ordered once the server exists. '
     'That single step is what puts us at 20 November.',
     size=11, color=INK, space=1.35)

text(s, 0.75, 7.12, 11.8, 0.3,
     '20 November is the forecast. If the certificate comes back early, everything before it is already done.',
     size=12, bold=True, color=AMBER)

prs.save('Spark-Lab-DGM-Brief-3pages.pptx')
print('written')
