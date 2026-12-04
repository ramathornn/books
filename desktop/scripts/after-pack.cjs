// Runs after the app bundle is assembled and before it is signed.
// Copies the web server, Postgres and the schema tool into the app. The packager's own
// copy step leaves out every node_modules folder, which the server cannot run without.
const { execFileSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');

exports.default = async function afterPack(context) {
  const stage = path.join(__dirname, '..', 'stage');
  const resources = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, 'Contents', 'Resources');
  for (const name of ['server', 'postgres', 'tools']) {
    const from = path.join(stage, name);
    if (!existsSync(from)) throw new Error(`Missing ${from}: run "npm run prepare-app" first`);
    execFileSync('rm', ['-rf', path.join(resources, name)]);
    execFileSync('cp', ['-R', from, path.join(resources, name)]);
  }
};
