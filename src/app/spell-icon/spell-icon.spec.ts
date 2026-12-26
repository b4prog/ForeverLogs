import { TestBed } from '@angular/core/testing';
import { NO_SPELL } from './no-spell';
import { SpellIcon } from './spell-icon';

const STORAGE_KEY = 'foreverlogs.spell-icons';
const PICTURES = 'https://wow.zamimg.com/images/wow/icons/medium';

/** Two spells of the list. */
const EVOCATION = 12051;
const ARCANE_INTELLECT = 10157;

/** No spell of the game has it, so the list of the site does not either. */
const UNKNOWN = 999_999_999;

describe('SpellIcon', () => {
  const askWowhead = vi.fn<typeof fetch>();

  async function render(spellId: number) {
    const fixture = TestBed.createComponent(SpellIcon);
    const show = async (id: number) => {
      fixture.componentRef.setInput('spellId', id);
      await fixture.whenStable();
      // The answer of Wowhead takes a few more steps.
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
    };
    await show(spellId);
    const element = fixture.nativeElement as HTMLElement;
    const picture = () => element.querySelector('img');
    return {
      element,
      show,
      picture,
      address: () => picture()?.src,
      failToLoad: async () => {
        picture()?.dispatchEvent(new Event('error'));
        await fixture.whenStable();
      },
    };
  }

  function answer(icon: unknown, status = 200) {
    askWowhead.mockImplementation(() => Promise.resolve(Response.json({ icon }, { status })));
  }

  beforeEach(() => {
    localStorage.clear();
    askWowhead.mockReset().mockRejectedValue(new Error('Offline'));
    vi.spyOn(globalThis, 'fetch').mockImplementation(askWowhead);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the picture of a spell that the site knows, without asking for its name', async () => {
    const { address } = await render(EVOCATION);
    expect(address()).toBe(`${PICTURES}/spell_nature_purge.jpg`);
    expect(askWowhead).not.toHaveBeenCalled();
  });

  it('tells Wowhead nothing about the visitor, and leaves the name to the text next to it', async () => {
    const { element, picture } = await render(EVOCATION);
    expect(element.getAttribute('aria-hidden')).toBe('true');
    expect(picture()?.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(picture()?.crossOrigin).toBe('anonymous');
  });

  it('asks Wowhead once for a spell that the site does not know, and remembers it', async () => {
    answer('Inv_Misc_Bag_01');
    const { address } = await render(UNKNOWN);
    expect(address()).toBe(`${PICTURES}/inv_misc_bag_01.jpg`);
    await render(UNKNOWN);
    expect(askWowhead).toHaveBeenCalledExactlyOnceWith(
      `https://nether.wowhead.com/forever/tooltip/spell/${UNKNOWN.toString()}`,
      { credentials: 'omit', referrerPolicy: 'no-referrer' },
    );
    TestBed.resetTestingModule();
    const later = await render(UNKNOWN);
    expect(later.address()).toBe(address());
    expect(askWowhead).toHaveBeenCalledOnce();
  });

  it.each([
    [
      'does not know the spell',
      () => {
        answer(undefined, 404);
      },
    ],
    [
      'has a problem',
      () => {
        answer('inv_misc_bag_01', 500);
      },
    ],
    [
      'answers something else than a name',
      () => {
        answer('../other?a=b');
      },
    ],
    ['cannot be reached', () => undefined],
  ])('shows only our own sign if Wowhead %s', async (_, prepare) => {
    prepare();
    const { element, picture } = await render(UNKNOWN);
    expect(askWowhead).toHaveBeenCalledOnce();
    expect(picture()).toBeNull();
    expect(element.querySelector('svg')).not.toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('asks for nothing if there is no spell, such as for a melee hit', async () => {
    const { picture } = await render(NO_SPELL);
    expect(picture()).toBeNull();
    expect(askWowhead).not.toHaveBeenCalled();
  });

  it('goes back to our own sign if a picture does not load, until there is another spell', async () => {
    const { picture, address, failToLoad, show } = await render(EVOCATION);
    await failToLoad();
    expect(picture()).toBeNull();
    await show(ARCANE_INTELLECT);
    expect(address()).toBe(`${PICTURES}/spell_holy_magicalsentry.jpg`);
  });

  it.each(['no JSON', 'null', `{"${UNKNOWN.toString()}":"../other"}`])(
    'ignores what else the browser has in its place: %s',
    async (stored) => {
      localStorage.setItem(STORAGE_KEY, stored);
      const { picture } = await render(UNKNOWN);
      expect(picture()).toBeNull();
    },
  );

  it('still shows the icon when the browser blocks storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Blocked');
    });
    answer('inv_misc_bag_01');
    const { address } = await render(UNKNOWN);
    expect(address()).toBe(`${PICTURES}/inv_misc_bag_01.jpg`);
  });
});
