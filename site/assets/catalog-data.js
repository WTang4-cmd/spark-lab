/* ============================================================================
   Spark Lab — Solution Catalog (the deployment plane, Plane 4)
   ----------------------------------------------------------------------------
   Contract: every entry is a *published solution*, never a project.
   A product only appears here when its source InnovationRecord reached
   `deployed`, it carries a named owner, a support route and a maturity state.
   (Architecture §6.4 — no shadow catalogue, no orphan products.)

   In production this module is the read model of GET /api/v1/catalog/listings
   and GET /api/v1/catalog/listings/:slug. The UI contract is unchanged.
   ========================================================================== */
window.SPARKLAB_CATALOG = (function () {
  'use strict';

  /* ---------------------------------------------------------------- facets */
  /* Real CHG Well Construction business lines. The engines deliberately do NOT
     appear here: Foundry / Sandbox / Cognitive Studio are the operating layers of
     Spark Lab, not business lines, so they are the STAGES axis instead. */
  const BUSINESS_LINES = ['WCD', 'WCF', 'WCM', 'WCE'];

  /* The three operating engines (architecture §0: Foundry → Sandbox →
     Cognitive Studio → Deployment). This is the primary "which layer owns it /
     can I use it yet?" signal, and it is what the product cards surface. */
  const STAGES = [
    { key: 'foundry',    label: 'Foundry',          hint: 'Idea being validated and prioritised — not available to adopt yet', icon: 'i-shield' },
    { key: 'sandbox',    label: 'Sandbox',          hint: 'Prototyped and piloted — early adopters only',                        icon: 'i-box' },
    { key: 'studio',     label: 'Cognitive Studio', hint: 'Built as an AI, automation or digital product — available to adopt',   icon: 'i-brain' }
  ];

  /* The four operating layers as a journey, for the Pipeline view. Deployment is
     the terminal state, so listing milestones map onto it. */
  const LAYERS = ['foundry', 'sandbox', 'studio', 'deployment'];

  /* Layer metadata for the Pipeline. Deployment is the terminal milestone —
     active/scaled studio work maps onto it — and is not a catalog filter. */
  const LAYER_META = {
    foundry:    { label: 'Foundry',          hint: 'Idea being validated and prioritised — not in the catalog', icon: 'i-shield' },
    sandbox:    { label: 'Sandbox',          hint: 'Prototyped and piloted — not in the catalog',               icon: 'i-box' },
    studio:     { label: 'Cognitive Studio', hint: 'Built — enters the Solution Catalog',                       icon: 'i-brain' },
    deployment: { label: 'Deployment',       hint: 'Adopted in operations and measured',                        icon: 'i-factory' }
  };

  /* Commercial maturity of the solution (secondary to the operating engine). */
  const MATURITY = [
    { key: 'pilot',  label: 'Pilot',  hint: 'Bounded pilot — adoption is opening' },
    { key: 'active', label: 'Active', hint: 'Live in production with an operations owner' },
    { key: 'scaled', label: 'Scaled', hint: 'Adopted across regions and assets' }
  ];

  /* Strategic priorities from the homepage — what the solution is aligned to. */
  /* ============================================================ DICTIONARY ===
     Spark Lab's glossary. Both the three engines and the three strategic
     priorities are defined here and nowhere else: the homepage renders its cards
     from this, the Foundry priority picker reads the alignments, and the detail
     dialog shows whatever fields an entry carries. One source, so a definition
     cannot differ between the card and the page that explains it. */
  const ENGINES = [
    {
      key: 'foundry',
      summary: 'Capture, structure and prioritize the best ideas.',
      label: 'Foundry',
      subtitle: 'Idea Factory',
      question: 'Is this idea worth exploring?',
      definition: 'Foundry is the entry point for all innovation. It captures ideas from employees, '
        + 'structures opportunities, and prioritizes initiatives based on business value, feasibility '
        + 'and scalability.',
      why: 'Great ideas already exist across the organization, but many are never validated, funded or '
        + 'deployed. Foundry ensures that promising ideas are captured, evaluated and transformed into '
        + 'actionable innovation opportunities.',
      activities: [
        { name: 'Capture', desc: 'Collect ideas from employees, customers and operational teams.' },
        { name: 'Structure', desc: 'Convert raw ideas into clear problem statements and innovation opportunities.' },
        { name: 'Prioritize', desc: 'Evaluate value, feasibility and strategic alignment.' },
        { name: 'Challenge', desc: 'Refine assumptions and improve idea quality before experimentation.' }
      ],
      output: 'A high-quality, prioritized innovation pipeline.'
    },
    {
      key: 'sandbox',
      summary: 'Prototype, pilot and validate solutions at speed.',
      label: 'Sandbox',
      subtitle: 'Experimentation Hub',
      question: 'Can this idea work in reality?',
      definition: 'Sandbox is a controlled environment where ideas are tested before significant '
        + 'resources are committed.',
      why: 'Not every idea should become a project. Sandbox enables rapid learning, quick validation and '
        + 'controlled experimentation before scaling.',
      activities: [
        { name: 'Prototype', desc: 'Create a first version of the concept.' },
        { name: 'Pilot', desc: 'Run limited real-world experiments.' },
        { name: 'Validate', desc: 'Measure outcomes against predefined success criteria.' }
      ],
      principles: ['Fail fast', 'Learn faster', 'Measure impact', 'Reduce risk'],
      output: 'Validated concepts ready for scale.'
    },
    {
      key: 'studio',
      summary: 'Turn validated concepts into digital products.',
      label: 'Cognitive Studio',
      subtitle: 'AI & Digital Intelligence',
      question: 'Can this idea scale and create value?',
      definition: 'Cognitive Studio transforms validated concepts into deployable digital solutions '
        + 'powered by AI, automation and data.',
      why: 'Successful experiments only create value when they become repeatable solutions. Cognitive '
        + 'Studio industrializes innovation into products, workflows and digital capabilities.',
      activities: [
        { name: 'Automation', desc: 'Replace manual activities with automated workflows.' },
        { name: 'Digital Products', desc: 'Create reusable internal and customer-facing solutions.' },
        { name: 'Decision Support', desc: 'Deliver dashboards, analytics and AI-assisted insights.' }
      ],
      examples: ['AI assistants', 'Workflow automation', 'Digital portals', 'Engineering tools',
        'Operational dashboards'],
      output: 'Operational efficiency and digital differentiation.'
    }
  ];

  /* The strategic priorities. Same shape: the dialog renders whatever an entry
     carries, so these need no special casing. */
  const ALIGNMENTS = [
    {
      key: 'half-the-cost',
      label: 'Half The Cost',
      note: 'Step-change efficiency',
      description: 'Eliminate waste, reduce manual effort, simplify workflows and improve resource '
        + 'utilization across Well Construction operations.',
      definition: 'Reduce the cost of delivering Well Construction services without compromising '
        + 'quality, safety or performance.',
      focus: ['Workflow automation', 'Resource optimization', 'Elimination of non-value-added activities',
        'Reduction of manual effort', 'Cost avoidance'],
      metrics: ['Hours saved', 'Cost reduction', 'Process efficiency', 'Utilization improvement']
    },
    {
      key: 'double-the-value',
      label: 'Double The Value',
      note: 'More production. Better outcomes.',
      description: 'Create competitive advantage through higher performance, faster delivery, stronger '
        + 'customer outcomes and digital differentiation.',
      definition: 'Increase value delivered to customers through better performance, faster execution '
        + 'and differentiated capabilities.',
      focus: ['Customer-facing digital solutions', 'Engineering optimization', 'Performance improvement',
        'Operational intelligence', 'Competitive differentiation'],
      metrics: ['Revenue enabled', 'Customer value', 'Service quality', 'Operational performance']
    },
    {
      key: 'continuous-improvement',
      label: 'Continuous Improvement',
      note: 'Incremental impact at scale.',
      description: 'Enable a culture of experimentation, learning and incremental innovation across '
        + 'every level of the organization.',
      definition: 'Build a culture where every employee continuously identifies, tests and scales better '
        + 'ways of working.',
      focus: ['Lessons learned', 'Operational excellence', 'Standardization', 'Quality improvement',
        'Knowledge reuse'],
      metrics: ['Ideas submitted', 'Ideas validated', 'Adoption rate', 'Repeatability']
    }
  ];

  const CATEGORIES = [
    { key: 'ai',          name: 'AI Solutions',   short: 'AI',         icon: 'i-brain',  desc: 'Models and decision support in production' },
    { key: 'automation',  name: 'Automation',     short: 'Automation', icon: 'i-gear',   desc: 'Removing manual, repetitive work' },
    { key: 'operations',  name: 'Digital Operations', short: 'Digital Ops', icon: 'i-tools', desc: 'Running the well construction operation' },
    { key: 'customer',    name: 'Customer Facing Solutions', short: 'Customer', icon: 'i-users', desc: 'What our customers touch and value' },
    { key: 'productivity',name: 'Internal Productivity', short: 'Productivity', icon: 'i-doc', desc: 'How our teams get work done' }
  ];

  /* -------------------------------------------------------------- catalogue */
  const PRODUCTS = [
    /* ============================ DIGITAL OPERATIONS ====================== */

    {
      slug: 'surface-data-portal',
      name: 'Surface Data Portal',
      shortName: 'SDP',
      cardTitle: 'Surface Data Portal',
      cardTagline: 'Real-time surface data visualisation and insights',
      stage: 'studio',
      showInMarketplace: true,
      featured: true,
      featuredOrder: 2,
      maturity: 'active',
      alignment: 'continuous-improvement',
      businessLines: ['WCF'],
      sponsors: {
        business:  { name: 'Moe Lee', role: 'Business Owner · Real-time Data' },
        technical: { name: 'Daniel Whitfield', role: 'Technical Owner · Data Platforms' }
      },
      tagline: 'Real-time surface data visualisation and insights',
      description: 'Aggregates rig surface data into a single real-time view with alerting and KPI ' +
        'tracking, giving engineers and operations one shared picture of what the well is doing right now.',
      category: 'operations',
      impact: 'Removed 3 manual data consolidation roles per region and cut data latency from hours to seconds',
      businessImpact: [
        { label: 'Data latency', value: '14 h → 20 s', direction: 'down' },
        { label: 'Manual consolidation', value: '-3 FTE/region', direction: 'down' },
        { label: 'Alert response time', value: '-45%', direction: 'down' }
      ],
      reuse: { users: 960, locations: 19, value: 980000, hoursSaved: 2600 },
      lastUpdated: '2026-08-30',
      version: '2.1.3',
      problem: 'Surface data arrived in several systems with different latencies and definitions. Engineers ' +
        'reconciled spreadsheets before every morning call, and operations made decisions on numbers that ' +
        'were already hours old.',
      value: 'One real-time surface picture with governed metric definitions. The reconciliation work ' +
        'disappears, and alerts are raised against the same numbers everybody else is looking at.',
      deployment: {
        environment: 'SLB Azure · historian connector (WITSML / OPC-UA)',
        scope: '19 rigs · North Sea, Middle East, US Land',
        since: '2025-01-20',
        operationsOwner: 'Real-time Operations Centre',
        supportRoute: 'Spark Lab support queue · RTOC duty engineer',
        telemetry: 'Stream health, sensor freshness, alert acknowledgement telemetry',
        dataClassification: 'Internal',
        rollback: 'Blue/green stream switch with 15-minute rollback window'
      },
      related: ['well-integrity-sentinel', 'drilling-engineering-plus']
    },

    {
      slug: 'drilling-engineering-plus',
      name: 'Drilling Engineering Plus',
      shortName: 'DEP',
      cardTitle: 'Drilling Engineering Plus',
      cardTagline: 'Integrated engineering for optimal well performance',
      stage: 'studio',
      showInMarketplace: true,
      featured: true,
      featuredOrder: 3,
      maturity: 'active',
      alignment: 'double-the-value',
      businessLines: ['WCD', 'WCE'],
      sponsors: {
        business:  { name: 'Jane Smith', role: 'Business Owner · Drilling Engineering' },
        technical: { name: 'Omar Haddad', role: 'Technical Owner · Engineering Analytics' }
      },
      tagline: 'Integrated engineering for optimal well performance',
      description: 'Connects hydraulics, torque-and-drag, and bit performance models into one engineering ' +
        'workspace so the well plan is optimised as one system rather than three disconnected models.',
      category: 'ai',
      impact: 'Improved rate of penetration by 12% on engineered wells and reduced plan revisions by a third',
      businessImpact: [
        { label: 'Rate of penetration', value: '+12%', direction: 'up' },
        { label: 'Plan revisions', value: '-34%', direction: 'down' },
        { label: 'Engineering hours/well', value: '-58 h', direction: 'down' }
      ],
      reuse: { users: 640, locations: 12, value: 3300000, hoursSaved: 3100 },
      lastUpdated: '2026-09-04',
      version: '4.0.2',
      problem: 'Drilling engineering models were run in isolation. Hydraulics, torque-and-drag and bit ' +
        'selection each produced their own optimum, and the well plan became a negotiation between ' +
        'spreadsheets instead of a single engineered design.',
      value: 'A coupled model set with one set of assumptions. When a parameter changes, the effect on ' +
        'every downstream model is visible immediately, so the plan that reaches the rig is the plan that ' +
        'was actually engineered.',
      deployment: {
        environment: 'SLB Azure · GPU node pool for model runs',
        scope: 'Global engineering community · 12 locations',
        since: '2024-11-05',
        operationsOwner: 'Drilling Engineering Technical Authority',
        supportRoute: 'Spark Lab support queue · TA review board',
        telemetry: 'Model run volume, parameter overrides, adoption by well phase',
        dataClassification: 'Internal',
        rollback: 'Model registry pinning; previous model version restorable per well'
      },
      related: ['surface-data-portal', 'rig-move-optimizer']
    },

    /* ================================ AI ================================= */
    {
      slug: 'failure-report-generator',
      name: 'Failure Report Generator',
      shortName: 'FRG',
      cardTitle: 'Failure Report Generator',
      cardTagline: 'AI-powered failure analysis and reporting',
      stage: 'sandbox',
      showInMarketplace: false,
      maturity: 'pilot',
      alignment: 'half-the-cost',
      businessLines: ['WCF'],
      sponsors: {
        business:  { name: 'Sarah Chen', role: 'Business Owner · Reliability' },
        technical: { name: 'Omar Haddad', role: 'Technical Owner · AI Engineering' }
      },
      tagline: 'AI-powered failure analysis and reporting',
      description: 'Reads failure evidence — sensor traces, maintenance records, shift notes — and drafts a ' +
        'root-cause report with the supporting evidence already attached, ready for engineering review.',
      category: 'ai',
      impact: 'Cut failure report turnaround from 9 days to under 2 and lifted root-cause coverage to 94%',
      businessImpact: [
        { label: 'Report turnaround', value: '9 d → 2 d', direction: 'down' },
        { label: 'Root-cause coverage', value: '94%', direction: 'up' },
        { label: 'Rework of reports', value: '-70%', direction: 'down' }
      ],
      reuse: { users: 520, locations: 15, value: 410000, hoursSaved: 1900 },
      lastUpdated: '2026-09-22',
      version: '2.6.0',
      problem: 'Failure reports were written from memory days after the event, by engineers who had already ' +
        'moved to the next well. Evidence was scattered across systems and root cause was often asserted ' +
        'rather than demonstrated, so the same failure recurred.',
      value: 'The model assembles the evidence and drafts the analysis; the engineer reviews and signs. ' +
        'Turnaround collapses, quality becomes consistent, and the failure library starts to predict rather ' +
        'than describe.',
      deployment: {
        environment: 'SLB Azure · LLM endpoint with retrieval over the failure library',
        scope: 'Global · all reporting business lines',
        since: '2025-06-02',
        operationsOwner: 'Reliability Engineering',
        supportRoute: 'Spark Lab support queue · model card review quarterly',
        telemetry: 'Draft acceptance rate, edits per report, hallucination flags, drift monitor',
        dataClassification: 'Internal · human-in-the-loop required before issue',
        rollback: 'Model version pinning with instant fallback to the previous prompt/model pair'
      },
      related: ['cam-failure', 'invoice-anomaly-detector', 'well-integrity-sentinel']
    },

    {
      slug: 'morning-meeting-ai',
      name: 'Morning Meeting AI',
      shortName: 'MMA',
      cardTitle: 'Morning Meeting AI',
      cardTagline: 'Automated daily operations briefing',
      stage: 'studio',
      showInMarketplace: true,
      featured: true,
      featuredOrder: 1,
      maturity: 'scaled',
      alignment: 'double-the-value',
      businessLines: ['WCM'],
      sponsors: {
        business:  { name: 'Aisha Rahman', role: 'Business Owner · Operations Intelligence' },
        technical: { name: 'Nadia Karim', role: 'Technical Owner · AI Engineering' }
      },
      tagline: 'Automated daily operations briefing for the morning call',
      description: 'Assembles the overnight picture — progress, NPT events, HSE observations, lookahead — ' +
        'into a structured briefing, so the morning call starts with analysis instead of data collection.',
      category: 'ai',
      impact: 'Saves 55 minutes per rig per day and standardises the briefing across every region',
      businessImpact: [
        { label: 'Call preparation', value: '-55 min/rig/day', direction: 'down' },
        { label: 'Action capture', value: '+41%', direction: 'up' },
        { label: 'Briefing consistency', value: '92%', direction: 'up' }
      ],
      reuse: { users: 2410, locations: 34, value: 1450000, hoursSaved: 6800 },
      lastUpdated: '2026-09-26',
      version: '1.9.4',
      problem: 'Every rig spent the first hour of every day assembling the same briefing by hand, from the ' +
        'same systems, with a quality that depended entirely on who was on shift.',
      value: 'The briefing is generated before the call, with the analysis already done. Meeting time moves ' +
        'from reporting to deciding, and every rig receives the same standard of briefing.',
      deployment: {
        environment: 'SLB Azure · multi-source ingestion (DDR, WITSML, HSE, planning)',
        scope: '34 rigs · all regions',
        since: '2025-02-17',
        operationsOwner: 'Wells Construction Operations',
        supportRoute: 'Spark Lab support queue · regional super-users',
        telemetry: 'Generated vs attended briefings, edit rate, meeting duration',
        dataClassification: 'Internal',
        rollback: 'Per-rig disable; manual briefing template remains available'
      },
      related: ['automated-ddr', 'surface-data-portal']
    },

    {
      slug: 'well-integrity-sentinel',
      name: 'Well Integrity Sentinel',
      shortName: 'WIS',
      cardTitle: 'Well Integrity Sentinel',
      cardTagline: 'Barrier health monitoring with predictive alerts',
      stage: 'sandbox',
      showInMarketplace: false,
      maturity: 'pilot',
      alignment: 'continuous-improvement',
      businessLines: ['WCE'],
      sponsors: {
        business:  { name: 'Sarah Chen', role: 'Business Owner · Well Integrity' },
        technical: { name: 'Omar Haddad', role: 'Technical Owner · AI Engineering' }
      },
      tagline: 'Barrier health monitoring with predictive anomaly alerts',
      description: 'Monitors well barrier envelopes continuously and raises a prioritised alert when a ' +
        'parameter trend indicates a developing integrity issue, with the contributing evidence attached.',
      category: 'ai',
      impact: 'Detected 3 barrier anomalies 6–11 days earlier than manual review in pilot operations',
      businessImpact: [
        { label: 'Detection lead time', value: '+8 days', direction: 'up' },
        { label: 'False alerts', value: '<9%', direction: 'down' },
        { label: 'Barrier reviews automated', value: '78%', direction: 'up' }
      ],
      reuse: { users: 180, locations: 4, value: 620000, hoursSaved: 700 },
      lastUpdated: '2026-09-12',
      version: '0.9.1',
      problem: 'Barrier health was reviewed periodically by sampling trends. Between reviews, developing ' +
        'integrity issues could go unnoticed until they became expensive — or reportable.',
      value: 'Continuous, model-driven barrier surveillance with a prioritised queue for the integrity ' +
        'engineer. Early detection converts integrity events into planned interventions.',
      deployment: {
        environment: 'SLB Azure · pilot tenant',
        scope: 'Pilot · 4 wells, 1 region (WCE)',
        since: '2026-07-01',
        operationsOwner: 'Well Integrity Engineering (pilot sponsor)',
        supportRoute: 'Pilot working group · weekly model review',
        telemetry: 'Alert precision/recall review, engineer disposition of each alert',
        dataClassification: 'Confidential · IP-restricted during pilot',
        rollback: 'Pilot feature flag; no production dependency'
      },
      related: ['failure-report-generator', 'surface-data-portal', 'cam-failure']
    },

    /* ============================= AUTOMATION ============================= */
    {
      slug: 'automated-ddr',
      name: 'Automated Daily Drilling Report',
      shortName: 'Auto-DDR',
      cardTitle: 'Automated Daily Drilling Report',
      cardTagline: 'Removes manual midnight reporting from every rig',
      stage: 'studio',
      showInMarketplace: true,
      maturity: 'scaled',
      alignment: 'half-the-cost',
      businessLines: ['WCM'],
      sponsors: {
        business:  { name: 'Moe Lee', role: 'Business Owner · Rig Operations' },
        technical: { name: 'Daniel Whitfield', role: 'Technical Owner · Automation' }
      },
      tagline: 'Removes manual midnight reporting from every rig',
      description: 'Generates the daily drilling report from live rig data and shift events, with the ' +
        'night engineer reviewing an assembled narrative instead of typing one from scratch.',
      category: 'automation',
      impact: 'Eliminated ~90 minutes of manual reporting per rig per day with zero late reports since rollout',
      businessImpact: [
        { label: 'Reporting time', value: '-90 min/rig/day', direction: 'down' },
        { label: 'Late reports', value: '0 since rollout', direction: 'down' },
        { label: 'Data completeness', value: '99.2%', direction: 'up' }
      ],
      reuse: { users: 1620, locations: 34, value: 820000, hoursSaved: 7400 },
      lastUpdated: '2026-08-11',
      version: '3.1.0',
      problem: 'The daily report was typed by hand at the end of a 12-hour shift by the person least able ' +
        'to spare the time, using data that already existed in other systems.',
      value: 'The report becomes a generated artefact with human review. Data entry errors disappear, ' +
        'reporting stops consuming shift handover, and the same structured data feeds downstream analytics.',
      deployment: {
        environment: 'SLB Azure · rig data connectors',
        scope: '34 rigs · global',
        since: '2024-08-19',
        operationsOwner: 'Rig Operations Support',
        supportRoute: 'Spark Lab support queue · night-shift cover',
        telemetry: 'Report generation success, review time, correction rate',
        dataClassification: 'Internal',
        rollback: 'Manual report template retained as fallback; per-rig toggle'
      },
      related: ['morning-meeting-ai', 'surface-data-portal']
    },

    {
      slug: 'invoice-anomaly-detector',
      name: 'Invoice Anomaly Detector',
      shortName: 'IAD',
      cardTitle: 'Invoice Anomaly Detector',
      cardTagline: 'Flags billing anomalies before they are paid',
      stage: 'studio',
      showInMarketplace: true,
      maturity: 'active',
      alignment: 'half-the-cost',
      businessLines: ['WCE'],
      sponsors: {
        business:  { name: 'Priya Nair', role: 'Business Owner · Finance Operations' },
        technical: { name: 'Lucas Meyer', role: 'Technical Owner · Automation' }
      },
      tagline: 'Flags billing anomalies before they are paid',
      description: 'Reconciles third-party invoices against contracted rates and actual field tickets, ' +
        'flagging discrepancies for review before payment runs.',
      category: 'automation',
      impact: 'Recovered $1.4M in the first four quarters by catching billing discrepancies pre-payment',
      businessImpact: [
        { label: 'Recovered value', value: '$1.4M', direction: 'up' },
        { label: 'Review coverage', value: '100% of invoices', direction: 'up' },
        { label: 'Reconciliation effort', value: '-65%', direction: 'down' }
      ],
      reuse: { users: 240, locations: 8, value: 1400000, hoursSaved: 1300 },
      lastUpdated: '2026-07-28',
      version: '2.3.1',
      problem: 'Invoice reconciliation was sampled, not exhaustive. Discrepancies that were caught depended ' +
        'on an individual noticing them, and recovery was usually too late to be recoverable.',
      value: 'Every invoice is checked against contract and field evidence before payment. The saving is ' +
        'not just the recovered amount — it removes the manual sampling effort and makes the control auditable.',
      deployment: {
        environment: 'SLB Azure · ERP read-only connector',
        scope: '8 business units',
        since: '2025-09-15',
        operationsOwner: 'Finance Operations',
        supportRoute: 'Spark Lab support queue · finance control owner',
        telemetry: 'Flag rate, false-positive rate, recovered value ledger',
        dataClassification: 'Confidential · finance restricted',
        rollback: 'Detector advisory only; payment process unaffected on failure'
      },
      related: ['failure-report-generator', 'customer-service-portal', 'drilling-engineering-plus']
    },

    {
      slug: 'rig-move-optimizer',
      name: 'Rig Move Optimizer',
      shortName: 'RMO',
      cardTitle: 'Rig Move Optimizer',
      cardTagline: 'Automated logistics planning for rig moves',
      stage: 'sandbox',
      showInMarketplace: false,
      maturity: 'pilot',
      alignment: 'continuous-improvement',
      businessLines: ['WCM'],
      sponsors: {
        business:  { name: 'Tomás Oliveira', role: 'Business Owner · Logistics' },
        technical: { name: 'Lucas Meyer', role: 'Technical Owner · Automation' }
      },
      tagline: 'Automated logistics planning for rig moves',
      description: 'Builds the rig move plan from equipment manifests, permits and route constraints, and ' +
        're-plans automatically when a constraint changes.',
      category: 'automation',
      impact: 'Cut rig move planning from 3 days to 4 hours and reduced move overruns by 22% in pilot',
      businessImpact: [
        { label: 'Planning time', value: '3 d → 4 h', direction: 'down' },
        { label: 'Move overruns', value: '-22%', direction: 'down' },
        { label: 'Permit conflicts caught pre-move', value: '17', direction: 'up' }
      ],
      reuse: { users: 130, locations: 3, value: 380000, hoursSaved: 900 },
      lastUpdated: '2026-09-08',
      version: '0.8.3',
      problem: 'Rig move planning depended on a handful of experienced planners and a spreadsheet that ' +
        'nobody else could safely edit. A single permit change invalidated days of work.',
      value: 'Planning logic is encoded once and re-applied in seconds when constraints change. Planners ' +
        'spend their time on judgement calls, not on rebuilding the same plan.',
      deployment: {
        environment: 'SLB Azure · pilot tenant',
        scope: 'Pilot · 3 rigs, 1 region (WCM)',
        since: '2026-06-10',
        operationsOwner: 'Logistics & Supply Chain (pilot sponsor)',
        supportRoute: 'Pilot working group · weekly plan review',
        telemetry: 'Plan acceptance, re-plan frequency, constraint override log',
        dataClassification: 'Internal',
        rollback: 'Pilot feature flag; existing planner spreadsheet unchanged'
      },
      related: ['surface-data-portal', 'drilling-engineering-plus']
    },

    /* ========================= CUSTOMER FACING =========================== */
    {
      slug: 'customer-service-portal',
      name: 'Customer Service Portal',
      shortName: 'CSP',
      cardTitle: 'Customer Service Portal',
      cardTagline: 'Self-service visibility for customers',
      stage: 'studio',
      showInMarketplace: true,
      maturity: 'active',
      alignment: 'double-the-value',
      businessLines: ['WCF'],
      sponsors: {
        business:  { name: 'Elena Petrova', role: 'Business Owner · Customer Experience' },
        technical: { name: 'Daniel Whitfield', role: 'Technical Owner · Digital Products' }
      },
      tagline: 'Self-service visibility of service delivery for customers',
      description: 'Gives customers a governed view of job progress, delivered services and performance ' +
        'against plan, replacing status emails and ad-hoc reporting.',
      category: 'customer',
      impact: 'Reduced status enquiries by 44% and is credited in $5.2M of contract renewals',
      businessImpact: [
        { label: 'Status enquiries', value: '-44%', direction: 'down' },
        { label: 'Renewal influence', value: '$5.2M', direction: 'up' },
        { label: 'Customer satisfaction', value: '+11 pts', direction: 'up' }
      ],
      reuse: { users: 890, locations: 21, value: 5200000, hoursSaved: 1500 },
      lastUpdated: '2026-08-22',
      version: '3.0.4',
      problem: 'Customers asked for status by email, and each account team answered in its own format. ' +
        'Perceived performance depended on how well the account manager communicated, not on delivery.',
      value: 'Delivery performance becomes visible to the customer in a consistent, governed form. Account ' +
        'teams stop writing status updates and start acting on the same data the customer sees.',
      deployment: {
        environment: 'SLB Azure · customer-facing tenant with SSO federation',
        scope: '21 locations · 40+ customer organisations',
        since: '2025-04-07',
        operationsOwner: 'Customer Experience Operations',
        supportRoute: 'Spark Lab support queue · account escalation path',
        telemetry: 'Portal sessions, enquiry deflection, satisfaction survey',
        dataClassification: 'Customer-confidential · data-sharing agreement required',
        rollback: 'Per-customer disable; account reporting fallback'
      },
      related: ['invoice-anomaly-detector', 'surface-data-portal']
    },

    /* ========================== INTERNAL PRODUCTIVITY ==================== */
    {
      slug: 'cam-failure',
      name: 'CAM Failure Analysis',
      shortName: 'CAM-FA',
      cardTitle: 'CAM Failure Analysis',
      cardTagline: 'Statistical failure analytics across the fleet',
      stage: 'studio',
      showInMarketplace: true,
      maturity: 'scaled',
      alignment: 'continuous-improvement',
      businessLines: ['WCE'],
      sponsors: {
        business:  { name: 'Jane Smith', role: 'Business Owner · Reliability Analytics' },
        technical: { name: 'Omar Haddad', role: 'Technical Owner · Data Science' }
      },
      tagline: 'Statistical failure analytics across the equipment fleet',
      description: 'Applies condition-based and statistical modelling to failure history, surfacing the ' +
        'failure modes that actually dominate cost across the fleet.',
      category: 'ai',
      impact: 'Identified 4 dominant failure modes accounting for 61% of fleet downtime cost',
      businessImpact: [
        { label: 'Downtime cost addressed', value: '61%', direction: 'down' },
        { label: 'Failure modes quantified', value: '4 of 38', direction: 'up' },
        { label: 'Analyst time per study', value: '-3 weeks', direction: 'down' }
      ],
      reuse: { users: 310, locations: 14, value: 1900000, hoursSaved: 2200 },
      lastUpdated: '2026-06-30',
      version: '5.2.0',
      problem: 'Failure data was abundant but unstructured. Every reliability study started from scratch, ' +
        'and the resulting conclusions were not comparable between assets or regions.',
      value: 'One statistical model over the whole failure history, refreshed continuously. Reliability ' +
        'decisions stop being anecdotal and start being ranked by cost impact.',
      deployment: {
        environment: 'SLB Azure · maintenance and failure data warehouse',
        scope: 'Global fleet · 14 locations',
        since: '2024-05-27',
        operationsOwner: 'Reliability Engineering',
        supportRoute: 'Spark Lab support queue · reliability community of practice',
        telemetry: 'Study generation, model refresh, decision linkage',
        dataClassification: 'Internal',
        rollback: 'Read-only analytics; no operational dependency'
      },
      related: ['failure-report-generator', 'well-integrity-sentinel', 'drilling-engineering-plus']
    },

    {
      slug: 'competency-copilot',
      name: 'Competency Copilot',
      shortName: 'CC',
      cardTitle: 'Competency Copilot',
      cardTagline: 'On-demand procedural guidance for field crews',
      stage: 'studio',
      showInMarketplace: true,
      maturity: 'active',
      alignment: 'half-the-cost',
      businessLines: ['WCD'],
      sponsors: {
        business:  { name: 'Aisha Rahman', role: 'Business Owner · Workforce Enablement' },
        technical: { name: 'Nadia Karim', role: 'Technical Owner · AI Engineering' }
      },
      tagline: 'On-demand procedural guidance for field crews',
      description: 'Answers procedural and competency questions in the field with citations back to the ' +
        'approved SLB standard, in the crew member’s language.',
      category: 'productivity',
      impact: 'Answered 74% of field procedural questions without escalation in the first six months',
      businessImpact: [
        { label: 'Questions resolved in-field', value: '74%', direction: 'up' },
        { label: 'Escalations to supervisor', value: '-38%', direction: 'down' },
        { label: 'Onboarding time', value: '-2 weeks', direction: 'down' }
      ],
      reuse: { users: 3200, locations: 29, value: 560000, hoursSaved: 2400 },
      lastUpdated: '2026-09-19',
      version: '1.4.2',
      problem: 'Procedural knowledge was locked in documents that were hard to search from a rig floor, so ' +
        'crews either asked a supervisor or relied on memory.',
      value: 'Approved standards become answerable in the moment, with the citation attached so the crew ' +
        'member can verify the source. Escalations drop and new crew become productive faster.',
      deployment: {
        environment: 'SLB Azure · retrieval over the approved standards library',
        scope: '29 locations · 6 languages',
        since: '2026-01-12',
        operationsOwner: 'Workforce Enablement',
        supportRoute: 'Spark Lab support queue · competency assurance team',
        telemetry: 'Question volume, answer acceptance, citation click-through, drift monitor',
        dataClassification: 'Internal · human-in-the-loop advisory only',
        rollback: 'Model and index pinning; advisory-only design means no operational risk'
      },
      related: ['morning-meeting-ai', 'automated-ddr']
    }
  ];

  /* --------------------------------- helpers ------------------------------ */
  const bySlug = {};
  PRODUCTS.forEach((p) => { bySlug[p.slug] = p; });

  function list() { return PRODUCTS.slice(); }
  function get(slug) { return bySlug[slug] || null; }

  /* The catalogue is the *listed* set: a solution must have been built
     (Cognitive Studio) or deployed. Foundry and Sandbox work is not for sale —
     it belongs to the Pipeline. */
  function listed() { return PRODUCTS.filter((p) => p.showInMarketplace === true); }
  function pipelineItems() { return PRODUCTS.filter((p) => p.showInMarketplace !== true); }

  /* Which operating layer a listing currently sits in. Studio work that is
     already active or scaled has reached operations. */
  function layerOf(p) {
    if (p.stage !== 'studio') return p.stage;
    return (p.maturity === 'active' || p.maturity === 'scaled') ? 'deployment' : 'studio';
  }

  /* The Pipeline: every project, grouped by the layer that owns it, newest first.
     Foundry has no published listing yet — the empty layer is shown honestly. */
  function pipeline() {
    const all = list();
    return LAYERS.map((key) => {
      const items = all.filter((p) => layerOf(p) === key)
        .sort((a, b) => String(b.deployment.since).localeCompare(String(a.deployment.since)));
      const meta = LAYER_META[key] || {};
      return {
        key,
        label: meta.label || key,
        hint: meta.hint || '',
        icon: meta.icon || 'i-grid',
        count: items.length,
        listed: items.filter((p) => p.showInMarketplace === true).length,
        items
      };
    });
  }

  function pipelineStats() {
    const all = list();
    const inCat = listed();
    const pilots = all.filter((p) => p.maturity === 'pilot');
    const sum = (arr, fn) => arr.reduce((acc, p) => acc + fn(p), 0);
    return {
      total: all.length,
      inCatalog: inCat.length,
      notYet: all.length - inCat.length,
      pilots: pilots.length,
      pilotUsers: sum(pilots, (p) => p.reuse.users),
      pilotLocations: sum(pilots, (p) => p.reuse.locations),
      pilotHours: sum(pilots, (p) => p.reuse.hoursSaved),
      pilotValue: sum(pilots, (p) => p.reuse.value)
    };
  }

  function featured() {
    return listed().filter((p) => p.featured).sort((a, b) => a.featuredOrder - b.featuredOrder);
  }

  function related(product, limit) {
    const slugs = (product && product.related) || [];
    return slugs.map(get).filter(Boolean).slice(0, limit || 3);
  }

  /* --- facet lookups: every label is resolved from the facet definitions, so
     the UI never hard-codes a stage, maturity or alignment string. ---------- */
  const facet = (arr, key) => arr.filter((x) => x.key === key)[0] || null;

  function stage(key)        { return facet(STAGES, key); }
  function stageLabel(key)   { const f = stage(key); return f ? f.label : key; }
  function stageHint(key)    { const f = stage(key); return f ? f.hint : ''; }
  function maturity(key)     { return facet(MATURITY, key); }
  function maturityLabel(key){ const f = maturity(key); return f ? f.label : key; }
  function maturityHint(key) { const f = maturity(key); return f ? f.hint : ''; }
  function alignment(key)    { return facet(ALIGNMENTS, key); }
  function alignmentLabel(key){ const f = alignment(key); return f ? f.label : key; }

  /* Both sponsors for a product, business first — the enterprise accountability pair. */
  function sponsors(p) {
    if (!p || !p.sponsors) return [];
    return [
      { kind: 'business',  name: p.sponsors.business.name,  role: p.sponsors.business.role,  initials: initials(p.sponsors.business.name),  tone: toneOf(p.sponsors.business.name) },
      { kind: 'technical', name: p.sponsors.technical.name, role: p.sponsors.technical.role, initials: initials(p.sponsors.technical.name), tone: toneOf(p.sponsors.technical.name) }
    ];
  }

  function initials(name) {
    return String(name || '').split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
  }
  /* Stable avatar tone per person, so the same sponsor always looks the same. */
  function toneOf(name) {
    const tones = ['a', 'b', 'c'];
    let h = 0;
    for (let i = 0; i < String(name).length; i++) h = (h * 31 + String(name).charCodeAt(i)) % 997;
    return tones[h % tones.length];
  }

  /* ---------------------------------------------------------------- rankings
     Adoption ranking is derived, never authored: a listing earns its position
     from measured adoption, so "Most Used" cannot be claimed, only shown.
     (Architecture §6.4 R-MKT-4 — consumption is the metric that matters.) */
  function rankings() {
    const pool = listed();
    const byUsers = pool.slice().sort((a, b) => b.reuse.users - a.reuse.users);
    const byValue = pool.slice().sort((a, b) => b.reuse.value - a.reuse.value);
    const byLaunch = pool.slice().sort((a, b) => String(b.deployment.since).localeCompare(String(a.deployment.since)));
    const byHours = pool.slice().sort((a, b) => b.reuse.hoursSaved - a.reuse.hoursSaved);
    const rankIn = (list, slug) => list.findIndex((p) => p.slug === slug) + 1;
    return {
      byUsers, byValue, byLaunch, byHours,
      /* Display form for one listing: its position on each adoption axis. */
      forProduct(p) {
        return {
          deployedRank: rankIn(byUsers, p.slug),
          deployedOf: byUsers.length,
          valueRank: rankIn(byValue, p.slug),
          launchedRank: rankIn(byLaunch, p.slug),
          hoursRank: rankIn(byHours, p.slug),
          users: p.reuse.users,
          locations: p.reuse.locations,
          value: p.reuse.value,
          hoursSaved: p.reuse.hoursSaved,
          launched: p.deployment.since
        };
      },
      /* The three headline lists the catalog advertises. */
      mostUsed(limit) { return byUsers.slice(0, limit || 5).map((p) => ({ product: p, rank: rankIn(byUsers, p.slug), metric: p.reuse.users, unit: 'users' })); },
      mostValuable(limit) { return byValue.slice(0, limit || 5).map((p) => ({ product: p, rank: rankIn(byValue, p.slug), metric: p.reuse.value, unit: 'value' })); },
      recentlyLaunched(limit) { return byLaunch.slice(0, limit || 5).map((p) => ({ product: p, rank: rankIn(byLaunch, p.slug), metric: p.deployment.since, unit: 'launched' })); }
    };
  }

  /* Catalog KPI header — projections of the same model as the homepage. */
  function kpis() {
    const all = list();
    const inMarket = listed();
    const inPipeline = pipelineItems();
    const pilot = all.filter((p) => p.maturity === 'pilot');
    const sum = (arr, fn) => arr.reduce((acc, p) => acc + fn(p), 0);
    const hours = sum(all, (p) => p.reuse.hoursSaved);
    /* `unit` is rendered next to `value`, so the figure and its meaning always
       read as one phrase ("9 Products", "35K Hours Saved") without wrapping. */
    return [
      {
        key: 'products_total', value: inMarket.length, display: String(inMarket.length),
        unit: 'Products', label: 'In the catalogue', icon: 'i-layers',
        note: inPipeline.length + ' more in the pipeline · ' + all.length + ' started'
      },
      {
        key: 'products_pilot', value: pilot.length, display: String(pilot.length),
        unit: 'In Pilot', label: 'Proving in the pipeline', icon: 'i-flask',
        note: 'adoption opens once they graduate to Cognitive Studio'
      },
      {
        /* program-wide: pilots deliver value too, so the headline counts every
           running solution, not only the listed ones */
        key: 'hours_saved', value: hours, display: fmtHours(hours),
        unit: 'Hours Saved', label: 'Time Saved', icon: 'i-clock',
        note: 'measured across all adopters'
      },
      {
        key: 'cost_reduction', value: 4200000, display: '$4.2M',
        unit: 'Cost Reduction', label: 'Validated Saving', icon: 'i-dollar',
        note: 'finance validated'
      },
      {
        key: 'revenue_enabled', value: 12700000, display: '$12.7M',
        unit: 'Revenue Enabled', label: 'Revenue', icon: 'i-chart',
        note: 'attributed to deployments'
      }
    ];
  }

  /* ------------------------------------------------------------ why featured
     A featured slot must be *earned* and explain itself. The reason is derived
     from the listing's own ranking, so it can never be decorative. */
  function whyFeatured(p) {
    const R = rankings();
    const r = R.forProduct(p);
    const n = R.byUsers.length;
    const reasons = [];
    if (r.deployedRank <= 3) reasons.push({ key: 'adopted', label: 'Most Adopted', detail: '#' + r.deployedRank + ' of ' + n + ' by users' });
    if (r.launchedRank <= 3) reasons.push({ key: 'new', label: 'Newest Launch', detail: 'live since ' + p.deployment.since });
    if (r.valueRank <= 3) reasons.push({ key: 'impact', label: 'Highest Impact', detail: '#' + r.valueRank + ' by value generated' });
    if (r.hoursRank <= 3) reasons.push({ key: 'time', label: 'Most Time Saved', detail: '#' + r.hoursRank + ' by hours saved' });
    if (p.reuse.locations >= 16) reasons.push({ key: 'reach', label: 'Widest Reach', detail: p.reuse.locations + ' locations using it' });
    if (!reasons.length) {
      /* still say something true and specific: its best position on any axis */
      const best = [
        { rank: r.valueRank, label: 'Top by Value', detail: '#' + r.valueRank + ' of ' + n + ' by value generated' },
        { rank: r.deployedRank, label: 'Widely Adopted', detail: '#' + r.deployedRank + ' of ' + n + ' by users' },
        { rank: r.hoursRank, label: 'Top by Time Saved', detail: '#' + r.hoursRank + ' of ' + n + ' by hours saved' }
      ].sort((a, b) => a.rank - b.rank)[0];
      reasons.push({ key: 'ranked', label: best.label, detail: best.detail });
    }
    return { primary: reasons[0], reasons: reasons, rank: r };
  }

  function fmtHours(n) {
    return n >= 1000 ? Math.round(n / 1000) + 'K' : String(n);
  }

  function totalUsers() { return listed().reduce((a, p) => a + p.reuse.users, 0); }
  function totalLocations() { return listed().reduce((a, p) => a + p.reuse.locations, 0); }
  function totalValue() { return listed().reduce((a, p) => a + p.reuse.value, 0); }

  /* Counts per facet value, for the filter panel badges. */
  function counts(kind) {
    const out = {};
    const bump = (k) => { out[k] = (out[k] || 0) + 1; };
    listed().forEach((p) => {
      if (kind === 'stage') p.businessLines && bump(p.stage);
      else if (kind === 'maturity') bump(p.maturity);
      else if (kind === 'alignment') bump(p.alignment);
      else if (kind === 'category') bump(p.category);
      else if (kind === 'line') p.businessLines.forEach(bump);
    });
    return out;
  }

  return {
    BUSINESS_LINES, STAGES, MATURITY, ALIGNMENTS, ENGINES, CATEGORIES, PRODUCTS,
    list, get, listed, pipelineItems, pipeline, pipelineStats, layerOf, LAYERS, featured, related, kpis, counts, rankings, whyFeatured,
    stage, stageLabel, stageHint, maturity, maturityLabel, maturityHint,
    alignment, alignmentLabel, sponsors, initials, toneOf,
    totalUsers, totalLocations, totalValue, fmtHours
  };
})();
