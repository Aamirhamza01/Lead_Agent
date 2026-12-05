import nextEnv from "@next/env";
const { loadEnvConfig } = nextEnv;
import { CronExpressionParser } from "cron-parser";
import postgres from "postgres";

loadEnvConfig(process.cwd());

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL or DIRECT_URL must be set in .env.local");
  process.exit(1);
}

const sql = postgres(connectionString, { prepare: false });

const daysAgo = (days, hoursOffset = 0) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(Math.max(0, d.getUTCHours() - hoursOffset), 15, 0, 0);
  return d;
};

async function seed() {
  const emailArg = process.argv.find((a) => a.startsWith("--email="))?.slice(8);

  let [user] = emailArg
    ? await sql`select id, email, name, plan from users where email = ${emailArg} limit 1`
    : await sql`select id, email, name, plan from users order by id asc limit 1`;

  if (!user) {
    [user] = await sql`
      insert into users (auth_id, name, email, provider, plan)
      values ('demo-auth-user', 'Demo Founder', 'demo@scout.local', 'email', 'pro')
      returning id, email, name, plan
    `;
  } else if (user.plan !== "pro") {
    [user] = await sql`
      update users
      set plan = 'pro', plan_updated_at = now()
      where id = ${user.id}
      returning id, email, name, plan
    `;
  }

  console.log(`Seeding complete demo workspace for user #${user.id} (${user.email}, plan: ${user.plan})`);

  const businessDefs = [
    {
      name: "Acme Analytics",
      website: "https://acme-analytics.io",
      description: "Self-serve product analytics, funnels, and retention cohorts built for fast-moving B2B SaaS teams.",
      tagline: "Product analytics that ships in 5 minutes",
      summary:
        "Acme Analytics helps B2B SaaS product and growth teams track activation funnels, feature adoption, and cohort retention without SQL bottlenecks or enterprise pricing.",
      industry: "B2B SaaS / Product Analytics",
      productType: "SaaS",
      features: [
        "No-code funnel & cohort builder",
        "Session replay tied to conversion drops",
        "Auto-captured product events SDK",
        "Slack & HubSpot churn alerts",
        "Warehouse sync (Postgres, BigQuery, Snowflake)",
      ],
      pricing: {
        model: "Freemium + usage-based tiers",
        plans: [
          { name: "Starter", price: "$0 / mo (up to 50k events)" },
          { name: "Growth", price: "$49 / mo" },
          { name: "Scale", price: "$199 / mo" },
        ],
      },
      targetAudience: ["SaaS founders", "Heads of Growth", "Product Managers", "Engineering Leads"],
      idealCustomerProfile: {
        roles: ["Founder", "Co-founder", "Head of Growth", "VP Product", "Product Manager", "CTO"],
        companySize: "10-200 employees",
        industries: ["B2B SaaS", "Developer Tools", "FinTech", "AI Apps"],
        painPoints: [
          "Mixpanel or Amplitude pricing spiking as MAUs grow",
          "Spending weeks configuring event tracking manually",
          "No visibility into why trial users drop off before activation",
        ],
      },
      keywords: ["product analytics", "funnel tracking", "user retention", "Mixpanel alternative", "SaaS activation"],
      competitors: ["Mixpanel", "Amplitude", "PostHog", "Heap"],
      socialLinks: {
        x: "https://x.com/acmeanalytics",
        linkedin: "https://www.linkedin.com/company/acme-analytics",
        instagram: null,
      },
      logoUrl: "https://www.google.com/s2/favicons?domain=acme-analytics.io&sz=64",
      rawPages: [
        {
          url: "https://acme-analytics.io",
          title: "Acme Analytics — Product Analytics for Fast-Moving SaaS",
          text: "Track activation funnels, retention cohorts, and feature adoption in minutes without SQL.",
        },
        {
          url: "https://acme-analytics.io/pricing",
          title: "Pricing — Acme Analytics",
          text: "Transparent pricing that grows with your product, starting free up to 50k monthly events.",
        },
      ],
      createdAt: daysAgo(7, 2),
    },
    {
      name: "FlowDesk AI",
      website: "https://flowdesk.ai",
      description: "AI support copilot and shared inbox that resolves Tier-1 SaaS customer tickets automatically.",
      tagline: "Resolve 60% of support tickets before an agent touches them",
      summary:
        "FlowDesk AI connects to your docs, changelog, and billing data to answer repetitive customer questions accurately and route complex escalations to the right engineer.",
      industry: "Customer Support Automation",
      productType: "SaaS",
      features: [
        "Docs-grounded AI auto-replies with citations",
        "Linear & GitHub issue escalation sync",
        "Stripe refund & subscription context sidebar",
        "Multi-channel inbox (email, live chat, Slack Connect)",
      ],
      pricing: {
        model: "Per-resolution + seat hybrid",
        plans: [
          { name: "Launch", price: "$39 / mo" },
          { name: "Team", price: "$129 / mo" },
          { name: "Enterprise", price: "Custom" },
        ],
      },
      targetAudience: ["Support Leads", "Customer Success Managers", "SaaS Founders", "Operations Heads"],
      idealCustomerProfile: {
        roles: ["Head of Support", "Customer Success Lead", "COO", "Founder", "Operations Manager"],
        companySize: "15-250 employees",
        industries: ["B2B SaaS", "E-commerce SaaS", "Developer Platforms"],
        painPoints: [
          "Intercom AI resolutions getting too expensive at scale",
          "Support queue overflowing with repetitive how-to questions",
          "Engineers pulled into Slack channels to debug basic tickets",
        ],
      },
      keywords: ["AI helpdesk", "Intercom alternative", "ticket deflection", "customer support AI", "shared inbox"],
      competitors: ["Intercom", "Zendesk", "Front", "Plain"],
      socialLinks: {
        x: "https://x.com/flowdeskai",
        linkedin: "https://www.linkedin.com/company/flowdesk-ai",
        instagram: "https://www.instagram.com/flowdeskai",
      },
      logoUrl: "https://www.google.com/s2/favicons?domain=flowdesk.ai&sz=64",
      rawPages: [
        {
          url: "https://flowdesk.ai",
          title: "FlowDesk AI — AI-Native Customer Support",
          text: "Cut ticket backlog in half with docs-grounded AI replies and instant engineering escalations.",
        },
      ],
      createdAt: daysAgo(10, 1),
    },
  ];

  const businessesByName = new Map();

  for (const b of businessDefs) {
    const [existing] = await sql`
      select id from businesses where user_id = ${user.id} and website = ${b.website} limit 1
    `;
    if (existing) {
      const [updated] = await sql`
        update businesses set
          status = 'ready',
          name = ${b.name},
          description = ${b.description},
          tagline = ${b.tagline},
          summary = ${b.summary},
          industry = ${b.industry},
          product_type = ${b.productType},
          features = ${b.features},
          pricing = ${sql.json(b.pricing)},
          target_audience = ${b.targetAudience},
          ideal_customer_profile = ${sql.json(b.idealCustomerProfile)},
          keywords = ${b.keywords},
          competitors = ${b.competitors},
          social_links = ${sql.json(b.socialLinks)},
          logo_url = ${b.logoUrl},
          raw_pages = ${sql.json(b.rawPages)},
          error = null,
          updated_at = now()
        where id = ${existing.id}
        returning id, name, website
      `;
      businessesByName.set(b.name, updated);
    } else {
      const [inserted] = await sql`
        insert into businesses (
          user_id, status, name, website, description, tagline, summary, industry, product_type,
          features, pricing, target_audience, ideal_customer_profile, keywords, competitors,
          social_links, logo_url, raw_pages, created_at, updated_at
        ) values (
          ${user.id}, 'ready', ${b.name}, ${b.website}, ${b.description}, ${b.tagline}, ${b.summary},
          ${b.industry}, ${b.productType}, ${b.features}, ${sql.json(b.pricing)}, ${b.targetAudience},
          ${sql.json(b.idealCustomerProfile)}, ${b.keywords}, ${b.competitors}, ${sql.json(b.socialLinks)},
          ${b.logoUrl}, ${sql.json(b.rawPages)}, ${b.createdAt}, now()
        )
        returning id, name, website
      `;
      businessesByName.set(b.name, inserted);
    }
  }

  const acme = businessesByName.get("Acme Analytics");
  const flowdesk = businessesByName.get("FlowDesk AI");

  // Clear previous demo runs/schedules/leads for these two demo businesses so re-running db:seed is cleanly idempotent.
  await sql`delete from lead_schedules where user_id = ${user.id} and business_id in (${acme.id}, ${flowdesk.id})`;
  await sql`delete from lead_runs where user_id = ${user.id} and business_id in (${acme.id}, ${flowdesk.id})`;
  await sql`delete from leads where business_id in (${acme.id}, ${flowdesk.id})`;

  const runDefs = [
    {
      key: "acme-quick-1",
      businessId: acme.id,
      trigger: "manual",
      mode: "quick",
      sources: ["reddit", "hackernews", "bluesky", "github", "web"],
      queries: [
        { query: "Mixpanel alternative pricing too expensive SaaS", platform: "reddit", site: "reddit.com/r/SaaS" },
        { query: "best lightweight product analytics tool 2026", platform: "hackernews", site: null },
        { query: "track activation funnel without SQL", platform: "web", site: null },
        { query: "session replay + funnel analytics SDK", platform: "github", site: null },
      ],
      turns: 7,
      createdAt: daysAgo(5, 3),
    },
    {
      key: "acme-deep-1",
      businessId: acme.id,
      trigger: "schedule",
      mode: "deep",
      sources: ["x", "linkedin", "reddit", "web"],
      queries: [
        { query: "switching off Amplitude looking for simpler analytics", platform: "web", site: "x.com" },
        { query: "SaaS onboarding dropoff analytics tool recommendations", platform: "reddit", site: null },
        { query: "product analytics startup growth team", platform: "bluesky", site: null },
      ],
      turns: 14,
      createdAt: daysAgo(1, 2),
    },
    {
      key: "flowdesk-quick-1",
      businessId: flowdesk.id,
      trigger: "manual",
      mode: "quick",
      sources: ["reddit", "hackernews", "web"],
      queries: [
        { query: "Intercom Fin resolution pricing alternative", platform: "reddit", site: "reddit.com/r/SaaS" },
        { query: "AI customer support copilot Linear GitHub sync", platform: "hackernews", site: null },
      ],
      turns: 6,
      createdAt: daysAgo(3, 1),
    },
    {
      key: "flowdesk-quick-today",
      businessId: flowdesk.id,
      trigger: "manual",
      mode: "quick",
      sources: ["reddit", "bluesky", "web"],
      queries: [
        { query: "helpdesk ticket deflection AI grounded in docs", platform: "web", site: null },
        { query: "Zendesk alternative for 30 person B2B SaaS", platform: "reddit", site: null },
      ],
      turns: 5,
      createdAt: daysAgo(0, 2),
    },
  ];

  const leadDefs = [
    // Acme Analytics — spread across 7 days & multiple platforms
    {
      runKey: "acme-quick-1",
      businessId: acme.id,
      platform: "reddit",
      personName: "Daniel Kim",
      username: "dankim_saas",
      profileUrl: "https://www.reddit.com/user/dankim_saas",
      role: "CTO",
      company: "Stackly",
      companyDomain: "stackly.dev",
      location: "San Francisco, US",
      email: "dan@stackly.dev",
      emailSource: "website",
      emailConfidence: 92,
      postUrl: "https://www.reddit.com/r/SaaS/comments/demo101/mixpanel_bill_tripled",
      postExcerpt: "Our Mixpanel bill just tripled after crossing 80k MTUs. Anyone moved to a simpler funnel + retention tool that doesn't require a data engineer?",
      intentScore: 95,
      fitScore: 93,
      status: "replied",
      source: "web",
      screenshotNote: null,
      reason: "Actively evaluating Mixpanel alternatives right after a 3x price jump for an 80k MTU SaaS.",
      createdAt: daysAgo(6, 1),
    },
    {
      runKey: "acme-quick-1",
      businessId: acme.id,
      platform: "hackernews",
      personName: "Elena Novak",
      username: "enovak",
      profileUrl: "https://news.ycombinator.com/user?id=enovak",
      role: "Co-founder",
      company: "Quillboard",
      companyDomain: "quillboard.io",
      location: "Berlin, DE",
      email: "elena@quillboard.io",
      emailSource: "post",
      emailConfidence: 97,
      postUrl: "https://news.ycombinator.com/item?id=42910412",
      postExcerpt: "Ask HN: What lightweight product analytics are people shipping in 2026? We mainly need onboarding funnel drop-off + cohort retention.",
      intentScore: 92,
      fitScore: 90,
      status: "contacted",
      source: "web",
      screenshotNote: null,
      reason: "Explicitly asking on HN for lightweight onboarding funnel and cohort retention analytics.",
      createdAt: daysAgo(5, 3),
    },
    {
      runKey: "acme-quick-1",
      businessId: acme.id,
      platform: "github",
      personName: "Ravi Patel",
      username: "ravipatel-dev",
      profileUrl: "https://github.com/ravipatel-dev",
      role: "Engineering Lead",
      company: "ShipPulse",
      companyDomain: "shippulse.io",
      location: "Bangalore, IN",
      email: "ravi@shippulse.io",
      emailSource: "hunter",
      emailConfidence: 84,
      postUrl: "https://github.com/shippulse/web-sdk/issues/42",
      postExcerpt: "Looking to replace our custom event logger with an auto-capture SDK + warehouse sync to Postgres.",
      intentScore: 81,
      fitScore: 87,
      status: "new",
      source: "web",
      screenshotNote: null,
      reason: "Seeking an auto-capture product analytics SDK with Postgres warehouse sync.",
      createdAt: daysAgo(5, 1),
    },
    {
      runKey: "acme-quick-1",
      businessId: acme.id,
      platform: "bluesky",
      personName: "Chloe Martin",
      username: "chloemartin.bsky.social",
      profileUrl: "https://bsky.app/profile/chloemartin.bsky.social",
      role: "Product Manager",
      company: "MintGrid",
      companyDomain: "mintgrid.co",
      location: "London, UK",
      email: null,
      emailSource: null,
      emailConfidence: null,
      postUrl: "https://bsky.app/profile/chloemartin.bsky.social/post/demo104",
      postExcerpt: "Spent half of Tuesday writing SQL just to see which onboarding step kills trial conversion. Need a no-code funnel builder badly.",
      intentScore: 84,
      fitScore: 82,
      status: "new",
      source: "web",
      screenshotNote: null,
      reason: "Experiencing direct pain with manual SQL for trial conversion funnels.",
      createdAt: daysAgo(4, 2),
    },
    {
      runKey: "acme-quick-1",
      businessId: acme.id,
      platform: "web",
      personName: "Aisha Khan",
      username: "aishakhan",
      profileUrl: null,
      role: "Head of Growth",
      company: "Brightdesk",
      companyDomain: "brightdesk.com",
      location: "Toronto, CA",
      email: "aisha@brightdesk.com",
      emailSource: "website",
      emailConfidence: 91,
      postUrl: "https://brightdesk.com/blog/plg-stack-review-2026",
      postExcerpt: "Amplitude has been overkill for our 18-person PLG team. Testing alternatives that connect product usage straight to HubSpot.",
      intentScore: 79,
      fitScore: 88,
      status: "contacted",
      source: "web",
      screenshotNote: null,
      reason: "Actively reviewing Amplitude alternatives with HubSpot integration for an 18-person PLG team.",
      createdAt: daysAgo(4, 0),
    },
    {
      runKey: "acme-quick-1",
      businessId: acme.id,
      platform: "reddit",
      personName: "Tom Becker",
      username: "tbecker_io",
      profileUrl: "https://www.reddit.com/user/tbecker_io",
      role: "Founder",
      company: "TidalWorks",
      companyDomain: "tidalworks.co",
      location: "Austin, US",
      email: "tom@tidalworks.co",
      emailSource: "hunter",
      emailConfidence: 76,
      postUrl: "https://www.reddit.com/r/startups/comments/demo106/session_replay_plus_funnels",
      postExcerpt: "Is there one tool that combines simple funnels with session replay at conversion drop-offs without paying for two vendors?",
      intentScore: 88,
      fitScore: 85,
      status: "new",
      source: "web",
      screenshotNote: null,
      reason: "Explicitly asking for combined funnel analytics and session replay on drop-off steps.",
      createdAt: daysAgo(3, 4),
    },
    {
      runKey: "acme-quick-1",
      businessId: acme.id,
      platform: "web",
      personName: "Diego Rossi",
      username: "diegorossi",
      profileUrl: null,
      role: "VP Product",
      company: "OrbitLabs",
      companyDomain: "orbitlabs.ai",
      location: "Milan, IT",
      email: null,
      emailSource: null,
      emailConfidence: null,
      postUrl: "https://indiehackers.com/post/demo-analytics-tools-107",
      postExcerpt: "Looking for clean cohort retention charts we can share with investors each month without exporting CSVs.",
      intentScore: 72,
      fitScore: 75,
      status: "ignored",
      source: "web",
      screenshotNote: null,
      reason: "Mentions needing cleaner cohort retention reporting.",
      createdAt: daysAgo(3, 1),
    },
    {
      runKey: "acme-deep-1",
      businessId: acme.id,
      platform: "x",
      personName: "Priya Shah",
      username: "priyashah_io",
      profileUrl: "https://x.com/priyashah_io",
      role: "Founder",
      company: "Loopwise",
      companyDomain: "loopwise.io",
      location: "New York, US",
      email: "priya@loopwise.io",
      emailSource: "website",
      emailConfidence: 95,
      postUrl: "https://x.com/priyashah_io/status/189912345601",
      postExcerpt: "Honestly tired of spending 2 days instrumenting events in Amplitude every time we ship a new feature. Need something way faster.",
      intentScore: 96,
      fitScore: 94,
      status: "new",
      source: "computer",
      screenshotNote: "Viewed X thread and bio; company link loopwise.io had founder email on /about.",
      reason: "High-intent founder frustrated with manual Amplitude instrumentation.",
      createdAt: daysAgo(2, 2),
    },
    {
      runKey: "acme-deep-1",
      businessId: acme.id,
      platform: "linkedin",
      personName: "Marcus Lee",
      username: "marcus-lee-growth",
      profileUrl: "https://www.linkedin.com/in/marcus-lee-growth",
      role: "Head of Growth",
      company: "Northbeam",
      companyDomain: "northbeam.co",
      location: "Seattle, US",
      email: "marcus@northbeam.co",
      emailSource: "post",
      emailConfidence: 93,
      postUrl: "https://www.linkedin.com/posts/marcus-lee-growth-demo202",
      postExcerpt: "Scaling our self-serve funnel this quarter — anyone using a modern product analytics tool with native Slack churn alerts?",
      intentScore: 90,
      fitScore: 91,
      status: "contacted",
      source: "computer",
      screenshotNote: "Opened LinkedIn post + Contact info modal; email confirmed on company site.",
      reason: "Head of Growth specifically requesting product analytics with Slack churn alerts.",
      createdAt: daysAgo(1, 3),
    },
    {
      runKey: "acme-deep-1",
      businessId: acme.id,
      platform: "x",
      personName: "Kenji Tanaka",
      username: "kenji_builds",
      profileUrl: "https://x.com/kenji_builds",
      role: "Co-founder",
      company: "CloudNest",
      companyDomain: "cloudnest.dev",
      location: "Tokyo, JP",
      email: "kenji@cloudnest.dev",
      emailSource: "hunter",
      emailConfidence: 82,
      postUrl: "https://x.com/kenji_builds/status/189944112203",
      postExcerpt: "PostHog self-hosting is eating our ops bandwidth. Looking at hosted product analytics under $50/mo.",
      intentScore: 87,
      fitScore: 86,
      status: "new",
      source: "computer",
      screenshotNote: "Found in replies under PostHog pricing thread on X.",
      reason: "Looking to migrate off self-hosted PostHog into a ~$49/mo hosted analytics tier.",
      createdAt: daysAgo(1, 1),
    },
    {
      runKey: "acme-deep-1",
      businessId: acme.id,
      platform: "linkedin",
      personName: "Hannah Weber",
      username: "hannahweber-pm",
      profileUrl: "https://www.linkedin.com/in/hannahweber-pm",
      role: "VP Product",
      company: "FernWorks",
      companyDomain: "fernworks.com",
      location: "Munich, DE",
      email: "hannah@fernworks.com",
      emailSource: "website",
      emailConfidence: 89,
      postUrl: "https://www.linkedin.com/posts/hannahweber-pm-demo204",
      postExcerpt: "Our product managers shouldn't have to file a data-team ticket just to check 7-day feature retention.",
      intentScore: 83,
      fitScore: 89,
      status: "replied",
      source: "computer",
      screenshotNote: "LinkedIn post + comments reviewed; strong ICP match in 40-person B2B SaaS.",
      reason: "VP Product looking to empower PMs with self-serve feature retention analytics.",
      createdAt: daysAgo(0, 5),
    },
    {
      runKey: "acme-deep-1",
      businessId: acme.id,
      platform: "instagram",
      personName: "Sofia Alvarez",
      username: "sofia.alvarez.saas",
      profileUrl: "https://www.instagram.com/sofia.alvarez.saas",
      role: "CEO",
      company: "Pixelcraft",
      companyDomain: "pixelcraft.studio",
      location: "Madrid, ES",
      email: "sofia@pixelcraft.studio",
      emailSource: "post",
      emailConfidence: 88,
      postUrl: "https://www.instagram.com/p/demo205",
      postExcerpt: "Launching our SaaS client portal next week — trying to pick an analytics tool to watch where users get stuck.",
      intentScore: 76,
      fitScore: 78,
      status: "new",
      source: "computer",
      screenshotNote: "Instagram post caption + bio link inspected.",
      reason: "Launching a new SaaS portal and seeking user drop-off visibility.",
      createdAt: daysAgo(0, 3),
    },

    // FlowDesk AI — spread across recent days
    {
      runKey: "flowdesk-quick-1",
      businessId: flowdesk.id,
      platform: "reddit",
      personName: "Omar Haddad",
      username: "omar_ops",
      profileUrl: "https://www.reddit.com/user/omar_ops",
      role: "Head of Support",
      company: "LedgerFlow",
      companyDomain: "ledgerflow.io",
      location: "London, UK",
      email: "omar@ledgerflow.io",
      emailSource: "website",
      emailConfidence: 94,
      postUrl: "https://www.reddit.com/r/SaaS/comments/demo301/intercom_fin_cost",
      postExcerpt: "Intercom Fin resolution fees are crushing our margin. Any AI helpdesk that actually grounds answers in our docs + syncs escalations to Linear?",
      intentScore: 95,
      fitScore: 96,
      status: "replied",
      source: "web",
      screenshotNote: null,
      reason: "Explicitly seeking an Intercom alternative with docs-grounded AI replies and Linear escalation sync.",
      createdAt: daysAgo(4, 2),
    },
    {
      runKey: "flowdesk-quick-1",
      businessId: flowdesk.id,
      platform: "hackernews",
      personName: "Grace Chen",
      username: "gchen_ops",
      profileUrl: "https://news.ycombinator.com/user?id=gchen_ops",
      role: "COO",
      company: "BuildGrid",
      companyDomain: "buildgrid.dev",
      location: "San Francisco, US",
      email: "grace@buildgrid.dev",
      emailSource: "hunter",
      emailConfidence: 87,
      postUrl: "https://news.ycombinator.com/item?id=42938811",
      postExcerpt: "Our engineers keep getting tagged in Slack Connect channels for billing questions that are already answered in our docs.",
      intentScore: 88,
      fitScore: 90,
      status: "contacted",
      source: "web",
      screenshotNote: null,
      reason: "Experiencing repetitive Slack Connect support load and engineer interruptions.",
      createdAt: daysAgo(3, 2),
    },
    {
      runKey: "flowdesk-quick-1",
      businessId: flowdesk.id,
      platform: "web",
      personName: "Felix Brooks",
      username: "fbrooks",
      profileUrl: null,
      role: "Customer Success Lead",
      company: "MetricVault",
      companyDomain: "metricvault.co",
      location: "Chicago, US",
      email: "felix@metricvault.co",
      emailSource: "website",
      emailConfidence: 85,
      postUrl: "https://metricvault.co/blog/scaling-cs-without-hiring",
      postExcerpt: "Evaluating shared inbox tools with Stripe subscription context built in so reps don't tab-switch on every ticket.",
      intentScore: 81,
      fitScore: 88,
      status: "new",
      source: "web",
      screenshotNote: null,
      reason: "Wants a shared inbox with native Stripe subscription context.",
      createdAt: daysAgo(2, 4),
    },
    {
      runKey: "flowdesk-quick-1",
      businessId: flowdesk.id,
      platform: "github",
      personName: "Nora Silva",
      username: "norasilva",
      profileUrl: "https://github.com/norasilva",
      role: "Founder",
      company: "DocuSync",
      companyDomain: "docusync.app",
      location: "Lisbon, PT",
      email: null,
      emailSource: null,
      emailConfidence: null,
      postUrl: "https://github.com/docusync/support-triage/issues/19",
      postExcerpt: "Need a way to auto-triage incoming customer bug reports and link them straight to GitHub issues.",
      intentScore: 77,
      fitScore: 82,
      status: "new",
      source: "web",
      screenshotNote: null,
      reason: "Looking for support triage connected directly to GitHub issues.",
      createdAt: daysAgo(1, 4),
    },
    {
      runKey: "flowdesk-quick-today",
      businessId: flowdesk.id,
      platform: "reddit",
      personName: "Lucas Meyer",
      username: "lucasm_b2b",
      profileUrl: "https://www.reddit.com/user/lucasm_b2b",
      role: "Operations Manager",
      company: "PayHarbor",
      companyDomain: "payharbor.io",
      location: "Amsterdam, NL",
      email: "lucas@payharbor.io",
      emailSource: "website",
      emailConfidence: 91,
      postUrl: "https://www.reddit.com/r/CustomerSuccess/comments/demo401/zendesk_replacement",
      postExcerpt: "Moving off Zendesk next month — 35-person B2B SaaS, looking for AI ticket deflection that doesn't hallucinate pricing.",
      intentScore: 93,
      fitScore: 92,
      status: "new",
      source: "web",
      screenshotNote: null,
      reason: "Active 35-person B2B SaaS migrating off Zendesk next month, prioritizing citation-grounded AI.",
      createdAt: daysAgo(0, 2),
    },
    {
      runKey: "flowdesk-quick-today",
      businessId: flowdesk.id,
      platform: "bluesky",
      personName: "Maya Lin",
      username: "mayalin.bsky.social",
      profileUrl: "https://bsky.app/profile/mayalin.bsky.social",
      role: "Founder",
      company: "FormPulse",
      companyDomain: "formpulse.io",
      location: "Vancouver, CA",
      email: "maya@formpulse.io",
      emailSource: "post",
      emailConfidence: 96,
      postUrl: "https://bsky.app/profile/mayalin.bsky.social/post/demo402",
      postExcerpt: "Drowning in repetitive onboarding tickets after our Product Hunt launch. Any lightweight AI support inbox recommendations?",
      intentScore: 89,
      fitScore: 86,
      status: "contacted",
      source: "web",
      screenshotNote: null,
      reason: "Post-launch ticket spike; explicitly asking for a lightweight AI support inbox.",
      createdAt: daysAgo(0, 1),
    },
  ];

  const runIdsByKey = new Map();
  for (const r of runDefs) {
    const matchingLeads = leadDefs.filter((l) => l.runKey === r.key);
    const hotCount = matchingLeads.filter((l) => Math.round((l.intentScore + l.fitScore) / 2) >= 80).length;
    const emailCount = matchingLeads.filter((l) => !!l.email).length;
    const startedAt = new Date(r.createdAt.getTime() + 4_000);
    const finishedAt = new Date(r.createdAt.getTime() + 58_000);

    const [insertedRun] = await sql`
      insert into lead_runs (
        business_id, user_id, trigger, lead_cap, runner, status, current_step, thinking, progress,
        sources, queries, leads_found, hot_leads, emails_found, mode, needs_human, turns,
        stop_requested, notice, created_at, started_at, finished_at
      ) values (
        ${r.businessId}, ${user.id}, ${r.trigger}, null, 'local', 'succeeded',
        'Finished', 'Saved qualified leads and outreach drafts.', 100,
        ${r.sources}, ${sql.json(r.queries)}, ${matchingLeads.length}, ${hotCount}, ${emailCount},
        ${r.mode}, false, ${r.turns}, false, null, ${r.createdAt}, ${startedAt}, ${finishedAt}
      )
      returning id
    `;
    runIdsByKey.set(r.key, insertedRun.id);
  }

  for (const l of leadDefs) {
    const score = Math.round((l.intentScore + l.fitScore) / 2);
    const firstName = l.personName.split(" ")[0];
    const isAcme = l.businessId === acme.id;
    const productName = isAcme ? "Acme Analytics" : "FlowDesk AI";
    const valueProp = isAcme
      ? "no-code activation funnels, session replay on drop-offs, and predictable pricing"
      : "docs-grounded AI replies with citations, Stripe context, and Linear/GitHub escalation sync";

    const drafts = {
      replyComment: `Hey ${firstName} — we ran into the exact same issue and built ${productName} around ${valueProp}. Happy to share how other teams set it up in ~5 minutes if helpful.`,
      directMessage: `Hi ${firstName}! Saw your post at ${l.company} — ${productName} gives you ${valueProp} without heavy setup. Want a quick 2-minute walkthrough tailored to ${l.company}?`,
      coldEmail: l.email
        ? {
            subject: `${isAcme ? "Simpler product analytics" : "AI ticket deflection"} for ${l.company}`,
            body: `Hi ${firstName},\n\nSaw your note about ${l.reason.charAt(0).toLowerCase() + l.reason.slice(1)}\n\nAt ${productName}, teams like ${l.company} use ${valueProp} to get results in their first week without engineering overhead.\n\nOpen to a quick 10-minute look this week?\n\nBest,\n${user.name || "Scout Team"}`,
          }
        : null,
    };

    await sql`
      insert into leads (
        business_id, run_id, platform, person_name, username, profile_url, role, company,
        company_domain, location, email, email_source, email_confidence, post_url, post_excerpt,
        posted_at, intent_score, fit_score, score, reason, status, drafts, source,
        screenshot_note, created_at
      ) values (
        ${l.businessId}, ${runIdsByKey.get(l.runKey)}, ${l.platform}, ${l.personName}, ${l.username},
        ${l.profileUrl}, ${l.role}, ${l.company}, ${l.companyDomain}, ${l.location}, ${l.email},
        ${l.emailSource}, ${l.emailConfidence}, ${l.postUrl}, ${l.postExcerpt}, ${l.createdAt},
        ${l.intentScore}, ${l.fitScore}, ${score}, ${l.reason}, ${l.status}, ${sql.json(drafts)},
        ${l.source}, ${l.screenshotNote}, ${l.createdAt}
      )
    `;
  }

  const now = new Date();
  const nextDaily = CronExpressionParser.parse("0 9 * * *", { tz: "UTC", currentDate: now }).next().toDate();
  const nextWeekdays = CronExpressionParser.parse("30 14 * * 1-5", { tz: "UTC", currentDate: now }).next().toDate();

  const acmeDeepRunId = runIdsByKey.get("acme-deep-1");
  const flowdeskRunId = runIdsByKey.get("flowdesk-quick-1");

  await sql`
    insert into lead_schedules (
      user_id, business_id, mode, frequency, time_of_day, day_of_week, timezone, cron, enabled,
      last_run_at, last_run_id, last_status, last_message, next_run_at
    ) values
    (
      ${user.id}, ${acme.id}, 'quick', 'daily', '09:00', null, 'UTC', '0 9 * * *', true,
      ${daysAgo(1, 2)}, ${acmeDeepRunId}, 'started', 'Completed daily lead scan.', ${nextDaily}
    ),
    (
      ${user.id}, ${flowdesk.id}, 'quick', 'weekdays', '14:30', null, 'UTC', '30 14 * * 1-5', true,
      ${daysAgo(3, 1)}, ${flowdeskRunId}, 'started', 'Completed weekday lead scan.', ${nextWeekdays}
    )
  `;

  const socialRows = [
    { platform: "x", status: "connected", handle: "@acmeanalytics" },
    { platform: "linkedin", status: "connected", handle: "Acme Analytics" },
    { platform: "reddit", status: "connected", handle: "u/scout_founder" },
    { platform: "instagram", status: "not_connected", handle: null },
    { platform: "facebook", status: "not_connected", handle: null },
  ];

  for (const s of socialRows) {
    await sql`
      insert into social_connections (user_id, platform, status, account_handle, last_verified_at)
      values (
        ${user.id}, ${s.platform}, ${s.status}, ${s.handle},
        ${s.status === "connected" ? now : null}
      )
      on conflict (user_id, platform) do update set
        status = excluded.status,
        account_handle = excluded.account_handle,
        last_verified_at = excluded.last_verified_at
    `;
  }

  console.log(
    `Seeded 2 businesses (${acme.name}, ${flowdesk.name}), ${runDefs.length} runs, ${leadDefs.length} leads, 2 schedules, and social connections.`
  );
}

seed()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
