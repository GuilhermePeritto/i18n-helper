import ts from 'typescript';
import type { IDetectedI18nReference, IDetectedTranslation } from '../types/interfaces';

interface ITranslationBinding {
    alias: string;
    namespace: string;
    namespaces: string[];
    declarationPos: number;
}

const getCallExpressionAtOffset = (node: ts.Node, offset: number): ts.CallExpression | null => {
    let result: ts.CallExpression | null = null;
    const visit = (current: ts.Node) => {
        if (offset < current.getStart() || offset > current.getEnd()) {
            return;
        }

        if (ts.isCallExpression(current)) {
            result = current;
        }
        ts.forEachChild(current, visit);
    };
    visit(node);
    return result;
};

const getCallExpressionNearOffset = (node: ts.Node, offset: number): ts.CallExpression | null => {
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

const collectTranslationBindings = (sourceFile: ts.SourceFile): ITranslationBinding[] => {
    const bindings: ITranslationBinding[] = [];

    const visit = (node: ts.Node) => {
        if (ts.isVariableDeclaration(node) && node.initializer && ts.isCallExpression(node.initializer)) {
            const callExpression = node.initializer;
            if (ts.isIdentifier(callExpression.expression) && callExpression.expression.text === 'useTranslation') {
                const firstArg = callExpression.arguments[0];
                let namespace = '';
                let namespaces: string[] = [];
                if (firstArg) {
                    if (ts.isStringLiteralLike(firstArg)) {
                        namespace = firstArg.text;
                        namespaces = [namespace];
                    } else if (ts.isArrayLiteralExpression(firstArg)) {
                        namespaces = firstArg.elements
                            .filter((el): el is ts.StringLiteral => ts.isStringLiteralLike(el))
                            .map(el => el.text);
                        namespace = namespaces[0] ?? '';
                    }
                }
                if (ts.isObjectBindingPattern(node.name)) {
                    node.name.elements.forEach(element => {
                        const sourceName = element.propertyName && ts.isIdentifier(element.propertyName)
                            ? element.propertyName.text
                            : ts.isIdentifier(element.name)
                                ? element.name.text
                                : '';

                        const aliasName = ts.isIdentifier(element.name) ? element.name.text : '';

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
        ts.forEachChild(node, visit);
    };

    visit(sourceFile);
    return bindings;
};

const getCallIdentifier = (expression: ts.LeftHandSideExpression): string => {
    if (ts.isIdentifier(expression)) {
        return expression.text;
    }
    return '';
};

const isOffsetWithinNode = (offset: number, node: ts.Node): boolean => offset >= node.getStart() && offset <= node.getEnd();

const resolveNamespaceAndKey = (
    rawValue: string,
    defaultNamespace: string,
    nearestBinding: ITranslationBinding | undefined,
): { namespace: string; namespaces: string[]; key: string } => {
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

export const detectI18nReferenceAtPosition = (
    sourceText: string,
    cursorOffset: number,
    defaultNamespace: string,
): IDetectedI18nReference | null => {
    const sourceFile = ts.createSourceFile('file.tsx', sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const callExpression = getCallExpressionNearOffset(sourceFile, cursorOffset);

    if (!callExpression || callExpression.arguments.length === 0) {
        return null;
    }

    const firstArg = callExpression.arguments[0];
    if (!ts.isStringLiteralLike(firstArg)) {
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

    let nearestBinding: ITranslationBinding | undefined;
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

export const detectTranslationAtPosition = (
    sourceText: string,
    cursorOffset: number,
    defaultNamespace: string,
): IDetectedTranslation | null => {
    const detected = detectI18nReferenceAtPosition(sourceText, cursorOffset, defaultNamespace);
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

export const detectAllTranslations = (
    sourceText: string,
    defaultNamespace: string,
): IDetectedTranslation[] => {
    const sourceFile = ts.createSourceFile('file.tsx', sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const bindings = collectTranslationBindings(sourceFile);
    const bindingNames = new Set(bindings.map(item => item.alias));
    const detectedTranslations: IDetectedTranslation[] = [];

    const visit = (node: ts.Node) => {
        if (ts.isCallExpression(node) && node.arguments.length > 0) {
            const firstArg = node.arguments[0];
            if (ts.isStringLiteralLike(firstArg)) {
                const expressionName = getCallIdentifier(node.expression);
                if (expressionName === 't' || bindingNames.has(expressionName)) {
                    let nearestBinding: ITranslationBinding | undefined;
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
        ts.forEachChild(node, visit);
    };

    visit(sourceFile);
    return detectedTranslations;
};
