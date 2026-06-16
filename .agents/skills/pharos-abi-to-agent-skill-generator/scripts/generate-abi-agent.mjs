#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const NETWORKS = [
  {
    name: "atlantic-testnet",
    rpcUrl: "https://atlantic.dplabs-internal.com",
    chainId: 688689,
    explorerUrl: "https://atlantic.pharosscan.xyz/",
    explorerApiUrl: "https://api.socialscan.io/pharos-atlantic-testnet",
    nativeToken: "PHRS"
  },
  {
    name: "mainnet",
    rpcUrl: "https://rpc.pharos.xyz",
    chainId: 1672,
    explorerUrl: "https://www.pharosscan.xyz/",
    explorerApiUrl: "https://api.socialscan.io/pharos-mainnet",
    nativeToken: "PROS"
  }
];

const DEFAULT_NETWORK = "atlantic-testnet";

const RISK_RULES = [
  { level: "critical", pattern: /\b(upgrade|upgradeTo|upgradeToAndCall|setImplementation|implementation|proxy|delegatecall|selfdestruct|destroy|kill)\b/i, reason: "Upgrade, proxy, delegatecall, or destructive behavior can alter contract control or code path." },
  { level: "high", pattern: /\b(approve|permit|setApprovalForAll|increaseAllowance|decreaseAllowance)\b/i, reason: "Approval-style methods can grant spend rights to another address." },
  { level: "high", pattern: /\b(withdraw|sweep|rescue|emergencyWithdraw|claimFees|collectFees|drain)\b/i, reason: "Withdrawal or rescue methods can move funds from the contract or user." },
  { level: "high", pattern: /\b(owner|admin|role|grantRole|revokeRole|renounceRole|transferOwnership|acceptOwnership|setOwner|setAdmin)\b/i, reason: "Admin or owner methods affect privileged control." },
  { level: "high", pattern: /\b(mint|burn|pause|unpause|blacklist|whitelist|freeze|unfreeze)\b/i, reason: "Supply, pause, or access-control methods can affect user assets or protocol state." },
  { level: "high", pattern: /\b(execute|multicall|batch|call|arbitrary|route|router)\b/i, reason: "Generic execution or batching can hide multiple state changes." },
  { level: "medium", pattern: /\b(transferFrom|safeTransferFrom|transfer|send|airdrop)\b/i, reason: "Transfer methods move assets and require recipient and amount review." },
  { level: "medium", pattern: /\b(swap|liquidity|addLiquidity|removeLiquidity|deposit|redeem|stake|unstake|borrow|repay)\b/i, reason: "DeFi methods require route, slippage, deadline, balance, and allowance checks." },
  { level: "medium", pattern: /\b(claim|vote|delegate|register|create|initialize)\b/i, reason: "Workflow methods can depend on eligibility, timing, governance state, or one-time initialization." }
];

const LEVEL_SCORE = { low: 1, medium: 2, high: 3, critical: 4 };

function parseArgs(argv) {
  const opts = {
    network: DEFAULT_NETWORK,
    format: "markdown",
    outputDir: "generated-agent-skills",
    rpc: true,
    color: true,
    explorerApiKey: process.env.SOCIALSCAN_API_KEY || ""
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      return argv[++i];
    };
    switch (arg) {
      case "--abi-file":
        opts.abiFile = next();
        break;
      case "--abi-json":
        opts.abiJson = next();
        break;
      case "--contract":
      case "--address":
        opts.contract = next();
        break;
      case "--network":
        opts.network = next();
        break;
      case "--fetch-abi":
        opts.fetchAbi = true;
        break;
      case "--explorer-api-key":
        opts.explorerApiKey = next();
        break;
      case "--skill-name":
        opts.skillName = normalizeSkillName(next());
        break;
      case "--display-name":
        opts.displayName = next();
        break;
      case "--output-dir":
        opts.outputDir = next();
        break;
      case "--generate-skill":
        opts.generateSkill = true;
        break;
      case "--format":
        opts.format = next();
        break;
      case "--output":
        opts.output = next();
        break;
      case "--no-rpc":
        opts.rpc = false;
        break;
      case "--no-color":
        opts.color = false;
        break;
      case "--help":
      case "-h":
        printHelp();
        process.exit(0);
        break;
      default:
        if (arg.startsWith("--")) throw new Error(`Unknown option: ${arg}`);
        break;
    }
  }

  if (opts.output && opts.format === "markdown") {
    const ext = path.extname(opts.output).toLowerCase();
    if (ext === ".json") opts.format = "json";
    if (ext === ".txt") opts.format = "console";
  }

  if (!opts.abiFile && !opts.abiJson && !opts.fetchAbi) {
    throw new Error("Provide --abi-file, --abi-json, or --fetch-abi with --contract.");
  }
  if (opts.fetchAbi && !isAddress(opts.contract)) {
    throw new Error("--fetch-abi requires --contract 0x... address.");
  }

  return opts;
}

