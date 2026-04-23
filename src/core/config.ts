import * as path from 'path';
import type { WorkspaceConfiguration } from 'vscode';
import { Uri, workspace } from 'vscode';
import type { IExtensionSettings, IProjectI18nConfig, TSupportedLocale } from '../types/interfaces';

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

    const uniqueLocales = value
        .map(locale => locale.trim())
        .filter(locale => locale.length > 0)
        .filter((locale, index, list) => list.indexOf(locale) === index);

    return uniqueLocales.length ? uniqueLocales : [...defaultProjectConfig.supportedLocales];
};

export const getExtensionSettings = (): IExtensionSettings => {
    const config: WorkspaceConfiguration = workspace.getConfiguration();
    const preferredLocaleRaw = config.get<string>('i18nHelper.preferredLocale', 'pt-BR');
    const preferredLocale = preferredLocaleRaw.trim().length ? preferredLocaleRaw.trim() : 'pt-BR';

    return {
        preferredLocale: preferredLocale,
        configFile: config.get<string>('i18nHelper.configFile', 'i18n-helper.config.json'),
        fallbackToQuickPick: config.get<boolean>('i18nHelper.fallbackToQuickPick', true),
        enableStatusBarLocaleSwitch: config.get<boolean>('i18nHelper.enableStatusBarLocaleSwitch', true),
    };
};

export const readProjectConfig = async (workspaceRoot: string, settings: IExtensionSettings): Promise<IProjectI18nConfig> => {
    const configPath = path.join(workspaceRoot, settings.configFile);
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
        return {
            ...defaultProjectConfig,
            supportedLocales: [...defaultProjectConfig.supportedLocales],
        };
    }
};
