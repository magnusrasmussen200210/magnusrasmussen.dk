import type {
  CompiledWorkflow,
  ExecutionMode,
  MagnusProofSpec,
  WorkflowNodeSpec,
  WorkflowSampleRecord
} from '../types';

interface DomainTemplate {
  id: string;
  domain: string;
  title: string;
  keywords: string[];
  strongKeywords: string[];
  beforePain: string;
  afterOutcome: string;
  manualMinutesPerRecord: number;
  baseErrorReduction: number;
  stack: string[];
  magnusNote: string;
  magnusProof: MagnusProofSpec;
  nodes: Omit<WorkflowNodeSpec, 'id' | 'automationRate'>[];
  sampleRecords: WorkflowSampleRecord[];
}

const MODE_COST_USD_PER_DOC: Record<ExecutionMode, number> = {
  llm: 0.0018,
  hybrid: 0.0009,
  deterministic: 0.0
};

const PROOF_MASCOT_XFLOW: MagnusProofSpec = {
  badge: 'PRODUCTION TRACK RECORD',
  headline: 'MASCOT International · Finance & Copilot + Xflow Bookkeeping Expert',
  metrics: [
    'Built on live invoice & VAT friction',
    'Deterministic GL & VAT rules',
    'Zero-hallucination ERP posting'
  ]
};

const PROOF_DOVISTA_SAP: MagnusProofSpec = {
  badge: 'PRODUCTION TRACK RECORD',
  headline: 'DOVISTA (VELUX Group) · SAP Invoice Pipelines, 30+ Logistics Cost Centers & ML Forecasting Thesis',
  metrics: [
    '30+ SAP cost centers modeled',
    'Power Query + SAP Web Analytics',
    'ML Sales Forecasting BSc Thesis'
  ]
};

const PROOF_MASCOT_COPILOT: MagnusProofSpec = {
  badge: 'PRODUCTION TRACK RECORD',
  headline: 'MASCOT International · Corporate Finance Close & Microsoft Copilot Enablement',
  metrics: [
    'Live ERP trial-balance reconciliation',
    'Deterministic variance tie-out',
    'Cited Copilot CFO commentary'
  ]
};

const PROOF_DOVISTA_ML_THESIS: MagnusProofSpec = {
  badge: 'BACHELOR THESIS · AARHUS UNIVERSITY',
  headline: 'DOVISTA (VELFAC / VELUX Group) · Machine Learning Sales Forecasting Thesis',
  metrics: [
    'SAP time-series feature pipeline',
    'Nordic regional SKU seasonality',
    'Automated anomaly & drift alerts'
  ]
};

const PROOF_AU_APPLIED_AI: MagnusProofSpec = {
  badge: 'PRODUCTION TRACK RECORD',
  headline: 'Aarhus University HA+CS · 3 Applied AI Apps on learn.magnusrasmussen.dk',
  metrics: [
    'Deterministic state + LLM guardrails',
    'MASCOT Copilot + DOVISTA SAP ops',
    'Sub-$0.003/doc unit economics'
  ]
};

