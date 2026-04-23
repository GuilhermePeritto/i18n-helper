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
const currentConfigFileName = 'i18n-toolkit.config.json';
const configCacheTtlMs = 10000;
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
    const uniqueLocales = [...new Set(value.map(locale => locale.trim()).filter(locale => locale.length > 0))];
    return uniqueLocales.length ? uniqueLocales : [...defaultProjectConfig.supportedLocales];
};
const createDefaultProjectConfig = () => ({
    ...defaultProjectConfig,
    supportedLocales: [...defaultProjectConfig.supportedLocales],
});
const projectConfigCache = new Map();
const getExtensionSettings = () => {
    const config = vscode_1.workspace.getConfiguration();
    const preferredLocaleRaw = config.get('i18nToolkit.preferredLocale', 'pt-BR');
    const preferredLocale = preferredLocaleRaw.trim().length ? preferredLocaleRaw.trim() : 'pt-BR';
    return {
        preferredLocale: preferredLocale,
        configFile: config.get('i18nToolkit.configFile', currentConfigFileName),
        fallbackToQuickPick: config.get('i18nToolkit.fallbackToQuickPick', true),
        enableStatusBarLocaleSwitch: config.get('i18nToolkit.enableStatusBarLocaleSwitch', true),
    };
};
exports.getExtensionSettings = getExtensionSettings;
const readProjectConfig = async (workspaceRoot, settings) => {
    const cacheKey = `${workspaceRoot}::${settings.configFile}`;
    const cached = projectConfigCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.value;
    }
    const readConfigFromPath = async (configPath) => {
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
            return null;
        }
    };
    const configuredPath = path.join(workspaceRoot, settings.configFile);
    const configuredConfig = await readConfigFromPath(configuredPath);
    if (configuredConfig) {
        projectConfigCache.set(cacheKey, {
            expiresAt: Date.now() + configCacheTtlMs,
            value: configuredConfig,
        });
        return configuredConfig;
    }
    const canFallbackToDefaultConfig = settings.configFile !== currentConfigFileName;
    if (canFallbackToDefaultConfig) {
        const defaultPath = path.join(workspaceRoot, currentConfigFileName);
        const defaultConfig = await readConfigFromPath(defaultPath);
        if (defaultConfig) {
            projectConfigCache.set(cacheKey, {
                expiresAt: Date.now() + configCacheTtlMs,
                value: defaultConfig,
            });
            return defaultConfig;
        }
    }
    const fallbackConfig = createDefaultProjectConfig();
    projectConfigCache.set(cacheKey, {
        expiresAt: Date.now() + configCacheTtlMs,
        value: fallbackConfig,
    });
    return fallbackConfig;
};
exports.readProjectConfig = readProjectConfig;
