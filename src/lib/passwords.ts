import { randomInt } from 'crypto';

// Letters and digits without look-alikes (0/O, 1/l/I), so it's easy to read out and type
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

// A random temporary password, from Node's cryptographically secure generator
export function temporaryPassword(length = 12) {
  let password = '';
  for (let i = 0; i < length; i++) password += ALPHABET[randomInt(ALPHABET.length)];
  return password;
}
