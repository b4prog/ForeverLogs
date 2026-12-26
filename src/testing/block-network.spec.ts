describe('the network of the tests', () => {
  it('stays blocked after a test that removes its stubs', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response()));
    vi.unstubAllGlobals();
    await expect(fetch('https://example.com')).rejects.toThrow('The tests have no network');
  });
});
