# Dungeon Escape: ek jagah sab kuch

## Project kya hai
Arc Testnet par ek onchain adventure game. Player USDC stake karta hai, 7 rooms mein har baar 3 doors mein se ek chunta hai (ek mein trap hai), aur kisi bhi cleared room ke baad cash out kar sakta hai. Saare 7 rooms clear karne par top prize (stake ka 15.9x) milta hai.

## Links
- GitHub: https://github.com/bholasaw539/dungeon-escape
- Website (Netlify): https://melodious-praline-9c51bf.netlify.app (abhi login ke peeche, public nahi)
- Contract (Arc Testnet): 0x35acf5d426e0cf40aa0dfad8d70b085e7ebefb5f
- Explorer: https://explorer.testnet.arc.io/address/0x35acf5d426e0cf40aa0dfad8d70b085e7ebefb5f
- Purana contract (use mat karna): 0xb550e19311576e25f15faa23c0525dfc92cdae04

## Kya ho chuka hai
- Plan likha: docs/dungeon-escape-plan.md
- Smart contract likha aur Arc Testnet par deploy kiya
- Security review (2 reviewers) aur Slither chala. Ek finding accepted: testnet-grade randomness (block hash)
- 93 Foundry unit tests pass
- Arc ke real USDC ke saath fork test: 36 checks pass
- Live chain par blockhash opcode chalta hai, ye check hua
- Game UI bana: stake picker, 3-door chamber, prize ladder, vault, stats, Hall of Legends, recent runs
- Browser mein poora flow test hua (local fork par): cash out, trap aur retry, full 7-room escape
- README.md aur AGENTS.md likhe
- Netlify par deploy kiya
- Code GitHub par push kiya (.env push nahi hui)
- Contract ka flattened source bana: docs/DungeonEscape.flattened.sol

## Abhi baaki hai (aapko karna hai)
1. Website public karna: Netlify, Team settings, Access control, "Require authentication" band karo. Phir link incognito mein kholkar check karo.
2. Contract verify karna: testnet.arcscan.app par. Settings: compiler v0.8.28+commit.7893614a, EVM cancun, optimization 200 runs, source docs/DungeonEscape.flattened.sol. Constructor args (hex):
   00000000000000000000000036000000000000000000000000000000000000000000000000000000000000005b12ce46c7194ad57d143bc22847224047b1ef4200000000000000000000000000000000000000000000000000000000000186a000000000000000000000000000000000000000000000000000000000004c4b40
3. Vault mein test USDC daalna: app ke "Top up the vault" se (USDC ke liye Arc Studio sidebar ka "Get test USDC"). Live vault abhi khali hai.
4. Real wallet se live chain par ek chhoti stake khel kar dekhna.
5. Form bharna: apna naam, email, location, X, Discord khud bharna. Jo link nahi hai wo mat likhna.

## Dhyan rakhne wali baatein
- Randomness testnet-level hai. Real USDC se pehle VRF aur independent audit chahiye.
- Room "safe" dikhe to usse lagbhag 2 minute (240 blocks) ke andar next door ya cash out se lock karna padta hai, warna wo trap ginta hai.
- Contract ka owner Arc Studio ka shared deployer wallet hai. Owner sirf pause aur stake limits badal sakta hai, vault se paisa nahi nikal sakta.
- Test scripts /home/user/fork-tests/ mein hain (project ke bahar).
