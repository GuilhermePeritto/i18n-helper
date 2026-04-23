"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectTranslationAtPosition = exports.detectI18nReferenceAtPosition = void 0;
const typescript_1 = __importDefault(require("typescript"));
const getCallExpressionAtOffset = (node, offset) => {
    let result = null;
    const visit = (current) => {
        if (offset < current.getStart() || offset > current.getEnd()) {
            return;
        }
        if (typescript_1.default.isCallExpression(current)) {
            result = current;
        }
        typescript_1.default.forEachChild(current, visit);
    };
    visit(node);
    return result;
};
const collectTranslationBindings = (sourceFile) => {
    const bindings = [];
    const visit = (node) => {
        if (typescript_1.default.isVariableDeclaration(node) && node.initializer && typescript_1.default.isCallExpression(node.initializer)) {
            const callExpression = node.initializer;
            if (typescript_1.default.isIdentifier(callExpression.expression) && callExpression.expression.text === 'useTranslation') {
                const firstArg = callExpression.arguments[0];
                const namespace = firstArg && typescript_1.default.isStringLiteralLike(firstArg) ? firstArg.text : '';
                if (typescript_1.default.isObjectBindingPattern(node.name)) {
                    node.name.elements.forEach(element => {
                        const sourceName = element.propertyName && typescript_1.default.isIdentifier(element.propertyName)
                            ? element.propertyName.text
                            : typescript_1.default.isIdentifier(element.name)
                                ? element.name.text
                                : '';
                        const aliasName = typescript_1.default.isIdentifier(element.name) ? element.name.text : '';
                        if (sourceName === 't' && aliasName) {
                            bindings.push({
                                alias: aliasName,
                                namespace: namespace,
                                declarationPos: node.getStart(),
                            });
                        }
                    });
                }
            }
        }
        typescript_1.default.forEachChild(node, visit);
    };
    visit(sourceFile);
    return bindings;
};
const getCallIdentifier = (expression) => {
    if (typescript_1.default.isIdentifier(expression)) {
        return expression.text;
    }
    return '';
};
const detectI18nReferenceAtPosition = (sourceText, cursorOffset, defaultNamespace) => {
    const sourceFile = typescript_1.default.createSourceFile('file.tsx', sourceText, typescript_1.default.ScriptTarget.Latest, true, typescript_1.default.ScriptKind.TSX);
    const callExpression = getCallExpressionAtOffset(sourceFile, cursorOffset);
    if (!callExpression || callExpression.arguments.length === 0) {
        return null;
    }
    const firstArg = callExpression.arguments[0];
    if (!typescript_1.default.isStringLiteralLike(firstArg)) {
        return null;
    }
    if (cursorOffset < firstArg.getStart() || cursorOffset > firstArg.getEnd()) {
        return null;
    }
    const rawValue = firstArg.text;
    const expressionName = getCallIdentifier(callExpression.expression);
    if (!expressionName) {
        return null;
    }
    if (expressionName === 'useTranslation') {
        return {
            kind: 'namespace',
            namespace: rawValue,
            key: rawValue,
            keyRangeStart: firstArg.getStart() + 1,
            keyRangeEnd: firstArg.getEnd() - 1,
        };
    }
    const bindings = collectTranslationBindings(sourceFile);
    const bindingNames = bindings.map(item => item.alias);
    if (expressionName !== 't' && !bindingNames.includes(expressionName)) {
        return null;
    }
    const nearestBinding = bindings
        .filter(item => item.alias === expressionName && item.declarationPos <= callExpression.getStart())
        .sort((a, b) => b.declarationPos - a.declarationPos)[0];
    const hasInlineNamespace = rawValue.includes(':');
    const namespace = hasInlineNamespace
        ? rawValue.split(':')[0]
        : nearestBinding && nearestBinding.namespace
            ? nearestBinding.namespace
            : defaultNamespace;
    const key = hasInlineNamespace ? rawValue.split(':').slice(1).join(':') : rawValue;
    return {
        kind: 'translation',
        namespace: namespace,
        key: key,
        keyRangeStart: firstArg.getStart() + 1,
        keyRangeEnd: firstArg.getEnd() - 1,
    };
};
exports.detectI18nReferenceAtPosition = detectI18nReferenceAtPosition;
const detectTranslationAtPosition = (sourceText, cursorOffset, defaultNamespace) => {
    const detected = (0, exports.detectI18nReferenceAtPosition)(sourceText, cursorOffset, defaultNamespace);
    if (!detected || detected.kind !== 'translation') {
        return null;
    }
    return {
        namespace: detected.namespace,
        key: detected.key,
        keyRangeStart: detected.keyRangeStart,
        keyRangeEnd: detected.keyRangeEnd,
    };
};
exports.detectTranslationAtPosition = detectTranslationAtPosition;
