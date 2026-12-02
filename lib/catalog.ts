// Seed data for the plan catalog. Copied from the marketing site
// (content/pricing.ts and content/add-ons.ts) on 2026-12-02. After the first
// seed, the catalog is edited in the console, not here.

export const seedPlans = [
  { id: "capture", name: "Capture", voiceMinutes: 600, smsSegments: 300, phoneLines: 1, position: 1,
    prices: { USD: [449, 1250], CAD: [649, 1799], GBP: [349, 995], EUR: [429, 1190] } },
  { id: "convert", name: "Convert", voiceMinutes: 1800, smsSegments: 1000, phoneLines: 1, position: 2,
    prices: { USD: [999, 2499], CAD: [1449, 3599], GBP: [799, 1950], EUR: [949, 2390] } },
  { id: "multi-location", name: "Multi-Location", voiceMinutes: 6000, smsSegments: 3000, phoneLines: 3, position: 3,
    prices: { USD: [2499, 5500], CAD: [3599, 7899], GBP: [1999, 4250], EUR: [2399, 5250] } },
] as const;

export const seedAddOns = [
  ["Speed-to-lead callbacks", "$350 setup + $149/mo + usage", "AI calls back new web leads under one approved, consented callback rule"],
  ["Missed-call text-back", "Included in Capture; standalone $149 setup + $79/mo + SMS", "One compliant text-back flow with opt-out"],
  ["Review requests", "$250 setup + $99/mo", "Review asks after completed jobs"],
  ["Estimate follow-up", "$350 setup + $149/mo (included in Convert)", "Follow-up on open estimates from one supported CRM trigger"],
  ["Old-lead reactivation", "$499 setup + $249/mo while active + usage", "One campaign to a permissioned list, with consent audit and suppression"],
  ["Spanish or French", "$350 setup + $99/mo per language", "Native-reviewed scripts, place names and handoff"],
  ["Extra phone line", "$39/mo", "One additional standard number"],
  ["Extra branch", "$499 setup + $249/mo", "Branch routing and ownership rules; shares base usage"],
  ["Custom CRM integration", "From $750 setup + $149/mo", "One defined integration, subject to the CRM’s API access"],
  ["Custom voice clone", "$500 setup + $49/mo", "The roofer’s own approved, verified voice"],
  ["Landing page", "$950 one-time", "Single roofing landing page"],
  ["Multi-page website", "From $2,500 one-time", "Full roofing website build"],
  ["Enhanced dashboard", "$199/mo", "Deeper reporting beyond the package default"],
  ["After-hours overflow", "$750 setup + $299/mo", "250 min and 150 SMS for overflow and after-hours only"],
  ["Storm reserve", "$399 per 1,000 min", "Prepaid storm capacity with load test; expires in 30 days"],
] as const;

export const onboardingTemplate = [
  ["agreement", "Agreement signed"],
  ["setup_fee", "Setup fee paid"],
  ["intake", "Intake form completed"],
  ["knowledge_base", "Knowledge base built"],
  ["agent", "Agent configured and phone line assigned"],
  ["integrations", "Integrations connected and tested end to end"],
  ["test_calls", "Five test calls passed"],
  ["go_live", "Go live and open the founder line"],
  ["landing_page", "Landing page live (60-day claim window)"],
  ["feedback_1", "Feedback call, month 1"],
  ["feedback_2", "Feedback call, month 2"],
  ["feedback_3", "Feedback call, month 3"],
  ["case_study", "Case study (day 60–90)"],
] as const;

export const seedEmailTemplates = [
  { key: "demo_follow_up", name: "Demo follow-up", subject: "Your BAVEXA demo",
    body: "Hi {{first_name}},\n\nThanks for taking the time to see BAVEXA today. As promised, here is a short summary and the next step.\n\n{{next_step}}\n\nBest,\n{{sender_name}}" },
  { key: "agreement", name: "Agreement sent", subject: "BAVEXA agreement for {{company}}",
    body: "Hi {{first_name}},\n\nYour agreement is ready. Once it is signed and the setup fee is paid, we will send your intake form and start building your agent.\n\nBest,\n{{sender_name}}" },
  { key: "intake", name: "Intake form", subject: "Tell us about {{company}}",
    body: "Hi {{first_name}},\n\nPlease fill in this short form so we can set up your agent: {{intake_link}}\n\nIt takes about 15 minutes.\n\nBest,\n{{sender_name}}" },
  { key: "monthly_review", name: "Monthly review", subject: "Your BAVEXA results for {{period}}",
    body: "Hi {{first_name}},\n\nHere are your results for {{period}}. Happy to walk through them on a call.\n\nBest,\n{{sender_name}}" },
] as const;
