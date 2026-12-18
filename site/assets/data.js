/* ============================================================================
   Spark Lab — Homepage data projections
   ----------------------------------------------------------------------------
   In production these objects are produced by the read-model adapters
   (see §8.4 lib/projections). The homepage is a *projection surface*: it never
   queries OLTP tables directly and never hard-codes a number in markup.
   Swap `window.SPARKLAB_DATA` for a fetch() against
   GET /api/v1/projections/homepage and the UI contract is unchanged.
   ========================================================================== */
window.SPARKLAB_DATA = {

  /* --- Impact dashboard (PlanE 5). Every metric is a derived projection. --- */
  /* Fallback only. The figures come from /api/v1/projections/homepage, which counts the record
     store; these placeholders keep the tiles the right shape until it answers and never invent a
     number. */
  impact: [
    { key: 'ideas_submitted',   value: 0, display: '\u2014', label: 'Ideas Submitted',  icon: 'i-bulb',    delta: 'from the record store' },
    { key: 'projects_realised', value: 0, display: '\u2014', label: 'Projects Realised', icon: 'i-check',  delta: 'from the record store' },
    { key: 'cost_reduction',    value: 0, display: '\u2014', label: 'Cost Reduction',   icon: 'i-dollar', delta: 'from the record store' },
    { key: 'hours_saved',       value: 0, display: '\u2014', label: 'Hours Saved',      icon: 'i-clock',  delta: 'from the record store' },
    { key: 'saving_2027',       value: 0, display: '\u2014', label: 'Savings 2027',     icon: 'i-chart',  delta: 'from the record store' },
    { key: 'business_lines',    value: 0, display: '\u2014', label: 'Business Lines',   icon: 'i-building', delta: 'from the record store' },
    { key: 'owners',            value: 0, display: '\u2014', label: 'Owners',           icon: 'i-users',  delta: 'from the record store' }
  ],

  /* --- Catalog preview (approved homepage grid) ------------------------
     These are references into the catalog, not a second copy of
     the listing data. `title`/`tagline` are the approved card labels; stage,
     maturity, strategic alignment, sponsors and artwork are resolved from
     SPARKLAB_CATALOG at render time so the two surfaces cannot drift. --- */
  catalogPreview: [
    { slug: 'morning-meeting-ai', title: 'Morning Meeting AI', tagline: 'Automated operational reporting before the morning call' },
    { slug: 'drilling-engineering-plus', title: 'Drilling Engineering Plus', tagline: 'Integrated engineering for optimal well performance' },
    { slug: 'surface-data-portal', title: 'Surface Data Portal', tagline: 'Real-time surface data visualisation and insights' },
    { slug: 'failure-report-generator', title: 'Failure Report Generator', tagline: 'AI-powered failure analysis and reporting' }
  ],

  /* --- Lifecycle stages (Plane 3 spine). Gate evidence drives the detail bar. --- */
  stages: [
    { key: 'idea',       name: 'Idea',              engine: 'Foundry',           icon: 'i-bulb',   desc: 'New idea submitted',
      detail: 'Any employee submits a problem statement. Gate 1 scores it on value, feasibility, effort, risk and confidence against a strategic priority.',
      evidence: ['Problem statement', 'Priority alignment', 'Domain'], count: 234 },
    { key: 'foundry',    name: 'Foundry',           engine: 'Foundry',           icon: 'i-shield', desc: 'Idea validated and prioritized',
      detail: 'The Foundry panel challenges the idea, checks for existing solutions in the Catalog and produces a falsifiable hypothesis.',
      evidence: ['Prioritisation score (≥3 reviewers)', 'Expected change', 'Value thesis'], count: 148 },
    { key: 'sandbox',    name: 'Sandbox',           engine: 'Sandbox',           icon: 'i-box',    desc: 'Solution prototyped and tested',
      detail: 'A six-week experiment in a governed environment. Gate 3 asks for the runs, a before and an after measurement, a note of how somebody else would repeat it, and a second person who has looked.',
      evidence: ['Experiment plan', 'Test runs', 'Reproducibility artefact'], count: 96 },
    { key: 'studio',     name: 'Cognitive Studio',  engine: 'Cognitive Studio',  icon: 'i-brain',  desc: 'AI/ML and digital product built',
      detail: 'Models, automations and digital products are built with model cards, interfaces, guardrails and a named operations owner.',
      evidence: ['Model card / architecture', 'Interfaces & dependencies', 'Guardrails'], count: 58 },
    { key: 'deployment', name: 'Deployment',        engine: 'Deployment',        icon: 'i-rocket', desc: 'Solution deployed and creating impact',
      detail: 'Readiness, release with rollback, adoption telemetry and a finance-validated benefit case. Reusable solutions are published to the Catalog.',
      evidence: ['Readiness checklist', 'Rollback plan', 'Validated benefit case'], count: 32 }
  ],

  /* --- Live pipeline chips, positioned per stage (Plane 3 movement). --- */
  lanes: [
    { stage: 'idea',       projects: [{ code: 'Project 15', tone: 0 }] },
    { stage: 'foundry',    projects: [{ code: 'Project 13', tone: 1 }, { code: 'Project 07', tone: 0 }] },
    { stage: 'sandbox',    projects: [{ code: 'Project 12', tone: 2 }] },
    { stage: 'studio',     projects: [{ code: 'Project 09', tone: 1 }] },
    { stage: 'deployment', projects: [{ code: 'Project 09', tone: 0 }, { code: 'Project 05', tone: 2 }] }
  ],

  /* --- Strategic priorities (Plane 1). --- */
  priorities: [
    { key: 'continuous-improvement', title: 'Touch Every Well', measure: 'Incremental impact at scale',   value: '18K',     unit: 'hours saved' },
    { key: 'half-the-cost',        title: 'Half The Cost',        measure: 'Step-change efficiency',            value: '-$4.2M',  unit: 'validated' },
    { key: 'double-the-value',     title: 'Double The Value',     measure: 'More production. Better outcomes.', value: '+$12.7M', unit: 'revenue enabled' }
  ]
};
