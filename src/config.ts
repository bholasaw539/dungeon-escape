/**
 * wagmi configuration
 * Built with Arc Studio — https://studio.arc.io
 */

import { http, createConfig } from 'wagmi'
import { mainnet } from 'wagmi/chains'
import { arcTestnet } from 'viem/chains'
import { injected } from 'wagmi/connectors'
import { registerChain } from './tracing'

// Pre-register chain RPC URLs so trace events show correct chain names immediately
registerChain(arcTestnet.id, arcTestnet.rpcUrls.default.http[0])

export const config = createConfig({
  chains: [arcTestnet, mainnet], // mainnet needed for ENS resolution
  connectors: [injected()],
  transports: {
    // Batch JSON-RPC calls into one HTTP request and retry politely: the public RPC rate limits bursts.
    [arcTestnet.id]: http(undefined, { batch: { wait: 30 }, retryCount: 5, retryDelay: 500 }),
    [mainnet.id]: http(), // ENS resolution uses mainnet
  },
})
