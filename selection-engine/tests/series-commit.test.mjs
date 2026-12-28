// series-commit.test.mjs — 当日 series 快照自动提交：只提交当天目录、不卷走无关暂存、被忽略就报错。
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {tempDir} from './_tmpdir.mjs';
import {commitSeriesSnapshots, listSeriesDayPaths, planSeriesAutoCommit} from '../audit/series-commit.mjs';

function write(root, rel, body = '{}\n') {
  const abs = join(root, ...rel.split('/'));
  mkdirSync(dirname(abs), {recursive: true});
  writeFileSync(abs, body);
  return abs;
}

function git(root, ...args) {
  return execFileSync('git', ['-C', root, ...args], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim();
}

function gitRepo() {
  const root = tempDir('sorftime-series-commit-');
  git(root, 'init', '-q');
  git(root, 'config', 'user.name', 'Series Test');
  git(root, 'config', 'user.email', 'series-test@example.invalid');
  git(root, 'config', 'commit.gpgsign', 'false');
  write(root, 'base.txt', 'base\n');
  git(root, 'add', 'base.txt');
  git(root, 'commit', '-q', '-m', 'base');
  return root;
}

test('listSeriesDayPaths 只认 raw/snapshots 的指定日期目录，day 不合法直接拒绝', () => {
  const root = tempDir('sorftime-series-paths-');
  write(root, 'series/amazon/data/raw/2026-12-16/a.json');
  write(root, 'series/amazon/data/snapshots/2026-12-16/manifest.json');
  write(root, 'series/amazon/data/raw/2026-12-15/old.json');
  write(root, 'series/amazon/data/panels/2026-12-16/panel.json');
  write(root, 'series/amazon/refs/2026-12-16/note.md');
  assert.deepEqual(listSeriesDayPaths(root, '2026-12-16'), [
    'series/amazon/data/raw/2026-12-16',
    'series/amazon/data/snapshots/2026-12-16',
  ]);
  assert.deepEqual(listSeriesDayPaths(root, '2026-12-17'), []);
  assert.throws(() => listSeriesDayPaths(root, '../../外面'), /yyyy-MM-dd/);
});

test('自动提交只收当日 series：其他未跟踪文件不动；同一天第二遍 noop', () => {
  const root = gitRepo();
  const files = [
    'series/amazon/data/raw/2026-12-16/raw.json',
    'series/temu/data/snapshots/2026-12-16/manifest.json',
    'series/temu/data/snapshots/2026-12-16/products.jsonl',
  ];
  for (const f of files) write(root, f);
  write(root, 'unrelated-untracked.txt', 'do not commit\n');
  write(root, 'series/amazon/data/raw/2026-12-15/old.json');
  git(root, 'add', 'series/amazon/data/raw/2026-12-15/old.json');
  git(root, 'commit', '-q', '-m', 'old day');
  const before = git(root, 'rev-parse', 'HEAD');

  const plan = planSeriesAutoCommit(root, {day: '2026-12-16'});
  assert.equal(plan.paths.length, 2, '当天命中的是 raw 与 snapshots 两个目录');
  assert.equal(plan.pending.length, 3);
  assert.deepEqual(plan.stagedOutside, []);

  const r = commitSeriesSnapshots(root, {day: '2026-12-16'});
  assert.equal(r.status, 'committed');
  assert.equal(r.files.length, 3);
  assert.equal(r.message, 'data: 2026-12-16 各平台原始留痕与快照');
  assert.equal(git(root, 'log', '-1', '--format=%s'), r.message);
  assert.notEqual(git(root, 'rev-parse', 'HEAD'), before);

  const committed = git(root, 'show', '--format=', '--name-only', 'HEAD').split(/\r?\n/).filter(Boolean).sort();
  assert.deepEqual(committed, [...files].sort(), '提交里只能有当日那 3 个 series 文件');
  assert.equal(git(root, 'status', '--porcelain', '--', 'unrelated-untracked.txt'), '?? unrelated-untracked.txt');
  assert.equal(existsSync(join(root, 'unrelated-untracked.txt')), true);
  assert.deepEqual(planSeriesAutoCommit(root, {day: '2026-12-16'}).pending, []);
  assert.deepEqual(commitSeriesSnapshots(root, {day: '2026-12-16'}), {
    status: 'noop',
    reason: '没有未提交的当日 series 快照',
    files: [],
  });
});

test('暂存区有其他文件时拒绝自动提交，不改 HEAD、不动用户暂存内容', () => {
  const root = gitRepo();
  write(root, 'series/amazon/data/raw/2026-12-16/raw.json');
  write(root, 'my-unrelated-edit.txt', 'user staged this\n');
  git(root, 'add', 'my-unrelated-edit.txt');
  const before = git(root, 'rev-parse', 'HEAD');
  assert.throws(() => commitSeriesSnapshots(root, {day: '2026-12-16'}), /暂存区.*无关/);
  assert.equal(git(root, 'rev-parse', 'HEAD'), before);
  assert.equal(git(root, 'status', '--porcelain', '--', 'my-unrelated-edit.txt'), 'A  my-unrelated-edit.txt');
  assert.equal(
    git(root, 'status', '--porcelain', '--', 'series/amazon/data/raw/2026-12-16/raw.json'),
    '?? series/amazon/data/raw/2026-12-16/raw.json',
  );
});

test('当日 series 已经提交完但暂存区有别的改动：记 noop，不能反过来让心跳报错', () => {
  const root = gitRepo();
  write(root, 'series/amazon/data/snapshots/2026-12-16/manifest.json');
  git(root, 'add', 'series/amazon/data/snapshots/2026-12-16/manifest.json');
  git(root, 'commit', '-q', '-m', 'already committed today');
  write(root, 'user-staged.txt', 'unrelated staged\n');
  git(root, 'add', 'user-staged.txt');
  const head = git(root, 'rev-parse', 'HEAD');
  assert.equal(commitSeriesSnapshots(root, {day: '2026-12-16'}).status, 'noop');
  assert.equal(git(root, 'rev-parse', 'HEAD'), head);
  assert.equal(git(root, 'status', '--porcelain', '--', 'user-staged.txt'), 'A  user-staged.txt');
});

test('当日目录被 .gitignore 挡住时直接失败，不用 -f 偷跑', () => {
  const root = gitRepo();
  write(root, '.gitignore', 'series/**/data/raw/2026-12-16/\n');
  git(root, 'add', '.gitignore');
  git(root, 'commit', '-q', '-m', 'ignore today');
  write(root, 'series/amazon/data/raw/2026-12-16/raw.json');
  const plan = planSeriesAutoCommit(root, {day: '2026-12-16'});
  assert.equal(plan.ignored.length, 1);
  assert.match(plan.ignored[0], /series\/amazon\/data\/raw\/2026-12-16\//);
  const before = git(root, 'rev-parse', 'HEAD');
  assert.throws(() => commitSeriesSnapshots(root, {day: '2026-12-16'}), /gitignore/);
  assert.equal(git(root, 'rev-parse', 'HEAD'), before);
  assert.equal(existsSync(join(root, 'series', 'amazon', 'data', 'raw', '2026-12-16', 'raw.json')), true);
});

test('已经有人只暂存了当日 series 时可以收口；没有当天目录则 noop', () => {
  const root = gitRepo();
  const f = 'series/amazon/data/snapshots/2026-12-16/manifest.json';
  write(root, f);
  git(root, 'add', f);
  assert.equal(git(root, 'status', '--porcelain', '--', f), 'A  ' + f);
  const r = commitSeriesSnapshots(root, {day: '2026-12-16'});
  assert.equal(r.status, 'committed');
  assert.deepEqual(r.files, [f]);
  assert.equal(commitSeriesSnapshots(root, {day: '2026-12-17'}).status, 'noop');
});
