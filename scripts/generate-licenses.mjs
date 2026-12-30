import { readdirSync, readFileSync, writeFileSync } from "fs";
import { basename, dirname, join } from "path";
import { getLicenseFileText, getProjectLicenses } from "generate-license-file";

// Generate the third-party license file to commit. We don't generate this
// automatically as part of the build process, as that causes issues with
// the Community scanner.

// Exclude @napi-rs/canvas native binary (not bundled into main.js, installed
// by pdfjs-dist and differs per OS, which would break CI checks).
const projectLicenses = await getProjectLicenses("./package.json");
const exclude = projectLicenses
  .flatMap((license) => license.dependencies)
  .filter((dependency) => dependency.startsWith("@napi-rs/canvas"));

// Some packages include third-party code with its own license in a subdirectory
// (e.g. the PDF.js image decoders)
const { dependencies } = JSON.parse(readFileSync("./package.json", "utf8"));
const append = Object.keys(dependencies).flatMap((dependency) => {
  const packageDir = `./node_modules/${dependency}`;
  return readdirSync(packageDir, { recursive: true })
    .filter((path) => dirname(path) !== ".")
    .filter((path) => /^(license|licence|copying)/i.test(basename(path)))
    .sort()
    .map((path) => join(packageDir, path));
});

const licenses = await getLicenseFileText("./package.json", {
  exclude,
  append,
});
writeFileSync("THIRD_PARTY_LICENSES.txt", licenses);
console.log("Wrote THIRD_PARTY_LICENSES.txt");