function printHelp() {
  console.log(`Pharos ABI-to-Agent Skill Generator

Usage:
  node scripts/generate-abi-agent.mjs --abi-file contract-abi.json --contract 0x... --network mainnet --generate-skill
  node scripts/generate-abi-agent.mjs --abi-file artifact.json --format markdown
  node scripts/generate-abi-agent.mjs --contract 0x... --network mainnet --fetch-abi --generate-skill

Options:
  --abi-file <path>       ABI array or artifact JSON
  --abi-json <json>       Inline ABI JSON
  --contract <address>    Optional contract address
  --network <name>        atlantic-testnet or mainnet
  --fetch-abi             Try explorer ABI lookup
  --skill-name <name>     Generated mini skill folder name
  --display-name <name>   Generated mini skill display name
  --output-dir <path>     Generated skill parent directory
  --generate-skill        Write generated mini skill files
  --format <fmt>          markdown, json, or console
  --output <path>         Save report
  --no-rpc                Skip RPC bytecode/chain checks
`);
}

function findNetwork(name) {
  const network = NETWORKS.find((item) => item.name === name);
  if (!network) throw new Error(`Unsupported network: ${name}. Use atlantic-testnet or mainnet.`);
  return network;
}

function isAddress(value) {
  return typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value);
}

function normalizeSkillName(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63) || "pharos-contract-agent";
}

function short(value) {
  if (!value) return "";
  return value.length <= 14 ? value : `${value.slice(0, 6)}...${value.slice(-4)}`;
}

function rpcHost(url) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

async function rpcCall(network, method, params = []) {
  const response = await fetch(network.rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params })
  });
  if (!response.ok) throw new Error(`${method} HTTP ${response.status}`);
  const json = await response.json();
  if (json.error) throw new Error(`${method}: ${json.error.message || JSON.stringify(json.error)}`);
  return json.result;
}

function hexToBigInt(value) {
  if (!value || value === "0x") return 0n;
  return BigInt(value);
}

async function loadAbi(opts, network) {
  let raw;
  let source = "unknown";

  if (opts.abiFile) {
    raw = fs.readFileSync(opts.abiFile, "utf8");
    source = opts.abiFile;
  } else if (opts.abiJson) {
    raw = opts.abiJson;
    source = "inline";
  } else if (opts.fetchAbi) {
    const fetched = await fetchExplorerAbi(network, opts.contract, opts.explorerApiKey);
    raw = JSON.stringify(fetched);
    source = `${network.explorerApiUrl}`;
  }

  const parsed = JSON.parse(raw);
  const artifact = Array.isArray(parsed) ? { abi: parsed } : parsed;
  const abi = Array.isArray(parsed) ? parsed : Array.isArray(parsed.abi) ? parsed.abi : null;
  if (!abi) throw new Error("ABI not found. Expected ABI array or artifact with an abi field.");
  return {
    abi,
    source,
    contractName: artifact.contractName || artifact.name || artifact.metadata?.settings?.compilationTarget && Object.values(artifact.metadata.settings.compilationTarget)[0] || ""
  };
}