const DOMAIN_TEMPLATES: DomainTemplate[] = [
  {
    id: 'finance-xflow',
    domain: 'Finance & Bookkeeping',
    title: 'Autonomous Invoice & Ledger Pipeline',
    keywords: [
      'invoice',
      'invoices',
      'xflow',
      'bookkeeping',
      'vat',
      'moms',
      'ledger',
      'accounting',
      'ap',
      'payable',
      'supplier',
      'vendor',
      'coding',
      'account',
      'approval',
      'receipt',
      'receipts',
      'faktura',
      'fakturaer',
      'bogføring',
      'bogføre',
      'bilag',
      'kreditor',
      'kreditorer',
      'kontoplan',
      'kontering',
      'godkendelse',
      'afstemning',
      'økonomi',
      'regnskab',
      'e-conomic',
      'dinero',
      'uniconta',
      'credit note',
      'kreditnota'
    ],
    strongKeywords: ['xflow', 'bogføring', 'faktura', 'invoice', 'vat', 'moms', 'bookkeeping', 'bilag', 'kontering'],
    beforePain:
      'Finance specialists manually read incoming invoices, cross-check VAT codes and cost centers, and chase budget owners over email.',
    afterOutcome:
      'Incoming vouchers are parsed, matched against chart-of-accounts history and POs, validated against VAT rules, and posted automatically — routing only genuine anomalies to finance.',
    manualMinutesPerRecord: 3.1,
    baseErrorReduction: 87,
    stack: ['Xflow API', 'Structured LLM Extraction', 'Chart-of-Accounts RAG', 'VAT Rules Engine', 'ERP Webhook'],
    magnusNote:
      'Never let an LLM guess a VAT code or perform ledger arithmetic. Let AI parse messy PDFs and line descriptions, lock VAT and GL logic in deterministic rules, and route low-confidence vouchers to a 1-click exception queue.',
    magnusProof: PROOF_MASCOT_XFLOW,
    nodes: [
      {
        title: 'Voucher Ingest',
        role: 'ingest',
        engine: 'Vision OCR + OIOUBL',
        mode: 'llm',
        ruleSummary: 'LLM parses messy PDF/email vouchers into strict JSON; OIOUBL/XML bypasses LLM at $0',
        description: 'Captures PDF, UBL/OIOUBL, and email supplier invoices into a normalized line-item schema.',
        humanInLoop: false,
        latencyMs: 380
      },
      {
        title: 'Account & VAT Coding',
        role: 'classify',
        engine: 'Finance Classifier',
        mode: 'hybrid',
        ruleSummary: 'LLM predicts line intent from supplier history; deterministic DK/EU VAT matrix locks tax code',
        description: 'Predicts GL account, VAT code, and cost center using supplier history and chart-of-accounts rules.',
        humanInLoop: false,
        latencyMs: 520
      },
      {
        title: 'PO & Duplicate Match',
        role: 'automate',
        engine: 'ERP Lookup',
        mode: 'deterministic',
        ruleSummary: 'Pure SQL/ERP check: PO match (±2% tolerance), vendor master IBAN diff & duplicate hash',
        description: 'Cross-checks purchase orders, unit prices, IBAN changes, and prior postings to catch duplicates.',
        humanInLoop: false,
        latencyMs: 240
      },
      {
        title: 'Exception Guardrail',
        role: 'guardrail',
        engine: 'Confidence Policy',
        mode: 'deterministic',
        ruleSummary: 'Zero-hallucination gate: holds IBAN drift, missing PO > 50k DKK, or score < threshold',
        description: 'Flags unfamiliar vendors, material thresholds, or VAT mismatches for one-click finance sign-off.',
        humanInLoop: true,
        latencyMs: 110
      },
      {
        title: 'Xflow / ERP Post',
        role: 'output',
        engine: 'Ledger Connector',
        mode: 'deterministic',
        ruleSummary: 'Idempotent Xflow/ERP journal write with debit=credit assertion & full audit payload',
        description: 'Commits approved postings directly to Xflow/ERP with full audit trail and reasoning metadata.',
        humanInLoop: false,
        latencyMs: 250
      }
    ],
    sampleRecords: [
      {
        id: 'xf-4812',
        ref: 'INV-2026-4812',
        entity: 'DSV Road A/S',
        amountOrMetric: '42,800 DKK',
        classification: 'GL 4110 Freight · VAT DK25',
        ruleApplied: 'PO-88412 exact match · IBAN verified',
        confidence: 0.96,
        holdReason: 'Cleared all deterministic PO & VAT checks',
        checks: [
          'CVR 26366064 checksum PASS',
          'VAT DK25 (25%) verified',
          'PO-88412 tolerance ±0.3% PASS',
          'Vendor master IBAN hash match'
        ],
        latencyMs: 1410
      },
      {
        id: 'xf-4819',
        ref: 'INV-2026-4819',
        entity: 'Nordisk Emballage ApS',
        amountOrMetric: '18,450 DKK',
        classification: 'GL 3210 Packaging · VAT 0%?',
        ruleApplied: 'Vendor master IBAN diff + DK CVR tax check',
        confidence: 0.71,
        holdReason: 'IBAN differs from vendor master + 0% VAT on DK CVR',
        checks: [
          'CVR checksum valid (DK domestic)',
          'IBAN master diff DETECTED — HOLD',
          'VAT 0% conflict on DK CVR FAIL',
          'Duplicate voucher hash PASS'
        ],
        latencyMs: 1580
      },
      {
        id: 'xf-4815',
        ref: 'INV-2026-4815',
        entity: 'PostNord Danmark',
        amountOrMetric: '14,220 DKK',
        classification: 'GL 4115 Parcel · VAT DK25',
        ruleApplied: 'Recurring freight contract rate verified',
        confidence: 0.94,
        holdReason: 'Within ±1.5% historical contract band',
        checks: [
          'OIOUBL XML schema valid ($0 OCR)',
          'VAT DK25 matrix rule PASS',
          'Tariff band ±1.2% PASS',
          'Debit = Credit journal check PASS'
        ],
        latencyMs: 1120
      },
      {
        id: 'xf-4827',
        ref: 'INV-2026-4827',
        entity: 'Aarhus El & Teknik A/S',
        amountOrMetric: '67,400 DKK',
        classification: 'GL 4810 Facility · Missing PO',
        ruleApplied: 'Materiality policy (>50k DKK requires PO)',
        confidence: 0.64,
        holdReason: '67,400 DKK exceeds 50k DKK no-PO threshold',
        checks: [
          'CVR & IBAN master match PASS',
          'VAT DK25 validated',
          'PO reference lookup MISSING',
          'Materiality gate >50,000 DKK HOLD'
        ],
        latencyMs: 1490
      },
      {
        id: 'xf-4823',
        ref: 'INV-2026-4823',
        entity: 'Microsoft Ireland Ops',
        amountOrMetric: '31,900 DKK',
        classification: 'GL 5420 SaaS · EU Reverse Charge',
        ruleApplied: 'IE VAT ID valid · Reverse-charge code EU25',
        confidence: 0.93,
        holdReason: 'EU B2B reverse charge validated deterministically',
        checks: [
          'VIES EU VAT ID IE8256796U PASS',
          'Reverse-charge code EU25 locked',
          'Recurring SaaS cap ±0.0% PASS',
          'FX EUR/DKK ECB spot tie-out'
        ],
        latencyMs: 1460
      },
      {
        id: 'xf-4834',
        ref: 'INV-2026-4834',
        entity: 'Jysk Kontorforsyning',
        amountOrMetric: '6,840 DKK',
        classification: 'GL 5110 Office · 3-CC Split',
        ruleApplied: 'Historical cost-center allocation drift check',
        confidence: 0.81,
        holdReason: 'Unusual 3-way cost-center split vs prior 6 invoices',
        checks: [
          'CVR & IBAN master match PASS',
          'VAT DK25 verified',
          'Cost-center split drift FLAG (3 vs 1)',
          'Amount under 10k DKK soft cap'
        ],
        latencyMs: 1520
      },
      {
        id: 'xf-4831',
        ref: 'INV-2026-4831',
        entity: 'Kuehne+Nagel A/S',
        amountOrMetric: '28,650 DKK',
        classification: 'GL 4110 Freight · VAT DK25',
        ruleApplied: 'PO-88491 matched · Weight surcharge within cap',
        confidence: 0.91,
        holdReason: 'Matched PO & verified freight tariff',
        checks: [
          'PO-88491 tolerance ±1.4% PASS',
          'Weight surcharge <= 8% cap PASS',
          'VAT DK25 matched',
          'Duplicate hash check PASS'
        ],
        latencyMs: 1380
      },
      {
        id: 'xf-4839',
        ref: 'INV-2026-4839',
        entity: 'Blue Water Shipping',
        amountOrMetric: '53,120 DKK',
        classification: 'GL 4120 Sea Freight · VAT DK0',
        ruleApplied: 'Export bill-of-lading zero-rated rule',
        confidence: 0.88,
        holdReason: 'Borderline export freight zero-VAT verification',
        checks: [
          'Bill-of-lading export ref found',
          'Zero-rated VAT DK0 rule check',
          'Vendor IBAN verified PASS',
          'Materiality >50k DKK cross-check'
        ],
        latencyMs: 1540
      }
    ]
  },
  {
    id: 'erp-sap-budget',
    domain: 'ERP, FP&A & Logistics Analytics',
    title: 'Automated Cost-Center & Variance Engine',
    keywords: [
      'sap',
      'erp',
      'cost center',
      'cost centers',
      'budget',
      'budgets',
      'variance',
      'power query',
      'power bi',
      'excel',
      'spreadsheet',
      'spreadsheets',
      'forecast',
      'forecasting',
      'logistics',
      'freight',
      'kpi',
      'dashboard',
      'reconcile',
      'reconciliation',
      'monthly close',
      'month-end',
      'omkostningssted',
      'omkostningssteder',
      'logistik',
      'regneark',
      'rapportering',
      'ledelsesrapport',
      'afvigelse',
      'afvigelser',
      'prognose',
      'navision',
      'business central'
    ],
    strongKeywords: ['sap', 'cost center', 'cost centers', 'power query', 'omkostningssteder', 'variance', 'budget', 'logistics', 'logistik'],
    beforePain:
      'Analysts export raw ERP tables into fragile spreadsheets, refresh manual Power Query merges, and spend days tracing unexplained budget variances.',
    afterOutcome:
      'ERP actuals sync automatically, reconcile against budgets across every cost center, surface root-cause drivers, and publish an executive narrative ready for leadership.',
    manualMinutesPerRecord: 3.8,
    baseErrorReduction: 90,
    stack: ['SAP RFC / OData', 'Python + DuckDB', 'Deterministic Reconciliation', 'Variance Narrative LLM', 'Power BI / Web Analytics'],
    magnusNote:
      'I built this exact discipline across 30+ logistics cost centers at DOVISTA. Keep 100% of sums, allocations, and FX math in deterministic code — let AI synthesize the variance drivers, never add the numbers.',
    magnusProof: PROOF_DOVISTA_SAP,
    nodes: [
      {
        title: 'SAP Actuals Sync',
        role: 'ingest',
        engine: 'OData / Scheduled Extract',
        mode: 'deterministic',
        ruleSummary: 'Scheduled SAP OData extraction with row-count checksums and zero manual CSV exports',
        description: 'Pulls clean invoice, freight, and cost-center ledger rows directly from ERP without manual CSV exports.',
        humanInLoop: false,
        latencyMs: 560
      },
      {
        title: 'Mapping & Allocation',
        role: 'classify',
        engine: 'Schema Normalizer',
        mode: 'deterministic',
        ruleSummary: 'Deterministic cost-center hierarchy join, ECB FX conversion & period accrual tie-out',
        description: 'Standardizes cost-center hierarchies, currency conversions, and period accruals deterministically.',
        humanInLoop: false,
        latencyMs: 280
      },
      {
        title: 'Variance Attribution',
        role: 'automate',
        engine: 'Python + Driver Model',
        mode: 'hybrid',
        ruleSummary: 'Python computes exact volume/rate/FX deltas; LLM clusters invoice memos into root causes',
        description: 'Decomposes budget vs. actual deltas into volume, rate, and timing effects across every unit.',
        humanInLoop: false,
        latencyMs: 470
      },
      {
        title: 'Materiality Sign-Off',
        role: 'guardrail',
        engine: 'Threshold Gate',
        mode: 'deterministic',
        ruleSummary: 'Holds any cost center > ±10% variance, > 75k DKK delta, or unmapped SAP carrier code',
        description: 'Routes outliers exceeding variance bounds or unmapped accounts to the controller before publishing.',
        humanInLoop: true,
        latencyMs: 120
      },
      {
        title: 'KPI & Executive Brief',
        role: 'output',
        engine: 'BI + Narrative Deck',
        mode: 'llm',
        ruleSummary: 'LLM writes cited leadership bullets strictly from locked deterministic variance JSON',
        description: 'Updates leadership KPI dashboards and drafts a crisp bullet-point variance brief automatically.',
        humanInLoop: false,
        latencyMs: 410
      }
    ],
    sampleRecords: [
      {
        id: 'cc-4412',
        ref: 'CC-4412',
        entity: 'Jutland Linehaul',
        amountOrMetric: '+18.4% / +142k DKK',
        classification: 'Diesel Surcharge Spike',
        ruleApplied: 'Materiality gate (>10% & >75k DKK)',
        confidence: 0.68,
        holdReason: 'Diesel surcharge spike >10% materiality threshold',
        checks: [
          'SAP OData row checksum PASS',
          'ECB FX conversion DKK base PASS',
          'Variance +18.4% > 10% gate HOLD',
          'Fuel index driver attributed (+118k)'
        ],
        latencyMs: 1840
      },
      {
        id: 'cc-4401',
        ref: 'CC-4401',
        entity: 'Horsens Hub Outbound',
        amountOrMetric: '+1.9% / +14k DKK',
        classification: 'Volume-Aligned Freight',
        ruleApplied: 'Unit-cost within ±3% budget corridor',
        confidence: 0.96,
        holdReason: 'Reconciles cleanly to shipment volume',
        checks: [
          'SAP GL tie-out Δ0.00 DKK PASS',
          'Unit cost/pallet ±1.9% PASS',
          'Carrier master codes 100% mapped',
          'Accrual period cutoff verified'
        ],
        latencyMs: 1620
      },
      {
        id: 'cc-4428',
        ref: 'CC-4428',
        entity: 'Norway Cross-Border',
        amountOrMetric: '+12.6% / +96k DKK',
        classification: 'Tariff & NOK FX Variance',
        ruleApplied: 'Carrier master lookup + FX decomposition',
        confidence: 0.73,
        holdReason: 'NOK/DKK swing + unmapped Oslo carrier code',
        checks: [
          'NOK/DKK FX delta isolated (+39k)',
          'Oslo carrier code UNMAPPED — HOLD',
          'Variance +12.6% > 10% gate HOLD',
          'Customs tariff table verified'
        ],
        latencyMs: 1910
      },
      {
        id: 'cc-4405',
        ref: 'CC-4405',
        entity: 'Aarhus Packaging Line',
        amountOrMetric: '-2.3% / -11k DKK',
        classification: 'Favorable Unit Rate',
        ruleApplied: 'SAP ledger tied to Power Query total',
        confidence: 0.95,
        holdReason: 'Verified favorable supplier rebate',
        checks: [
          'SAP ledger sum tie-out PASS',
          'Volume-adjusted rebate -2.3% PASS',
          'Cost-center hierarchy valid',
          'Zero unmapped GL accounts'
        ],
        latencyMs: 1590
      },
      {
        id: 'cc-4419',
        ref: 'CC-4419',
        entity: 'DE Express Carriers',
        amountOrMetric: '+7.8% / +58k DKK',
        classification: 'Express Upgrade Mix',
        ruleApplied: 'Mix-shift anomaly detector',
        confidence: 0.83,
        holdReason: 'Expedited shipments rose 3.2× vs monthly plan',
        checks: [
          'SAP GL tie-out PASS',
          'Mix-shift detector: 3.2× express FLAG',
          'Variance +7.8% under 10% hard cap',
          'EUR/DKK spot conversion PASS'
        ],
        latencyMs: 1760
      },
      {
        id: 'cc-4409',
        ref: 'CC-4409',
        entity: 'Warehouse Temp Labor',
        amountOrMetric: '+3.1% / +22k DKK',
        classification: 'Seasonal Peak Shift',
        ruleApplied: 'Approved overtime band verified',
        confidence: 0.92,
        holdReason: 'Matches planned seasonal dispatch peak',
        checks: [
          'Shift hours reconciled to WMS',
          'Overtime band <= +4.0% cap PASS',
          'Accrual cutoff date verified',
          'Cost-center owner mapped'
        ],
        latencyMs: 1650
      },
      {
        id: 'cc-4433',
        ref: 'CC-4433',
        entity: 'Returns & Reverse Log.',
        amountOrMetric: '+15.1% / +64k DKK',
        classification: 'Accrual Timing Gap',
        ruleApplied: 'Prior-period reversal tie-out check',
        confidence: 0.61,
        holdReason: 'Prior-period credit accrual missing from SAP table',
        checks: [
          'Prior-period reversal MISSING — HOLD',
          'Variance +15.1% > 10% gate HOLD',
          'Carrier credit note pending match',
          'Controller sign-off required'
        ],
        latencyMs: 1880
      }
    ]
  },
  {
    id: 'ml-forecasting',
    domain: 'ML Forecasting & Demand Planning',
    title: 'SAP Time-Series Demand Forecasting Pipeline',
    keywords: [
      'forecast',
      'forecasting',
      'demand',
      'time-series',
      'time series',
      'ml',
      'machine learning',
      'anomaly',
      'anomalies',
      'nordic',
      'regional',
      'window',
      'windows',
      'door',
      'doors',
      'dovista',
      'velfac',
      'velux',
      'seasonality',
      'sku',
      'skus',
      'predict',
      'prediction',
      'xgboost',
      'lightgbm',
      'prophet',
      'sap',
      'excel',
      'spreadsheets',
      'pipeline',
      'pipelines',
      'lagging',
      'salgsprognose',
      'efterspørgsel',
      'tidsserie'
    ],
    strongKeywords: [
      'time-series',
      'time series',
      'ml',
      'machine learning',
      'demand',
      'sales forecasting',
      'forecasting',
      'anomaly',
      'dovista',
      'window',
      'salgsprognose',
      'tidsserie'
    ],
    beforePain:
      'Commercial planners extrapolate lagging Excel tabs by hand across Nordic regions, missing construction seasonality, promotional shocks, and SKU-level demand shifts.',
    afterOutcome:
      'SAP order history streams into an automated feature store and ensemble time-series ML pipeline — outputting regional window & door forecasts with calibrated prediction intervals and real-time anomaly alerts.',
    manualMinutesPerRecord: 4.1,
    baseErrorReduction: 88,
    stack: ['SAP S/4HANA Extract', 'Python + DuckDB Features', 'LightGBM / Prophet Ensemble', 'Drift & Anomaly Gate', 'Power BI + SAP Plan Sync'],
    magnusNote:
      'Directly inspired by my Aarhus University BSc thesis predicting regional window & door sales for DOVISTA. Keep calendar effects, lead-time lags, and backtest WAPE metrics in deterministic Python — never hand-tune spreadsheet multipliers when a clean time-series model flags regime shifts automatically.',
    magnusProof: PROOF_DOVISTA_ML_THESIS,
    nodes: [
      {
        title: 'SAP Order Ingest',
        role: 'ingest',
        engine: 'SAP OData + Weather/Macro',
        mode: 'deterministic',
        ruleSummary: 'Scheduled SAP order-line extract joined with Nordic holiday calendars & housing-start indices',
        description: 'Extracts clean historical order volumes, product families, and Nordic macro/seasonal calendars directly from SAP.',
        humanInLoop: false,
        latencyMs: 480
      },
      {
        title: 'Feature & Regime Split',
        role: 'classify',
        engine: 'Time-Series Feature Store',
        mode: 'deterministic',
        ruleSummary: 'Deterministic rolling lags, Fourier seasonality, promo flags & SKU-region hierarchy clustering',
        description: 'Computes lag windows, renovation seasonality, and regional demand regimes across Denmark, Norway, Sweden, and UK.',
        humanInLoop: false,
        latencyMs: 340
      },
      {
        title: 'ML Forecast Engine',
        role: 'automate',
        engine: 'LightGBM + ETS Ensemble',
        mode: 'hybrid',
        ruleSummary: 'Ensemble generates P10/P50/P90 SKU-region forecasts; LLM annotates promo & channel context',
        description: 'Produces bottom-up regional forecasts reconciled cleanly to factory capacity with calibrated prediction bands.',
        humanInLoop: false,
        latencyMs: 620
      },
      {
        title: 'Anomaly & Drift Gate',
        role: 'guardrail',
        engine: 'WAPE & Z-Score Policy',
        mode: 'deterministic',
        ruleSummary: 'Holds regions with >2.5σ residual spike, WAPE drift >12%, or unscheduled B2B project surge',
        description: 'Flags structural demand breaks, dealer stock-ups, or model drift for commercial planner sign-off before publishing.',
        humanInLoop: true,
        latencyMs: 130
      },
      {
        title: 'S&OP Plan & Alerts',
        role: 'output',
        engine: 'SAP IBP / Power BI Sync',
        mode: 'hybrid',
        ruleSummary: 'Publishes reconciled forecast tables to SAP/BI and sends concise anomaly briefs to regional leads',
        description: 'Commits approved regional forecasts to planning dashboards and pushes targeted anomaly alerts to sales ops.',
        humanInLoop: false,
        latencyMs: 320
      }
    ],
    sampleRecords: [
      {
        id: 'fc-dk-west',
        ref: 'FC-DK-WEST-W18',
        entity: 'VELFAC 200 · Jutland B2B',
        amountOrMetric: '4,820 units · WAPE 4.2%',
        classification: 'Seasonal Uptick · Auto-Sync',
        ruleApplied: 'Backtest WAPE 4.2% <= 8% · Within P10-P90',
        confidence: 0.96,
        holdReason: 'Clean spring renovation curve within calibrated band',
        checks: [
          'SAP 156-week history complete PASS',
          'Rolling backtest WAPE 4.2% PASS',
          'Residual Z-score +0.4σ PASS',
          'Hierarchy sum reconciled Δ0 units'
        ],
        latencyMs: 1740
      },
      {
        id: 'fc-no-oslo',
        ref: 'FC-NO-OSLO-W18',
        entity: 'Nordic Triple-Glaze · Oslo',
        amountOrMetric: '+31.4% spike · 2.9σ',
        classification: 'B2B Project Surge · Anomaly',
        ruleApplied: 'Anomaly gate (>2.5σ residual + promo check)',
        confidence: 0.67,
        holdReason: 'Unscheduled +31.4% Oslo dealer surge — confirm one-off project',
        checks: [
          'SAP order stream checksum PASS',
          'Residual Z-score +2.9σ > 2.5σ HOLD',
          'Promo calendar match: NONE',
          'Capacity guardrail >115% plant load'
        ],
        latencyMs: 1960
      },
      {
        id: 'fc-se-south',
        ref: 'FC-SE-STH-W18',
        entity: 'Patio Doors · Skåne / Malmö',
        amountOrMetric: '2,140 units · WAPE 5.8%',
        classification: 'Nominal Forecast · Auto-Sync',
        ruleApplied: 'ETS + LightGBM agreement within 2.1%',
        confidence: 0.94,
        holdReason: 'High ensemble agreement across seasonal lags',
        checks: [
          'Ensemble spread 2.1% <= 5% PASS',
          'Swedish holiday calendar aligned',
          'Backtest WAPE 5.8% PASS',
          'SAP IBP upload schema valid'
        ],
        latencyMs: 1680
      },
      {
        id: 'fc-dk-cph',
        ref: 'FC-DK-CPH-W18',
        entity: 'Acoustic Windows · Greater CPH',
        amountOrMetric: '-19.2% drop · Drift Alert',
        classification: 'Regime Shift · Planner Hold',
        ruleApplied: '4-week rolling bias > 12% threshold',
        confidence: 0.63,
        holdReason: 'Sustained -19.2% municipal tender slowdown detected',
        checks: [
          '4-week forecast bias -14.1% FAIL',
          'PSI feature drift 0.28 > 0.20 HOLD',
          'Housing-start index lag updated',
          'Planner override sign-off queued'
        ],
        latencyMs: 1920
      },
      {
        id: 'fc-uk-mid',
        ref: 'FC-UK-MID-W18',
        entity: 'Alu-Clad Casement · UK Trade',
        amountOrMetric: '3,390 units · WAPE 6.4%',
        classification: 'GBP FX-Adjusted · Auto-Sync',
        ruleApplied: 'Macro lead-indicator feature weight verified',
        confidence: 0.91,
        holdReason: 'Within historical variance envelope',
        checks: [
          'SAP UK ledger extract PASS',
          'Backtest WAPE 6.4% PASS',
          'Lead-time lag (6w) validated',
          'P10/P90 coverage 89% PASS'
        ],
        latencyMs: 1790
      },
      {
        id: 'fc-no-west',
        ref: 'FC-NO-BGN-W18',
        entity: 'Storm-Rated Doors · Bergen',
        amountOrMetric: '1,180 units · New SKU',
        classification: 'Cold-Start SKU · Review',
        ruleApplied: 'Cold-start proxy mapping (<26w history)',
        confidence: 0.79,
        holdReason: 'New storm-door SKU has only 14 weeks of SAP history',
        checks: [
          'History length 14w < 26w FLAG',
          'Proxy cluster R² = 0.84 matched',
          'No extreme price outliers PASS',
          'Regional planner check requested'
        ],
        latencyMs: 1850
      },
      {
        id: 'fc-se-sthlm',
        ref: 'FC-SE-STO-W18',
        entity: 'Facade Glazing · Stockholm',
        amountOrMetric: '2,910 units · WAPE 4.9%',
        classification: 'Nominal Forecast · Auto-Sync',
        ruleApplied: 'Reconciled cleanly to Horsens production slot',
        confidence: 0.95,
        holdReason: 'Passed all accuracy & capacity checks',
        checks: [
          'Backtest WAPE 4.9% PASS',
          'Residual Z-score -0.3σ PASS',
          'Factory slot capacity 84% PASS',
          'Power BI dataset refresh PASS'
        ],
        latencyMs: 1710
      }
    ]
  },
  {
    id: 'finance-close-copilot',
    domain: 'Month-End Close & Copilot Commentary',
    title: 'Copilot-Assisted Month-End Close Engine',
    keywords: [
      'month-end',
      'month end',
      'close',
      'closing',
      'trial balance',
      'trial balances',
      'copilot',
      'microsoft copilot',
      'commentary',
      'executive commentary',
      'narrative',
      'accrual',
      'accruals',
      'intercompany',
      'subledger',
      'gl',
      'finance',
      'analysts',
      'erp',
      'cost-center',
      'cost center',
      'variances',
      'variance',
      'reconciliation',
      'mascot',
      'cfo',
      'board pack',
      'månedsafslutning',
      'råbalance',
      'periodeafgrænsning',
      'ledelseskommentar'
    ],
    strongKeywords: [
      'month-end',
      'month end',
      'close',
      'trial balance',
      'trial balances',
      'copilot',
      'commentary',
      'executive commentary',
      'mascot',
      'månedsafslutning',
      'råbalance'
    ],
    beforePain:
      'At every month-end close, finance analysts spend two full days exporting ERP trial balances, hunting cost-center swings across tabs, and writing executive commentary from scratch.',
    afterOutcome:
      'ERP trial balances tie out automatically, deterministic variance bridges isolate every material driver, and Microsoft Copilot drafts board-ready commentary with line-level GL citations.',
    manualMinutesPerRecord: 4.3,
    baseErrorReduction: 91,
    stack: ['ERP Trial Balance API', 'Deterministic GL Tie-Out', 'Variance Bridge Engine', 'Controller Sign-Off Gate', 'Microsoft Copilot Executive Brief'],
    magnusNote:
      'Grounded directly in my finance & Microsoft Copilot work at MASCOT International. Lock 100% of trial-balance tie-outs, intercompany eliminations, and accrual deltas in deterministic rules first — then let Copilot narrate the verified numbers so leadership gets Day-1 close commentary with zero hallucinated digits.',
    magnusProof: PROOF_MASCOT_COPILOT,
    nodes: [
      {
        title: 'Trial Balance Sync',
        role: 'ingest',
        engine: 'ERP GL + Subledger Feed',
        mode: 'deterministic',
        ruleSummary: 'Pulls closed-period trial balance, subledgers & budget tables with debit=credit hash',
        description: 'Extracts period-end trial balances, AP/AR subledgers, and cost-center actuals directly from ERP.',
        humanInLoop: false,
        latencyMs: 420
      },
      {
        title: 'Subledger & Accrual Tie',
        role: 'classify',
        engine: 'Close Control Matrix',
        mode: 'deterministic',
        ruleSummary: 'Deterministic tie-out across AP/AR subledgers, intercompany balances & recurring accruals',
        description: 'Verifies balance-sheet reconciliations, flags missing recurring accruals, and isolates FX translation.',
        humanInLoop: false,
        latencyMs: 310
      },
      {
        title: 'Variance Bridge Model',
        role: 'automate',
        engine: 'Driver Decomposition',
        mode: 'hybrid',
        ruleSummary: 'Code computes exact MoM/YoY/Budget bridges; LLM clusters underlying voucher memos',
        description: 'Traces every material cost-center swing down to the exact vendor invoices and journal entries.',
        humanInLoop: false,
        latencyMs: 460
      },
      {
        title: 'Controller Close Gate',
        role: 'guardrail',
        engine: 'Materiality & Cut-Off',
        mode: 'deterministic',
        ruleSummary: 'Holds unposted accruals, intercompany mismatch >5k DKK, or unexplained variance >8%',
        description: 'Requires controller sign-off on cutoff anomalies or unapproved manual journals before CFO publishing.',
        humanInLoop: true,
        latencyMs: 120
      },
      {
        title: 'Copilot CFO Brief',
        role: 'output',
        engine: 'Microsoft Copilot Pack',
        mode: 'llm',
        ruleSummary: 'Copilot drafts executive commentary strictly bound to locked variance JSON + GL citations',
        description: 'Produces a crisp executive P&L commentary deck and Teams close summary with traceable GL links.',
        humanInLoop: false,
        latencyMs: 430
      }
    ],
    sampleRecords: [
      {
        id: 'cls-4100',
        ref: 'TB-GL4100-M04',
        entity: 'Nordic Distribution Ops',
        amountOrMetric: '4.12M DKK · +1.4% vs Bud',
        classification: 'Tied Out · Copilot Cited',
        ruleApplied: 'Subledger tie Δ0.00 · Within ±3% budget band',
        confidence: 0.97,
        holdReason: 'Trial balance & accruals reconciled cleanly',
        checks: [
          'Debit = Credit trial balance PASS',
          'AP subledger tie-out Δ0.00 DKK',
          'Budget variance +1.4% <= 8% PASS',
          'Copilot citation links 100% verified'
        ],
        latencyMs: 1620
      },
      {
        id: 'cls-2310',
        ref: 'TB-GL2310-M04',
        entity: 'Intercompany DE <-> DK',
        amountOrMetric: 'Out-of-Bal · 48,200 DKK',
        classification: 'IC Elimination Mismatch',
        ruleApplied: 'Intercompany tolerance > 5k DKK HOLD',
        confidence: 0.64,
        holdReason: '48,200 DKK in-transit invoice booked in DE not yet in DK',
        checks: [
          'DE vs DK IC balance diff 48.2k FAIL',
          'FX revaluation rate ECB spot PASS',
          'In-transit voucher INV-9914 located',
          'Controller cutoff adjustment HOLD'
        ],
        latencyMs: 1840
      },
      {
        id: 'cls-5240',
        ref: 'TB-GL5240-M04',
        entity: 'IT & Cloud Subscriptions',
        amountOrMetric: '892k DKK · -0.8% vs Bud',
        classification: 'Tied Out · Auto-Narrated',
        ruleApplied: 'Prepayment amortization schedule matched',
        confidence: 0.95,
        holdReason: 'Amortization & accrual schedule balanced',
        checks: [
          'Prepayment roll-forward Δ0.00 PASS',
          'Recurring vendor count 18/18 PASS',
          'Variance -0.8% within band PASS',
          'Copilot executive bullet grounded'
        ],
        latencyMs: 1580
      },
      {
        id: 'cls-6120',
        ref: 'TB-GL6120-M04',
        entity: 'Marketing Campaigns · DACH',
        amountOrMetric: '+24.6% / +185k DKK',
        classification: 'Missing Accrual Reversal',
        ruleApplied: 'Materiality gate (>8% & >100k DKK)',
        confidence: 0.69,
        holdReason: 'Q1 agency accrual did not auto-reverse in Period 04',
        checks: [
          'Variance +24.6% > 8% gate HOLD',
          'Prior-period accrual reversal MISSING',
          'Top-3 vouchers traced (172k DKK)',
          'Controller journal sign-off queued'
        ],
        latencyMs: 1810
      },
      {
        id: 'cls-3400',
        ref: 'TB-GL3400-M04',
        entity: 'Workwear Inventory Reserve',
        amountOrMetric: '1.84M DKK · +2.1% MoM',
        classification: 'Valuation Verified · Auto',
        ruleApplied: 'WMS stock ledger reconciled to GL 3400',
        confidence: 0.94,
        holdReason: 'Obsolescence reserve formula tied to WMS aging',
        checks: [
          'WMS-to-GL inventory tie Δ0.00 PASS',
          'Aging reserve formula verified PASS',
          'Zero manual override journals PASS',
          'Audit trail hash stamped'
        ],
        latencyMs: 1660
      },
      {
        id: 'cls-4980',
        ref: 'TB-GL4980-M04',
        entity: 'Vietnam Production Freight',
        amountOrMetric: '+9.4% / +74k DKK',
        classification: 'Container Spot Rate Drift',
        ruleApplied: 'Borderline variance (>8% threshold)',
        confidence: 0.81,
        holdReason: 'Red Sea routing surcharge pushed freight +9.4% vs plan',
        checks: [
          'Subledger tie-out Δ0.00 PASS',
          'Variance +9.4% > 8% review FLAG',
          'USD/DKK FX impact separated (+12k)',
          'Copilot draft commentary ready'
        ],
        latencyMs: 1750
      },
      {
        id: 'cls-7100',
        ref: 'TB-GL7100-M04',
        entity: 'Payroll & Pension Accruals',
        amountOrMetric: '6.48M DKK · +0.4% vs Bud',
        classification: 'Tied Out · Auto-Narrated',
        ruleApplied: 'Payroll subledger & headcount tie-out PASS',
        confidence: 0.96,
        holdReason: 'Reconciles exactly to HRIS active headcount',
        checks: [
          'Payroll-to-GL tie Δ0.00 DKK PASS',
          'Holiday pay statutory accrual PASS',
          'Budget variance +0.4% PASS',
          'Segregation-of-duties log PASS'
        ],
        latencyMs: 1590
      }
    ]
  },
  {
    id: 'customer-triage',
    domain: 'Customer Operations & Support',
    title: 'Context-Aware Inquiry Triage & Drafting',
    keywords: [
      'customer',
      'customers',
      'email',
      'emails',
      'mail',
      'inbox',
      'triage',
      'ticket',
      'tickets',
      'support',
      'inquiry',
      'inquiries',
      'reply',
      'replies',
      'order',
      'orders',
      'claim',
      'claims',
      'complaint',
      'zendesk',
      'freshdesk',
      'intercom',
      'kunde',
      'kunder',
      'kundehenvendelser',
      'henvendelse',
      'henvendelser',
      'indbakke',
      'svar',
      'ordrenummer',
      'reklamation',
      'kundeservice'
    ],
    strongKeywords: ['triage', 'ticket', 'tickets', 'kundehenvendelser', 'kundeservice', 'inbox', 'indbakke', 'customer emails', 'support'],
    beforePain:
      'Teams start every week buried in shared inboxes, manually looking up order IDs in ERP, guessing internal owners, and rewriting the same responses.',
    afterOutcome:
      'Every incoming message is enriched with live order status, routed to the exact owner, and paired with a grounded draft reply in seconds.',
    manualMinutesPerRecord: 2.7,
    baseErrorReduction: 81,
    stack: ['Microsoft Graph / IMAP', 'Intent Router', 'ERP Order Lookup', 'Grounded Reply Drafts', 'Helpdesk API'],
    magnusNote:
      'In customer ops, auto-sending too early destroys trust. Fetch live ERP facts deterministically, draft grounded replies with AI, and keep VIP claims or credit requests behind a crisp human sign-off.',
    magnusProof: PROOF_AU_APPLIED_AI,
    nodes: [
      {
        title: 'Inbox Stream',
        role: 'ingest',
        engine: 'Graph API / Webhook',
        mode: 'deterministic',
        ruleSummary: 'Event webhook normalizes thread headers, attachments & customer domain match',
        description: 'Ingests incoming emails, attachments, and thread history in real time with language detection.',
        humanInLoop: false,
        latencyMs: 210
      },
      {
        title: 'Intent & Urgency',
        role: 'classify',
        engine: 'Semantic Router',
        mode: 'llm',
        ruleSummary: 'LLM classifies ETA, damage claim, or billing inquiry & extracts order/invoice refs',
        description: 'Classifies order inquiries, delivery issues, claims, and billing questions while extracting IDs.',
        humanInLoop: false,
        latencyMs: 360
      },
      {
        title: 'ERP Context Lookup',
        role: 'automate',
        engine: 'Live Order Resolver',
        mode: 'deterministic',
        ruleSummary: 'Read-only ERP/WMS query retrieves verified shipment ETA, carrier scan & invoice status',
        description: 'Fetches shipment tracking, invoice status, and SLA terms to assemble a verified fact packet.',
        humanInLoop: false,
        latencyMs: 310
      },
      {
        title: 'Tone & Policy Check',
        role: 'guardrail',
        engine: 'Escalation Filter',
        mode: 'deterministic',
        ruleSummary: 'Deterministic escalation: holds VIP accounts, credit claims > 5k DKK, or low confidence',
        description: 'Holds sensitive claims, VIP accounts, or low-confidence cases for human review before dispatch.',
        humanInLoop: true,
        latencyMs: 140
      },
      {
        title: 'Routed Ticket & Draft',
        role: 'output',
        engine: 'Desk + Draft Queue',
        mode: 'hybrid',
        ruleSummary: 'LLM drafts polite grounded reply from ERP facts; API routes ticket to owning desk',
        description: 'Assigns ownership and places a ready-to-send, policy-accurate reply directly in the agent queue.',
        humanInLoop: false,
        latencyMs: 240
      }
    ],
    sampleRecords: [
      {
        id: 'tkt-9041',
        ref: 'TKT-9041',
        entity: 'Bygma Aarhus',
        amountOrMetric: 'ORD-77412 · ETA Query',
        classification: 'Delivery Status · Auto-Draft',
        ruleApplied: 'Carrier scan confirmed · ETA Thu 09:30',
        confidence: 0.96,
        holdReason: 'Routine delivery ETA grounded in WMS scan',
        checks: [
          'Sender domain verified in ERP PASS',
          'ORD-77412 live WMS scan found',
          'Non-claim inquiry policy PASS',
          'Draft grounded 100% in ERP JSON'
        ],
        latencyMs: 1180
      },
      {
        id: 'tkt-9044',
        ref: 'TKT-9044',
        entity: 'Stark København (VIP)',
        amountOrMetric: 'Claim · 24,500 DKK',
        classification: 'Transit Damage · Escalate',
        ruleApplied: 'VIP account + credit claim > 5k DKK',
        confidence: 0.67,
        holdReason: 'VIP damage claim requires account manager approval',
        checks: [
          'VIP tier account detected — HOLD',
          'Credit claim 24.5k > 5k cap HOLD',
          'Photo attachments indexed (3 JPG)',
          'Escalated to named AE queue'
        ],
        latencyMs: 1340
      },
      {
        id: 'tkt-9047',
        ref: 'TKT-9047',
        entity: 'Aalborg Tømrerfirma',
        amountOrMetric: 'INV-4491 · Copy Request',
        classification: 'Invoice Re-Send · Auto',
        ruleApplied: 'Verified domain matches ERP billing contact',
        confidence: 0.95,
        holdReason: 'Authenticated invoice PDF retrieval',
        checks: [
          'Billing contact email match PASS',
          'INV-4491 PDF hash fetched PASS',
          'GDPR PII redaction check PASS',
          'Auto-draft ready (<1.2s)'
        ],
        latencyMs: 1090
      },
      {
        id: 'tkt-9052',
        ref: 'TKT-9052',
        entity: 'Odense Byggeri ApS',
        amountOrMetric: 'ORD-77801 · Spec Change',
        classification: 'Order Modification · Hold',
        ruleApplied: 'Order already in picking lock window',
        confidence: 0.74,
        holdReason: 'Order locked in warehouse picking — confirm cutoff',
        checks: [
          'ORD-77801 found in ERP PASS',
          'WMS status: IN_PICKING — HOLD',
          'Cutoff window < 2h remaining',
          'Warehouse supervisor pinged'
        ],
        latencyMs: 1290
      },
      {
        id: 'tkt-9055',
        ref: 'TKT-9055',
        entity: 'XL-BYG Herning',
        amountOrMetric: 'ORD-77903 · Tracking',
        classification: 'Pallet Tracking · Auto',
        ruleApplied: 'Live DSV consignment link resolved',
        confidence: 0.93,
        holdReason: 'Standard consignment lookup verified',
        checks: [
          'Order ref ORD-77903 matched PASS',
          'DSV tracking API 200 OK',
          'SLA response window < 15m PASS',
          'Danish tone policy check PASS'
        ],
        latencyMs: 1210
      },
      {
        id: 'tkt-9059',
        ref: 'TKT-9059',
        entity: 'Vejle Facade A/S',
        amountOrMetric: 'Rebate · Ambiguous Ref',
        classification: 'Pricing Dispute · Review',
        ruleApplied: 'Missing contract ref in customer thread',
        confidence: 0.80,
        holdReason: 'References verbal discount not in ERP price list',
        checks: [
          'Customer account verified PASS',
          'ERP price list diff: -6.5% FLAG',
          'Contract annex ref MISSING',
          'Routed to commercial desk'
        ],
        latencyMs: 1320
      },
      {
        id: 'tkt-9063',
        ref: 'TKT-9063',
        entity: 'Kolding Montage',
        amountOrMetric: 'ORD-78012 · POD Request',
        classification: 'Signed POD · Auto',
        ruleApplied: 'Signed delivery receipt fetched from WMS',
        confidence: 0.92,
        holdReason: 'Verified proof-of-delivery attached',
        checks: [
          'Sender domain authenticated PASS',
          'Signed POD PDF retrieved PASS',
          'Delivery timestamp verified',
          'Reply draft ready in desk'
        ],
        latencyMs: 1160
      }
    ]
  },
  {
    id: 'procurement-quotes',
    domain: 'Procurement & Document Intelligence',
    title: 'Multi-Vendor Quote Normalization Matrix',
    keywords: [
      'quote',
      'quotes',
      'tender',
      'rfq',
      'rfp',
      'procurement',
      'contractor',
      'contractors',
      'bid',
      'bids',
      'contract',
      'contracts',
      'pdf',
      'pdfs',
      'exclusions',
      'compare',
      'comparison',
      'tilbud',
      'leverandør',
      'leverandører',
      'indkøb',
      'kontrakt',
      'kontrakter',
      'udbud',
      'prissammenligning',
      'forbehold'
    ],
    strongKeywords: ['quote', 'quotes', 'tilbud', 'procurement', 'indkøb', 'contractor', 'contract', 'kontrakt', 'rfq', 'tender', 'exclusions'],
    beforePain:
      'Teams copy-paste messy multi-page vendor PDFs with inconsistent line items and buried exclusions into spreadsheets to compare apples to apples.',
    afterOutcome:
      'Every supplier PDF is parsed into one normalized line-item matrix that immediately highlights price outliers, missing scope, and legal/commercial exclusions.',
    manualMinutesPerRecord: 4.4,
    baseErrorReduction: 86,
    stack: ['Vision PDF Parser', 'Line-Item Normalizer', 'Clause & Exclusion Auditor', 'Comparison Matrix UI', 'Excel / ERP Export'],
    magnusNote:
      'The real cost in supplier quotes hides in page-7 footnotes, not the subtotal. Force structured extraction with exact page citations, and compute every normalized unit-price comparison deterministically.',
    magnusProof: PROOF_DOVISTA_SAP,
    nodes: [
      {
        title: 'PDF & Table Parse',
        role: 'ingest',
        engine: 'Layout Vision OCR',
        mode: 'llm',
        ruleSummary: 'Vision LLM extracts nested BOQ tables, footnotes & exact page bounding boxes',
        description: 'Extracts nested tables, unit rates, footnotes, and page coordinates from heterogeneous vendor PDFs.',
        humanInLoop: false,
        latencyMs: 740
      },
      {
        title: 'Scope Alignment',
        role: 'classify',
        engine: 'Taxonomy Mapper',
        mode: 'hybrid',
        ruleSummary: 'LLM maps vendor descriptions to standard BOQ codes; code enforces SI unit conversions',
        description: 'Maps disparate supplier descriptions onto your standardized bill-of-quantities and unit measures.',
        humanInLoop: false,
        latencyMs: 490
      },
      {
        title: 'Exclusion & Risk Scan',
        role: 'automate',
        engine: 'Clause Auditor',
        mode: 'hybrid',
        ruleSummary: 'LLM flags hidden exclusions with page citations; deterministic math checks subtotal sums',
        description: 'Surfaces hidden surcharges, lead-time gaps, warranty limits, and missing line items side by side.',
        humanInLoop: false,
        latencyMs: 440
      },
      {
        title: 'Commercial Review',
        role: 'guardrail',
        engine: 'Citation Verifier',
        mode: 'deterministic',
        ruleSummary: 'Holds quotes with missing scope, >15% unit-rate outlier, or uncapped indexation clauses',
        description: 'Presents flagged exclusions and ambiguous unit conversions with exact PDF highlights for buyer check.',
        humanInLoop: true,
        latencyMs: 140
      },
      {
        title: 'Decision Matrix',
        role: 'output',
        engine: 'Normalized Export',
        mode: 'deterministic',
        ruleSummary: 'Generates deterministic Excel/ERP comparison matrix & vendor clarification checklist',
        description: 'Generates an apples-to-apples comparison workbook plus clarifying questions ready to send to vendors.',
        humanInLoop: false,
        latencyMs: 260
      }
    ],
    sampleRecords: [
      {
        id: 'rfq-301',
        ref: 'BID-2026-01A',
        entity: 'Nordic Steel Fab A/S',
        amountOrMetric: '418,000 DKK · 42 lines',
        classification: 'Normalized · Clean Scope',
        ruleApplied: 'All 42 BOQ lines matched · Footnotes clean',
        confidence: 0.95,
        holdReason: 'Complete scope & verified subtotal math',
        checks: [
          '42/42 BOQ lines mapped PASS',
          'Deterministic sum check Δ0 DKK',
          'Footnote exclusion scan: 0 hits',
          'Fixed-price validity 90d PASS'
        ],
        latencyMs: 1980
      },
      {
        id: 'rfq-302',
        ref: 'BID-2026-01B',
        entity: 'Jysk Montage & Kran',
        amountOrMetric: '379,500 DKK · Exclusion!',
        classification: 'Hidden Crane Exclusion p.7',
        ruleApplied: 'Exclusion clause detector + scope gap',
        confidence: 0.66,
        holdReason: 'Footnote p.7 excludes mobile crane & scaffolding (~55k DKK)',
        checks: [
          'PDF bounding-box citation p.7 §3',
          'Scope exclusion: crane & scaffold HOLD',
          'Adjusted TCO +55k DKK normalized',
          'Buyer clarification Q generated'
        ],
        latencyMs: 2140
      },
      {
        id: 'rfq-303',
        ref: 'BID-2026-01C',
        entity: 'Skandinavisk Klima A/S',
        amountOrMetric: '442,200 DKK · 42 lines',
        classification: 'Normalized · Lead Time OK',
        ruleApplied: 'Unit rates within ±6% benchmark band',
        confidence: 0.92,
        holdReason: 'All mandatory clauses verified',
        checks: [
          '42/42 BOQ lines mapped PASS',
          'Unit rate benchmark ±5.4% PASS',
          'Lead time 6w <= 8w target PASS',
          'Warranty 5y clause verified'
        ],
        latencyMs: 1960
      },
      {
        id: 'rfq-304',
        ref: 'BID-2026-02A',
        entity: 'Baltic Timber Supply',
        amountOrMetric: '295,000 DKK · Unit Drift',
        classification: 'm² vs Linear Meter Ambiguity',
        ruleApplied: 'SI unit conversion check failed on line 14',
        confidence: 0.72,
        holdReason: 'Line 14 quoted in linear meters instead of m²',
        checks: [
          'Line 14 unit check: lm vs m² FAIL',
          'Subtotal arithmetic check PASS',
          'Unit rate outlier -38% flagged',
          'Vendor clarification draft ready'
        ],
        latencyMs: 2090
      },
      {
        id: 'rfq-305',
        ref: 'BID-2026-02B',
        entity: 'Midtjysk El-Enterprise',
        amountOrMetric: '188,400 DKK · 28 lines',
        classification: 'Normalized · Clean Scope',
        ruleApplied: 'Arithmetic check passed · Fixed price 90d',
        confidence: 0.94,
        holdReason: 'Verified fixed-price validity & complete BOQ',
        checks: [
          '28/28 BOQ lines mapped PASS',
          'Subtotal arithmetic Δ0 DKK PASS',
          'Zero hidden surcharge clauses',
          'Insurance & AB18 terms PASS'
        ],
        latencyMs: 1890
      },
      {
        id: 'rfq-306',
        ref: 'BID-2026-02C',
        entity: 'Sydhavn Stål ApS',
        amountOrMetric: '404,900 DKK · Index Clause',
        classification: 'Uncapped Steel Surcharge',
        ruleApplied: 'Commercial risk clause scan (p.9 §4.2)',
        confidence: 0.79,
        holdReason: 'Section 4.2 allows uncapped monthly raw-steel indexation',
        checks: [
          'BOQ line mapping 42/42 PASS',
          'Risk clause p.9 §4.2: uncapped index HOLD',
          'Sensitivity +12% raw steel modeled',
          'Legal redline suggestion attached'
        ],
        latencyMs: 2120
      },
      {
        id: 'rfq-307',
        ref: 'BID-2026-03A',
        entity: 'Danmark Isolering A/S',
        amountOrMetric: '164,000 DKK · 19 lines',
        classification: 'Normalized · Clean Scope',
        ruleApplied: 'All lines mapped with 100% page citations',
        confidence: 0.91,
        holdReason: 'Standard BOQ match verified',
        checks: [
          '19/19 BOQ lines mapped PASS',
          'SI unit conversions verified PASS',
          'Arithmetic sum tie-out PASS',
          'All citations linked to PDF coords'
        ],
        latencyMs: 1860
      }
    ]
  },
  {
    id: 'sales-hr-ops',
    domain: 'Commercial, CRM & People Ops',
    title: 'Zero-Friction Intake, Enrichment & Handoff',
    keywords: [
      'sales',
      'crm',
      'lead',
      'leads',
      'pipeline',
      'hubspot',
      'salesforce',
      'pipedrive',
      'onboarding',
      'hr',
      'hiring',
      'recruit',
      'recruiting',
      'candidate',
      'candidates',
      'employee',
      'cv',
      'resume',
      'meeting',
      'notes',
      'salg',
      'rekruttering',
      'ansættelse',
      'medarbejder',
      'kandidat',
      'mødereferat'
    ],
    strongKeywords: ['crm', 'hubspot', 'salesforce', 'onboarding', 'recruiting', 'rekruttering', 'leads', 'pipeline', 'candidate'],
    beforePain:
      'Commercial and people teams re-type unstructured notes, CVs, and intake forms across four disconnected tools while high-priority handoffs slip through the cracks.',
    afterOutcome:
      'Incoming records are automatically enriched, scored against clear criteria, synced to your core system, and handed off with complete context.',
    manualMinutesPerRecord: 2.5,
    baseErrorReduction: 79,
    stack: ['Form & Mail Trigger', 'Structured Enrichment', 'Scoring Engine', 'Human Approval Slack/Teams', 'CRM / HRIS Sync'],
    magnusNote:
      'People hate updating CRMs and HR trackers because data entry feels disconnected from real work. Capture messy signals once with AI, score against explicit rubrics, and keep every downstream sync deterministic.',
    magnusProof: PROOF_AU_APPLIED_AI,
    nodes: [
      {
        title: 'Signal Capture',
        role: 'ingest',
        engine: 'Intake Webhook',
        mode: 'llm',
        ruleSummary: 'LLM extracts structured entities from messy call notes, CVs & inbound forms',
        description: 'Collects inbound forms, meeting transcripts, CVs, or email threads into a clean structured record.',
        humanInLoop: false,
        latencyMs: 260
      },
      {
        title: 'Profile & Fit Scoring',
        role: 'classify',
        engine: 'Criteria Evaluator',
        mode: 'hybrid',
        ruleSummary: 'Deterministic CVR/firmographic lookup + rubric-constrained fit scoring with citations',
        description: 'Enriches company/role context and scores fit against explicit business rubrics with citations.',
        humanInLoop: false,
        latencyMs: 420
      },
      {
        title: 'Action Kit Builder',
        role: 'automate',
        engine: 'Workflow Assembler',
        mode: 'deterministic',
        ruleSummary: 'Deterministic territory routing, duplicate account merge & checklist generation',
        description: 'Prepares tailored outreach, onboarding checklists, or account handoff summaries automatically.',
        humanInLoop: false,
        latencyMs: 290
      },
      {
        title: 'Owner Approval',
        role: 'guardrail',
        engine: 'Teams / Slack Gate',
        mode: 'deterministic',
        ruleSummary: 'Holds enterprise tier accounts (>250 seats), duplicate conflicts, or borderline fit',
        description: 'Pauses high-value accounts or borderline matches for a 10-second human thumbs-up before dispatch.',
        humanInLoop: true,
        latencyMs: 120
      },
      {
        title: 'CRM / HRIS Commit',
        role: 'output',
        engine: 'System Sync',
        mode: 'deterministic',
        ruleSummary: 'Idempotent CRM/HRIS upsert with owner SLA task & audit timestamp',
        description: 'Writes structured fields, tasks, and next-step reminders directly into your system of record.',
        humanInLoop: false,
        latencyMs: 250
      }
    ],
    sampleRecords: [
      {
        id: 'crm-104',
        ref: 'LEAD-4091',
        entity: 'Grundfos Logistics Ops',
        amountOrMetric: 'Enterprise · 480k ARR',
        classification: 'Tier-1 ICP · AE Handoff',
        ruleApplied: 'Enterprise threshold >250k ARR review',
        confidence: 0.72,
        holdReason: 'Strategic enterprise account — confirm named AE owner',
        checks: [
          'CVR 31858356 firmographics PASS',
          'ARR 480k > 250k Tier-1 gate HOLD',
          'CRM duplicate domain check PASS',
          'Named enterprise AE pinged'
        ],
        latencyMs: 1360
      },
      {
        id: 'crm-105',
        ref: 'LEAD-4094',
        entity: 'Vestas Spare Parts',
        amountOrMetric: 'Mid-Market · 120k ARR',
        classification: 'Qualified · DK West',
        ruleApplied: 'CVR enriched · Zero CRM duplicates',
        confidence: 0.95,
        holdReason: 'Clean territory & ICP rubric match',
        checks: [
          'CVR lookup & headcount PASS',
          'Duplicate domain hash: 0 hits',
          'Territory rule: DK-West assigned',
          'CRM upsert + 24h SLA task PASS'
        ],
        latencyMs: 1210
      },
      {
        id: 'crm-106',
        ref: 'CAND-218',
        entity: 'M. Lindholm (Data Eng)',
        amountOrMetric: 'Score 91/100 · Aarhus',
        classification: 'Fast-Track Interview',
        ruleApplied: 'Python + SQL + Finance domain verified',
        confidence: 0.94,
        holdReason: 'Meets all 5 mandatory hiring rubric criteria',
        checks: [
          '5/5 mandatory skills cited PASS',
          'Work permit DK/EU verified PASS',
          'GDPR consent timestamp valid',
          'ATS stage updated + brief synced'
        ],
        latencyMs: 1270
      },
      {
        id: 'crm-107',
        ref: 'LEAD-4098',
        entity: 'Bestseller Supply Chain',
        amountOrMetric: 'Duplicate Account Match',
        classification: 'Parent/Child Merge Hold',
        ruleApplied: 'Deterministic domain collision detector',
        confidence: 0.65,
        holdReason: 'Matches 2 existing parent accounts in CRM',
        checks: [
          'Domain collision: 2 CRM IDs HOLD',
          'CVR subsidiary hierarchy fetched',
          'Auto-merge blocked by policy',
          'RevOps merge decision queued'
        ],
        latencyMs: 1390
      },
      {
        id: 'crm-108',
        ref: 'ONB-312',
        entity: 'New Hire · Finance Ops',
        amountOrMetric: 'Start 1 May · 14 tasks',
        classification: 'Provisioning Ready',
        ruleApplied: 'Role template mapped to Entra ID + SAP',
        confidence: 0.96,
        holdReason: 'Standard role provisioning kit validated',
        checks: [
          'Contract signed date verified PASS',
          'Entra ID + SAP RBAC template PASS',
          '14/14 checklist owners assigned',
          'IT hardware ticket created PASS'
        ],
        latencyMs: 1180
      },
      {
        id: 'crm-109',
        ref: 'CAND-221',
        entity: 'S. Krogh (AI Product)',
        amountOrMetric: 'Score 78/100 · Remote',
        classification: 'Borderline Location Fit',
        ruleApplied: 'Hybrid-office policy check',
        confidence: 0.81,
        holdReason: 'Strong portfolio but requests full-remote outside DK',
        checks: [
          'Skill rubric 4/5 criteria PASS',
          'Hybrid-office policy mismatch FLAG',
          'Tax/payroll country check required',
          'Hiring manager review queued'
        ],
        latencyMs: 1310
      },
      {
        id: 'crm-110',
        ref: 'LEAD-4102',
        entity: 'Arla Foods Planning',
        amountOrMetric: 'Mid-Market · 165k ARR',
        classification: 'Qualified · Copilot Track',
        ruleApplied: 'Firmographics + intent signals verified',
        confidence: 0.91,
        holdReason: 'Routed cleanly to Nordic commercial queue',
        checks: [
          'CVR 25313763 enriched PASS',
          'Zero duplicate accounts PASS',
          'ICP rubric score 88/100 PASS',
          'Outreach kit drafted in CRM'
        ],
        latencyMs: 1240
      }
    ]
  },
  {
    id: 'reporting-compliance',
    domain: 'Compliance, Audit & Reporting',
    title: 'Traceable Audit & Regulatory Synthesis',
    keywords: [
      'compliance',
      'audit',
      'gdpr',
      'esg',
      'csrd',
      'report',
      'reports',
      'reporting',
      'documentation',
      'policy',
      'board',
      'legal',
      'quality',
      'iso',
      'revision',
      'dokumentation',
      'bestyrelse',
      'kvalitet',
      'lovgivning',
      'sikkerhed'
    ],
    strongKeywords: ['compliance', 'audit', 'gdpr', 'esg', 'csrd', 'revision', 'iso', 'board'],
    beforePain:
      'Specialists hunt across scattered folders and spreadsheets every quarter to assemble evidence, check policy alignment, and format recurring compliance reports.',
    afterOutcome:
      'Source documents are continuously indexed, verified against policy controls with line-level citations, and compiled into audit-ready reports.',
    manualMinutesPerRecord: 3.6,
    baseErrorReduction: 89,
    stack: ['SharePoint / Drive Sync', 'Evidence Indexer', 'Control Validator', 'Citation Guardrail', 'Audit Report Builder'],
    magnusNote:
      'In compliance and audit, traceability beats eloquence. Keep expiry dates, metric thresholds, and control coverage in deterministic checks — and require every AI paragraph to cite its exact source document.',
    magnusProof: PROOF_MASCOT_XFLOW,
    nodes: [
      {
        title: 'Evidence Harvest',
        role: 'ingest',
        engine: 'Document Connector',
        mode: 'deterministic',
        ruleSummary: 'Scheduled SharePoint/Drive crawl with SHA-256 versioning and metadata extraction',
        description: 'Pulls updated policies, certificates, and operational logs from shared repositories automatically.',
        humanInLoop: false,
        latencyMs: 390
      },
      {
        title: 'Control Mapping',
        role: 'classify',
        engine: 'Requirement Matcher',
        mode: 'llm',
        ruleSummary: 'LLM maps clause paragraphs to CSRD/ISO/GDPR controls with exact page & line citations',
        description: 'Links extracted evidence directly to specific audit controls, standards, or reporting sections.',
        humanInLoop: false,
        latencyMs: 510
      },
      {
        title: 'Gap & Drift Check',
        role: 'automate',
        engine: 'Policy Analyzer',
        mode: 'deterministic',
        ruleSummary: 'Deterministic expiry-date check, mandatory signature check & YoY metric drift alert',
        description: 'Detects expired documents, missing attestations, and metric drift ahead of review deadlines.',
        humanInLoop: false,
        latencyMs: 320
      },
      {
        title: 'Sign-Off Gate',
        role: 'guardrail',
        engine: 'Evidence Verifier',
        mode: 'deterministic',
        ruleSummary: 'Blocks publication if any control lacks a verified citation or certificate is expired',
        description: 'Requires specialist sign-off on any flagged control gap or unverified source before publishing.',
        humanInLoop: true,
        latencyMs: 130
      },
      {
        title: 'Audit-Ready Pack',
        role: 'output',
        engine: 'Report Generator',
        mode: 'hybrid',
        ruleSummary: 'LLM drafts executive commentary from locked evidence; deterministic bundler exports PDF + index',
        description: 'Compiles a clean executive report and timestamped evidence appendix with full source citations.',
        humanInLoop: false,
        latencyMs: 360
      }
    ],
    sampleRecords: [
      {
        id: 'aud-501',
        ref: 'CTRL-ISO-8.12',
        entity: 'Backup & Restore Log Q1',
        amountOrMetric: '100% Pass · 12/12 tests',
        classification: 'ISO 27001 · Verified',
        ruleApplied: 'SHA-256 log verified · Signed by Ops',
        confidence: 0.97,
        holdReason: 'All restoration drills passed & signed',
        checks: [
          'SHA-256 artifact hash verified PASS',
          '12/12 monthly drill logs present',
          'Ops Lead signature timestamp valid',
          'Control ISO-8.12 citation locked'
        ],
        latencyMs: 1580
      },
      {
        id: 'aud-502',
        ref: 'CTRL-GDPR-28',
        entity: 'Sub-Processor DPA · EU',
        amountOrMetric: 'Expired 14 days ago',
        classification: 'DPA Renewal Required',
        ruleApplied: 'Deterministic certificate expiry check',
        confidence: 0.62,
        holdReason: 'Vendor Data Processing Agreement expired 14 days ago',
        checks: [
          'Expiry date check: -14d OVERDUE',
          'Publication gate BLOCKED — HOLD',
          'EU SCC annex version v2021 found',
          'DPO renewal ticket dispatched'
        ],
        latencyMs: 1740
      },
      {
        id: 'aud-503',
        ref: 'CTRL-CSRD-E1',
        entity: 'Scope 3 Freight Emissions',
        amountOrMetric: '1,420 tCO₂e · +4.1%',
        classification: 'ESRS E1 · Cited',
        ruleApplied: 'Reconciled against ERP carrier tonnage',
        confidence: 0.93,
        holdReason: 'Emission factor & tonnage tie out cleanly',
        checks: [
          'ERP carrier tonnage tie-out PASS',
          'DEFRA 2026 emission factor locked',
          'YoY drift +4.1% within ±10% PASS',
          'Source appendix row-cited'
        ],
        latencyMs: 1690
      },
      {
        id: 'aud-504',
        ref: 'CTRL-SOC-6.2',
        entity: 'ERP Admin Access Review',
        amountOrMetric: '2 orphaned accounts',
        classification: 'Access Drift Flagged',
        ruleApplied: 'HRIS termination vs SAP active-user diff',
        confidence: 0.69,
        holdReason: '2 offboarded users retain active SAP read roles',
        checks: [
          'HRIS vs SAP user diff: 2 hits FAIL',
          'Last-login audit: 0 post-exit events',
          'Revocation script staged — HOLD',
          'Security officer sign-off required'
        ],
        latencyMs: 1780
      },
      {
        id: 'aud-505',
        ref: 'CTRL-ISO-5.1',
        entity: 'Information Security Policy',
        amountOrMetric: 'v4.2 · Board Approved',
        classification: 'Policy Current · Cited',
        ruleApplied: 'Annual review timestamp within 365d',
        confidence: 0.95,
        holdReason: 'Signed board approval on file',
        checks: [
          'Document version v4.2 hash PASS',
          'Annual review age 112d <= 365d',
          'Board minutes citation p.4 PASS',
          'Distribution log 99.4% PASS'
        ],
        latencyMs: 1610
      },
      {
        id: 'aud-506',
        ref: 'CTRL-CSRD-S1',
        entity: 'Supplier Code Attestation',
        amountOrMetric: '88% coverage (target 95%)',
        classification: 'Coverage Gap · Review',
        ruleApplied: 'Mandatory supplier threshold check',
        confidence: 0.80,
        holdReason: '4 Tier-2 suppliers missing 2026 signature',
        checks: [
          'Coverage 88% < 95% target FLAG',
          '4 missing Tier-2 IDs itemized',
          'Auto-reminder cadence logged',
          'Compliance lead review queued'
        ],
        latencyMs: 1720
      },
      {
        id: 'aud-507',
        ref: 'CTRL-FIN-3.4',
        entity: 'Segregation of Duties Log',
        amountOrMetric: '0 conflicts · 1,840 posts',
        classification: 'SoD Clean · Verified',
        ruleApplied: 'Creator != Approver assertion passed',
        confidence: 0.96,
        holdReason: 'Zero SoD violations detected',
        checks: [
          '1,840/1,840 postings scanned PASS',
          'Creator != Approver assertion PASS',
          'Superuser bypass events: 0 PASS',
          'Audit evidence PDF bundled'
        ],
        latencyMs: 1590
      }
    ]
  }
];

