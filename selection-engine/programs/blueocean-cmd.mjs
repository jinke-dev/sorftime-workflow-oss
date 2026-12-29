// blueocean-cmd.mjs — 给 run.mjs 的入口包装。
//
// blueocean.mjs 现在是带 isMain 守卫的入口：直接运行才执行流程，被 import 时只导出 main/isMain。
// 这里把 run.mjs 传来的参数塞回 process.argv，再显式调用导出的 main()。
export async function main(argv = []) {
  const prevArgv = process.argv;
  process.argv = [prevArgv[0], prevArgv[1], ...argv];
  try {
    const {main: runBlueocean} = await import('./blueocean.mjs');
    const out = await runBlueocean();
    if (typeof out === 'number' && out !== 0) {
      process.exitCode = out;
      return {label: '执行失败', code: out};
    }
    return out;
  } finally {
    process.argv = prevArgv;
  }
}
