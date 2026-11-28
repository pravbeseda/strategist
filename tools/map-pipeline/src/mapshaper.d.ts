// mapshaper publishes no types; this declares the one entry point the pipeline uses.
declare module 'mapshaper' {
  const mapshaper: {
    /** Runs a mapshaper command line against in-memory inputs and resolves to the output files. */
    applyCommands(
      commands: string,
      input: Readonly<Record<string, unknown>>,
    ): Promise<Record<string, string | Uint8Array>>;
  };
  export default mapshaper;
}
