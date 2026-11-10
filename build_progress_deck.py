"""Progress deck for the DGM: what is done, what is left, and why the date moved."""
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR

BLUE = RGBColor(0x00, 0x14, 0xDC)
INK = RGBColor(0x0A, 0x10, 0x20)
GREY = RGBColor(0x5A, 0x62, 0x72)
LIGHT = RGBColor(0xF4, 0xF6, 0xFB)
GREEN = RGBColor(0x0B, 0x7A, 0x3B)
AMBER = RGBColor(0x9A, 0x6A, 0x00)

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
BLANK = prs.slide_layouts[6]

def slide():
    return prs.slides.add_slide(BLANK)

def text(s, x, y, w, h, t, size=18, bold=False, color=INK, align=PP_ALIGN.LEFT, spacing=1.15):
    box = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.paragraphs[0].alignment = align
    for i, line in enumerate(t.split("\n")):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = spacing
        r = p.add_run(); r.text = line
        r.font.size = Pt(size); r.font.bold = bold; r.font.color.rgb = color
        r.font.name = 'Calibri'
    return box

def eyebrow(s, t):
    text(s, 0.75, 0.45, 11.8, 0.35, t.upper(), size=10, bold=True, color=GREY)

def title(s, t, y=0.78, size=30):
    text(s, 0.75, y, 11.8, 0.9, t, size=size, bold=True, color=BLUE)

def bar(s, y, h=0.02, color=BLUE):
    line = s.shapes.add_shape(1, Inches(0.75), Inches(y), Inches(11.83), Inches(h))
    line.fill.solid(); line.fill.fore_color.rgb = color; line.line.fill.background()

def rule_row(s, y, when, what, state, state_color):
    text(s, 0.75, y, 1.25, 0.4, when, size=11, bold=True, color=BLUE)
    text(s, 2.05, y, 8.15, 0.4, what, size=11.5, color=INK)
    text(s, 10.35, y, 2.2, 0.4, state, size=10.5, bold=True, color=state_color, align=PP_ALIGN.RIGHT)

# ---------------------------------------------------------------- 1 title ----
s = slide()
eyebrow(s, 'Spark Lab — CHG Well Construction')
title(s, 'Where we are, and what is left', y=1.5, size=40)
text(s, 0.75, 2.75, 10.5, 1.0,
     'An innovation portal for CHG Well Construction. Application complete and tested.\n'
     'Remaining work is infrastructure, and it is queued with other teams.',
     size=16, color=GREY)
bar(s, 4.15)
text(s, 0.75, 4.45, 5.5, 0.4, '10 November 2026', size=13, bold=True, color=INK)
text(s, 0.75, 4.85, 7.0, 0.4, 'Forecast go-live: 20 November 2026', size=13, color=AMBER, bold=True)

# ---------------------------------------------------------------- 2 done -----
s = slide()
eyebrow(s, 'Completed')
title(s, 'Four working days')
bar(s, 1.62)
text(s, 0.75, 1.85, 11.8, 0.4,
     'Every line below is finished and verified, not in progress.', size=12, color=GREY, )
rows = [
    ('4 Nov', 'TCC classification submitted with the full technical design and component statement', 'PASS · EAR99', GREEN),
    ('5 Nov', 'Access control closed: reading now requires sign-in, not only writing. Statement issued', 'DONE', GREEN),
    ('5 Nov', 'DPQP answers and four supporting documents prepared: access control, cookies, notice, data accuracy', 'DONE', GREEN),
    ('6 Nov', 'Cloud work area provisioned — subscription and ownership assigned', 'DONE', GREEN),
    ('6 Nov', 'Gate 2 and Gates 4–6 now write decisions to the record, with the signed-in identity as decider', 'DONE', GREEN),
    ('6 Nov', 'Sandbox lists ideas from the record store, so an admitted idea is visible where it is worked on', 'DONE', GREEN),
    ('7 Nov', 'Stage bar: every record answers where it is, who holds it, and what moves it on', 'DONE', GREEN),
    ('7 Nov', 'Roles renamed to the organisation: D&A Lead, OUPSD as sponsor, Project Owner', 'DONE', GREEN),
]
y = 2.35
for when, what, state, col in rows:
    rule_row(s, y, when, what, state, col)
    y += 0.52
text(s, 0.75, y + 0.15, 11.8, 0.5,
     '595 automated checks pass. Real single sign-on verified against the SLB tenant. '
     'A deployment package is built and verified by starting it.',
     size=11, color=GREY)

# ---------------------------------------------------------------- 3 left -----
s = slide()
eyebrow(s, 'Remaining')
title(s, 'Four steps, none of them ours alone')
bar(s, 1.62)
text(s, 0.75, 1.85, 11.8, 0.4,
     'The application is not waiting on development. It is waiting on a host, a name and a certificate.',
     size=12, color=GREY)