const KNOWN_TOOLS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bxflow\b/i, label: 'Xflow' },
  { pattern: /\bsap\b/i, label: 'SAP' },
  { pattern: /\bpower\s?query\b/i, label: 'Power Query' },
  { pattern: /\bpower\s?bi\b/i, label: 'Power BI' },
  { pattern: /\bexcel\b|\bregneark\b|\bspreadsheet/i, label: 'Excel / Sheets' },
  { pattern: /\bcopilot\b/i, label: 'Microsoft Copilot' },
  { pattern: /\bsharepoint\b/i, label: 'SharePoint' },
  { pattern: /\bteams\b/i, label: 'Microsoft Teams' },
  { pattern: /\bslack\b/i, label: 'Slack' },
  { pattern: /\bpdf/i, label: 'PDF Vision Parser' },
  { pattern: /\be-?conomic\b/i, label: 'e-conomic' },
  { pattern: /\bdinero\b/i, label: 'Dinero' },
  { pattern: /\buniconta\b/i, label: 'Uniconta' },
  { pattern: /\bbusiness\s?central\b|\bnavision\b/i, label: 'Business Central' },
  { pattern: /\bhubspot\b/i, label: 'HubSpot' },
  { pattern: /\bsalesforce\b/i, label: 'Salesforce' },
  { pattern: /\bzendesk\b/i, label: 'Zendesk' },
  { pattern: /\bpython\b/i, label: 'Python' },
  { pattern: /\bsql\b/i, label: 'SQL' },
  { pattern: /\bemail\b|\bmail\b|\boutlook\b|\bindbakke\b/i, label: 'Email / Graph API' }
];

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'has', 'had', 'are', 'was', 'were',
  'our', 'your', 'their', 'every', 'each', 'into', 'onto', 'over', 'under', 'about', 'after', 'before',
  'spend', 'spends', 'hours', 'hour', 'week', 'weekly', 'month', 'monthly', 'daily', 'monday', 'friday',
  'manually', 'manual', 'team', 'people', 'work', 'process', 'boring', 'tedious', 'really', 'just',
  'then', 'when', 'where', 'what', 'which', 'while', 'they', 'them', 'some', 'many', 'more', 'most',
  'need', 'needs', 'must', 'should', 'would', 'could', 'make', 'making', 'take', 'takes', 'taking',
  'pull', 'read', 'reading', 'write', 'writing', 'send', 'sending', 'check', 'checking', 'using', 'used',
  'det', 'den', 'der', 'som', 'med', 'til', 'fra', 'har', 'havde', 'være', 'bliver', 'blev', 'vores',
  'hver', 'hvert', 'alle', 'efter', 'før', 'bruger', 'timer', 'uge', 'ugentligt', 'måned', 'månedligt',
  'dagligt', 'manuelt', 'manuel', 'arbejde', 'proces', 'kedelig', 'bare', 'også', 'skal', 'kan', 'vil',
  'hvordan', 'hvad', 'hvor', 'når', 'mens', 'flere', 'meget', 'mange', 'lave', 'laver', 'sende', 'sender',
  'tjekke', 'tjekker', 'læse', 'læser', 'skrive', 'skriver', 'gennem', 'over', 'under', 'imod'
]);

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function titleCase(word: string): string {
  if (!word) return word;
  if (
    word.length <= 3 &&
    /^[a-z]+$/i.test(word) &&
    ['sap', 'erp', 'crm', 'vat', 'kpi', 'pdf', 'api', 'esg', 'hr', 'sql', 'xml'].includes(word.toLowerCase())
  ) {
    return word.toUpperCase();
  }
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function extractKeyTerms(rawPrompt: string): string[] {
  const cleaned = rawPrompt
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w.toLowerCase()) && !/^\d+$/.test(w));

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const w of cleaned) {
    const low = w.toLowerCase();
    if (!seen.has(low)) {
      seen.add(low);
      unique.push(w);
    }
  }
  return unique.slice(0, 6);
}

