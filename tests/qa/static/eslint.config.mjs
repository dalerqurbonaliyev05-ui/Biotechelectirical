// QA audit: @eslint/js o‘rnatilmagan, shu sabab «recommended» o‘rniga aniq qoidalar (xatoga olib keladigan turlari).
// Ishga tushirish: npm run qa:lint  (uy/tools) yoki  node $(npm root -g)/eslint/bin/eslint.js -c tests/qa/static/eslint.config.mjs uy/src
const brauzer = Object.fromEntries(['window', 'document', 'navigator', 'location', 'history', 'localStorage', 'sessionStorage', 'screen', 'performance', 'console',
  'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'fetch', 'URL', 'URLSearchParams',
  'Promise', 'Map', 'Set', 'Math', 'JSON', 'Object', 'Array', 'Number', 'String', 'Date', 'Error', 'Event', 'Infinity', 'NaN', 'Float32Array', 'Uint16Array', 'Uint8Array',
  'matchMedia', 'innerWidth', 'innerHeight', 'AudioContext', 'DeviceMotionEvent', 'DeviceOrientationEvent', 'HTMLElement', 'WeakMap', 'Boolean', 'Symbol', 'isFinite', 'parseFloat', 'parseInt',
  'globalThis', 'queueMicrotask', 'Image', 'OffscreenCanvas', 'ResizeObserver', 'IntersectionObserver', 'CustomEvent', 'MutationObserver', 'devicePixelRatio', 'isNaN', 'Uint32Array', 'Int32Array', 'Float64Array', 'ArrayBuffer', 'RegExp', 'Intl', 'Reflect', 'Proxy', 'BigInt', 'DOMException', 'AbortController', 'self', 'caches', 'Request', 'Response', 'MediaQueryList', 'TextEncoder', 'TextDecoder', 'process', 'getComputedStyle', 'Buffer'].map((k) => [k, 'readonly']));
export default [{
  files: ['**/*.js', '**/*.mjs'],
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: brauzer },
  linterOptions: { reportUnusedDisableDirectives: 'off' },
  rules: {
    'no-undef': 'error', 'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }],
    'no-unreachable': 'error', 'no-dupe-keys': 'error', 'no-dupe-args': 'error', 'no-redeclare': 'error', 'no-const-assign': 'error',
    'no-self-assign': 'error', 'no-unsafe-negation': 'error', 'no-cond-assign': 'error', 'no-empty': ['warn', { allowEmptyCatch: true }],
    'use-isnan': 'error', 'valid-typeof': 'error', 'no-fallthrough': 'warn', 'no-unsafe-finally': 'error', 'require-atomic-updates': 'off',
    'no-await-in-loop': 'off', 'no-shadow-restricted-names': 'error', 'no-loss-of-precision': 'error', 'no-prototype-builtins': 'off',
    'no-constant-condition': 'warn', 'getter-return': 'error', 'no-async-promise-executor': 'error', 'no-misleading-character-class': 'error',
  },
}];
