# Unsigned transaction preflight (S2)

Supply `{ "transactionBase64": "<canonical base64>" }` to `transactionPreflight` with an RPC adapter that returns the JSON-RPC result. Use only an operator-approved endpoint: the complete unsigned candidate is disclosed to that node. Never supply a key or a signed transaction.

- **D-GATE:** reject malformed input, extra fields and nonzero signature bytes before RPC. Only legacy and v0 packets of at most 1,232 bytes are supported.
- **R-SIMULATION:** [simulateTransaction](https://solana.com/docs/rpc/http/simulatetransaction) uses the original blockhash and bytes, without signature verification. A reported failure denies the candidate; a stale blockhash requires a new candidate and check. Missing evidence requires review. A successful simulation is still **review**, not permission: this interface has no authorized intent or approved policy. It never signs or submits.
- **R-PROGRAMS:** the digest covers the entire wire packet. Program IDs and [sensitive token operations](https://github.com/solana-program/token/blob/main/interface/src/instruction.rs) cover top-level instructions only. Nested calls, extension-specific operations and policy allowlists are not evaluated.

Signer lamport changes are direct account deltas including any fees paid, not aggregate wallet gains. Token changes group simulated balances by signer ownership and mint in atomic units, not USD. Missing or malformed balance evidence suppresses the effects rather than reporting a zero change. RPC errors do not expose endpoint details.

Verify offline: `node --test test/transaction-preflight.test.ts`.