function detectMentionedTools(rawPrompt: string): string[] {
  const found: string[] = [];
  for (const t of KNOWN_TOOLS) {
    if (t.pattern.test(rawPrompt)) {
      found.push(t.label);
    }
  }
  return found;
}

function extractQuantityPhrase(rawPrompt: string): string | null {
  const m = rawPrompt.match(/\b(\d+\+?)\s+([a-zA-ZæøåÆØÅ-]{3,}(?:\s+[a-zA-ZæøåÆØÅ-]{3,})?)/);
  if (!m) return null;
  const candidate = `${m[1]} ${m[2]}`.trim();
  if (/^\d+\s+(hours?|timer|minutes?|minutter|days?|dage|weeks?|uger|months?|måneder)/i.test(candidate)) {
    return null;
  }
  return candidate;
}

function detectDanish(text: string): boolean {
  return /[æøåÆØÅ]|\b(hver|vores|manuelt|faktura|bogføring|kunder|leverandør|omkostningssted|henvendelser|tilbud|regneark|timer)\b/i.test(
    text
  );
}

function computeBaseCapacity(workflow: CompiledWorkflow): { manualMinutes: number; baseError: number } {
  const tpl = DOMAIN_TEMPLATES.find((d) => workflow.id.startsWith(d.id));
  if (tpl) {
    return { manualMinutes: tpl.manualMinutesPerRecord, baseError: tpl.baseErrorReduction };
  }
  const h = stableHash(workflow.prompt || workflow.title);
  return {
    manualMinutes: 2.6 + (h % 5) * 0.35, // 2.6 .. 4.0 min/doc
    baseError: 80 + (h % 8) // 80 .. 87%
  };
}

