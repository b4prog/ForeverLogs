/**
 * Stands in for what jsdom does not have. Gives the names of the files that the browser was told to save, and of those
 * that it can forget since then.
 */
export function watchSaves(): { saved: string[]; forgotten: string[] } {
  const saved: string[] = [];
  const forgotten: string[] = [];
  vi.stubGlobal(
    'URL',
    class extends URL {
      static override createObjectURL(file: File): string {
        return `blob:${file.name}`;
      }

      static override revokeObjectURL(address: string): void {
        forgotten.push(address.replace('blob:', ''));
      }
    },
  );
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    // A link without the name would open the file instead.
    if (this.href === `blob:${this.download}`) {
      saved.push(this.download);
    }
  });
  return { saved, forgotten };
}
