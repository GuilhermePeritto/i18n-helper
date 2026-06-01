"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectAllTranslations = exports.detectTranslationAtPosition = exports.detectI18nReferenceAtPosition = void 0;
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
const getCallExpressionNearOffset = (node, offset) => {
    for (const currentOffset of [offset, offset - 1, offset + 1]) {
        if (currentOffset < 0) {
            continue;
        }
        const candidate = getCallExpressionAtOffset(node, currentOffset);
        if (candidate) {
            return candidate;
        }
    }
    return null;
};
const collectTranslationBindings = (sourceFile) => {
    const bindings = [];
    const visit = (node) => {
        if (typescript_1.default.isVariableDeclaration(node) && node.initializer && typescript_1.default.isCallExpression(node.initializer)) {
            const callExpression = node.initializer;
            if (typescript_1.default.isIdentifier(callExpression.expression) && callExpression.expression.text === 'useTranslation') {
                const firstArg = callExpression.arguments[0];
                let namespace = '';
                let namespaces = [];
                if (firstArg) {
                    if (typescript_1.default.isStringLiteralLike(firstArg)) {
                        namespace = firstArg.text;
                        namespaces = [namespace];
                    }
                    else if (typescript_1.default.isArrayLiteralExpression(firstArg)) {
                        namespaces = firstArg.elements
                            .filter((el) => typescript_1.default.isStringLiteralLike(el))
                            .map(el => el.text);
                        namespace = namespaces[0] ?? '';
                    }
                }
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
                                namespaces: namespaces,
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
const isOffsetWithinNode = (offset, node) => offset >= node.getStart() && offset <= node.getEnd();
const resolveNamespaceAndKey = (rawValue, defaultNamespace, nearestBinding) => {
    if (!rawValue.includes(':')) {
        const primaryNs = nearestBinding?.namespace || defaultNamespace;
        const allNs = nearestBinding?.namespaces?.length ? nearestBinding.namespaces : [primaryNs];
        return {
            namespace: primaryNs,
            namespaces: allNs,
            key: rawValue,
        };
    }
    const [namespacePart, ...keyParts] = rawValue.split(':');
    return {
        namespace: namespacePart,
        namespaces: [namespacePart],
        key: keyParts.join(':'),
    };
};
const detectI18nReferenceAtPosition = (sourceText, cursorOffset, defaultNamespace) => {
    const sourceFile = typescript_1.default.createSourceFile('file.tsx', sourceText, typescript_1.default.ScriptTarget.Latest, true, typescript_1.default.ScriptKind.TSX);
    const callExpression = getCallExpressionNearOffset(sourceFile, cursorOffset);
    if (!callExpression || callExpression.arguments.length === 0) {
        return null;
    }
    const firstArg = callExpression.arguments[0];
    if (!typescript_1.default.isStringLiteralLike(firstArg)) {
        return null;
    }
    const isCursorOnFirstArgument = isOffsetWithinNode(cursorOffset, firstArg);
    const isCursorOnCallTarget = isOffsetWithinNode(cursorOffset, callExpression.expression);
    if (!isCursorOnFirstArgument && !isCursorOnCallTarget) {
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
    const bindingNames = new Set(bindings.map(item => item.alias));
    if (expressionName !== 't' && !bindingNames.has(expressionName)) {
        return null;
    }
    let nearestBinding;
    for (let index = bindings.length - 1; index >= 0; index -= 1) {
        const binding = bindings[index];
        if (binding.alias === expressionName && binding.declarationPos <= callExpression.getStart()) {
            nearestBinding = binding;
            break;
        }
    }
    const { namespace, namespaces, key } = resolveNamespaceAndKey(rawValue, defaultNamespace, nearestBinding);
    return {
        kind: 'translation',
        namespace: namespace,
        namespaces: namespaces.length > 1 ? namespaces : undefined,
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
        namespaces: detected.namespaces,
        key: detected.key,
        keyRangeStart: detected.keyRangeStart,
        keyRangeEnd: detected.keyRangeEnd,
    };
};
exports.detectTranslationAtPosition = detectTranslationAtPosition;
const detectAllTranslations = (sourceText, defaultNamespace) => {
    const sourceFile = typescript_1.default.createSourceFile('file.tsx', sourceText, typescript_1.default.ScriptTarget.Latest, true, typescript_1.default.ScriptKind.TSX);
    const bindings = collectTranslationBindings(sourceFile);
    const bindingNames = new Set(bindings.map(item => item.alias));
    const detectedTranslations = [];
    const visit = (node) => {
        if (typescript_1.default.isCallExpression(node) && node.arguments.length > 0) {
            const firstArg = node.arguments[0];
            if (typescript_1.default.isStringLiteralLike(firstArg)) {
                const expressionName = getCallIdentifier(node.expression);
                if (expressionName === 't' || bindingNames.has(expressionName)) {
                    let nearestBinding;
                    for (let index = bindings.length - 1; index >= 0; index -= 1) {
                        const binding = bindings[index];
                        if (binding.alias === expressionName && binding.declarationPos <= node.getStart()) {
                            nearestBinding = binding;
                            break;
                        }
                    }
                    const { namespace, namespaces, key } = resolveNamespaceAndKey(firstArg.text, defaultNamespace, nearestBinding);
                    detectedTranslations.push({
                        namespace: namespace,
                        namespaces: namespaces.length > 1 ? namespaces : undefined,
                        key: key,
                        keyRangeStart: firstArg.getStart() + 1,
                        keyRangeEnd: firstArg.getEnd() - 1,
                    });
                }
            }
        }
        typescript_1.default.forEachChild(node, visit);
    };
    visit(sourceFile);
    return detectedTranslations;
};
exports.detectAllTranslations = detectAllTranslations;
