// SPDX-FileCopyrightText: Copyright Orangebot, Inc. and Medplum contributors
// SPDX-License-Identifier: Apache-2.0

/**
 * Returns the name the server should announce when it connects to an SMTP server (EHLO/HELO).
 *
 * Nodemailer falls back to "[127.0.0.1]" when the machine's hostname is not a fully qualified domain name,
 * which is common inside containers. Some outgoing mail filters drop mail that greets that way.
 *
 * Order of preference:
 * 1. The SMTP_EHLO_NAME environment variable.
 * 2. The domain of the sender address.
 * 3. Nothing, which leaves Nodemailer's default in place.
 * @param sender - The envelope sender, if it is a string.
 * @returns The name to announce, or undefined.
 */
export function getEhloName(sender: unknown): string | undefined {
  const fromEnv = process.env.SMTP_EHLO_NAME?.trim();
  if (fromEnv) {
    return fromEnv;
  }
  if (typeof sender !== 'string') {
    return undefined;
  }
  const match = /@([a-z0-9-]+(?:\.[a-z0-9-]+)+)>?\s*$/i.exec(sender);
  return match ? match[1].toLowerCase() : undefined;
}
