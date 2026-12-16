# Read-only Solana account checks (S2)

Pass an RPC function returning the JSON-RPC **result** to either public function.
Addresses are base58 public keys; never send wallet secrets. No signer is used.

- `walletHealth({ wallet }, rpc)` checks the system wallet, rent headroom, classic SPL
  and Token-2022 balances, delegates, external close authorities and frozen accounts.
  Empty classic accounts report potential recoverable lamports, not guaranteed refunds.
  An allow here means only that these wallet checks found no issues, not authorization
  for a transfer. Token-2022 extensions, missing evidence or more than 500 accounts
  per program require review. Holdings are not priced.
- `transferPreflight({ sender, recipient, amountAtomic, mint? }, rpc)` accepts wallet
  addresses, **not** token accounts. Use a positive decimal string in lamports for SOL
  or raw token units when passing a mint. Standard on-curve system wallets only.
  Active mint or freeze authority blocks (R-MINT-AUTHORITY, R-FREEZE-AUTHORITY).
  Missing recipient token accounts require setup; account lookup does not select
  a destination or guarantee an associated account exists. Unknown token extensions,
  fees and the exact unsigned candidate remain unverified (R-SIMULATION, O-05).
  Transfers can deny or request review, never authorize signing.

Finalized reads may span different slots. RPC references:
[getAccountInfo](https://solana.com/docs/rpc/http/getaccountinfo),
[getTokenAccountsByOwner](https://solana.com/docs/rpc/http/gettokenaccountsbyowner),
[getMinimumBalanceForRentExemption](https://solana.com/docs/rpc/http/getminimumbalanceforrentexemption).
Run `node --test test/account-checks.test.ts` with synthetic responses only.