async function fetchExplorerAbi(network, address, apiKey) {
  const base = network.explorerApiUrl.replace(/\/$/, "");
  const candidates = [
    `${base}/api?module=contract&action=getabi&address=${address}`,
    `${base}/v1/explorer/address/${address}/contract`,
    `${base}/api/v2/smart-contracts/${address}`
  ];
  const headers = { accept: "application/json" };
  if (apiKey) headers["x-api-key"] = apiKey;

  const errors = [];
  for (const url of candidates) {
    try {
      const response = await fetch(url, { headers });
      if (!response.ok) {
        errors.push(`${url}: HTTP ${response.status}`);
        continue;
      }
      const json = await response.json();
      const abiCandidate =
        json.abi ||
        json.ABI ||
        json.result?.abi ||
        json.result?.ABI ||
        json.result ||
        json.data?.abi ||
        json.data?.ABI;
      if (!abiCandidate) {
        errors.push(`${url}: ABI field missing`);
        continue;
      }
      if (Array.isArray(abiCandidate)) return abiCandidate;
      if (typeof abiCandidate === "string") {
        const parsed = JSON.parse(abiCandidate);
        if (Array.isArray(parsed)) return parsed;
      }
      errors.push(`${url}: ABI shape unsupported`);
    } catch (error) {
      errors.push(`${url}: ${error.message}`);
    }
  }
  throw new Error(`Explorer ABI lookup failed. Provide --abi-file. Attempts: ${errors.join("; ")}`);
}

async function inspectContract(network, address, skipRpc) {
  const checks = [];
  if (!isAddress(address)) {
    if (address) checks.push({ level: "fail", label: "Contract address", value: address, detail: "Invalid 0x address." });
    return { checks };
  }
  if (skipRpc) {
    checks.push({ level: "info", label: "RPC prechecks", value: "skipped", detail: "--no-rpc was set" });
    return { checks };
  }
  try {
    const chainId = Number(hexToBigInt(await rpcCall(network, "eth_chainId")));
    checks.push({ level: chainId === network.chainId ? "ok" : "fail", label: "RPC chain ID", value: chainId, detail: chainId === network.chainId ? "matches configured network" : `expected ${network.chainId}` });
  } catch (error) {
    checks.push({ level: "warn", label: "RPC chain ID", value: "unavailable", detail: error.message });
  }
  try {
    const [block, code] = await Promise.all([
      rpcCall(network, "eth_blockNumber"),
      rpcCall(network, "eth_getCode", [address, "latest"])
    ]);
    checks.push({ level: "ok", label: "Latest block", value: Number(hexToBigInt(block)), detail: "RPC responded" });
    checks.push({ level: code && code !== "0x" ? "ok" : "fail", label: "Contract bytecode", value: code && code !== "0x" ? `${Math.max(0, (code.length - 2) / 2)} bytes` : "missing", detail: short(address) });
  } catch (error) {
    checks.push({ level: "warn", label: "Contract bytecode", value: "unavailable", detail: error.message });
  }
  return { checks };
}

function canonicalSignature(item) {
  const inputs = (item.inputs || []).map((input) => input.type).join(",");
  const outputs = (item.outputs || []).map((output) => output.type).join(",");
  return `${item.name || "<anonymous>"}(${inputs})${outputs ? `(${outputs})` : ""}`;
}

function inputNames(item) {
  return (item.inputs || []).map((input, index) => input.name || `arg${index}`).join(", ");
}

function classifyMethod(item) {
  if (item.type !== "function") return null;
  const mutability = item.stateMutability || (item.constant ? "view" : item.payable ? "payable" : "nonpayable");
  const readOnly = mutability === "view" || mutability === "pure";
  const text = `${item.name || ""} ${canonicalSignature(item)} ${(item.inputs || []).map((input) => input.type).join(" ")}`;
  const reasons = [];
  let level = readOnly ? "low" : "medium";

  if (mutability === "payable") {
    level = "high";
    reasons.push("Method is payable and can receive native value.");
  }
  if (!readOnly && (item.inputs || []).some((input) => input.type === "bytes" || input.type === "bytes[]" || input.type === "bytes32[]")) {
    if (LEVEL_SCORE[level] < LEVEL_SCORE.high) level = "high";
    reasons.push("Bytes input can contain opaque calldata or signatures.");
  }

  for (const rule of RISK_RULES) {
    if (rule.pattern.test(text)) {
      if (LEVEL_SCORE[rule.level] > LEVEL_SCORE[level]) level = rule.level;
      reasons.push(rule.reason);
    }
  }

  if (readOnly && reasons.length === 0) reasons.push("Read-only method.");
  if (!readOnly && reasons.length === 0) reasons.push("State-changing method requires signer and confirmation.");

  return {
    name: item.name || "<anonymous>",
    type: item.type,
    signature: canonicalSignature(item),
    mutability,
    readOnly,
    payable: mutability === "payable",
    inputs: item.inputs || [],
    outputs: item.outputs || [],
    risk: level,
    riskReasons: [...new Set(reasons)],
    argsHint: inputNames(item)
  };
}

