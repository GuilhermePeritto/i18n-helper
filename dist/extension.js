"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deactivate = exports.activate = void 0;
const vscode_1 = require("vscode");
const config_1 = require("./core/config");
const definitionProvider_1 = require("./providers/definitionProvider");
const createStatusBar = (context) => {
    const settings = (0, config_1.getExtensionSettings)();
    if (!settings.enableStatusBarLocaleSwitch) {
        return;
    }
    const statusBarItem = vscode_1.window.createStatusBarItem(vscode_1.StatusBarAlignment.Right, 100);
    statusBarItem.command = 'i18nHelper.switchLocale';
    statusBarItem.text = `i18n: ${settings.preferredLocale}`;
    statusBarItem.tooltip = 'Trocar locale preferido para ir à tradução';
    statusBarItem.show();
    context.subscriptions.push(statusBarItem);
};
const registerDefinitionProvider = (context) => {
    const provider = new definitionProvider_1.I18nDefinitionProvider();
    const selector = [{ language: 'typescriptreact' }, { language: 'typescript' }, { language: 'javascript' }, { language: 'javascriptreact' }];
    const disposable = vscode_1.languages.registerDefinitionProvider(selector, provider);
    context.subscriptions.push(disposable);
};
const updatePreferredLocale = async (locale) => {
    const config = vscode_1.workspace.getConfiguration();
    await config.update('i18nHelper.preferredLocale', locale, true);
};
const getSupportedLocalesForWorkspace = async () => {
    const editor = vscode_1.window.activeTextEditor;
    if (!editor) {
        return ['pt-BR', 'en-US'];
    }
    const workspaceFolder = vscode_1.workspace.getWorkspaceFolder(editor.document.uri);
    if (!workspaceFolder) {
        return ['pt-BR', 'en-US'];
    }
    const settings = (0, config_1.getExtensionSettings)();
    const projectConfig = await (0, config_1.readProjectConfig)(workspaceFolder.uri.fsPath, settings);
    return projectConfig.supportedLocales.length ? projectConfig.supportedLocales : ['pt-BR', 'en-US'];
};
const registerCommands = (context) => {
    const switchLocaleCommand = vscode_1.commands.registerCommand('i18nHelper.switchLocale', async () => {
        const supportedLocales = await getSupportedLocalesForWorkspace();
        const picked = await vscode_1.window.showQuickPick(supportedLocales.map(locale => ({ label: locale })), { placeHolder: 'Selecione o locale preferido' });
        if (!picked) {
            return;
        }
        await updatePreferredLocale(picked.label);
        vscode_1.window.setStatusBarMessage(`i18n locale: ${picked.label}`, 2000);
    });
    context.subscriptions.push(switchLocaleCommand);
};
const keepCursor = (editor) => {
    const selection = editor.selection;
    editor.selection = selection;
};
const activate = (context) => {
    try {
        registerCommands(context);
        registerDefinitionProvider(context);
        createStatusBar(context);
        if (vscode_1.window.activeTextEditor) {
            keepCursor(vscode_1.window.activeTextEditor);
        }
    }
    catch (error) {
        const message = error instanceof Error ? error.message : 'Erro desconhecido';
        void vscode_1.window.showErrorMessage(`i18n Helper: falha ao ativar extensão (${message}).`);
    }
};
exports.activate = activate;
const deactivate = () => { };
exports.deactivate = deactivate;
