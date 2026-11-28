# `tokencalcai` CLI & CI Cost Gate

[![npm version](https://img.shields.io/npm/v/tokencalcai.svg)](https://www.npmjs.com/package/tokencalcai)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![Claude Sonnet 5.5 API Price](https://tokencalcai.com/api/badge/claude-sonnet-5-5)](https://tokencalcai.com/models/claude-sonnet-5-5)

Zero-dependency Node.js (>= 18) CLI and CI/CD token budget gate powered by the public REST endpoints at [**tokencalcai.com/api-docs**](https://tokencalcai.com/api-docs).

## Quick Start

```bash
# Check live Claude, ChatGPT, Gemini & Cursor latency/outage probes
npx tokencalcai status

# Fetch catalog-backed USD per 1M token pricing
npx tokencalcai price claude

# Compare flat $20-$100/mo plans vs BYOK pay-as-you-go API spend
npx tokencalcai overpaying --plan cursor-pro --chats 25

# Model 5-hour & weekly subscription quota burn + hybrid CLI offload savings
npx tokencalcai quota --plan claude-pro --tasks 8 --turns 14 --ctx 35000 --cache 45 --offload 65

# CI/CD token cost gate (exits 1 when estimated cost exceeds --max-usd)
npx tokencalcai check --model claude-sonnet-5-5 --in 25000 --out 1200 --max-usd 0.15
```

## GitHub Actions CI Budget Guardrail

```yaml
name: AI Token Cost Gate
on: [pull_request]
jobs:
  token-budget-gate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npx --yes tokencalcai@latest check --model claude-sonnet-5-5 --in 25000 --out 1200 --max-usd 0.15
```

## Related Resources

- [Public REST API Docs (`/api-docs`)](https://tokencalcai.com/api-docs)
- [Subscription vs API Overpaying Calculator (`/overpaying`)](https://tokencalcai.com/overpaying)
- [MCP vs Native CLI Token Overhead Calculator (`/tools/mcp-vs-cli`)](https://tokencalcai.com/tools/mcp-vs-cli)
- [GitHub README Cost Badge Generator (`/badges`)](https://tokencalcai.com/badges)
