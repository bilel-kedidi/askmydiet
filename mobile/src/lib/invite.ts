/** The token inside a nutritionist's QR code (askmydiet://join?token=...), or null when the text is something else. */
export function parseInviteToken(data: string): string | null {
  const m = /^askmydiet:\/\/join\?(?:[^#]*&)?token=([A-Za-z0-9]{8,64})(?:&|$)/.exec(data.trim());
  return m ? m[1] : null;
}
