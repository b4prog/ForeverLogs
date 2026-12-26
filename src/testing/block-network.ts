/**
 * Runs before each file of unit tests. The site asks Wowhead for the icons of spells that it does not know,
 * such as those that the tests invent, and no test should depend on another site.
 */
vi.stubGlobal('fetch', () => Promise.reject(new Error('The tests have no network')));
