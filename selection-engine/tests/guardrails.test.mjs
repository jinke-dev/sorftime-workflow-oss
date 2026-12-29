// guardrails.test.mjs — 核心安全约定：自动取数只走 guardedCall / cliCall，测试不跳过，无硬编码密钥。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const skipDirs = new Set(['node_modules', '.git', 'out', 'archive', 'demo_raw']);

function walk(dir, exts, out = []) {
  for (const name of readdirSync(dir)) {
    if (skipDirs.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, exts, out);
    else if (exts.some((e) => name.endsWith(e))) out.push(p);
  }
  return out;
}

const relOf = (file) => relative(repoRoot, file).replace(/\\/g, '/');
const isComment = (line) => /^\s*(\/\/|\*)/.test(line);

test('生产代码不许绕过 guardedCall 裸调 callTool', () => {
  const allowed = new Set(['platforms/core/mcp.mjs', 'platforms/core/budget.mjs']);
  const findings = [];
  for (const file of walk(join(repoRoot, 'selection-engine'), ['.mjs'])) {
    const rel = relOf(file);
    if (rel.includes('/tests/') || allowed.has(rel.replace(/^selection-engine\//, ''))) continue;
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (isComment(line)) continue;
      if (/import\s*\{[^}]*\bcallTool\b[^}]*\}\s*from\s*['"][^'"]*mcp\.mjs['"]/.test(line)) {
        findings.push(rel + ': ' + line.trim());
      }
    }
  }
  assert.deepEqual(findings, []);
});

test('生产代码不许绕过 cliCall 直接起 sorftime 进程', () => {
  const findings = [];
  for (const file of walk(join(repoRoot, 'selection-engine'), ['.mjs'])) {
    const rel = relOf(file);
    if (rel.includes('/tests/') || rel.endsWith('platforms/core/cli.mjs')) continue;
    const lines = readFileSync(file, 'utf8').split('\n');
    const mentionsCli = lines.some((l) => !isComment(l) && /sorftime-cli|dist[\\/]index\.js|resolveCliEntry/.test(l));
    if (!mentionsCli) continue;
    lines.forEach((line, idx) => {
      if (isComment(line)) return;
      if (!/\b(execFileSync|execFile|spawnSync|spawn)\s*\(/.test(line) && !/\bresolveCliEntry\s*\(/.test(line)) return;
      const window = lines
        .slice(idx, idx + 5)
        .filter((l) => !isComment(l))
        .join('\n');
      if (/sorftime-cli|dist[\\/]index\.js|resolveCliEntry/.test(window)) findings.push(rel + ':' + (idx + 1));
    });
  }
  assert.deepEqual(findings, []);
});

test('测试文件不能悄悄 skip/only', () => {
  const findings = [];
  for (const file of walk(join(repoRoot, 'selection-engine', 'tests'), ['.test.mjs'])) {
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, idx) => {
      if (isComment(line)) return;
      if (
        /^\s*(?:await\s+)?test\.(skip|only)\s*\(/.test(line) ||
        /\btest\s*\([^)]*\{\s*(?:skip|only)\s*:\s*true\b/.test(line)
      ) {
        findings.push(relOf(file) + ':' + (idx + 1));
      }
    });
  }
  assert.deepEqual(findings, []);
});

test('测试文件不许裸调 mkdtempSync(tmpdir()) 泄漏临时目录（一律走 _tmpdir.mjs）', () => {
  const findings = [];
  for (const file of walk(join(repoRoot, 'selection-engine', 'tests'), ['.test.mjs'])) {
    const text = readFileSync(file, 'utf8');
    if (/\brmSync\s*\(/.test(text)) continue;
    const lines = text.split('\n');
    lines.forEach((line, idx) => {
      if (isComment(line)) return;
      if (/mkdtempSync\s*\(\s*(?:path\.)?join\s*\(\s*(?:os\.)?tmpdir\s*\(/.test(line)) {
        findings.push(relOf(file) + ':' + (idx + 1));
      }
    });
  }
  assert.deepEqual(findings, []);
});

test('生产代码与文档没有硬编码密钥/令牌', () => {
  const patterns = [
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    /\bghp_[A-Za-z0-9]{20,}\b/,
    /\bsk-[A-Za-z0-9_-]{24,}\b/,
    /Authorization["']?\s*[:=]\s*["']Bearer\s+[A-Za-z0-9._~+/=-]{20,}["']/i,
  ];
  const findings = [];
  for (const dir of [join(repoRoot, 'selection-engine'), join(repoRoot, 'docs')]) {
    for (const file of walk(dir, ['.mjs', '.json', '.md'])) {
      const rel = relOf(file);
      if (rel.includes('/tests/') || rel.includes('/fixtures/')) continue;
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, idx) => {
          if (patterns.some((re) => re.test(line))) findings.push(rel + ':' + (idx + 1));
        });
    }
  }
  assert.deepEqual(findings, []);
});
