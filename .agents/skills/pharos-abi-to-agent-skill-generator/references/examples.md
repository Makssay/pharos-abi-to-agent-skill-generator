# Examples

## Generate From ABI File

```powershell
node .\.agents\skills\pharos-abi-to-agent-skill-generator\scripts\generate-abi-agent.mjs --abi-file contract-abi.json --contract 0xContract --network mainnet --skill-name pharos-my-contract-agent --generate-skill --output-dir generated-agent-skills --format console --no-color
```

## Analyze Only

```powershell
node .\.agents\skills\pharos-abi-to-agent-skill-generator\scripts\generate-abi-agent.mjs --abi-file contract-abi.json --network atlantic-testnet --format markdown --output abi-report.md --no-rpc
```

## AI Agent Prompt

```text
Use $pharos-abi-to-agent-skill-generator to analyze this Pharos contract ABI and generate an agent-ready mini skill.

Inputs:
- ABI file: contract-abi.json
- Contract: 0xContract
- Network: mainnet

Output:
- read/write method map
- risk flags
- generated mini skill folder
- safe prompts for an AI agent

Do not ask for private keys and do not execute write calls.
```

## Demo Story

1. Provide a verified contract ABI or local artifact.
2. Generate the contract-specific skill.
3. Show `methods.md` with read and write separation.
4. Run `node scripts/contract-agent.mjs --list` in the generated mini skill.
5. Run `node scripts/contract-agent.mjs --method approve` to show risk and command template.
6. Explain that writes are not executed by the generated skill.
