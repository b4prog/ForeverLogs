import { Service, signal } from '@angular/core';
import SPELL_ICONS from './spell-icons.json';
import { askForIcon, isIconName } from './wowhead';

const STORAGE_KEY = 'foreverlogs.spell-icons';

/** The name of the icon of each spell, by the ID of the spell. */
type Icons = Readonly<Partial<Record<string, string>>>;

/** From `make spell-icons`. */
const KNOWN: Icons = SPELL_ICONS;

/** Knows the icons of spells. It asks Wowhead for those that the site does not know, once for each. */
@Service()
export class SpellIconStore {
  /** What Wowhead told this browser, now or in earlier visits. */
  private readonly learned = signal(load());
  private readonly asked = new Set<number>();

  /** Gives the name of an icon. Missing until Wowhead tells it, and for good if it does not. */
  find(spellId: number): string | undefined {
    return KNOWN[spellId] ?? this.learned()[spellId];
  }

  /** Asks for the icon of a spell, unless the site knows it or has asked before. */
  async ask(spellId: number): Promise<void> {
    if (this.find(spellId) || this.asked.has(spellId)) {
      return;
    }
    this.asked.add(spellId);
    try {
      const icon = await askForIcon(spellId);
      if (icon) {
        this.learned.update((icons) => ({ ...icons, [spellId]: icon }));
        save(this.learned());
      }
    } catch {
      // The visitor is offline or blocks Wowhead: the spell keeps the sign that stands for any of them.
    }
  }
}

function load(): Icons {
  try {
    const icons = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as object | null;
    return Object.fromEntries(Object.entries(icons ?? {}).filter(([, icon]) => isIconName(icon)));
  } catch {
    return {};
  }
}

function save(icons: Icons): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(icons));
  } catch {
    // The browser blocks storage: the site asks again after a reload.
  }
}
