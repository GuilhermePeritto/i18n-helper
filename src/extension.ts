import {
    commands,
    Diagnostic,
    DiagnosticSeverity,
    ExtensionContext,
    languages,
    Range,
    TextDocument,
    StatusBarAlignment,
    window,
    workspace,
} from 'vscode';
import { getExtensionSettings, readProjectConfig } from './core/config';
import { detectAllTranslations } from './core/parser';
import { I18nDefinitionProvider } from './providers/definitionProvider';
import { loadI18nValidationContext, validateTranslationReference } from './providers/definitionProvider';
import type { TSupportedLocale } from './types/interfaces';

const extensionLabel = 'i18n Toolkit';
const fallbackLocales: TSupportedLocale[] = ['pt-BR', 'en-US'];

const showExtensionError = (context: string, error: unknown): void => {
    const details = error instanceof Error ? error.message : 'Erro desconhecido';
    void window.showErrorMessage(`${extensionLabel}: ${context}. Detalhes: ${details}.`);
};

const createStatusBar = (context: ExtensionContext) => {
    const settings = getExtensionSettings();
    if (!settings.enableStatusBarLocaleSwitch) {
        return;
    }
    const statusBarItem = window.createStatusBarItem(StatusBarAlignment.Right, 100);
    statusBarItem.command = 'i18nToolkit.switchLocale';
    statusBarItem.text = `i18n: ${settings.preferredLocale}`;
    statusBarItem.tooltip = 'Trocar locale preferido para ir à tradução';
    statusBarItem.show();
    context.subscriptions.push(statusBarItem);
};

const registerDefinitionProvider = (context: ExtensionContext) => {
    try {
        const provider = new I18nDefinitionProvider();
        const selector = [{ language: 'typescriptreact' }, { language: 'typescript' }, { language: 'javascript' }, { language: 'javascriptreact' }];
        const disposable = languages.registerDefinitionProvider(selector, provider);
        context.subscriptions.push(disposable);
    } catch (error) {
        showExtensionError('falha ao registrar provider de definição da extensão', error);
    }
};

const supportedLanguageIds = new Set(['typescriptreact', 'typescript', 'javascript', 'javascriptreact']);

const shouldValidateDocument = (document: TextDocument): boolean => supportedLanguageIds.has(document.languageId);

const createMissingTranslationMessage = (namespace: string, key: string): string =>
    `Chave de tradução não encontrada: "${namespace}:${key}".`;

const updateDocumentDiagnostics = async (
    document: TextDocument,
    collection: ReturnType<typeof languages.createDiagnosticCollection>,
): Promise<void> => {
    if (!shouldValidateDocument(document)) {
        collection.delete(document.uri);
        return;
    }

    const workspaceFolder = workspace.getWorkspaceFolder(document.uri);
    if (!workspaceFolder) {
        collection.delete(document.uri);
        return;
    }

    const workspaceRoot = workspaceFolder.uri.fsPath;
    const settings = getExtensionSettings();
    const projectConfig = await readProjectConfig(workspaceRoot, settings);
    const detectedTranslations = detectAllTranslations(document.getText(), projectConfig.defaultNamespace);
    const validationContext = await loadI18nValidationContext(workspaceRoot, document.uri.fsPath);
    const diagnostics: Diagnostic[] = [];

    for (const detected of detectedTranslations) {
        const result = await validateTranslationReference(detected, validationContext);
        if (!result.found) {
            const start = document.positionAt(result.keyRangeStart);
            const end = document.positionAt(result.keyRangeEnd);
            diagnostics.push(
                new Diagnostic(
                    new Range(start, end),
                    createMissingTranslationMessage(result.namespace, result.key),
                    DiagnosticSeverity.Warning,
                ),
            );
        }
    }

    collection.set(document.uri, diagnostics);
};

const registerDiagnostics = (context: ExtensionContext) => {
    const collection = languages.createDiagnosticCollection('i18nToolkit');
    context.subscriptions.push(collection);

    const refreshDocument = (document: TextDocument) => {
        void updateDocumentDiagnostics(document, collection);
    };

    workspace.textDocuments.forEach(document => {
        refreshDocument(document);
    });

    context.subscriptions.push(workspace.onDidOpenTextDocument(refreshDocument));
    context.subscriptions.push(workspace.onDidSaveTextDocument(refreshDocument));
    context.subscriptions.push(workspace.onDidChangeTextDocument(event => {
        refreshDocument(event.document);
    }));
    context.subscriptions.push(workspace.onDidCloseTextDocument(document => {
        collection.delete(document.uri);
    }));
};

const updatePreferredLocale = async (locale: TSupportedLocale): Promise<void> => {
    const config = workspace.getConfiguration();
    await config.update('i18nToolkit.preferredLocale', locale, true);
};

const getSupportedLocalesForWorkspace = async (): Promise<TSupportedLocale[]> => {
    const editor = window.activeTextEditor;
    if (!editor) {
        return fallbackLocales;
    }

    const workspaceFolder = workspace.getWorkspaceFolder(editor.document.uri);
    if (!workspaceFolder) {
        return fallbackLocales;
    }

    const settings = getExtensionSettings();
    const projectConfig = await readProjectConfig(workspaceFolder.uri.fsPath, settings);
    return projectConfig.supportedLocales.length ? projectConfig.supportedLocales : fallbackLocales;
};

const registerCommands = (context: ExtensionContext) => {
    const switchLocaleCommand = commands.registerCommand('i18nToolkit.switchLocale', async () => {
        const supportedLocales = await getSupportedLocalesForWorkspace();
        const picked = await window.showQuickPick(
            supportedLocales.map(locale => ({ label: locale })),
            { placeHolder: 'Selecione o locale preferido' },
        );
        if (!picked) {
            return;
        }
        await updatePreferredLocale(picked.label as TSupportedLocale);
        window.setStatusBarMessage(`i18n locale: ${picked.label}`, 2000);
    });
    context.subscriptions.push(switchLocaleCommand);
};

export const activate = (context: ExtensionContext): void => {
    try {
        registerCommands(context);
        registerDefinitionProvider(context);
        registerDiagnostics(context);
        createStatusBar(context);
    } catch (error) {
        showExtensionError('falha ao ativar extensão', error);
    }
};

export const deactivate = (): void => {};