function analyzeAbi(abi, meta) {
  const functions = abi.filter((item) => item.type === "function").map(classifyMethod).filter(Boolean);
  const events = abi.filter((item) => item.type === "event");
  const errors = abi.filter((item) => item.type === "error");
  const constructors = abi.filter((item) => item.type === "constructor");
  const fallback = abi.filter((item) => item.type === "fallback" || item.type === "receive");

  const readFunctions = functions.filter((item) => item.readOnly).sort((a, b) => a.name.localeCompare(b.name));
  const writeFunctions = functions.filter((item) => !item.readOnly).sort((a, b) => LEVEL_SCORE[b.risk] - LEVEL_SCORE[a.risk] || a.name.localeCompare(b.name));
  const highRisk = writeFunctions.filter((item) => LEVEL_SCORE[item.risk] >= LEVEL_SCORE.high);

  const common = {
    erc20: ["name", "symbol", "decimals", "totalSupply", "balanceOf", "transfer", "allowance", "approve", "transferFrom"],
    ownable: ["owner", "transferOwnership", "renounceOwnership"],
    accessControl: ["hasRole", "getRoleAdmin", "grantRole", "revokeRole", "renounceRole"],
    erc721: ["ownerOf", "safeTransferFrom", "tokenURI", "setApprovalForAll", "isApprovedForAll"],
    router: ["swap", "addLiquidity", "removeLiquidity", "multicall"]
  };
  const names = new Set(functions.map((item) => item.name));
  const detectedStandards = Object.entries(common)
    .map(([name, required]) => ({ name, matches: required.filter((fn) => names.has(fn)) }))
    .filter((item) => item.matches.length >= Math.min(3, common[item.name].length))
    .map((item) => item.name);

  const riskCounts = functions.reduce((acc, item) => {
    acc[item.risk] = (acc[item.risk] || 0) + 1;
    return acc;
  }, {});

  return {
    contractName: meta.contractName || "",
    abiSource: meta.source || "",
    totals: {
      abiEntries: abi.length,
      functions: functions.length,
      readFunctions: readFunctions.length,
      writeFunctions: writeFunctions.length,
      events: events.length,
      errors: errors.length,
      constructors: constructors.length,
      fallback: fallback.length
    },
    detectedStandards,
    riskCounts,
    readFunctions,
    writeFunctions,
    highRisk,
    events: events.map((item) => ({ name: item.name, signature: `${item.name}(${(item.inputs || []).map((input) => input.type).join(",")})`, inputs: item.inputs || [] })),
    errors: errors.map((item) => ({ name: item.name, signature: `${item.name}(${(item.inputs || []).map((input) => input.type).join(",")})`, inputs: item.inputs || [] })),
    constructors,
    fallback
  };
}

function buildManifest(opts, network, loaded, analysis, contractInspection) {
  const baseName =
    opts.skillName ||
    normalizeSkillName(`pharos-${loaded.contractName || "contract"}-${opts.contract ? short(opts.contract).replace(/[^a-zA-Z0-9]/g, "") : "agent"}`);
  const displayName = opts.displayName || toTitle(baseName.replace(/^pharos-/, "").replace(/-/g, " "));
  const contract = opts.contract || "";
  return {
    generator: "pharos-abi-to-agent-skill-generator",
    generatedAt: new Date().toISOString(),
    skillName: baseName,
    displayName,
    network: {
      name: network.name,
      chainId: network.chainId,
      rpcUrl: network.rpcUrl,
      explorerUrl: network.explorerUrl,
      nativeToken: network.nativeToken
    },
    contract: {
      address: contract,
      explorerUrl: contract ? `${network.explorerUrl.replace(/\/$/, "")}/address/${contract}` : "",
      name: loaded.contractName || ""
    },
    abiSource: loaded.source,
    analysis,
    checks: contractInspection.checks,
    safety: {
      readOnlyByDefault: true,
      writesRequireConfirmation: true,
      mainnetRequiresExtraConfirmation: network.name === "mainnet",
      privateKeysRequiredByGeneratedSkill: false
    }
  };
}

