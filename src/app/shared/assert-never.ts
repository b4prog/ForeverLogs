/**
 * Ends a `switch` that handles every member of a union. The compiler refuses the call when a member is
 * missing, and it throws if a value that the union does not have gets there anyway.
 */
export function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${String(value)}`);
}
