---
name: pharos-abi-to-agent-skill-generator
description: Generate agent-ready Pharos contract skills from ABI files or verified contract ABIs. Use when a user provides an ABI, Foundry/Hardhat artifact, contract address, or asks to turn a smart contract into an AI-agent skill, contract interaction guide, read/write method map, ABI risk report, function catalog, agent prompts, or safe contract workflow. Supports Pharos Atlantic testnet and mainnet, read/write separation, risk flags, generated SKILL.md folders, and never signs transactions.
---

# Pharos ABI-to-Agent Skill Generator

Create a reusable AI-agent skill from a contract ABI. The generator analyzes functions, events, errors, mutability, method risk, and Pharos network context, then writes a mini skill folder that another agent can use to interact with the contract safely.

## Workflow

1. Prefer a local ABI or artifact file. Use explorer ABI lookup only as a best-effort fallback.
2. Treat this generator as read-only. Do not request private keys and do not send transactions.
3. Run the bundled script from the skill root:

```bash
node scripts/generate-abi-agent.mjs --abi-file contract-abi.json --contract 0x0000000000000000000000000000000000000000 --network mainnet --skill-name pharos-my-contract-agent --generate-skill --output-dir generated
```

For report only:

```bash
node scripts/generate-abi-agent.mjs --abi-file contract-abi.json --network atlantic-testnet --format markdown
```

For Foundry/Hardhat artifacts:

```bash
node scripts/generate-abi-agent.mjs --abi-file out/MyContract.sol/MyContract.json --contract 0x0000000000000000000000000000000000000000 --generate-skill
```

For best-effort explorer lookup:

```bash
node scripts/generate-abi-agent.mjs --contract 0x0000000000000000000000000000000000000000 --network mainnet --fetch-abi --generate-skill
```

## Inputs

- `--abi-file <path>`: ABI JSON array or artifact JSON with an `abi` field.
- `--abi-json <json>`: Inline ABI JSON.
- `--contract <address>`: Optional contract address.
- `--network atlantic-testnet|mainnet`: Target Pharos network. Defaults to `atlantic-testnet`.
- `--fetch-abi`: Try explorer API ABI lookup for `--contract`.
- `--explorer-api-key <key>`: Optional SocialScan API key. Also reads `SOCIALSCAN_API_KEY`.
- `--skill-name <name>`: Generated mini skill folder name. Defaults from ABI/artifact/contract.
- `--display-name <name>`: Human display name in the generated mini skill.
- `--output-dir <path>`: Directory where generated mini skills are written. Defaults to `generated-agent-skills`.
- `--generate-skill`: Write the mini skill folder.
- `--format markdown|json|console`: Output format. Defaults to `markdown`.
- `--output <path>`: Save the ABI analysis report.
- `--no-rpc`: Skip contract bytecode and chain prechecks.
- `--no-color`: Disable ANSI colors in console output.

## Report Rules

- Separate read-only methods from write-capable methods.
- Classify risk from function name, mutability, inputs, and common onchain patterns.
- Treat `payable`, approvals, transfers, upgrades, owner/admin functions, withdraw/sweep, mint/burn, routers, multicall, and arbitrary `execute` calls as higher risk.
- If a contract address is provided, check bytecode on the selected Pharos network.
- If no ABI is available, stop and ask for an ABI or verified source.
- Generated mini skills must include:
  - `SKILL.md`
  - `agents/openai.yaml`
  - `assets/contract-manifest.json`
  - `scripts/contract-agent.mjs`
  - `references/methods.md`
- Generated mini skills must be read-first: read calls can be planned immediately, write calls require explicit confirmation and a signer-capable workflow.
- Do not claim generated write commands are safe to run without final parameter review.

## Generated Mini Skill Behavior

The generated skill is a contract-specific guide for agents. It can list methods, explain risks, generate `cast call` / `cast send` templates, and provide agent prompts. It does not sign transactions by itself.

## References

Read `references/risk-rules.md` when the user asks how method risks are classified or wants to tune risk rules.

Read `references/examples.md` when the user wants demo prompts, hackathon submission copy, or a video script.

## Safety

This skill creates contract-specific agent scaffolding. It never signs transactions, never requests private keys, and never bypasses mainnet confirmation. Unknown write methods require ABI/source review, parameter review, wallet readiness checks, and explicit user confirmation before any separate tool broadcasts a transaction.