function toTitle(value) {
  return String(value)
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.slice(0, 1).toUpperCase() + word.slice(1))
    .join(" ");
}

function renderMarkdown(manifest) {
  const lines = [];
  lines.push("# Pharos ABI-to-Agent Report");
  lines.push("");
  lines.push(`Generated: \`${manifest.generatedAt}\``);
  lines.push("");
  lines.push("## Summary");
  lines.push("");
  lines.push("| Field | Value |");
  lines.push("| --- | --- |");
  lines.push(`| Generated skill | \`${manifest.skillName}\` |`);
  lines.push(`| Display name | ${manifest.displayName} |`);
  lines.push(`| Contract | ${manifest.contract.address ? `\`${manifest.contract.address}\`` : "not provided"} |`);
  lines.push(`| Contract name | ${manifest.contract.name || "unknown"} |`);
  lines.push(`| Network | ${manifest.network.name} (${manifest.network.chainId}, ${manifest.network.nativeToken}) |`);
  lines.push(`| ABI source | ${manifest.abiSource} |`);
  lines.push(`| Functions | ${manifest.analysis.totals.functions} total, ${manifest.analysis.totals.readFunctions} read, ${manifest.analysis.totals.writeFunctions} write |`);
  lines.push(`| Events | ${manifest.analysis.totals.events} |`);
  lines.push(`| Custom errors | ${manifest.analysis.totals.errors} |`);
  lines.push(`| Detected standards | ${manifest.analysis.detectedStandards.join(", ") || "none"} |`);
  lines.push("");

  lines.push("## Network Checks");
  lines.push("");
  if (manifest.checks.length === 0) {
    lines.push("No network checks were run.");
  } else {
    lines.push("| Check | Level | Value | Detail |");
    lines.push("| --- | --- | --- | --- |");
    for (const check of manifest.checks) {
      lines.push(`| ${check.label} | ${check.level.toUpperCase()} | ${escapeCell(check.value)} | ${escapeCell(check.detail)} |`);
    }
  }
  lines.push("");

  lines.push("## Read Methods");
  lines.push("");
  if (manifest.analysis.readFunctions.length === 0) {
    lines.push("No read-only methods found.");
  } else {
    lines.push("| Method | Inputs | Outputs |");
    lines.push("| --- | --- | --- |");
    for (const method of manifest.analysis.readFunctions) {
      lines.push(`| \`${method.signature}\` | ${escapeCell(formatParams(method.inputs))} | ${escapeCell(formatParams(method.outputs))} |`);
    }
  }
  lines.push("");

  lines.push("## Write Methods And Risk");
  lines.push("");
  if (manifest.analysis.writeFunctions.length === 0) {
    lines.push("No write-capable methods found.");
  } else {
    lines.push("| Method | Mutability | Risk | Why |");
    lines.push("| --- | --- | --- | --- |");
    for (const method of manifest.analysis.writeFunctions) {
      lines.push(`| \`${method.signature}\` | ${method.mutability} | ${method.risk.toUpperCase()} | ${escapeCell(method.riskReasons.join("; "))} |`);
    }
  }
  lines.push("");

  lines.push("## Generated Skill Contents");
  lines.push("");
  lines.push("- `SKILL.md`: contract-specific agent instructions.");
  lines.push("- `agents/openai.yaml`: UI metadata.");
  lines.push("- `assets/contract-manifest.json`: ABI analysis and method catalog.");
  lines.push("- `scripts/contract-agent.mjs`: local method guide and command-template generator.");
  lines.push("- `references/methods.md`: human-readable method catalog.");
  lines.push("");

  lines.push("## Safety Notes");
  lines.push("");
  lines.push("- Generated skills are read-first and do not sign transactions.");
  lines.push("- Write methods require explicit user confirmation and a separate signer-capable workflow.");
  lines.push("- Mainnet writes require extra confirmation.");
  lines.push("- High-risk methods require parameter, allowance, recipient, slippage, deadline, and privilege review when applicable.");
  return lines.join("\n");
}

