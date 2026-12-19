import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from 'viem'

const REVERT_COPY: Record<string, string> = {
  InsufficientVault: 'The vault cannot cover the top prize for this stake yet. Pick a smaller stake or top up the vault.',
  RunAlreadyActive: 'You already have a run in progress. Finish it first.',
  NoActiveRun: 'There is no active run to act on.',
  StakeOutOfRange: 'That stake is outside the allowed range.',
  InvalidDoor: 'Pick door 1, 2 or 3.',
  NotReady: 'The torchlight needs one more block. Try again in a moment.',
  NothingToCashOut: 'Clear at least one room before cashing out.',
  NothingToSettle: 'Nothing to lock in right now.',
  EnforcedPause: 'The dungeon is closed for new runs right now.',
}

export function isUserRejection(error: unknown): boolean {
  if (error instanceof BaseError && error.walk((e) => e instanceof UserRejectedRequestError)) return true
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  return message.includes('user rejected') || message.includes('user denied') || message.includes('rejected the request')
}

export function parseGameError(error: unknown): string {
  if (error instanceof BaseError) {
    const reverted = error.walk((e) => e instanceof ContractFunctionRevertedError)
    if (reverted instanceof ContractFunctionRevertedError) {
      const name = reverted.data?.errorName
      if (name && REVERT_COPY[name]) return REVERT_COPY[name]
      if (name === 'ERC20InsufficientBalance') return 'Your USDC balance is too low for this stake.'
      if (name === 'ERC20InsufficientAllowance') return 'Allow the dungeon to use your USDC first.'
    }
  }
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase()
  if (message.includes('insufficient funds') || message.includes('exceeds balance') || message.includes('insufficientbalance')) {
    return 'Not enough USDC for this action plus network fees. Use Get test USDC in the sidebar.'
  }
  if (message.includes('allowance')) return 'Allow the dungeon to use your USDC first.'
  if (message.includes('network') || message.includes('timeout') || message.includes('fetch')) {
    return 'Network issue. Check your connection and try again.'
  }
  if (message.includes('reverted')) return 'The transaction was rejected by the contract. Please try again.'
  return 'Something went wrong. Please try again.'
}
