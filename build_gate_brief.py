"""Four pages: the six gates as a reference, the route, and the ask. No speaker notes."""
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN

BLUE = RGBColor(0x00, 0x14, 0xDC)
INK  = RGBColor(0x0A, 0x10, 0x20)
GREY = RGBColor(0x5A, 0x62, 0x72)
PALE = RGBColor(0xF2, 0xF4, 0xFA)
LINE = RGBColor(0xD8, 0xDD, 0xEA)
AMBER= RGBColor(0x9A, 0x6A, 0x00)

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
BLANK = prs.slide_layouts[6]

def slide(): return prs.slides.add_slide(BLANK)

def text(s, x, y, w, h, t, size=16, bold=False, color=INK, align=PP_ALIGN.LEFT, space=1.18):
    box = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame; tf.word_wrap = True
    for i, line in enumerate(t.split("\n")):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align; p.line_spacing = space
        r = p.add_run(); r.text = line
        r.font.size = Pt(size); r.font.bold = bold; r.font.color.rgb = color
        r.font.name = 'Calibri'
    return box

def eyebrow(s, t): text(s, 0.7, 0.4, 11.9, 0.3, t.upper(), size=10, bold=True, color=GREY)
def title(s, t, y=0.7, size=30): text(s, 0.7, y, 11.9, 0.85, t, size=size, bold=True, color=BLUE)
def rule(s, y):
    b = s.shapes.add_shape(1, Inches(0.7), Inches(y), Inches(11.93), Inches(0.02))
    b.fill.solid(); b.fill.fore_color.rgb = BLUE; b.line.fill.background()

def band(s, x, y, w, h, fill=PALE):
    b = s.shapes.add_shape(1, Inches(x), Inches(y), Inches(w), Inches(h))
    b.fill.solid(); b.fill.fore_color.rgb = fill
    b.line.color.rgb = LINE
    return b

# ---------------------------------------------------------------- 1 the six ---
s = slide()
eyebrow(s, 'Spark Lab · the rules in one page')
title(s, 'Six gates, and who decides each one', size=32)
rule(s, 1.55)
text(s, 0.7, 1.72, 11.9, 0.4,
     'A record moves through nine stages. It only moves at a gate, and every gate needs a named decider.',
     size=12, color=GREY)

rows = [
    ('G1', 'Idea → Prioritised',  'Is this worth exploring?',      'Panel: 3 scores, one from the D&A Lead', 'Any panel member'),
    ('G2', 'Prioritised → Sandbox', 'Is this worth an experiment?', 'A proposal with indicators, baseline, target', 'BLM'),
    ('G3', 'Sandbox → Validated', 'Did the experiment prove it?',  'A closed experiment with runs and readings', 'COORD or CIC'),
    ('G4', 'Validated → Productising', 'Should we build it?',      'Business case and technical case', 'TDM and D&A Lead, both'),
    ('G5', 'Productising → Deployed', 'Can operations take it?',   'Release, rollback plan, named operations owner', 'OIC'),
    ('G6', 'Deployed → Realised', 'Did the benefit land?',         'Finance checks the number', 'FC and DGM, both'),
]
head = ('', 'The move', 'The question', 'What has to be on the record', 'Who signs')
y = 2.3
text(s, 0.7, y, 0.5, 0.3, head[0], size=9, bold=True, color=GREY)
text(s, 1.2, y, 2.5, 0.3, head[1], size=9, bold=True, color=GREY)
text(s, 3.9, y, 2.9, 0.3, head[2], size=9, bold=True, color=GREY)
text(s, 6.95, y, 3.1, 0.3, head[3], size=9, bold=True, color=GREY)
text(s, 10.2, y, 2.4, 0.3, head[4], size=9, bold=True, color=GREY)
y += 0.34
for g, move, q, needs, who in rows:
    text(s, 0.7, y, 0.5, 0.3, g, size=13, bold=True, color=BLUE)
    text(s, 1.2, y, 2.6, 0.3, move, size=10.5, bold=True, color=INK)
    text(s, 3.9, y, 3.0, 0.3, q, size=10.5, color=INK)
    text(s, 6.95, y, 3.1, 0.3, needs, size=9, color=GREY)
    text(s, 10.2, y, 2.45, 0.3, who, size=10.5, bold=True, color=INK)
    y += 0.62

text(s, 0.7, 6.55, 11.9, 0.6,
     'Two more things, both of which the server enforces: nobody decides their own idea, and a gate that needs\n'
     'two signatures does not move until it has both.',
     size=11, color=GREY)

