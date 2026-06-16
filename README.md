# Pharos ABI-to-Agent Skill Generator

Generate contract-specific AI-agent skills from Pharos contract ABIs.

This skill analyzes a contract ABI, separates read/write methods, flags risky functions, and creates a mini skill folder that an AI agent can use as a safe contract interaction guide.

## Why This Matters

Pharos Agent Center is about reusable onchain abilities. This skill lets builders turn any ABI into a structured agent capability instead of writing contract instructions by hand.

## Capabilities

- Read ABI arrays and Foundry/Hardhat artifacts.
- Best-effort ABI fetch from Pharos explorer APIs.
- Detect read-only and write-capable methods.
- Classify risk for approvals, transfers, payable calls, admin methods, DeFi routes, multicall, upgrades, and opaque calldata.
- Generate a contract-specific skill folder with `SKILL.md`, method catalog, JSON manifest, and helper script.
- Produce markdown, JSON, or console reports.
- Never signs transactions or asks for private keys.

## Install

```powershell
npx skills add https://github.com/Makssay/pharos-abi-to-agent-skill-generator
```

## Usage

Analyze and generate:

```powershell
node .\.agents\skills\pharos-abi-to-agent-skill-generator\scripts\generate-abi-agent.mjs --abi-file contract-abi.json --contract 0xContract --network mainnet --skill-name pharos-my-contract-agent --generate-skill --output-dir generated-agent-skills --format console --no-color
```

Analyze sample ERC20 ABI:

```powershell
node .\.agents\skills\pharos-abi-to-agent-skill-generator\scripts\generate-abi-agent.mjs --abi-file .\.agents\skills\pharos-abi-to-agent-skill-generator\assets\sample-erc20-abi.json --network atlantic-testnet --skill-name pharos-sample-erc20-agent --generate-skill --output-dir generated-agent-skills --format console --no-color --no-rpc
```

Run generated mini skill helper:

```powershell
node .\generated-agent-skills\pharos-sample-erc20-agent\scripts\contract-agent.mjs --list
node .\generated-agent-skills\pharos-sample-erc20-agent\scripts\contract-agent.mjs --method approve
```

## AI Agent Prompt

```text
Use $pharos-abi-to-agent-skill-generator to analyze this Pharos contract ABI and generate an agent-ready mini skill.

Inputs:
- ABI file: contract-abi.json
- Network: mainnet
- Contract: 0xContract

Do read-only analysis only. Do not ask for private keys. Do not execute write calls.
```

## Safety

Generated skills are read-first guides. They do not sign or broadcast transactions. Write calls require explicit user confirmation, wallet readiness checks, network review, and a separate signer-capable workflow.
