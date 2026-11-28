#!/usr/bin/env node

/**
 * TokenCalc AI CLI v0.2.0 — zero-dependency developer utility & CI cost gate.
 * Commands:
 *   tokencalcai status
 *   tokencalcai price [query]
 *   tokencalcai overpaying [--plan cursor-pro|claude-pro|chatgpt-plus|claude-max] [--chats 20]
 *   tokencalcai quota [--plan claude-pro|claude-max-100|claude-max-200|google-ai-pro|chatgpt-plus|cursor-pro] [--tasks 8] [--turns 14] [--ctx 35000] [--out 900] [--cache 45] [--offload 65]
 *   tokencalcai check [--model claude-sonnet-5-5] [--in 25000] [--out 1000] [--runs 1] [--cache 0] [--max-usd 0.10]
 */

const BASE = process.env.TOKENCALC_BASE_URL || 'https://tokencalcai.com';

const PLANS = {
  'chatgpt-plus': { label: 'ChatGPT Plus', monthlyUsd: 20, weeklyCapUsd: 7.5, windowShare: 0.3, modelId: 'gpt-6-1-sol', inTok: 2000, outTok: 450 },
  'claude-pro': { label: 'Claude Pro', monthlyUsd: 20, weeklyCapUsd: 7.5, windowShare: 0.28, modelId: 'claude-sonnet-5-5', inTok: 2500, outTok: 500 },
  'cursor-pro': { label: 'Cursor Pro', monthlyUsd: 20, weeklyCapUsd: 5.0, windowShare: 0.35, modelId: 'claude-sonnet-5-5', inTok: 14000, outTok: 800 },
  'claude-max': { label: 'Claude Max 5x', monthlyUsd: 100, weeklyCapUsd: 35.0, windowShare: 0.25, modelId: 'claude-opus-5-5', inTok: 24000, outTok: 1200 },
  'claude-max-100': { label: 'Claude Max 5x', monthlyUsd: 100, weeklyCapUsd: 35.0, windowShare: 0.25, modelId: 'claude-opus-5-5', inTok: 24000, outTok: 1200 },
  'claude-max-200': { label: 'Claude Max 20x', monthlyUsd: 200, weeklyCapUsd: 80.0, windowShare: 0.25, modelId: 'claude-opus-5-5', inTok: 24000, outTok: 1200 },
  'google-ai-pro': { label: 'Google AI Pro', monthlyUsd: 20, weeklyCapUsd: 8.0, windowShare: 0.3, modelId: 'gemini-4-neon', inTok: 4000, outTok: 600 },
};

function printHelp() {
  console.log(`
TokenCalc AI CLI v0.2.0 (${BASE})

Usage:
  tokencalcai status
      Check live API ping latency & crowdsourced slowdown reports (Claude, ChatGPT, Gemini, Cursor).

  tokencalcai price [model-or-provider]
      Fetch live USD per 1M token pricing from ${BASE}/api/price-index.

  tokencalcai overpaying [--plan chatgpt-plus|claude-pro|cursor-pro|claude-max] [--chats 15]
      Compare your $20-$100/mo AI subscription against pay-as-you-go API costs.

  tokencalcai quota [--plan claude-pro] [--tasks 8] [--turns 14] [--ctx 35000] [--out 900] [--cache 45] [--offload 65]
      Estimate 5-hour & weekly subscription quota survival and hybrid CLI offload savings.

  tokencalcai check [--model claude-sonnet-5-5] [--in 25000] [--out 1000] [--runs 1] [--cache 0] [--max-usd 0.10]
      CI/CD & GitHub Actions cost gate. Exits with code 1 if estimated workload cost exceeds --max-usd.
`);
}

function getArg(args, flag, fallback) {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === flag && args[i + 1] != null) return args[i + 1];
    if (args[i].startsWith(`${flag}=`)) return args[i].slice(flag.length + 1);
  }
  return fallback;
}

