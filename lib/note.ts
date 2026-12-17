export function letterText(message: string, sender: string) {
  if (!message.trim()) return '';
  return ['Dear Faiq,', message.trim(), sender.trim()].filter(Boolean).join('\n\n');
}

export function emailDraft(recipient: string, letter: string) {
  // A draft only. Static headers keep user input in the message body.
  if (!letter || !recipient.startsWith('mailto:')) return undefined;
  const body = letter.replace(/\r\n?|\n/g, '\r\n').toWellFormed();
  return recipient + '?subject=A%20note%20from%20The%20Vinyl%20Archive&body=' + encodeURIComponent(body);
}