steps = [
    ('10 Nov', 'Virtual machine request', 'Submitted today. Response within 3 days, deployment 1 day.', '1–3 days', BLUE),
    ('~13 Nov', 'Internal DNS record', 'chg.sparklab.wec.slb.com — requested once the host exists.', '2–3 days', BLUE),
    ('~16 Nov', 'TLS certificate', 'Microsoft private internal certificate. This is the long pole.', '5–10 days', AMBER),
    ('~19 Nov', 'Deploy and verify', 'Install from the package, sign in, smoke test, hand over.', '1–2 days', BLUE),
]
y = 2.35
for when, what, detail, dur, col in steps:
    text(s, 0.75, y, 1.25, 0.4, when, size=11, bold=True, color=col)
    text(s, 2.05, y, 6.6, 0.4, what, size=12.5, bold=True, color=INK)
    text(s, 2.05, y + 0.32, 7.4, 0.4, detail, size=10.5, color=GREY)
    text(s, 10.35, y, 2.2, 0.4, dur, size=10.5, bold=True, color=col, align=PP_ALIGN.RIGHT)
    y += 0.85
text(s, 0.75, y + 0.1, 11.8, 0.4,
     'Dates are working days and assume each request is actioned without a query back to us.',
     size=10.5, color=GREY)

# ---------------------------------------------------------------- 4 why ------
s = slide()
eyebrow(s, 'The date')
title(s, 'Why 13 November became 20 November', size=28)
bar(s, 1.62)
text(s, 0.75, 1.9, 5.7, 0.4, 'What we said, and what changed', size=13, bold=True, color=INK)
text(s, 0.75, 2.35, 5.7, 3.2,
     'On 5 November the estimate was 13 November. It assumed the host request could be raised the '
     'same week.\n\n'
     'It could not. The form requires three lookups — subscription, cost centre and admin group — '
     'and all three were empty. Nothing on our side changed them: the subscription already existed '
     'and we already held access to it. The list the form reads refreshes on its own schedule, and '
     'the work area had been created on a Friday afternoon.\n\n'
     'Two of the three populated over the weekend. That cost four working days, and it was not '
     'visible in advance because an empty lookup cannot say why it is empty.',
     size=11.5, color=INK)

text(s, 6.85, 1.9, 5.7, 0.4, 'What this does not affect', size=13, bold=True, color=INK)
text(s, 6.85, 2.35, 5.7, 3.2,
     'The application, its authentication, its access control and its compliance paperwork are '
     'finished. None of the delay is development work.\n\n'
     'The 20 November forecast is driven by the certificate, not by us: five to ten working days, '
     'requested only after the host exists.\n\n'
     'If the certificate comes back early, everything before it is already done and the date moves '
     'earlier with it.',
     size=11.5, color=INK)
s.shapes.add_shape(1, Inches(6.6), Inches(1.85), Inches(0.015), Inches(3.9)).fill.solid()
s.shapes[-1].fill.fore_color.rgb = RGBColor(0xDD, 0xE2, 0xF0)
s.shapes[-1].line.fill.background()

# ---------------------------------------------------------------- 5 ask ------
s = slide()
eyebrow(s, 'What would help')
title(s, 'Two things, both small')
bar(s, 1.62)
items = [
    ('One field on the host request',
     'The admin group lookup is still empty. We submitted with a best guess and flagged it. If '
     'someone can tell us the group name, the host request stops being a question and becomes a '
     'queue item.'),
    ('A named contact for the certificate',
     'The TLS request sits with a different team from the host. Knowing who owns it means we can '
     'ask about progress rather than wait for a date to pass.'),
]
y = 2.2
for head, body in items:
    text(s, 0.75, y, 11.8, 0.4, head, size=15, bold=True, color=BLUE)
    text(s, 0.75, y + 0.45, 11.2, 1.0, body, size=12, color=INK)
    y += 1.75
text(s, 0.75, 6.2, 11.8, 0.5,
     'Neither of these blocks the date on its own, and neither needs a decision from the DGM. '
     'The application is ready to deploy the day a host exists.',
     size=11, color=GREY)

# ---------------------------------------------------------------- 6 close ----
s = slide()
eyebrow(s, 'Status')
title(s, 'What is already true today', size=30)
bar(s, 1.62)
facts = [
    ('Every record names a person', 'A stage change records who decided, at which gate, when, and why. Not a typed name — the signed-in identity.'),
    ('Reading needs a sign-in', 'Not only writing. Verified by asking, not by assuming.'),
    ('595 automated checks', 'Including the failures we found and fixed: corrections that never saved, and a photograph button that opened nothing.'),
    ('Compliance closed', 'EAR99 with no third-party components. The access control, cookies, privacy notice and data accuracy statements are written and submitted.'),
]
y = 2.05
for head, body in facts:
    text(s, 0.75, y, 11.8, 0.35, head, size=14, bold=True, color=INK)
    text(s, 0.75, y + 0.38, 11.2, 0.7, body, size=11, color=GREY)
    y += 1.15

prs.save('Spark-Lab-Progress-2026-11-10.pptx')
print('written:', len(prs.slides.__iter__.__self__._sldIdLst), 'slides')