# ---------------------------------------------------------------- 2 route ------
s = slide()
eyebrow(s, 'The walk-through')
title(s, 'Thirty minutes, on a fixed route', size=32)
rule(s, 1.55)
text(s, 0.7, 1.72, 11.9, 0.4,
     'Each stop makes one point. Do not open anything that is not on this list.',
     size=12, color=GREY)

stops = [
    ('4 min', 'What this is', 'Ideas become evidence, evidence becomes a product, and every step records who decided, when and why.', 'Home'),
    ('6 min', 'One idea, end to end', 'The stage bar: where it is, who holds it, what moves it on, how long it has waited.', 'Foundry'),
    ('6 min', 'What the gate needs', 'The proposal panel and the exit list. What is missing is listed, item by item.', 'Gate 2'),
    ('6 min', 'Who decides what', 'The table on the previous page. This is the part that needs a decision today.', 'This page'),
    ('4 min', 'Release and benefit', 'Operations sign it off; finance verifies the number; the DGM signs the result.', 'Delivery'),
    ('4 min', 'What comes next', 'Recording experiments and readings, then Gate 3, then where the six pages sit.', 'Brief'),
]
y = 2.3
for when, head_t, body, where in stops:
    text(s, 0.7, y, 0.75, 0.3, when, size=10, bold=True, color=BLUE)
    text(s, 1.55, y, 2.6, 0.3, head_t, size=12, bold=True, color=INK)
    text(s, 4.3, y, 6.5, 0.3, body, size=10, color=GREY)
    text(s, 10.95, y, 1.7, 0.3, where, size=9.5, bold=True, color=GREY, align=PP_ALIGN.RIGHT)
    y += 0.72

band(s, 0.7, 6.85, 11.93, 0.42, RGBColor(0xFF, 0xF6, 0xE8))
text(s, 0.85, 6.93, 11.6, 0.3,
     'Not on the list: Pipeline, Catalog, Product and Gate 3. They show sample data, or are not connected yet.',
     size=10, color=AMBER)

# ---------------------------------------------------------------- 3 ask -------
s = slide()
eyebrow(s, 'What is needed today')
title(s, 'One decision, and one agreement', size=32)
rule(s, 1.55)

text(s, 0.7, 1.85, 5.7, 0.35, '1. Confirm the decision rights', size=15, bold=True, color=BLUE)
text(s, 0.7, 2.3, 5.7, 2.6,
     'These are already in the system and the server enforces them. What they need is your confirmation, '
     'so the record has a basis other than our own reading of the organisation.',
     size=11, color=INK)
text(s, 0.7, 3.35, 5.7, 2.2,
     'G2   BLM\n'
     'G3   COORD or CIC\n'
     'G4   TDM and D&A Lead\n'
     'G5   OIC\n'
     'G6   FC and DGM',
     size=12, bold=True, color=INK, space=1.5)

text(s, 6.9, 1.85, 5.7, 0.35, '2. Agree how the role list changes', size=15, bold=True, color=BLUE)
text(s, 6.9, 2.3, 5.7, 2.6,
     'The list of who holds which seat is a file on the server, and whoever can edit that file can give '
     'themselves a seat. The proposal is that changes are approved by email from the DGM and then made by '
     'the application owner, not by the person gaining the seat.',
     size=11, color=INK)
text(s, 6.9, 4.35, 5.7, 1.6,
     'If that is agreed, every seat on the list has an approval attached to it, and the list can be '
     'produced on request with the reason each name is on it.',
     size=11, color=GREY)

text(s, 0.7, 6.7, 11.9, 0.4,
     'Neither of these needs work from us. Both make the record worth reading six months from now.',
     size=11, bold=True, color=AMBER)

# ---------------------------------------------------------------- 4 next ------
s = slide()
eyebrow(s, 'Next')
title(s, 'What is not finished, and when it will be', size=30)
rule(s, 1.55)
items = [
    ('Live now', 'The route above. Sign-in, scoring, Gate 1 decisions, the Gate 2 proposal and its exit list.'),
    ('Waiting on IT', 'The server. Requested and queued more than a week. Then an internal name, then a certificate, then deployment. Forecast: 20 November.'),
    ('Next two weeks', 'Recording experiments and readings, then Gate 3, then the six pages and where they sit in the flow.'),
    ('Cost', 'About $1,130 a year at list price. Nothing else: no licence, no database, no third-party component.'),
]
y = 1.9
for head_t, body in items:
    text(s, 0.7, y, 11.9, 0.32, head_t, size=13, bold=True, color=BLUE)
    text(s, 0.7, y + 0.36, 11.3, 0.7, body, size=11.5, color=INK)
    y += 1.2

prs.save('Spark-Lab-Gates-and-Route.pptx')
print('written')
