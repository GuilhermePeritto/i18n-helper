export type TSupportedLocale = string;

export interface INamespaceResolutionConfig {
    strategy: 'resourcesIndexFirst';
    fallbackToFilesystem: boolean;
}

export interface IProjectI18nConfig {
    defaultNamespace: string;
    localesRoot: string;
    localesIndexFile: string;
    supportedLocales: TSupportedLocale[];
    moduleRoots: string[];
    namespaceResolution: INamespaceResolutionConfig;
}

export interface IExtensionSettings {
    preferredLocale: TSupportedLocale;
    configFile: string;
    fallbackToQuickPick: boolean;
    enableStatusBarLocaleSwitch: boolean;
}

export interface IDetectedTranslation {
    namespace: string;
    namespaces?: string[];
    key: string;
    keyRangeStart: number;
    keyRangeEnd: number;
}

export interface IDetectedI18nReference {
    kind: 'translation' | 'namespace';
    namespace: string;
    namespaces?: string[];
    key: string;
    keyRangeStart: number;
    keyRangeEnd: number;
}

export interface ITranslationValidationSuccess {
    found: true;
}

export interface ITranslationValidationMissing {
    found: false;
    namespace: string;
    key: string;
    keyRangeStart: number;
    keyRangeEnd: number;
}

export type TTranslationValidationResult = ITranslationValidationSuccess | ITranslationValidationMissing;

export interface ILocaleCandidate {
    filePath: string;
    locale: TSupportedLocale;
    namespace: string;
    score: number;
    labelValue: string;
}

export interface IResolvedTranslationLocation {
    filePath: string;
    line: number;
    column: number;
    locale: TSupportedLocale;
    namespace: string;
}

export interface IWorkspaceFileGateway {
    readFile(absolutePath: string): Promise<string>;
    fileExists(absolutePath: string): Promise<boolean>;
    globFiles(relativePattern: string): Promise<string[]>;
}