function escapeCell(value) {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
}

function formatParams(params) {
  if (!params || params.length === 0) return "-";
  return params.map((item, index) => `${item.name || `arg${index}`}: ${item.type}`).join(", ");
}

function renderConsole(manifest, color = true) {
  const c = {
    reset: color ? "\x1b[0m" : "",
    bold: color ? "\x1b[1m" : "",
    green: color ? "\x1b[32m" : "",
    yellow: color ? "\x1b[33m" : "",
    red: color ? "\x1b[31m" : "",
    cyan: color ? "\x1b[36m" : ""
  };
  const levelColor = (level) => level === "critical" || level === "fail" ? c.red : level === "high" || level === "warn" ? c.yellow : level === "ok" || level === "low" ? c.green : c.cyan;
  const lines = [];
  lines.push(`${c.bold}PHAROS ABI-TO-AGENT REPORT${c.reset}`);
  lines.push(`Generated skill: ${manifest.skillName}`);
  lines.push(`Network: ${manifest.network.name} (${manifest.network.chainId}, ${manifest.network.nativeToken})`);
  lines.push(`Contract: ${manifest.contract.address || "not provided"}`);
  lines.push(`Functions: ${manifest.analysis.totals.functions} total | ${manifest.analysis.totals.readFunctions} read | ${manifest.analysis.totals.writeFunctions} write`);
  lines.push(`Events: ${manifest.analysis.totals.events} | Errors: ${manifest.analysis.totals.errors}`);
  lines.push(`Detected: ${manifest.analysis.detectedStandards.join(", ") || "none"}`);
  lines.push("");
  for (const check of manifest.checks) {
    lines.push(`${levelColor(check.level)}[${check.level.toUpperCase()}]${c.reset} ${check.label}: ${check.value} (${check.detail})`);
  }
  lines.push("");
  lines.push(`${c.bold}Read methods${c.reset}`);
  for (const method of manifest.analysis.readFunctions.slice(0, 20)) lines.push(`- ${method.signature}`);
  if (manifest.analysis.readFunctions.length > 20) lines.push(`- ... ${manifest.analysis.readFunctions.length - 20} more`);
  lines.push("");
  lines.push(`${c.bold}Write methods${c.reset}`);
  for (const method of manifest.analysis.writeFunctions.slice(0, 30)) {
    lines.push(`- ${levelColor(method.risk)}${method.risk.toUpperCase()}${c.reset} ${method.signature}`);
  }
  if (manifest.analysis.writeFunctions.length > 30) lines.push(`- ... ${manifest.analysis.writeFunctions.length - 30} more`);
  lines.push("");
  lines.push("Generated skills are read-first. Writes require explicit confirmation and separate signer workflow.");
  return lines.join("\n");
}

function generateSkill(manifest, abi, parentDir) {
  const skillDir = path.join(parentDir, manifest.skillName);
  fs.mkdirSync(path.join(skillDir, "agents"), { recursive: true });
  fs.mkdirSync(path.join(skillDir, "assets"), { recursive: true });
  fs.mkdirSync(path.join(skillDir, "scripts"), { recursive: true });
  fs.mkdirSync(path.join(skillDir, "references"), { recursive: true });

  fs.writeFileSync(path.join(skillDir, "SKILL.md"), generatedSkillMd(manifest));
  fs.writeFileSync(path.join(skillDir, "agents", "openai.yaml"), generatedOpenAiYaml(manifest));
  fs.writeFileSync(path.join(skillDir, "assets", "contract-manifest.json"), JSON.stringify({ ...manifest, abi }, null, 2));
  fs.writeFileSync(path.join(skillDir, "scripts", "contract-agent.mjs"), generatedContractAgentScript());
  fs.writeFileSync(path.join(skillDir, "references", "methods.md"), generatedMethodsMd(manifest));
  return skillDir;
}

