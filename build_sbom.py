"""SBOM statement for the TCC attachment: a component inventory that says 'none'."""
from docx import Document
from docx.shared import Pt, Cm, RGBColor

BLUE = RGBColor(0x00, 0x14, 0xDC)
GREY = RGBColor(0x5A, 0x62, 0x72)
DARK = RGBColor(0x1A, 0x1F, 0x2A)

doc = Document()
for s in doc.sections:
    s.top_margin = Cm(2.0); s.bottom_margin = Cm(2.0)
    s.left_margin = Cm(2.2); s.right_margin = Cm(2.2)
n = doc.styles['Normal']; n.font.name = 'Calibri'; n.font.size = Pt(10.5)
n.font.color.rgb = DARK; n.paragraph_format.space_after = Pt(6)
n.paragraph_format.line_spacing = 1.25


def h1(t):
    p = doc.add_paragraph(); r = p.add_run(t); r.font.size = Pt(17)
    r.font.bold = True; r.font.color.rgb = BLUE
    p.paragraph_format.space_after = Pt(4)


def h2(t):
    p = doc.add_paragraph(); r = p.add_run(t); r.font.size = Pt(11.5)
    r.font.bold = True; r.font.color.rgb = BLUE
    p.paragraph_format.space_before = Pt(11); p.paragraph_format.space_after = Pt(3)


def eyebrow(t):
    p = doc.add_paragraph(); r = p.add_run(t.upper()); r.font.size = Pt(8.5)
    r.font.bold = True; r.font.color.rgb = GREY; p.paragraph_format.space_after = Pt(3)


def body(t):
    return doc.add_paragraph(t)


def mono(t):
    p = doc.add_paragraph(); r = p.add_run(t); r.font.name = 'Courier New'
    r.font.size = Pt(9.5); p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.left_indent = Cm(0.4)


def note(t):
    p = doc.add_paragraph(); r = p.add_run(t); r.font.size = Pt(9)
    r.font.color.rgb = GREY; p.paragraph_format.space_after = Pt(9)


eyebrow('Spark Lab — CHG Well Construction')
h1('Software Component Statement')
p = doc.add_paragraph()
for txt, bold in (('Application ', False), ('Spark Lab', True), ('   ·   DPM ', False),
                  ('EAR-AA-30907', False), ('   ·   Client ID ', False),
                  ('4c3cadaf-5c7a-4fc9-8a06-500f86c7bcf2', False)):
    r = p.add_run(txt); r.font.size = Pt(9.5); r.font.bold = bold
    if not bold: r.font.color.rgb = GREY if '·' in txt or txt.endswith(' ') else DARK
p.paragraph_format.space_after = Pt(2)
note('Submitted in support of the TCC review. The application has no third-party or '
     'open-source components, so this statement is an inventory that records their absence '
     'rather than listing them.')

h2('1. Component inventory')
body('Third-party components: none.')
body('Open-source components bundled with the application: none.')
body('Node.js is provided by the SLB platform as the runtime. It is not bundled with, '
     'shipped with, or vendored into the application, and the application carries no copy of it.')
note('There is no package manifest, no dependency tree and no node_modules directory. '
     'The application has four first-party modules and a static site.')

h2('2. What the application consists of')
mono('server.js    HTTP server and API routes')
mono('store.js     record store: validation, persistence, audit trail')
mono('oidc.js      OpenID Connect authentication against SLB Entra ID')
mono('site/        the browser interface (HTML, CSS, JavaScript)')
note('Runtime data lives in a separate data directory and is not part of the software.')

h2('3. Runtime modules used')
body('The Node.js standard library only: crypto, fs, http, https, path. No other module is required.')

h2('4. Cryptographic functions')
body('No cryptographic algorithm is implemented. The application calls the standard library for '
     'HMAC-SHA256 (session cookie signing), SHA-256 (PKCE challenge) and RSA-SHA256 (ID token '
     'signature verification), and uses the platform\'s TLS for transport. No cryptography library '
     'is bundled.')
body('Its cryptographic functions serve authentication and signature verification only; none is '
     'used to protect data content.')

h2('5. Controlled technology')
body('None present. No artificial intelligence or machine learning, no facial recognition, no '
     'robotics or automated systems, no edge computing, no geospatial imagery processing, no '
     'encryption for purposes other than authentication, and no oilfield exploration or '
     'production data.')

doc.save('TCC-Software-Component-Statement.docx')
print('written')
