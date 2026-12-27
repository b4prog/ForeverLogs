// Lets Node run the TypeScript code of the site. Import this before anything from `src/`.
import { registerHooks } from 'node:module';

// Node runs TypeScript, but does not guess the extension that the imports of the site leave out.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (/^(\.{1,2}\/)+[^.]+$/.test(specifier)) {
      return { ...nextResolve(`${specifier}.ts`, context), format: 'module-typescript' };
    }
    return nextResolve(specifier, context);
  },
});