function generatedSkillMd(manifest) {
  const contractPart = manifest.contract.address ? ` at ${manifest.contract.address}` : "";
  return `---
name: ${manifest.skillName}
description: Contract-specific Pharos agent skill generated from ABI for ${manifest.displayName}${contractPart}. Use when a user wants to inspect this contract's read methods, plan safe read calls, list write methods, understand ABI risks, generate contract interaction prompts, or prepare guarded Pharos contract workflows. Read-first and never signs transactions.
---

# ${manifest.displayName}

Use this generated skill to guide AI-agent interaction with a specific Pharos contract ABI.

## Contract Context

- Network: ${manifest.network.name} (${manifest.network.chainId}, ${manifest.network.nativeToken})
- Contract: ${manifest.contract.address || "not provided"}
- Explorer: ${manifest.contract.explorerUrl || manifest.network.explorerUrl}
- ABI source: ${manifest.abiSource}

## Workflow

1. Read \`assets/contract-manifest.json\` before answering contract-specific questions.
2. Use the bundled helper to list methods or generate command templates:

\`\`\`bash
node scripts/contract-agent.mjs --list
node scripts/contract-agent.mjs --method balanceOf
node scripts/contract-agent.mjs --prompt "Check my balance"
\`\`\`

3. Treat read-only methods as safe to plan, but still validate arguments.
4. Treat write methods as state-changing. Do not sign or broadcast from this generated skill.
5. For writes, require explicit user confirmation, wallet readiness checks, target network review, and a separate signer-capable workflow.

## Safety

- Never ask for private keys.
- Mainnet writes require extra confirmation.
- High-risk methods require final parameter review.
- Unknown arguments, ambiguous recipients, stale routes, approvals, and payable calls must be blocked until clarified.

## Method Catalog

Read \`references/methods.md\` for the human-readable method table.
`;
}

function generatedOpenAiYaml(manifest) {
  return `interface:
  display_name: "${yamlEscape(manifest.displayName)}"
  short_description: "Contract-specific Pharos agent guide"
  default_prompt: "Use $${manifest.skillName} to inspect this contract ABI and plan safe Pharos interactions."
`;
}

