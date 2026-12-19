# Dungeon Escape

> Built with Arc Studio - money-powered apps in minutes

This is the **project memory** - what Arc Studio remembers about building this app. It helps future agents (or humans) understand and extend the project.

---

## What This App Does

Onchain press-your-luck adventure on Arc Testnet. Players stake USDC, cross 7 rooms (3 doors each, 1 trap), and can cash out after any cleared room. Plan: `docs/dungeon-escape-plan.md`.

## Deployed contracts (Arc Testnet)

- `DungeonEscape`: `0x35acf5d426e0cf40aa0dfad8d70b085e7ebefb5f` (current). Address and deploy block live in `.env` as `VITE_DUNGEON_ESCAPE_ADDRESS` and `VITE_DUNGEON_DEPLOY_BLOCK`.
- `0xb550e19311576e25f15faa23c0525dfc92cdae04` is an older version. Do not use it.
- Owner is the shared platform deployer wallet, so the owner cannot be driven by the user. The vault has no withdraw function.

## Decisions and notes

- Randomness: hash of the block holding the door pick, revealed by the next pick, cash out, or `settle`. A reveal expires after 240 blocks (about 2 minutes) and counts as a trap. Testnet-grade only; use a VRF for mainnet.
- `enter()` closes a run that already resolved to a trap or expired, so a retry is one transaction.
- Arc Testnet RPC rejects `eth_getLogs` ranges of 10,000 blocks (5,000 worked when measured). `useActivity` scans in 5,000 block windows.
- ABI for the frontend is generated into `src/abi/dungeonEscape.ts` from the Foundry artifact. Regenerate it after any contract change.
- Expiry boundary: a wallet gas estimate taken one block before expiry can be too low for the expired path (measured: about 11k gas for the safe path versus about 18k for the expired path in a unit test). It only affects a transaction landing exactly at the expiry block, where the room is lost anyway.
- UI was exercised in headless Chromium against a local fork of Arc Testnet with an injected test wallet (approve, enter, pick, lock-in, cash out, trap then retry, full 7-room escape). Not yet tried with a real wallet on the live chain.
- Open items: the only accepted review finding is testnet-grade blockhash randomness. The live vault starts empty and must be topped up from the app before anyone can play.

## Tech Stack

- Frontend: React 18, Vite, TypeScript, Tailwind CSS
- Web3: wagmi v2, viem v2, ConnectKit
- Contracts: Solidity 0.8.28 + Foundry. Sources in `contracts/`, unit tests in `contracts/test/*.t.sol`. Build with `bun run contracts:build` (`forge build`), test with `bun run contracts:test` (`forge test`).
- Wallet: injected (MetaMask, etc.)
- Chain: Arc Testnet (Chain ID: 5042002, imported from `viem/chains`)
- Token: USDC (6 decimals) (Address: 0x3600000000000000000000000000000000000000, Chain: Arc Testnet)
- Toasts: Sonner

## Key Files

- `src/App.tsx` - Main application logic
- `src/components/` - UI components
- `src/config.ts` - wagmi config (chains, connectors, transports)

## Share links

- Starter apps already ship `getShareBase`, `buildShareLink` and `installShareSync` in `src/lib/share.ts`; import them instead of rewriting them.
- Keep shareable state in the URL path or query, not in the `#fragment`.
- Never put a secret (private key, claim secret, seed phrase, session token, API key) in the URL path or query, encoded or not: every in-app path and query is mirrored to the visitor's studio.arc.io address bar and browser history and reaches servers. A bearer claim secret goes only in the `#fragment` appended to the share link (`` `${await buildShareLink('/claim')}#${secret}` ``) and is read from `location.hash` on load. A link to the app's own share URL shown inside the app must be copy-only or open in a new tab with `target="_blank" rel="noopener noreferrer"`.
- Build every link a user copies or sends with `buildShareLink()` from `src/lib/share.ts`.
- Keep the `installShareSync()` call in `src/main.tsx` when editing it; it keeps the Studio address bar in step with in-app navigation.
- Navigate inside the app with relative links.

## To Run

```bash
bun install
bun run dev
```
