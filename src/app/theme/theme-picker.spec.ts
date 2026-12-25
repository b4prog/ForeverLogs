import { TestBed } from '@angular/core/testing';
import { ThemePicker } from './theme-picker';

describe('ThemePicker', () => {
  const rootStyle = document.documentElement.style;

  async function render() {
    const fixture = TestBed.createComponent(ThemePicker);
    await fixture.whenStable();
    const picker = fixture.nativeElement as HTMLElement;
    const labels = [...picker.querySelectorAll('label')];
    return {
      selected: () =>
        labels.filter((label) => label.control?.matches(':checked')).map((label) => label.title),
      async select(theme: string) {
        labels.find((label) => label.title === theme)?.click();
        await fixture.whenStable();
      },
    };
  }

  beforeEach(() => {
    localStorage.clear();
    rootStyle.colorScheme = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('follows the system theme until the visitor chooses', async () => {
    const picker = await render();
    expect(picker.selected()).toEqual(['System theme']);
    expect(rootStyle.colorScheme).toBe('');
  });

  it('shows the theme that index.html applied', async () => {
    rootStyle.colorScheme = 'dark';
    const picker = await render();
    expect(picker.selected()).toEqual(['Dark theme']);
  });

  it('applies and saves the chosen theme', async () => {
    const picker = await render();
    await picker.select('Light theme');
    expect(picker.selected()).toEqual(['Light theme']);
    expect(rootStyle.colorScheme).toBe('light');
    expect(localStorage.getItem('foreverlogs.theme')).toBe('light');
  });

  it('forgets the choice when the visitor goes back to the system theme', async () => {
    const picker = await render();
    await picker.select('Dark theme');
    await picker.select('System theme');
    expect(rootStyle.colorScheme).toBe('');
    expect(localStorage.getItem('foreverlogs.theme')).toBeNull();
  });

  it('still changes the theme when the browser blocks storage', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage is blocked', 'SecurityError');
    });
    const picker = await render();
    await picker.select('Dark theme');
    expect(picker.selected()).toEqual(['Dark theme']);
    expect(rootStyle.colorScheme).toBe('dark');
  });
});
