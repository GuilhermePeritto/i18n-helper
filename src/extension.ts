import {
    commands,
    ExtensionContext,
    languages,
    StatusBarAlignment,
    window,
    workspace,
    type Selection,
    type TextEditor,
} from 'vscode';
import { getExtensionSettings, readProjectConfig } from './core/config';
import { I18nDefinitionProvider } from './providers/definitionProvider';
import type { TSupportedLocale } from './types/interfaces';

const createStatusBar = (context: ExtensionContext) => {
    const settings = getExtensionSettings();
    if (!settings.enableStatusBarLocaleSwitch) {
        return;
    }
    const statusBarItem = window.createStatusBarItem(StatusBarAlignment.Right, 100);
    statusBarItem.command = 'i18nHelper.switchLocale';
    statusBarItem.text = `i18n: ${settings.preferredLocale}`;
    statusBarItem.tooltip = 'Trocar locale preferido para ir à tradução';
    statusBarItem.show();
    context.subscriptions.push(statusBarItem);
};

const registerDefinitionProvider = (context: ExtensionContext) => {
    const provider = new I18nDefinitionProvider();
    const selector = [{ language: 'typescriptreact' }, { language: 'typescript' }, { language: 'javascript' }, { language: 'javascriptreact' }];
    const disposable = languages.registerDefinitionProvider(selector, provider);
    context.subscriptions.push(disposable);
};

const updatePreferredLocale = async (locale: TSupportedLocale): Promise<void> => {
    const config = workspace.getConfiguration();
    await config.update('i18nHelper.preferredLocale', locale, true);
};

const getSupportedLocalesForWorkspace = async (): Promise<TSupportedLocale[]> => {
    const editor = window.activeTextEditor;
    if (!editor) {
        return ['pt-BR', 'en-US'];
    }

    const workspaceFolder = workspace.getWorkspaceFolder(editor.document.uri);
    if (!workspaceFolder) {
        return ['pt-BR', 'en-US'];
    }

    const settings = getExtensionSettings();
    const projectConfig = await readProjectConfig(workspaceFolder.uri.fsPath, settings);
    return projectConfig.supportedLocales.length ? projectConfig.supportedLocales : ['pt-BR', 'en-US'];
};

const registerCommands = (context: ExtensionContext) => {
    const switchLocaleCommand = commands.registerCommand('i18nHelper.switchLocale', async () => {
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

const keepCursor = (editor: TextEditor): void => {
    const selection: Selection = editor.selection;
    editor.selection = selection;
};

export const activate = (context: ExtensionContext): void => {
    try {
        registerCommands(context);
        registerDefinitionProvider(context);
        createStatusBar(context);

        if (window.activeTextEditor) {
            keepCursor(window.activeTextEditor);
        }
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Erro desconhecido';
        void window.showErrorMessage(`i18n Helper: falha ao ativar extensão (${message}).`);
    }
};

export const deactivate = (): void => {};
