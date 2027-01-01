import { watchSaves } from '../../testing/watch-saves';
import { saveFile } from './save-file';

describe('saveFile', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('saves the file under its name, and only forgets it once the browser had time to read it', () => {
    const { saved, forgotten } = watchSaves();
    saveFile(new File(['<!doctype html>'], 'night.html'));
    expect(saved).toEqual(['night.html']);
    vi.advanceTimersByTime(30_000);
    expect(forgotten).toEqual([]);
    vi.runAllTimers();
    expect(forgotten).toEqual(['night.html']);
  });
});
