import {
    commands,
    ExtensionContext,
    languages,
    StatusBarAlignment,
    window,
    workspace,
} from 'vscode';
import { getExtensionSettings, readProjectConfig } from './core/config';
import { I18nDefinitionProvider } from './providers/definitionProvider';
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
        createStatusBar(context);
    } catch (error) {
        showExtensionError('falha ao ativar extensão', error);
    }
};

export const deactivate = (): void => {};