async function fetchJson(path) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'User-Agent': 'tokencalcai-cli/0.2.0' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${BASE}${path}`);
  }
  return res.json();
}

async function cmdStatus() {
  const data = await fetchJson('/api/status');
  console.log('\nLive AI Latency & Slowdown Radar (https://tokencalcai.com/status)\n');
  for (const id of ['claude', 'chatgpt', 'gemini', 'cursor']) {
    const c = data.counts?.[id] ?? { fast: 0, slow: 0, down: 0 };
    const p = data.probes?.[id];
    const total = Math.max(1, c.fast + c.slow + c.down);
    const issuePct = Math.round(((c.slow + c.down) / total) * 100);
    const ping = p?.latencyMs != null ? `${p.latencyMs}ms` : 'timeout';
    const official = p?.description || 'unknown';
    console.log(
      `  ${id.padEnd(8)} | ping: ${ping.padEnd(7)} | ${official.padEnd(26)} | ${issuePct}% slow/down (${c.fast} fast, ${c.slow} slow, ${c.down} down)`
    );
  }
  console.log('');
}

async function cmdPrice(query) {
  const data = await fetchJson('/api/price-index');
  const q = (query || '').toLowerCase().trim();
  const rows = (data.models || [])
    .filter((m) => m.status !== 'retired')
    .filter((m) => !q || m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q) || m.provider.toLowerCase().includes(q))
    .slice(0, 12);

  if (rows.length === 0) {
    console.log(`No active models matched "${query}". Browse all at ${BASE}/models`);
    return;
  }

  console.log(`\nTokenCalc AI Price Index (USD per 1M tokens — ${BASE}/llm-price-index)\n`);
  for (const m of rows) {
    const cacheStr = m.cacheReadCostPer1M != null ? `$${m.cacheReadCostPer1M.toFixed(2)}` : 'n/a';
    console.log(
      `  ${m.id.padEnd(24)} | in: $${m.inputCostPer1M.toFixed(2).padEnd(6)} | out: $${m.outputCostPer1M.toFixed(2).padEnd(6)} | cache: ${cacheStr.padEnd(6)} | ${m.provider}`
    );
  }
  console.log('');
}

async function cmdOverpaying(args) {
  const planKey = getArg(args, '--plan', 'chatgpt-plus');
  const chats = Math.max(1, Number(getArg(args, '--chats', '15')) || 15);

  const plan = PLANS[planKey];
  if (!plan) {
    console.error(`Unknown plan "${planKey}". Choose one of: ${Object.keys(PLANS).join(', ')}`);
    process.exit(1);
  }

  const data = await fetchJson('/api/price-index');
  const model = (data.models || []).find((m) => m.id === plan.modelId) || data.models?.[0];
  if (!model) throw new Error('No models returned from price index.');

  const monthlyMsgs = chats * 30;
  const apiUsd =
    ((monthlyMsgs * plan.inTok) / 1_000_000) * model.inputCostPer1M +
    ((monthlyMsgs * plan.outTok) / 1_000_000) * model.outputCostPer1M;
  const diff = plan.monthlyUsd - apiUsd;

  console.log(`\nSubscription vs Pay-As-You-Go (${plan.label} @ ${chats} chats/day)\n`);
  console.log(`  Subscription:  $${plan.monthlyUsd.toFixed(2)}/mo`);
  console.log(`  Equivalent API (${model.name}): $${apiUsd.toFixed(2)}/mo`);
  if (diff > 2) {
    console.log(`  Verdict:       OVERPAYING by $${diff.toFixed(2)}/mo ($${Math.round(diff * 12)}/yr)`);
  } else {
    console.log(`  Verdict:       SUBSCRIPTION SAVES $${Math.abs(diff).toFixed(2)}/mo`);
  }
  console.log(`  Share link:    ${BASE}/overpaying?plan=${planKey}&chats=${chats}\n`);
}

async function cmdQuota(args) {
  const planKey = getArg(args, '--plan', 'claude-pro');
  const plan = PLANS[planKey] || PLANS['claude-pro'];
  const tasks = Math.max(1, Number(getArg(args, '--tasks', '8')) || 8);
  const turns = Math.max(1, Number(getArg(args, '--turns', '14')) || 14);
  const ctx = Math.max(500, Number(getArg(args, '--ctx', '35000')) || 35000);
  const out = Math.max(50, Number(getArg(args, '--out', '900')) || 900);
  const cachePct = Math.min(95, Math.max(0, Number(getArg(args, '--cache', '45')) || 45));
  const offloadPct = Math.min(95, Math.max(0, Number(getArg(args, '--offload', '65')) || 65));
  const workdays = Math.min(7, Math.max(1, Number(getArg(args, '--days', '5')) || 5));

  const data = await fetchJson('/api/price-index');
  const model = (data.models || []).find((m) => m.id === plan.modelId) || data.models?.[0];
  if (!model) throw new Error('No models returned from price index.');

  const cacheHit = cachePct / 100;
  const cacheReadRate = model.cacheReadCostPer1M != null ? model.cacheReadCostPer1M : model.inputCostPer1M * 0.2;
  const effectiveInRate = model.inputCostPer1M * (1 - cacheHit) + cacheReadRate * cacheHit;
  const costPerTaskUsd = (((ctx / 1_000_000) * effectiveInRate) + ((out / 1_000_000) * model.outputCostPer1M)) * turns;

  const taskPctWeekly = (costPerTaskUsd / plan.weeklyCapUsd) * 100;
  const fiveHourTasks = (plan.weeklyCapUsd * plan.windowShare) / costPerTaskUsd;
  const soloDailyUsd = tasks * costPerTaskUsd;
  const soloWeeklyPct = ((soloDailyUsd * workdays) / plan.weeklyCapUsd) * 100;
  const soloDays = Math.min(workdays, plan.weeklyCapUsd / Math.max(0.01, soloDailyUsd));

  const hybridDailyUsd = soloDailyUsd * (1 - offloadPct / 100);
  const hybridWeeklyPct = ((hybridDailyUsd * workdays) / plan.weeklyCapUsd) * 100;
  const hybridDays = Math.min(workdays, plan.weeklyCapUsd / Math.max(0.01, hybridDailyUsd));

  console.log(`\nAI Quota Burn & Hybrid CLI Router (${plan.label} · ${model.name})\n`);
  console.log(`  Workload:        ${tasks} tasks/day × ${turns} turns @ ${(ctx / 1000).toFixed(0)}K ctx (${cachePct}% cache hit)`);
  console.log(`  Cost / Task:     $${costPerTaskUsd.toFixed(3)} API value (${taskPctWeekly.toFixed(1)}% of weekly cap, ~${fiveHourTasks.toFixed(1)} tasks / 5h window)`);
  console.log(`  Solo Survival:   ${soloDays.toFixed(1)} / ${workdays} workdays (${soloWeeklyPct.toFixed(0)}% of weekly cap)`);
  console.log(`  Hybrid (${offloadPct}% offloaded): ${hybridDays.toFixed(1)} / ${workdays} workdays (${hybridWeeklyPct.toFixed(0)}% of weekly cap)`);
  console.log(`  Router Config:   ${BASE}/tools/quota-planner\n`);
}

async function cmdCheck(args) {
  const modelQuery = getArg(args, '--model', 'claude-sonnet-5-5').toLowerCase();
  const inTok = Math.max(0, Number(getArg(args, '--in', '25000')) || 25000);
  const outTok = Math.max(0, Number(getArg(args, '--out', '1000')) || 1000);
  const runs = Math.max(1, Number(getArg(args, '--runs', '1')) || 1);
  const cachePct = Math.min(95, Math.max(0, Number(getArg(args, '--cache', '0')) || 0));
  const maxUsd = Number(getArg(args, '--max-usd', '0.10'));

  const data = await fetchJson('/api/price-index');
  const models = (data.models || []).filter((m) => m.status !== 'retired');
  const model =
    models.find((m) => m.id.toLowerCase() === modelQuery) ||
    models.find((m) => m.id.toLowerCase().includes(modelQuery) || m.name.toLowerCase().includes(modelQuery));

  if (!model) {
    console.error(`Error: Model "${modelQuery}" not found in active catalog (${BASE}/models).`);
    process.exit(1);
  }

  const cacheHit = cachePct / 100;
  const cacheReadRate = model.cacheReadCostPer1M != null ? model.cacheReadCostPer1M : model.inputCostPer1M * 0.2;
  const effectiveInRate = model.inputCostPer1M * (1 - cacheHit) + cacheReadRate * cacheHit;

  const costPerRun = ((inTok / 1_000_000) * effectiveInRate) + ((outTok / 1_000_000) * model.outputCostPer1M);
  const totalUsd = costPerRun * runs;
  const passed = !Number.isFinite(maxUsd) || totalUsd <= maxUsd;

  console.log(`\nTokenCalc AI CI Cost Gate (${BASE}/badges)\n`);
  console.log(`  Model:       ${model.name} (${model.id})`);
  console.log(`  Tokens:      ${inTok.toLocaleString()} in / ${outTok.toLocaleString()} out × ${runs.toLocaleString()} run(s) (${cachePct}% cached)`);
  console.log(`  Total Cost:  $${totalUsd.toFixed(4)} (budget ceiling: $${Number.isFinite(maxUsd) ? maxUsd.toFixed(4) : 'none'})`);
  console.log(`  Status:      ${passed ? 'PASS ✔ Within budget' : 'FAIL ✖ Exceeds --max-usd budget ceiling'}\n`);

  if (!passed) {
    process.exit(1);
  }
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === '-h' || cmd === '--help') {
    printHelp();
    return;
  }
  if (cmd === 'status') return cmdStatus();
  if (cmd === 'price' || cmd === 'prices') return cmdPrice(rest.join(' '));
  if (cmd === 'overpaying') return cmdOverpaying(rest);
  if (cmd === 'quota') return cmdQuota(rest);
  if (cmd === 'check' || cmd === 'ci-check') return cmdCheck(rest);
  printHelp();
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
