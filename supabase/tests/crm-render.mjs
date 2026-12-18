// Render real route components and data hooks with native primitives and navigation
// replaced by lightweight stand-ins. Run from crm.mjs while its fixtures exist.
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

export async function renderRoutes(supabase, account, user, ids) {
  const nodeRequire = createRequire(import.meta.url);
  const cache = new Map();
  const rows = new Map();
  const pending = new Map();
  const state = { account, user, niche: account.niche, status: 'ready' };
  const store = Object.assign((select = (s) => s) => select(state), { getState: () => state });
  const primitive = ({ children }) => React.createElement('div', null, children);
  const native = new Proxy(
    {
      __esModule: true,
      default: primitive,
      Platform: { OS: 'android', select: (options) => options.android ?? options.default },
      StyleSheet: { create: (s) => s },
    },
    {
      get: (target, key) => target[key] ?? primitive,
    },
  );
  let params = {};
  const bindings = {
    'react-native': native,
    'react-native-svg': native,
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    'expo-router': { usePathname: () => '/dashboard', useLocalSearchParams: () => params, router: {} },
    '@tanstack/react-query': {
      useQuery: (options) => {
        const key = JSON.stringify(options.queryKey);
        if (options.enabled !== false && !rows.has(key)) pending.set(key, options.queryFn);
        return { data: rows.get(key) };
      },
    },
  };
  function load(base) {
    base = base.replaceAll(String.fromCharCode(92), '/');
    if (base.endsWith('lib/supabase')) return { supabase };
    if (base.endsWith('store/appStore'))
      return {
        useAppStore: store,
        selectUser: (s) => s.user,
        selectWorkspace: (s) => s.account.membership.workspaces,
      };
    if (base.endsWith('auth/bootstrap')) return {};
    if (cache.has(base)) return cache.get(base);
    const file = [base + '.tsx', base + '.ts', resolve(base, 'index.ts')].find(existsSync);
    const code = ts.transpileModule(readFileSync(file, 'utf8'), {
      fileName: file,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText;
    const exports = {};
    cache.set(base, exports);
    new Function('exports', 'require', code)(exports, (path) =>
      path.startsWith('.') ? load(resolve(dirname(file), path)) : (bindings[path] ?? nodeRequire(path)),
    );
    return exports;
  }
  const routes = [
    'dashboard',
    'leads',
    'lead-details',
    'add-lead',
    'contacts',
    'contact-details',
    'tasks',
    'notifications',
    'team',
    'pipeline',
    'quotes',
    'document-preview',
    'settings',
  ];
  for (const route of routes) {
    const page = load(resolve('app/(crm)', route)).default;
    params = { id: ids[route] };
    let output;
    for (let step = 0; step < 4; step++) {
      output = renderToStaticMarkup(React.createElement(page));
      if (!pending.size) break;
      const fetches = [...pending];
      pending.clear();
      await Promise.all(
        fetches.map(async ([key, read]) => {
          rows.set(key, await read({ signal: new AbortController().signal }));
        }),
      );
    }
    if (!output || /unavailable|Waiting for lead/.test(output))
      throw Error('Route unavailable ' + route);
  }
  console.log('PASS', routes.length, 'CRM screens with native stubs and local API reads');
}
