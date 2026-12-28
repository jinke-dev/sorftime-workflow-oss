// typecheck-scope.test.mjs — 核心工程文件保留 // @ts-check，防止类型检查被悄悄绕过。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const CORE_FILES = [
  'scripts/security/secret-scan.mjs',
  'selection-engine/runtime/bounded-loop.mjs',
  'selection-engine/runtime/graph.mjs',
  'selection-engine/runtime/reviewer.mjs',
  'selection-engine/runtime/state.mjs',
  'selection-engine/runtime/trace.mjs',
  'selection-engine/platforms/core/budget.mjs',
  'selection-engine/audit/backup.mjs',
  'selection-engine/audit/notify.mjs',
  'selection-engine/audit/log-retention.mjs',
  'selection-engine/audit/series-commit.mjs',
];

test('已经接入类型检查的核心文件不能悄悄退出检查', () => {
  for (const rel of CORE_FILES) {
    const source = readFileSync(new URL('../../' + rel, import.meta.url), 'utf8');
    assert.match(source, /^\s*\/\/ @ts-check\s*$/m, rel + ' 缺少 // @ts-check');
    assert.doesNotMatch(source, /^\s*\/\/ @ts-nocheck\s*$/m, rel + ' 不能用 @ts-nocheck 绕过检查');
  }
});
