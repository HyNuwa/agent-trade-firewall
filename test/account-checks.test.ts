import assert from "node:assert/strict";
import test from "node:test";
import { walletHealth, transferPreflight } from "../src/account-checks.ts";

const sender = "4kg8oh3jdNtn7j2wcS7TrUua31AgbLzDVkBZgTAe44aF";
const recipient = "62xLoHrgu91oyX1K78BEvaTrPHq1fuTkZeGT8Y2ZEqg1";
const mint = "So11111111111111111111111111111111111111112";
const tokenProgram = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const system = { owner: "11111111111111111111111111111111", executable: false, space: 0, lamports: 1_500_000 };
const wrap = (value: unknown) => ({ context: { slot: 42 }, value });
const token = (info: object) => ({
  pubkey: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  account: {
    executable: false, owner: tokenProgram, lamports: 2_039_280,
    data: { parsed: { type: "account", info: {
      owner: sender, mint, state: "initialized", tokenAmount: { amount: "0" }, ...info,
    } } },
  },
});

test("S2/O-05 wallet flags delegates, freeze and external close authority across token accounts", async () => {
  const report = await walletHealth({ wallet: sender }, async (method, params) => {
    if (method === "getAccountInfo") return wrap(system);
    if (method === "getMinimumBalanceForRentExemption") return 890880;
    return wrap((params[1] as { programId: string }).programId === tokenProgram
      ? [token({ delegate: recipient, delegatedAmount: { amount: "10" }, state: "frozen", closeAuthority: recipient })]
      : []);
  });
  assert.equal(report.verdict, "review");
  assert.equal(report.evidence.lamports, 1_500_000);
  assert.match(report.reasons.join(" "), /delegate/i);
  assert.match(report.reasons.join(" "), /frozen/i);
  assert.match(report.reasons.join(" "), /close authority/i);
});

test("S2/O-05 wallet keeps partial evidence but never passes an unavailable program", async () => {
  const report = await walletHealth({ wallet: sender }, async (method, params) => {
    if (method === "getAccountInfo") return wrap(system);
    if (method === "getMinimumBalanceForRentExemption") return 890880;
    if ((params[1] as { programId: string }).programId === tokenProgram) return wrap([token({})]);
    throw Error("provider credentials");
  });
  assert.equal(report.verdict, "review");
  assert.equal(report.evidence.emptyAccountRentLamports, "2039280");
  assert.doesNotMatch(JSON.stringify(report), /credentials/);
});



const transfer = { sender, recipient, amountAtomic: "1000000" };
const solRpc = (dest: unknown, funds = 2_000_000) => async (method: string, params: unknown[]) =>
  method === "getMinimumBalanceForRentExemption" ? 890880 :
    wrap(params[0] === sender ? { ...system, lamports: funds } : dest);

test("S2/R-SIMULATION SOL checks recipient type, rent and sender funds before candidate review", async () => {
  const good = await transferPreflight(transfer, solRpc(null));
  assert.equal(good.verdict, "review");
  assert.equal(good.evidence.minimumRentLamports, 890880);
  assert.equal((await transferPreflight(transfer, solRpc({ ...system, executable: true }))).verdict, "deny");
  assert.equal((await transferPreflight(transfer, solRpc(null, 950000))).verdict, "deny");
  assert.equal((await transferPreflight({ ...transfer, amountAtomic: "1" }, solRpc(null))).verdict, "deny");
  await assert.rejects(transferPreflight({ ...transfer, amountAtomic: "18446744073709551616" }, solRpc(null)));
});

test("S2/R-FREEZE-AUTHORITY SPL checks frozen inventory, mint controls and missing destination accounts", async () => {
  const check = async (state: string, amount: string, freezeAuthority: string | null = null) =>
    transferPreflight({ ...transfer, mint }, async (method, params) => {
      if (method === "getTokenAccountsByOwner") {
        assert.deepEqual(params[1], { mint });
        return wrap(params[0] === sender ? [token({ state, tokenAmount: { amount } })] : []);
      }
      if (params[0] === mint) return wrap({
        owner: tokenProgram, executable: false,
        data: { parsed: { type: "mint", info: { isInitialized: true, mintAuthority: null, freezeAuthority } } },
      });
      return solRpc(system)(method, params);
    });
  const review = await check("initialized", "1000000");
  assert.equal(review.verdict, "review");
  assert.equal(review.evidence.recipientNeedsTokenAccount, true);
  assert.equal(review.evidence.unfrozenAmountAtomic, "1000000");
  assert.equal((await check("initialized", "999999")).verdict, "deny");
  assert.equal((await check("frozen", "1000000")).verdict, "deny");
  assert.equal((await check("initialized", "1000000", recipient)).verdict, "deny");
});

test("S2/O-05 malformed token states cannot yield a clean wallet", async () => {
  const read = (state: unknown) => walletHealth({ wallet: sender }, async (method, params) => {
    if (method === "getAccountInfo") return wrap(system);
    if (method === "getMinimumBalanceForRentExemption") return 890880;
    return wrap((params[1] as { programId: string }).programId === tokenProgram ? [token({ state })] : []);
  });
  assert.equal((await read("initialized")).verdict, "allow");
  assert.equal((await read(["frozen"])).verdict, "review");
});
