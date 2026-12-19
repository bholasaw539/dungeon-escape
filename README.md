# Dungeon Escape

An onchain adventure game on Arc Testnet. Players stake USDC, cross seven rooms by picking one of three doors in each (one hides a trap), and can cash out after any cleared room. Clear all seven for the top prize.

Built with [Arc Studio](https://studio.arc.io)

## Tech stack

- React 18, Vite, TypeScript, Tailwind CSS, Framer Motion
- wagmi v2, viem, ConnectKit (injected wallets)
- Solidity (Foundry) with OpenZeppelin
- Network: Arc Testnet, USDC (6 decimals)

## Features

- Stake picker, three-door chamber, live prize ladder and cash-out value
- Vault status and top-up, so prizes are always backed
- Your stats, Hall of Legends and recent expeditions
- Clear messages for wrong network, low balance, low vault and rejected transactions

## Development

Prerequisites: [Bun](https://bun.sh) and [Foundry](https://book.getfoundry.sh).

```bash
bun install
bun run dev
```

Other commands:

```bash
bun run check            # lint and typecheck
bun run contracts:build  # compile the contract
bun run contracts:test   # run the Foundry tests
```

### Environment variables

| Name | Purpose |
| --- | --- |
| `VITE_DUNGEON_ESCAPE_ADDRESS` | Address of the deployed game contract on Arc Testnet |
| `VITE_DUNGEON_DEPLOY_BLOCK` | Block the contract was deployed at, used to bound history lookups |
| `RPC_PROXY_BASE_URL`, `RPC_PROXY_TOKEN`, `RPC_PROXY_CHAINS` | Optional outside Arc Studio. Provisioned by Arc Studio for backend RPC access; this app does not need them |

### Playing on testnet

You need a wallet with Arc Testnet USDC (it also pays gas). The vault must hold enough USDC to cover the top prize of your stake, so top it up first from the app.

This is a testnet game. Randomness comes from a future block hash, which is fine for play money but should be replaced with a verifiable random function before any mainnet use.
