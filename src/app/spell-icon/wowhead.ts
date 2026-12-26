/** Where Wowhead tells about a spell of World of Warcraft Forever, before its ID. */
const SPELLS = 'https://nether.wowhead.com/forever/tooltip/spell/';

/** Where Wowhead has the pictures, before their name. */
const PICTURES = 'https://wow.zamimg.com/images/wow/icons/medium/';

/**
 * Asks Wowhead for the name of the icon of a spell. It is missing if Wowhead does not know the spell, and
 * this fails if Wowhead does not answer. Wowhead gets nothing but the ID, not even the page that asks.
 */
export async function askForIcon(spellId: number): Promise<string | undefined> {
  const response = await fetch(SPELLS + spellId.toString(), {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (response.status === 404) {
    return undefined;
  }
  if (!response.ok) {
    throw new Error(`Wowhead answered with status ${response.status.toString()}`);
  }
  const answer = (await response.json()) as { icon?: unknown } | null;
  return isIconName(answer?.icon) ? answer.icon : undefined;
}

/** Whether this can be the name of an icon, and nothing that would change the address of a picture. */
export function isIconName(value: unknown): value is string {
  return typeof value === 'string' && /^[\w' -]+$/.test(value);
}

/** The address of the picture of an icon, which has 36 by 36 pixels. */
export function addressOfIcon(name: string): string {
  return `${PICTURES}${encodeURIComponent(name.toLowerCase())}.jpg`;
}
