# Dungeon Escape: Build Plan

Onchain press-your-luck adventure game on Arc Testnet. Players stake USDC, cross 7 rooms, pick 1 of 3 doors per room (one hides a trap), and can cash out after any cleared room.

## Game rules
- Entry stake: 0.10 to 5 USDC (chips in the UI: 0.10, 0.25, 0.50, 1).
- 7 rooms, 3 doors each, exactly 1 trap per room. Survival chance per room is 2 in 3.
- Cash out any time after clearing at least one room. Clear all 7 and you escape with the top prize.
- Payout multipliers (about 7% house edge at every depth, so no depth is a "free" strategy):

| Rooms cleared | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Multiplier | 1.40x | 2.10x | 3.15x | 4.70x | 7.05x | 10.60x | 15.90x |

## Money safety
- Stakes and prizes are real USDC (ERC-20 view, 6 decimals). Approve once, then play.
- The vault reserves the maximum payout of every open run, so a winner can always be paid.
- Nobody (not even the owner) can withdraw from the vault. The owner can only pause new runs and change stake limits.
- Anyone can top up the vault. A run abandoned for 24 hours is closed by anyone and pays the player what they earned.

## Fairness
- A door pick is committed in one block. The trap position comes from the hash of that block, which nobody knows when picking.
- The result is revealed by the next transaction (or by anyone calling settle). Results unrevealed after 240 blocks count as a trap, which stops "wait and retry" tricks.
- Testnet note: block-hash randomness is fine for a testnet game. A mainnet version should use a VRF. The app says this openly.

## Contract (DungeonEscape.sol)
Entry points: enter, pick, cashOut, settle, fundVault. Views: run, pending result, payout table, vault liquidity, player stats, Hall of Legends (top 10 payouts). Built on audited OpenZeppelin parts (SafeERC20, ReentrancyGuard, Pausable, Ownable2Step).

## App (React + wagmi)
- Arc Light shell with a dark torchlit "chamber" as the one dominant object.
- Screens: Lobby (stake picker, vault status, approve, Descend), Chamber (3 doors, progress ladder, cash-out button with live prize), Result (trapped, cashed out, escaped, with receipts), Hall of Legends, My Stats, Vault top-up.
- Everything reads live chain state. No fake balances, hashes, or progress. Reveal countdown is based on real block numbers.
- Wrong network, no wallet, no USDC, vault too low, rejected signature, and reverted transactions all have clear messages.

## Testing
1. Foundry unit tests: happy path, trap, expiry, cash out, escape, idle close, vault limits, pause, fuzz on payouts, solvency invariant.
2. Security review of the contract.
3. After deploy: live blockhash probe, then typecheck, lint, and a preview check.
