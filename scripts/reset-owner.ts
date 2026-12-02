// Resets the owner login from a terminal on the server: `npm run owner:reset`.
// The password is typed at a hidden prompt and only its scrypt hash is stored.
// Every session is revoked, so you sign in again with the new details.
import { PrismaClient } from "@prisma/client";
import { createInterface } from "node:readline";

import { hashPassword } from "../lib/auth/password";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ask(question: string, hidden = false): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      const output = rl as unknown as { _writeToOutput: (text: string) => void };
      output._writeToOutput = (text: string) => {
        if (text.includes(question)) process.stdout.write(question);
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function main() {
  const db = new PrismaClient();
  try {
    const owner = await db.owner.findFirst({ orderBy: { createdAt: "asc" } });
    if (!owner) throw new Error("No owner account exists. Run the seed first.");

    console.log(`Current login email: ${owner.email}`);
    const emailInput = (await ask("New email (Enter to keep it): ")).trim().toLowerCase();
    const email = emailInput || owner.email;
    if (!EMAIL_PATTERN.test(email)) throw new Error("That is not a valid email address.");

    const password = await ask("New password (10+ characters): ", true);
    if (password.length < 10) throw new Error("Use at least 10 characters.");
    if (password.length > 200) throw new Error("That password is too long.");
    const repeat = await ask("Repeat new password: ", true);
    if (repeat !== password) throw new Error("Passwords do not match.");

    await db.$transaction([
      db.owner.update({
        where: { id: owner.id },
        data: { email, passwordHash: await hashPassword(password) },
      }),
      db.session.deleteMany({ where: { ownerId: owner.id } }),
    ]);

    console.log(`Done. Sign in at /admin/login as ${email}. All sessions were signed out.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