function formatRoleShort(role: WorkflowNodeSpec['role']): string {
  switch (role) {
    case 'ingest':
      return 'parse';
    case 'classify':
      return 'classify';
    case 'automate':
      return 'enrich';
    case 'guardrail':
      return 'guard';
    case 'output':
      return 'draft';
  }
}

function computeUnitEconomics(nodes: WorkflowNodeSpec[], monthlyVolume: number): {
  monthlyRunCostUsd: number;
  costBreakdown: string;
} {
  const paidParts: string[] = [];
  let perDocUsd = 0;

  for (const node of nodes) {
    const unit = MODE_COST_USD_PER_DOC[node.mode] ?? 0;
    perDocUsd += unit;
    if (unit > 0) {
      const label = node.mode === 'llm' ? `LLM ${formatRoleShort(node.role)}` : `${formatRoleShort(node.role)}`;
      paidParts.push(`${label} $${unit.toFixed(4)}`);
    }
  }

  // Fallback if all nodes somehow deterministic
  const costBreakdown =
    paidParts.length > 0
      ? `${paidParts.join(' + ')} · Rules $0.0000/doc`
      : '100% Deterministic code · $0.0000 LLM/doc';

  const monthlyRunCostUsd = Math.max(1, Math.round(perDocUsd * monthlyVolume));
  return { monthlyRunCostUsd, costBreakdown };
}

