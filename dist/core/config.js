"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.readProjectConfig = exports.getExtensionSettings = void 0;
const path = __importStar(require("path"));
const vscode_1 = require("vscode");
const defaultProjectConfig = {
    defaultNamespace: 'global',
    localesRoot: 'src/i18n/locales',
    localesIndexFile: 'src/i18n/locales/index.ts',
    supportedLocales: ['pt-BR', 'en-US'],
    moduleRoots: ['src/modules', 'src/components', 'src/hooks'],
    namespaceResolution: {
        strategy: 'resourcesIndexFirst',
        fallbackToFilesystem: true,
    },
};
const normalizeSupportedLocales = (value) => {
    if (!value || !value.length) {
        return [...defaultProjectConfig.supportedLocales];
    }
    const uniqueLocales = value
        .map(locale => locale.trim())
        .filter(locale => locale.length > 0)
        .filter((locale, index, list) => list.indexOf(locale) === index);
    return uniqueLocales.length ? uniqueLocales : [...defaultProjectConfig.supportedLocales];
};
const getExtensionSettings = () => {
    const config = vscode_1.workspace.getConfiguration();
    const preferredLocaleRaw = config.get('i18nHelper.preferredLocale', 'pt-BR');
    const preferredLocale = preferredLocaleRaw.trim().length ? preferredLocaleRaw.trim() : 'pt-BR';
    return {
        preferredLocale: preferredLocale,
        configFile: config.get('i18nHelper.configFile', 'i18n-helper.config.json'),
        fallbackToQuickPick: config.get('i18nHelper.fallbackToQuickPick', true),
        enableStatusBarLocaleSwitch: config.get('i18nHelper.enableStatusBarLocaleSwitch', true),
    };
};
exports.getExtensionSettings = getExtensionSettings;
const readProjectConfig = async (workspaceRoot, settings) => {
    const configPath = path.join(workspaceRoot, settings.configFile);
    try {
        const bytes = await vscode_1.workspace.fs.readFile(vscode_1.Uri.file(configPath));
        const parsed = JSON.parse(Buffer.from(bytes).toString('utf-8'));
        return {
            defaultNamespace: parsed.defaultNamespace || defaultProjectConfig.defaultNamespace,
            localesRoot: parsed.localesRoot || defaultProjectConfig.localesRoot,
            localesIndexFile: parsed.localesIndexFile || defaultProjectConfig.localesIndexFile,
            supportedLocales: normalizeSupportedLocales(parsed.supportedLocales),
            moduleRoots: parsed.moduleRoots || defaultProjectConfig.moduleRoots,
            namespaceResolution: parsed.namespaceResolution || defaultProjectConfig.namespaceResolution,
        };
    }
    catch {
        return {
            ...defaultProjectConfig,
            supportedLocales: [...defaultProjectConfig.supportedLocales],
        };
    }
};
exports.readProjectConfig = readProjectConfig;
