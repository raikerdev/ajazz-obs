/**
 * Builds the distributable zip.
 *
 *   npm run package
 *
 * Assembles a staging copy from an **allowlist** and zips that, rather than
 * cleaning up the installed folder. A denylist would be a standing invitation to
 * leak whatever gets added next: the installed folder already accumulates a
 * `dev.json` from `npm run dev:on` and a `log/` from log4js, and at one point it
 * was also carrying the plugin sources next to the bundle.
 *
 * The result is a zip containing the `.sdPlugin` folder, which is the shape the
 * AJAZZ store distributes.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, existsSync, readFileSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT_DIR, PLUGIN_NAME, PLUGIN_DIR, LANGUAGE_FILE, readManifest } from './paths.mjs';

const ROOT = ROOT_DIR;
const SOURCE = PLUGIN_DIR;
const DIST = join(ROOT, 'dist');
const STAGING = join(DIST, PLUGIN_NAME);

/**
 * Everything that ships, and nothing else. Paths are relative to the plugin
 * folder; a directory brings its whole subtree.
 *
 * **Add a language file here when you add one**, or the checks below stop the
 * build and tell you so.
 */
const SHIPS = [
    'manifest.json',
    'en.json',
    'es.json',
    'zh_CN.json',
    'propertyInspector',
    'static'
];

/** The bundled entry point, which replaces the sources under `plugin/`. */
const BUNDLE = join(SOURCE, 'plugin', 'build', 'index.js');

/**
 * The licence lives at the repo root — that is where GitHub and people look for
 * it — but it also ships, because the package grants rights and should say so.
 * Copied rather than duplicated, so there is one file to keep correct.
 */
const LICENSE = join(ROOT, 'LICENSE');

const manifest = readManifest();
const version = manifest.Version;

console.log(`Empaquetando ${manifest.Name} ${version}\n`);

// --- build --------------------------------------------------------------
// `npm run build` also installs; the bundle is what we are after here.
console.log('Compilando el bundle...');
execFileSync('npx', ['ncc', 'build', 'index.js', '-m', '-o', './build'], {
    cwd: join(SOURCE, 'plugin'),
    stdio: 'inherit',
    shell: true
});

if (!existsSync(BUNDLE)) {
    console.error(`\nNo se genero el bundle en ${BUNDLE}`);
    process.exit(1);
}

// --- staging ------------------------------------------------------------
rmSync(STAGING, { recursive: true, force: true });
mkdirSync(STAGING, { recursive: true });

for (const entry of SHIPS) {
    const from = join(SOURCE, entry);
    if (!existsSync(from)) {
        console.error(`Falta ${entry} en ${PLUGIN_NAME}`);
        process.exit(1);
    }
    cpSync(from, join(STAGING, entry), { recursive: true });
}

mkdirSync(join(STAGING, 'plugin'), { recursive: true });
cpSync(BUNDLE, join(STAGING, 'plugin', 'index.js'));

if (!existsSync(LICENSE)) {
    console.error('\nFalta el archivo LICENSE en la raiz del repositorio');
    process.exit(1);
}
cpSync(LICENSE, join(STAGING, 'LICENSE'));

// --- sanity checks ------------------------------------------------------
// Cheap, and they catch exactly the mistakes that have already happened once.
const problems = [];
const walk = (dir, base = '') => {
    for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        const rel = base ? `${base}/${name}` : name;
        if (statSync(full).isDirectory()) walk(full, rel);
        else {
            if (/^dev\.json$|^\.gitignore$|node_modules|(^|\/)log\//.test(rel)) problems.push(rel);
        }
    }
};
walk(STAGING);

for (const action of manifest.Actions) {
    for (const asset of [action.Icon, ...action.States.map(s => s.Image)]) {
        if (!existsSync(join(STAGING, asset))) problems.push(`falta el icono ${asset} (${action.Name})`);
    }
    // Optativo: una acción sin nada que configurar (recordToggle) no declara
    // PropertyInspectorPath a propósito, y no tiene pantalla que verificar.
    if (action.PropertyInspectorPath && !existsSync(join(STAGING, action.PropertyInspectorPath))) {
        problems.push(`falta la pantalla ${action.PropertyInspectorPath} (${action.Name})`);
    }
}
if (!existsSync(join(STAGING, manifest.CodePathWin))) problems.push(`falta ${manifest.CodePathWin}`);

// Los idiomas: que no falte ninguno, y que ninguno tenga huecos. Una clave que
// falta no rompe nada visible al empaquetar — se ve recien en la pantalla de
// configuracion, escrita como "undefined".
const languages = readdirSync(SOURCE).filter(name => LANGUAGE_FILE.test(name));
const english = JSON.parse(readFileSync(join(SOURCE, 'en.json'), 'utf-8'));
const expected = Object.keys(english.Localization);

for (const name of languages) {
    if (!SHIPS.includes(name)) {
        problems.push(`el idioma ${name} existe pero no esta en la lista de envio`);
        continue;
    }
    const file = JSON.parse(readFileSync(join(STAGING, name), 'utf-8'));
    const keys = Object.keys(file.Localization || {});
    const missing = expected.filter(key => !keys.includes(key));
    const extra = keys.filter(key => !expected.includes(key));
    if (missing.length) problems.push(`${name}: faltan ${missing.length} claves (${missing[0]}...)`);
    if (extra.length) problems.push(`${name}: sobran ${extra.length} claves (${extra[0]}...)`);
    for (const action of manifest.Actions) {
        if (!file[action.UUID]?.Name) problems.push(`${name}: falta el nombre de ${action.Name}`);
    }
}

if (problems.length) {
    console.error('\nEl paquete tiene problemas:');
    for (const p of problems) console.error(`   ${p}`);
    process.exit(1);
}

// --- zip ----------------------------------------------------------------
const zip = join(DIST, `${PLUGIN_NAME}-${version}.zip`);
rmSync(zip, { force: true });
execFileSync('powershell', [
    '-NoProfile', '-Command',
    `Compress-Archive -Path '${STAGING}' -DestinationPath '${zip}' -CompressionLevel Optimal`
], { stdio: 'inherit' });

const files = [];
walk2(STAGING);
function walk2(dir) {
    for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk2(full);
        else files.push(full);
    }
}

console.log(`\nListo: ${zip}`);
console.log(`   ${files.length} archivos, ${(statSync(zip).size / 1024).toFixed(0)} KB comprimidos`);
console.log('\nEl zip contiene la carpeta .sdPlugin, que es lo que espera la tienda.');