/**
 * Pure, idempotent recalculator: updates node automationRates, straightThroughRate,
 * cycleTimeSeconds, monthlyRunCostUsd, costBreakdown, hoursSavedPerWeek, and
 * errorReductionPct cleanly whenever volume, humanInLoop, or confidenceThreshold changes.
 */
export function recalculateMetrics(workflow: CompiledWorkflow): CompiledWorkflow {
  const threshold = Math.max(0.5, Math.min(0.99, Number(workflow.confidenceThreshold) || 0.86));
  const monthlyVolume = Math.max(50, Math.round(Number(workflow.monthlyVolume) || 1000));
  const { manualMinutes, baseError } = computeBaseCapacity(workflow);

  // 1. Straight-through rate directly derived from sample records vs confidenceThreshold + humanInLoop gates
  const records = workflow.sampleRecords || [];
  let recordClearRatio: number;
  if (records.length > 0) {
    const cleared = records.filter((r) => r.confidence >= threshold).length;
    recordClearRatio = cleared / records.length;
  } else {
    recordClearRatio = Math.max(0.22, Math.min(0.97, 1 - Math.max(0, threshold - 0.58) * 1.15));
  }

  const humanNodes = workflow.nodes.filter((n) => n.humanInLoop);
  const nonGuardrailHumanCount = humanNodes.filter((n) => n.role !== 'guardrail').length;
  const hasGuardrailHuman = workflow.nodes.some((n) => n.role === 'guardrail' && n.humanInLoop);

  // Extra non-guardrail human gates intentionally throttle straight-through volume
  const gateThrottle = Math.pow(0.74, nonGuardrailHumanCount);
  const guardrailReleaseBoost = hasGuardrailHuman ? 1.0 : 1.08;
  const straightThroughRate =
    Math.round(Math.max(0.12, Math.min(0.98, recordClearRatio * gateThrottle * guardrailReleaseBoost)) * 100) / 100;

  // 2. Cycle time (sum of stage latencies)
  const totalLatencyMs = workflow.nodes.reduce((acc, n) => acc + Math.max(40, n.latencyMs), 0);
  const cycleTimeSeconds = Math.round((totalLatencyMs / 1000) * 100) / 100;

  // 3. Transparent unit economics scaling with monthlyVolume and LLM/hybrid node count
  const { monthlyRunCostUsd, costBreakdown } = computeUnitEconomics(workflow.nodes, monthlyVolume);

  // 4. Hours saved per week scales directly with monthlyVolume and straightThroughRate
  // Even held items save ~48% time (pre-extracted + highlighted anomaly vs raw manual work);
  // straight-through items save ~94% of manual effort.
  const weeklyRecords = monthlyVolume / 4.33;
  const effectiveSavingsFraction = straightThroughRate * 0.94 + (1 - straightThroughRate) * 0.48;
  const rawHours = (weeklyRecords * manualMinutes * effectiveSavingsFraction) / 60;
  const hoursSavedPerWeek = Math.round(Math.max(0.6, rawHours) * 10) / 10;

  // 5. Error reduction scales with threshold strictness, human guardrails, and deterministic rule ratio
  const deterministicCount = workflow.nodes.filter((n) => n.mode === 'deterministic').length;
  const deltaThreshold = threshold - 0.86;
  const deltaHuman = humanNodes.length - 1;
  const guardrailBonus = hasGuardrailHuman ? 2.5 : -5.5;
  const ruleBonus = (deterministicCount - 2) * 1.4;
  const rawError = baseError + deltaThreshold * 34 + deltaHuman * 2.8 + guardrailBonus + ruleBonus;
  const errorReductionPct = Math.round(Math.max(48, Math.min(98, rawError)));

  // 6. Per-node automation rate reflects threshold, mode, and humanInLoop
  const roleWeights: Record<WorkflowNodeSpec['role'], number> = {
    ingest: 0.98,
    classify: 0.92,
    automate: 0.95,
    guardrail: Math.max(0.55, Math.min(0.96, straightThroughRate + 0.08)),
    output: 0.98
  };

  const nodes: WorkflowNodeSpec[] = workflow.nodes.map((node) => {
    const baseRate = roleWeights[node.role];
    const strictnessDrag =
      Math.max(0, threshold - 0.72) * (node.role === 'classify' || node.role === 'guardrail' ? 0.48 : 0.16);
    const humanDrag = node.humanInLoop ? (node.role === 'guardrail' ? 0.14 : 0.28) : 0;
    const automationRate =
      Math.round(Math.max(0.24, Math.min(0.99, baseRate - strictnessDrag - humanDrag)) * 100) / 100;
    return {
      ...node,
      automationRate
    };
  });

  return {
    ...workflow,
    monthlyVolume,
    confidenceThreshold: Math.round(threshold * 100) / 100,
    hoursSavedPerWeek,
    errorReductionPct,
    monthlyRunCostUsd,
    cycleTimeSeconds,
    straightThroughRate,
    costBreakdown,
    nodes
  };
}

