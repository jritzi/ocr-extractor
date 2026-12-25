// Playwright 1.66 needs this function, but Electron 28 (Node 18) doesn't have
// it. Remove once every tested Electron version has Node 20.16 or newer.
process.getBuiltinModule ??= require;
