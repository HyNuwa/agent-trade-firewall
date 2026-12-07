# 10: (Stretch) Simulate the unsigned Swap Candidate over RPC

**What to build:** The gatherer simulates the unsigned Swap Candidate from ticket 05 over Solana RPC. That fills `R-SIMULATION` with live Evidence of the simulation result and balance effects.

See [spec](../spec.md) → Stretch.

**Blocked by:** 05

**Status:** ready-for-human

- [x] Only a public key is used, and the demo wallet is funded by a human. No secret key is read.
- [x] A failed simulation blocks. A missing or incomplete simulation is `unknown`.
- [x] Tests use a fake RPC client.
