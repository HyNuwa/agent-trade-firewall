import { setupDevnetMultisig } from "./squads-review.ts";

if (process.env.SQUADS_DEVNET_REVIEW !== "1") {
  process.stderr.write("Set SQUADS_DEVNET_REVIEW=1 to create a devnet multisig.\n");
  process.exitCode = 1;
} else {
  try {
    const result = await setupDevnetMultisig();
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  } catch {
    process.stderr.write("Squads devnet multisig setup failed. Check the dedicated proposer keypair, devnet SOL balance, and reviewer public key.\n");
    process.exitCode = 1;
  }
}