function yamlEscape(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function generatedMethodsMd(manifest) {
  const lines = [];
  lines.push(`# ${manifest.displayName} Method Catalog`);
  lines.push("");
  lines.push("## Read Methods");
  lines.push("");
  if (manifest.analysis.readFunctions.length === 0) lines.push("No read-only methods found.");
  for (const method of manifest.analysis.readFunctions) {
    lines.push(`### ${method.name}`);
    lines.push("");
    lines.push(`- Signature: \`${method.signature}\``);
    lines.push(`- Inputs: ${formatParams(method.inputs)}`);
    lines.push(`- Outputs: ${formatParams(method.outputs)}`);
    lines.push("");
  }
  lines.push("## Write Methods");
  lines.push("");
  if (manifest.analysis.writeFunctions.length === 0) lines.push("No write-capable methods found.");
  for (const method of manifest.analysis.writeFunctions) {
    lines.push(`### ${method.name}`);
    lines.push("");
    lines.push(`- Signature: \`${method.signature}\``);
    lines.push(`- Mutability: \`${method.mutability}\``);
    lines.push(`- Risk: \`${method.risk}\``);
    lines.push(`- Inputs: ${formatParams(method.inputs)}`);
    lines.push(`- Why: ${method.riskReasons.join("; ")}`);
    lines.push("");
  }
  return lines.join("\n");
}

function generatedContractAgentScript() {
  return `#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "assets", "contract-manifest.json"), "utf8"));

function parseArgs(argv) {
  const opts = { format: "console" };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => argv[++i];
    if (arg === "--list") opts.list = true;
    else if (arg === "--method") opts.method = next();
    else if (arg === "--prompt") opts.prompt = next();
    else if (arg === "--format") opts.format = next();
    else if (arg === "--help" || arg === "-h") {
      console.log("Usage: node scripts/contract-agent.mjs --list | --method <name> | --prompt <intent>");
      process.exit(0);
    }
  }
  return opts;
}

function findMethods(name) {
  const needle = String(name || "").toLowerCase();
  return [...manifest.analysis.readFunctions, ...manifest.analysis.writeFunctions]
    .filter((method) => method.name.toLowerCase() === needle || method.signature.toLowerCase().startsWith(needle + "("));
}

function castSignature(method) {
  const inputs = method.inputs.map((input) => input.type).join(",");
  const outputs = method.outputs?.length ? "(" + method.outputs.map((output) => output.type).join(",") + ")" : "";
  return method.name + "(" + inputs + ")" + outputs;
}

function commandTemplate(method) {
  const args = method.inputs.map((input, index) => "<" + (input.name || "arg" + index) + ":" + input.type + ">").join(" ");
  const rpc = manifest.network.rpcUrl;
  const contract = manifest.contract.address || "<contract>";
  if (method.readOnly) {
    return "cast call " + contract + " \\"" + castSignature(method) + "\\" " + args + " --rpc-url " + rpc;
  }
  return "cast send " + contract + " \\"" + castSignature(method) + "\\" " + args + " --rpc-url " + rpc + " --private-key $env:PRIVATE_KEY";
}

function list() {
  const lines = [];
  lines.push("CONTRACT AGENT: " + manifest.displayName);
  lines.push("Network: " + manifest.network.name + " (" + manifest.network.chainId + ")");
  lines.push("Contract: " + (manifest.contract.address || "not provided"));
  lines.push("");
  lines.push("Read methods:");
  for (const method of manifest.analysis.readFunctions) lines.push("- " + method.signature);
  lines.push("");
  lines.push("Write methods:");
  for (const method of manifest.analysis.writeFunctions) lines.push("- [" + method.risk.toUpperCase() + "] " + method.signature);
  return lines.join("\\n");
}

function methodDetail(name) {
  const methods = findMethods(name);
  if (methods.length === 0) return "No method found for: " + name;
  const lines = [];
  for (const method of methods) {
    lines.push(method.signature);
    lines.push("Mutability: " + method.mutability);
    lines.push("Risk: " + method.risk);
    lines.push("Inputs: " + (method.inputs.map((input, i) => (input.name || "arg" + i) + ": " + input.type).join(", ") || "-"));
    lines.push("Outputs: " + (method.outputs.map((output, i) => (output.name || "out" + i) + ": " + output.type).join(", ") || "-"));
    lines.push("Why: " + method.riskReasons.join("; "));
    lines.push("Template: " + commandTemplate(method));
    lines.push("");
  }
  return lines.join("\\n");
}

function promptPlan(text) {
  const lower = String(text || "").toLowerCase();
  const candidates = [...manifest.analysis.readFunctions, ...manifest.analysis.writeFunctions]
    .filter((method) => lower.includes(method.name.toLowerCase()))
    .slice(0, 5);
  const lines = [];
  lines.push("Intent: " + text);
  lines.push("Recommended contract: " + manifest.displayName);
  if (candidates.length === 0) {
    lines.push("No exact method name matched. Use --list and ask for ABI/source review before writes.");
  } else {
    for (const method of candidates) {
      lines.push("- " + method.signature + " | " + (method.readOnly ? "read-only" : "write") + " | risk " + method.risk);
      lines.push("  " + commandTemplate(method));
    }
  }
  lines.push("Safety: generated skill never signs transactions. Writes require explicit confirmation.");
  return lines.join("\\n");
}

const opts = parseArgs(process.argv.slice(2));
if (opts.list || (!opts.method && !opts.prompt)) console.log(list());
else if (opts.method) console.log(methodDetail(opts.method));
else console.log(promptPlan(opts.prompt));
`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const network = findNetwork(opts.network);
  const loaded = await loadAbi(opts, network);
  const contractInspection = await inspectContract(network, opts.contract, !opts.rpc);
  const analysis = analyzeAbi(loaded.abi, loaded);
  const manifest = buildManifest(opts, network, loaded, analysis, contractInspection);

  let generatedDir = "";
  if (opts.generateSkill) {
    generatedDir = generateSkill(manifest, loaded.abi, opts.outputDir);
  }

  const result = { ...manifest, generatedDir };
  let rendered;
  if (opts.format === "json") rendered = JSON.stringify(result, null, 2);
  else if (opts.format === "console") rendered = renderConsole(result, opts.color);
  else if (opts.format === "markdown" || opts.format === "md") rendered = renderMarkdown(result) + (generatedDir ? `\n\nGenerated skill directory: \`${generatedDir}\`\n` : "");
  else throw new Error(`Unsupported format: ${opts.format}`);

  if (opts.output) fs.writeFileSync(opts.output, rendered);
  else console.log(rendered);
}

main().catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exit(1);
});
