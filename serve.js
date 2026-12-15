// 로컬 확인용 정적 서버 (Node.js만 있으면 됩니다. 설치할 패키지 없음)
// 실행: node serve.js  →  브라우저에서 http://localhost:5173 열기
// 이 폴더의 파일을 읽기만 하며, 내 컴퓨터(127.0.0.1)에서만 접속할 수 있습니다.
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = __dirname;
const port = Number(process.argv[2] || 5173);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.md': 'text/plain; charset=utf-8',
};

http
  .createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const file = path.join(root, p);
    if (!file.startsWith(root)) { res.writeHead(403); return res.end('forbidden'); }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(buf);
    });
  })
  .listen(port, '127.0.0.1', () => console.log(`HR System 데모: http://localhost:${port}  (종료: Ctrl+C)`));