function buildCustomSampleRecords(
  primarySubject: string,
  focusPhrase: string,
  outputTarget: string,
  hash: number
): WorkflowSampleRecord[] {
  const prefix = primarySubject
    .replace(/[^A-Za-z]/g, '')
    .slice(0, 3)
    .toUpperCase() || 'OPS';
  const baseNum = 2100 + (hash % 700);

  return [
    {
      id: `cust-${baseNum + 1}`,
      ref: `${prefix}-${baseNum + 1}`,
      entity: 'Nordic Ops Partner A/S',
      amountOrMetric: 'Standard Batch · 14 items',
      classification: `${primarySubject} · Auto-Routed`,
      ruleApplied: `Schema + deterministic policy verified -> ${outputTarget}`,
      confidence: 0.96,
      holdReason: 'Cleared all schema and business-rule checks',
      checks: [
        'Typed JSON schema validation PASS',
        'Master-data entity ID match PASS',
        'Duplicate record hash check PASS',
        `Idempotent ${outputTarget} commit PASS`
      ],
      latencyMs: 1380
    },
    {
      id: `cust-${baseNum + 2}`,
      ref: `${prefix}-${baseNum + 2}`,
      entity: 'Aarhus External Unit',
      amountOrMetric: 'Exception · Policy Drift',
      classification: `${primarySubject} · Flagged`,
      ruleApplied: 'Materiality & missing mandatory field check',
      confidence: 0.69,
      holdReason: `Missing reference metadata for ${focusPhrase}`,
      checks: [
        'Intake schema parse PASS',
        'Mandatory reference field MISSING',
        'Policy guardrail triggered — HOLD',
        '1-click review context attached'
      ],
      latencyMs: 1510
    },
    {
      id: `cust-${baseNum + 3}`,
      ref: `${prefix}-${baseNum + 3}`,
      entity: 'Jutland Distribution',
      amountOrMetric: 'Routine Sync · 8 items',
      classification: `${primarySubject} · Verified`,
      ruleApplied: 'Matched historical master data deterministically',
      confidence: 0.93,
      holdReason: 'Consistent with prior 90-day baseline',
      checks: [
        '90-day baseline tolerance PASS',
        'Master-data lookup verified PASS',
        'Zero conflicting tags detected',
        'Audit log timestamp stamped'
      ],
      latencyMs: 1320
    },
    {
      id: `cust-${baseNum + 4}`,
      ref: `${prefix}-${baseNum + 4}`,
      entity: 'Skagen Supply ApS',
      amountOrMetric: 'Outlier · Value Spike',
      classification: `${primarySubject} · Hold`,
      ruleApplied: 'Threshold guardrail (>2σ from norm)',
      confidence: 0.63,
      holdReason: 'Numeric variance exceeds automated sign-off cap',
      checks: [
        'Entity resolution matched PASS',
        'Numeric outlier >2.4σ FAIL',
        'Auto-commit blocked by cap HOLD',
        'Approver alert payload staged'
      ],
      latencyMs: 1560
    },
    {
      id: `cust-${baseNum + 5}`,
      ref: `${prefix}-${baseNum + 5}`,
      entity: 'Copenhagen Hub Desk',
      amountOrMetric: 'Borderline · Multi-Tag',
      classification: `${primarySubject} · Split`,
      ruleApplied: 'Taxonomy ambiguity check',
      confidence: 0.81,
      holdReason: 'Two competing rule categories matched — confirm owner',
      checks: [
        'Schema extraction valid PASS',
        'Category margin < 0.08 FLAG',
        'Deterministic owner fallback held',
        'Human tie-breaker requested'
      ],
      latencyMs: 1470
    },
    {
      id: `cust-${baseNum + 6}`,
      ref: `${prefix}-${baseNum + 6}`,
      entity: 'Horsens Core Ledger',
      amountOrMetric: 'Clean Record · 5 items',
      classification: `${primarySubject} · Auto-Post`,
      ruleApplied: `Idempotent ${outputTarget} commit verified`,
      confidence: 0.91,
      holdReason: 'All deterministic assertions passed',
      checks: [
        'All required fields populated PASS',
        'Deterministic arithmetic PASS',
        'Duplicate guard clear PASS',
        `Synced cleanly to ${outputTarget}`
      ],
      latencyMs: 1410
    }
  ];
}

