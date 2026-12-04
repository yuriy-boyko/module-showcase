'use strict';
/**
 * Shared helpers: arguments, showcase and template loading, paths, variables.
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const TOOL_DIR = process.env.SHOWCASE_DIR || path.resolve(__dirname, '..');
const HOME = process.env.SHOWCASE_HOME || path.join(require('os').homedir(), '.cache', 'module-showcase');

/** Parses "<positional> --flag value --switch" arguments. */
function parseArgs(argv, switches = []) {
    const args = { _: [] };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (!arg.startsWith('--')) {
            args._.push(arg);
            continue;
        }
        const [name, inline] = arg.slice(2).split('=', 2);
        if (inline !== undefined) {
            args[name] = inline;
        } else if (switches.includes(name)) {
            args[name] = true;
        } else {
            args[name] = argv[++i];
        }
    }
    return args;
}

function fail(message) {
    console.error(`Error: ${message}`);
    process.exit(1);
}

/** Loads showcases/<name>/showcase.json (or a path to a showcase.json) and resolves its paths. */
function loadShowcase(nameOrPath) {
    if (!nameOrPath) {
        const names = fs.readdirSync(path.join(TOOL_DIR, 'showcases'));
        fail(`name a showcase: ${names.join(', ')}`);
    }
    let file = nameOrPath.endsWith('.json') ? path.resolve(nameOrPath) : path.join(TOOL_DIR, 'showcases', nameOrPath, 'showcase.json');
    if (!fs.existsSync(file)) {
        fail(`no showcase at ${file}`);
    }
    const dir = path.dirname(file);
    const showcase = JSON.parse(fs.readFileSync(file, 'utf8'));
    showcase.name = showcase.name || path.basename(dir);
    showcase.dir = dir;
    showcase.moduleDir = path.resolve(dir, showcase.module);
    if (!fs.existsSync(showcase.moduleDir)) {
        fail(`module folder ${showcase.moduleDir} does not exist`);
    }
    showcase.outDir = path.join(TOOL_DIR, 'output', showcase.name);
    showcase.vars = resolveVars(showcase.vars || {}, dir);
    return showcase;
}

/**
 * "vars": {"name": "value"} or {"name": {"exec": "shell command"}} (output trimmed, last line). Commands run in
 * SHOWCASE_EXEC_DIR (local.env, e.g. the store's project folder), else in the showcase's folder.
 */
function resolveVars(vars, showcaseDir) {
    const resolved = {};
    const execDir = process.env.SHOWCASE_EXEC_DIR ? path.resolve(TOOL_DIR, process.env.SHOWCASE_EXEC_DIR) : showcaseDir;
    for (const [name, value] of Object.entries(vars)) {
        if (value && typeof value === 'object' && value.exec) {
            resolved[name] = execSync(value.exec, { cwd: execDir, encoding: 'utf8' }).trim().split('\n').pop().trim();
        } else {
            resolved[name] = String(value);
        }
    }
    return resolved;
}

/** Replaces ${NAME} with a showcase variable or an environment variable. */
function substitute(value, vars) {
    if (typeof value === 'string') {
        return value.replace(/\$\{([A-Za-z0-9_]+)\}/g, (match, name) => {
            if (name in vars) return vars[name];
            if (name in process.env) return process.env[name];
            fail(`unknown variable ${match}`);
        });
    }
    if (Array.isArray(value)) return value.map((item) => substitute(item, vars));
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, substitute(item, vars)]));
    }
    return value;
}

/** All image templates: templates/<name>/template.json (the guide templates live in templates/guide/). */
function listTemplates() {
    const dir = path.join(TOOL_DIR, 'templates');
    return fs.readdirSync(dir)
        .filter((name) => fs.existsSync(path.join(dir, name, 'template.json')))
        .map((name) => loadTemplate(name));
}

function loadTemplate(name) {
    const dir = path.join(TOOL_DIR, 'templates', name);
    const file = path.join(dir, 'template.json');
    if (!fs.existsSync(file)) {
        fail(`no template "${name}" (templates: ${listTemplateNames().join(', ')})`);
    }
    return { name, dir, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
}

function listTemplateNames() {
    const dir = path.join(TOOL_DIR, 'templates');
    return fs.readdirSync(dir).filter((name) => fs.existsSync(path.join(dir, name, 'template.json')));
}

/** The Inter font from node_modules as @font-face CSS (file URL), for templates and the guide. */
function fontCss() {
    const file = path.join(HOME, 'node_modules', '@fontsource-variable', 'inter', 'files', 'inter-latin-wght-normal.woff2');
    if (!fs.existsSync(file)) {
        return '';
    }
    return `@font-face { font-family: 'Inter'; font-style: normal; font-weight: 100 900; font-display: block; src: url('file://${file}') format('woff2'); }`;
}

/** composer.json of the module, or {} */
function composer(moduleDir) {
    const file = path.join(moduleDir, 'composer.json');
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
}

/** The version: composer.json "version", else the newest released version in CHANGELOG.md, else "" */
function moduleVersion(moduleDir) {
    const version = composer(moduleDir).version;
    if (version) return version;
    const changelog = path.join(moduleDir, 'CHANGELOG.md');
    if (fs.existsSync(changelog)) {
        const match = fs.readFileSync(changelog, 'utf8').match(/^##\s*\[?v?(\d+\.\d+\.\d+[^\]\s]*)\]?/m);
        if (match) return match[1];
    }
    return '';
}

module.exports = {
    TOOL_DIR, HOME, parseArgs, fail, loadShowcase, substitute, listTemplates, loadTemplate, listTemplateNames,
    fontCss, composer, moduleVersion,
};
