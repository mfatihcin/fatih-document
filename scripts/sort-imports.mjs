import {
  createSourceFile,
  ScriptKind,
  ScriptTarget,
  isImportDeclaration,
  isNamedImports,
  isClassDeclaration,
  isCallExpression,
  isObjectLiteralExpression,
  isPropertyAssignment,
  isArrayLiteralExpression,
  isIdentifier,
  isDecorator,
} from 'typescript';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const rootDir = resolve(process.argv[2] ?? 'src');
const dryRun = process.argv.includes('--dry-run');

function walk(dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(full));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      results.push(full);
    }
  }
  return results;
}

function sortKeyOf(sf, imp) {
  const clause = imp.importClause;
  if (
    clause?.namedBindings &&
    isNamedImports(clause.namedBindings) &&
    clause.namedBindings.elements.length > 0
  ) {
    const sorted = [...clause.namedBindings.elements]
      .map((m) => m.getText(sf))
      .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
    return sorted[0].toLocaleLowerCase('en');
  }
  if (clause?.name) return clause.name.text.toLocaleLowerCase('en');
  return imp.moduleSpecifier.text.toLocaleLowerCase('en');
}

function sortNamedMembers(sf, imp) {
  const clause = imp.importClause;
  if (!clause) return imp.getText(sf);
  const bindings = clause.namedBindings;
  if (!bindings || !isNamedImports(bindings) || bindings.elements.length <= 1) {
    return imp.getText(sf);
  }
  const impStart = imp.getStart(sf);
  const bindStart = bindings.getStart(sf) - impStart;
  const bindEnd = bindings.getEnd() - impStart;
  const sorted = [...bindings.elements]
    .map((m) => m.getText(sf))
    .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
  const text = imp.getText(sf);
  return text.slice(0, bindStart) + `{ ${sorted.join(', ')} }` + text.slice(bindEnd);
}

function decoratorImportsEdits(sf) {
  const edits = [];
  for (const st of sf.statements) {
    if (!isClassDeclaration(st) || !st.modifiers) continue;
    for (const mod of st.modifiers) {
      if (
        !isDecorator(mod) ||
        !isCallExpression(mod.expression) ||
        mod.expression.arguments.length !== 1
      )
        continue;
      const arg = mod.expression.arguments[0];
      if (!isObjectLiteralExpression(arg)) continue;
      for (const prop of arg.properties) {
        if (!isPropertyAssignment(prop) || prop.name.getText(sf) !== 'imports') continue;
        const arr = prop.initializer;
        if (!isArrayLiteralExpression(arr) || arr.elements.length <= 1) continue;
        if (!arr.elements.every(isIdentifier)) continue;
        const current = arr.elements.map((e) => e.getText(sf)).join(', ');
        const sorted = [...arr.elements]
          .map((e) => e.getText(sf))
          .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
          .join(', ');
        if (current === sorted) continue;
        edits.push({
          start: arr.getStart(sf),
          end: arr.getEnd(),
          text: `[${sorted}]`,
        });
      }
    }
  }
  return edits;
}

function transform(source) {
  const sf = createSourceFile('x.ts', source, ScriptTarget.Latest, true, ScriptKind.TS);
  const edits = [];

  const imports = [];
  for (const st of sf.statements) {
    if (isImportDeclaration(st)) imports.push(st);
    else break;
  }
  if (imports.length > 0) {
    const sortedImports = [...imports]
      .sort((a, b) =>
        sortKeyOf(sf, a).localeCompare(sortKeyOf(sf, b), 'en', { sensitivity: 'base' }),
      )
      .map((imp) => sortNamedMembers(sf, imp));
    edits.push({
      // getFullStart() leading trivia'yi (öncesindeki yorumlar, boşluklar) da kapsar;
      // kullanılırsa ilk import'tan önceki yorum satırları sessizce silinir.
      // getStart() yalnızca import ifadesinin kendisini kapsar, yorumları korur.
      start: imports[0].getStart(sf),
      end: imports[imports.length - 1].getEnd(),
      text: sortedImports.join('\n'),
    });
  }

  edits.push(...decoratorImportsEdits(sf));
  if (edits.length === 0) return null;

  edits.sort((a, b) => b.start - a.start);
  let result = source;
  for (const e of edits) {
    result = result.slice(0, e.start) + e.text + result.slice(e.end);
  }
  return result === source ? null : result;
}

let changedFiles = 0;
let totalImports = 0;

for (const file of walk(rootDir)) {
  const source = readFileSync(file, 'utf8');
  const result = transform(source);
  if (result === null) continue;
  changedFiles++;
  totalImports += createSourceFile(
    'x.ts',
    result,
    ScriptTarget.Latest,
    true,
    ScriptKind.TS,
  ).statements.filter(isImportDeclaration).length;
  if (dryRun) {
    console.log(`[dry-run] ${relative(process.cwd(), file)}`);
  } else {
    writeFileSync(file, result);
    console.log(`updated: ${relative(process.cwd(), file)}`);
  }
}

console.log(
  `\n${dryRun ? 'DRY-RUN' : 'UPDATED'}: ${changedFiles} dosya, toplam ${totalImports} import.`,
);
if (dryRun && changedFiles > 0) {
  console.log('Gerçek uygulama için --dry-run olmadan tekrar çalıştırın.');
}