function synthesizeCustomWorkflow(rawPrompt: string): CompiledWorkflow {
  const trimmed = rawPrompt.trim();
  const terms = extractKeyTerms(trimmed);
  const tools = detectMentionedTools(trimmed);
  const qty = extractQuantityPhrase(trimmed);
  const isDanish = detectDanish(trimmed);

  const primarySubject = terms.slice(0, 2).map(titleCase).join(' ') || 'Operational';
  const secondarySubject = terms.slice(2, 4).map((w) => w.toLowerCase()).join(' & ') || 'edge-case validation';
  const focusPhrase = qty ? qty : terms.slice(0, 3).join(', ') || 'recurring operational records';
  const h = stableHash(trimmed);

  const stack = Array.from(
    new Set([
      ...tools.slice(0, 3),
      'Structured Extraction',
      'Deterministic Rules',
      'Human Exception Queue',
      'API / Webhook Sync'
    ])
  ).slice(0, 5);

  const inputSource = tools[0] ? `${tools[0]} & raw files` : 'emails, spreadsheets, and documents';
  const outputTarget = tools[1] || tools[0] || 'your core system';

  const workflow: CompiledWorkflow = {
    id: `custom-${(h % 9000) + 1000}`,
    prompt: trimmed,
    title: `${primarySubject} Automation Engine`,
    domain: isDanish ? 'Skræddersyet Proces · Custom AI' : 'Custom Operations Pipeline',
    beforePain: `Recurring manual work around ${focusPhrase} slows down the team, introduces copy-paste drift, and burns skilled hours on repeatable checks.`,
    afterOutcome: `Raw inputs around ${focusPhrase} flow through structured parsing, deterministic validation, and a clean exception gate — delivering verified outputs straight to ${outputTarget}.`,
    monthlyVolume: 1000,
    hoursSavedPerWeek: 9.2,
    errorReductionPct: 83,
    monthlyRunCostUsd: 3,
    cycleTimeSeconds: 1.54,
    straightThroughRate: 0.72,
    costBreakdown: 'LLM parse $0.0018 + classify $0.0009 · Rules $0.0000/doc',
    confidenceThreshold: 0.86,
    stack,
    magnusNote: isDanish
      ? `Stærk kandidat til automatisering: lad deterministisk kode håndtere regler og tal omkring ${focusPhrase}, brug AI til ustruktureret tolkning, og send kun tvivlstilfælde til 1-klik godkendelse.`
      : `Clean automation candidate: keep business rules and math around ${focusPhrase} in deterministic code, let AI handle unstructured interpretation, and route only low-confidence exceptions to 1-click human review.`,
    magnusProof: PROOF_AU_APPLIED_AI,
    sampleRecords: buildCustomSampleRecords(primarySubject, focusPhrase, outputTarget, h),
    nodes: [
      {
        id: 'node-ingest',
        title: `${titleCase(terms[0] || 'Signal')} Capture`,
        role: 'ingest',
        engine: tools[0] ? `${tools[0]} Connector` : 'Unified Intake',
        mode: 'llm',
        ruleSummary: `LLM parses unstructured ${inputSource} into a strict typed JSON schema`,
        description: `Automatically captures incoming ${focusPhrase} from ${inputSource} into a strict typed schema.`,
        humanInLoop: false,
        automationRate: 0.95,
        latencyMs: 340
      },
      {
        id: 'node-classify',
        title: `${titleCase(terms[1] || 'Context')} Classifier`,
        role: 'classify',
        engine: 'Structured LLM',
        mode: 'hybrid',
        ruleSummary: `LLM classifies ${secondarySubject}; deterministic lookup verifies master-data IDs`,
        description: `Extracts entities, intent, and ${secondarySubject} signals with calibrated confidence scoring.`,
        humanInLoop: false,
        automationRate: 0.87,
        latencyMs: 460
      },
      {
        id: 'node-automate',
        title: 'Rules & Enrichment',
        role: 'automate',
        engine: 'Deterministic Logic',
        mode: 'deterministic',
        ruleSummary: `Pure code enforces business rules, arithmetic & duplicate checks for ${focusPhrase}`,
        description: `Applies company-specific rules, cross-checks historical records, and prepares the finished action for ${focusPhrase}.`,
        humanInLoop: false,
        automationRate: 0.93,
        latencyMs: 280
      },
      {
        id: 'node-guardrail',
        title: 'Exception Gate',
        role: 'guardrail',
        engine: 'Confidence Router',
        mode: 'deterministic',
        ruleSummary: 'Zero-hallucination threshold gate routes anomalies to 1-click human review',
        description: `Intercepts anything below your confidence threshold or with conflicting signals for a fast 1-click review.`,
        humanInLoop: true,
        automationRate: 0.72,
        latencyMs: 120
      },
      {
        id: 'node-output',
        title: 'Verified Delivery',
        role: 'output',
        engine: `${outputTarget} Sync`,
        mode: 'deterministic',
        ruleSummary: `Idempotent API commit into ${outputTarget} with timestamped audit log`,
        description: `Commits clean, auditable results into ${outputTarget} and logs every decision trace automatically.`,
        humanInLoop: false,
        automationRate: 0.96,
        latencyMs: 240
      }
    ]
  };

  return recalculateMetrics(workflow);
}

export function compileBoringProcess(rawPrompt: string): CompiledWorkflow {
  const prompt = (rawPrompt || '').trim();
  if (!prompt) {
    return compileBoringProcess(
      'Every week our finance team spends hours manually coding supplier invoices in Xflow, checking VAT rules, assigning cost centers, and chasing approvals over email.'
    );
  }

  const lower = prompt.toLowerCase();
  let bestTemplate: DomainTemplate | null = null;
  let bestScore = 0;

  for (const tpl of DOMAIN_TEMPLATES) {
    let score = 0;
    for (const kw of tpl.keywords) {
      if (lower.includes(kw)) {
        score += 1;
      }
    }
    for (const skw of tpl.strongKeywords) {
      if (lower.includes(skw)) {
        score += 2.2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestTemplate = tpl;
    }
  }

  if (!bestTemplate || bestScore < 2.2) {
    return synthesizeCustomWorkflow(prompt);
  }

  const mentionedTools = detectMentionedTools(prompt);
  const qty = extractQuantityPhrase(prompt);
  const h = stableHash(prompt);

  const mergedStack = Array.from(new Set([...mentionedTools, ...bestTemplate.stack])).slice(0, 5);

  const personalizedTitle = qty
    ? `${bestTemplate.title} (${qty})`
    : mentionedTools.length > 0 && !bestTemplate.title.toLowerCase().includes(mentionedTools[0].toLowerCase())
      ? `${mentionedTools[0]} · ${bestTemplate.title}`
      : bestTemplate.title;

  const personalizedAfter = qty
    ? `${bestTemplate.afterOutcome} Built specifically to absorb scale across ${qty} without adding spreadsheet overhead.`
    : bestTemplate.afterOutcome;

  const nodes: WorkflowNodeSpec[] = bestTemplate.nodes.map((n, idx) => ({
    ...n,
    id: `${bestTemplate.id}-node-${idx}`,
    automationRate: 0.9
  }));

  if (mentionedTools[0] && !nodes[0].engine.toLowerCase().includes(mentionedTools[0].toLowerCase())) {
    nodes[0] = {
      ...nodes[0],
      engine: `${mentionedTools[0]} · ${nodes[0].engine}`
    };
  }

  const workflow: CompiledWorkflow = {
    id: `${bestTemplate.id}-${(h % 9000) + 1000}`,
    prompt,
    title: personalizedTitle,
    domain: bestTemplate.domain,
    beforePain: bestTemplate.beforePain,
    afterOutcome: personalizedAfter,
    monthlyVolume: 1000,
    hoursSavedPerWeek: 11.0,
    errorReductionPct: bestTemplate.baseErrorReduction,
    monthlyRunCostUsd: 3,
    cycleTimeSeconds: 1.5,
    straightThroughRate: 0.75,
    costBreakdown: '',
    confidenceThreshold: 0.86,
    nodes,
    sampleRecords: bestTemplate.sampleRecords.map((r) => ({
      ...r,
      checks: r.checks ? [...r.checks] : undefined
    })),
    magnusNote: bestTemplate.magnusNote,
    magnusProof: bestTemplate.magnusProof,
    stack: mergedStack
  };

  return recalculateMetrics(workflow);
}
