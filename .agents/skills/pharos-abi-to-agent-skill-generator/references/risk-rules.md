# ABI Risk Rules

The generator classifies ABI methods with simple heuristics. This is a planning signal, not a security audit.

## Low Risk

Read-only `view` or `pure` functions with no state changes.

## Medium Risk

Methods that move assets or participate in workflow state:

- `transfer`, `transferFrom`, `safeTransferFrom`
- `claim`, `register`, `create`, `initialize`
- `deposit`, `redeem`, `stake`, `unstake`
- `swap`, `addLiquidity`, `removeLiquidity`
- `vote`, `delegate`

## High Risk

Methods that can grant permissions, move funds from contracts, modify control state, or hide opaque execution:

- `approve`, `permit`, `setApprovalForAll`
- `withdraw`, `sweep`, `rescue`, `emergencyWithdraw`
- `owner`, `admin`, `grantRole`, `revokeRole`, `transferOwnership`
- `mint`, `burn`, `pause`, `blacklist`, `freeze`
- `execute`, `multicall`, `batch`, `router`
- `payable` functions
- functions with opaque `bytes` calldata inputs

## Critical Risk

Upgrade, proxy, delegatecall, and destructive methods:

- `upgrade`, `upgradeTo`, `setImplementation`
- `delegatecall`
- `selfdestruct`, `destroy`, `kill`

## Agent Guidance

For high or critical risk methods, require:

- ABI/source review
- wallet readiness check
- recipient/spender review
- amount and native value review
- allowance review
- deadline and slippage review for DeFi routes
- explicit user confirmation before any write
- extra explicit confirmation on Pharos mainnet
