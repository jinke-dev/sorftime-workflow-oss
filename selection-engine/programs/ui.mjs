// @ts-check
// programs/ui.mjs — 本地可视化控制台启动入口（仅监听 127.0.0.1，0 积分启动）
import {spawn} from 'node:child_process';
import {intArg, parseArgs} from './shared.mjs';
import {createCockpitServer} from '../web/server.mjs';
import {isMainModule} from '../platforms/core/is-main.mjs';

const HELP = `Sorftime 本地可视化控制台（仅绑 127.0.0.1，0 积分启动）

用法：npm run ui
      node selection-engine/programs/ui.mjs [--port=3848] [--no-open]

功能：一键配置 Sorftime MCP / CLI / 云端 AI 密钥、大白话出计划、可视化启动选品/深挖/诊断、
      浏览 report.html 报告、跟踪记分牌真实卖货结果。`;

function openBrowser(url) {
  const cmd = process.platform === 'win32' ? 'cmd' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  try {
    const child = spawn(cmd, args, {stdio: 'ignore', detached: true, shell: false});
    child.unref();
  } catch {
    /* 打不开浏览器时仍保留终端链接提示 */
  }
}

function listenWithProbe(server, startPort, maxTries = 20) {
  return new Promise((resolve, reject) => {
    let port = startPort;
    let tried = 0;
    const onError = (err) => {
      if (err?.code === 'EADDRINUSE' && tried < maxTries) {
        tried += 1;
        port += 1;
        server.listen(port, '127.0.0.1');
        return;
      }
      reject(err);
    };
    server.on('error', onError);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', onError);
      resolve(port);
    });
  });
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help || argv.includes('-h')) {
    console.log(HELP);
    return null;
  }
  const startPort = Math.max(1024, Math.min(65500, intArg(args.port, 3848)));
  const {server} = createCockpitServer();
  const port = await listenWithProbe(server, startPort);
  const url = `http://127.0.0.1:${port}/`;
  console.log(`Sorftime 本地控制台已启动（仅本机可访问，0 积分）：${url}`);
  console.log('按 Ctrl+C 关闭控制台。');
  if (!args['no-open']) openBrowser(url);
  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  return {server, port, url};
}

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error(err?.message ?? err);
    process.exit(1);
  });
}
