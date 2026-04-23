import * as path from 'path';
import type { WorkspaceConfiguration } from 'vscode';
import { Uri, workspace } from 'vscode';
import type { IExtensionSettings, IProjectI18nConfig, TSupportedLocale } from '../types/interfaces';

const currentConfigFileName = 'i18n-toolkit.config.json';
const configCacheTtlMs = 10000;

const defaultProjectConfig: IProjectI18nConfig = {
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

const normalizeSupportedLocales = (value: TSupportedLocale[] | undefined): TSupportedLocale[] => {
    if (!value || !value.length) {
        return [...defaultProjectConfig.supportedLocales];
    }

    const uniqueLocales = [...new Set(value.map(locale => locale.trim()).filter(locale => locale.length > 0))];

    return uniqueLocales.length ? uniqueLocales : [...defaultProjectConfig.supportedLocales];
};

const createDefaultProjectConfig = (): IProjectI18nConfig => ({
    ...defaultProjectConfig,
    supportedLocales: [...defaultProjectConfig.supportedLocales],
});

interface IProjectConfigCacheEntry {
    expiresAt: number;
    value: IProjectI18nConfig;
}

const projectConfigCache = new Map<string, IProjectConfigCacheEntry>();

export const getExtensionSettings = (): IExtensionSettings => {
    const config: WorkspaceConfiguration = workspace.getConfiguration();
    const preferredLocaleRaw = config.get<string>('i18nToolkit.preferredLocale', 'pt-BR');
    const preferredLocale = preferredLocaleRaw.trim().length ? preferredLocaleRaw.trim() : 'pt-BR';

    return {
        preferredLocale: preferredLocale,
        configFile: config.get<string>('i18nToolkit.configFile', currentConfigFileName),
        fallbackToQuickPick: config.get<boolean>('i18nToolkit.fallbackToQuickPick', true),
        enableStatusBarLocaleSwitch: config.get<boolean>('i18nToolkit.enableStatusBarLocaleSwitch', true),
    };
};

export const readProjectConfig = async (workspaceRoot: string, settings: IExtensionSettings): Promise<IProjectI18nConfig> => {
    const cacheKey = `${workspaceRoot}::${settings.configFile}`;
    const cached = projectConfigCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.value;
    }

    const readConfigFromPath = async (configPath: string): Promise<IProjectI18nConfig | null> => {
        try {
            const bytes = await workspace.fs.readFile(Uri.file(configPath));
            const parsed = JSON.parse(Buffer.from(bytes).toString('utf-8')) as Partial<IProjectI18nConfig>;
            return {
                defaultNamespace: parsed.defaultNamespace || defaultProjectConfig.defaultNamespace,
                localesRoot: parsed.localesRoot || defaultProjectConfig.localesRoot,
                localesIndexFile: parsed.localesIndexFile || defaultProjectConfig.localesIndexFile,
                supportedLocales: normalizeSupportedLocales(parsed.supportedLocales),
                moduleRoots: parsed.moduleRoots || defaultProjectConfig.moduleRoots,
                namespaceResolution: parsed.namespaceResolution || defaultProjectConfig.namespaceResolution,
            };
        } catch {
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
