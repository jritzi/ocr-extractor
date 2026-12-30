// Playwright 1.66 needs this function, but Electron 28 (Node 18) doesn't have
// it. Remove once every tested Electron version has Node 20.16 or newer.
process.getBuiltinModule ??= require;

// Remove the arguments that load this file, or Obsidian tries to open them
process.argv.splice(process.argv.indexOf(__filename) - 1, 2);
